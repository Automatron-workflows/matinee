import { createPortal } from "./portal.mjs";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createMatineeVerifier } from "./verifier.mjs";

const MAX_BODY_BYTES = 64 * 1024;

const statusForCode = {
  signature_invalid: 401,
  proof_invalid: 422,
  receipt_used: 409,
  session_cap: 409,
  ad_mismatch: 404,
  reward_mismatch: 422,
  claim_invalid: 422,
  receipt_invalid: 422,
  insufficient_credits: 422,
  invalid_amount: 422,
};

/**
 * @param {import("node:http").ServerResponse} res
 * @param {number} status
 * @param {unknown} body
 * @returns {void}
 */
function sendJson(res, status, body) {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  res.end(JSON.stringify(body));
}

/**
 * @param {import("node:http").IncomingMessage} req
 * @returns {Promise<Buffer>}
 */
async function readBody(req) {
  const type = String(req.headers["content-type"] ?? "");
  if (!type.startsWith("application/json")) throw new Error("bad_content_type");
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new Error("payload_too_large");
    chunks.push(chunk);
  }
  if (!size) throw new Error("empty_body");
  return Buffer.concat(chunks);
}
async function readJson(req) {
  return JSON.parse((await readBody(req)).toString("utf8"));
}

/**
 * A small Node HTTP verifier. It owns a server secret, validates a completion
 * claim against the published ad definition and credits a session ledger
 * transactionally. It is separate from the browser demo and never serves it.
 *
 * @param {{
 *   secret: string,
 *   ads?: readonly import("../src/protocol.mjs").AdDefinition[],
 *   maxAds?: number,
 *   verifyCompletion?: import("./completion-proof.mjs").VerifyCompletion,
 *   store?: import("./verifier.mjs").SessionStore,
 *   now?: () => number,
 * }} options
 * @returns {Promise<{ server: import("node:http").Server, verifier: ReturnType<typeof createMatineeVerifier> }>}
 */
export async function createMatineeServer({
  secret,
  ads,
  verifyCompletion,
  maxAds,
  store,
  now,
} = {}) {
  if (!ads) {
    const bundled = JSON.parse(
      await readFile(new URL("../examples/ad.json", import.meta.url), "utf8"),
    );
    ads = [bundled];
  }
  const verifier = createMatineeVerifier({
    ads,
    secret,
    maxAds,
    store,
    now,
    verifyCompletion,
  });
  return { server: httpServer({ verifier }), verifier };
}

// The account API listens separately from the original demonstration verifier.
export function createMarketServer(market, { origin, now } = {}) {
  if (typeof market?.request !== "function")
    throw new TypeError("Supply a campaign market.");
  return httpServer({
    market,
    portal: origin ? createPortal(market, origin, now) : null,
  });
}

function httpServer({ verifier, market, portal }) {
  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://localhost");
      const route = `${req.method} ${url.pathname}`;

      if (route === "GET /health") {
        sendJson(res, 200, { ok: true });
        return;
      }

      if (
        portal &&
        [
          "/partner",
          "/partner/style.css",
          "/onboarding/refresh",
          "/onboarding/return",
          "/billing/return",
          "/billing/cancel",
        ].includes(url.pathname)
      )
        return await portal.handle(req, res, url);
      if (market) {
        if (route === "POST /v1/stripe" || route === "POST /v1/connect") {
          const result = market.webhook(
            await readBody(req),
            req.headers["stripe-signature"],
            url.pathname === "/v1/connect",
          );
          return sendJson(res, result.ok ? 200 : 400, result);
        }
        if (route === "POST /v1/audit") {
          const result = market.audit(await readJson(req));
          return sendJson(res, result.ok ? 200 : 422, result);
        }
        if (route === "POST /v1/measurement") {
          const result = await market.measure(await readJson(req));
          return sendJson(res, result.ok ? 200 : 422, result);
        }
        const match =
          /^\/v1\/(portal|join|onboard|payouts|checkout|collections|refund|auditHistory|campaigns|account|reserve|release|complete|recover|delivery|report|invoice|lines)$/.exec(
            url.pathname,
          );
        if (!match) return sendJson(res, 404, { ok: false, code: "not_found" });
        if (req.method !== "POST")
          return sendJson(res, 405, { ok: false, code: "method_not_allowed" });
        const token = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(
          req.headers.authorization ?? "",
        )?.[1];
        if (!token)
          return sendJson(res, 401, { ok: false, code: "unauthorized" });
        if (match[1] === "portal") {
          if (!portal)
            return sendJson(res, 404, { ok: false, code: "portal_disabled" });
          const issued = await portal.issue(token);
          return sendJson(res, issued.ok ? 200 : 401, issued);
        }
        const result = await market.request(
          token,
          match[1],
          await readJson(req),
        );
        const codes = {
          unauthorized: 401,
          forbidden: 403,
          unknown_campaign: 404,
          unknown_invoice: 404,
          unknown_reservation: 404,
          invalid_request: 400,
          proof_invalid: 422,
          claim_invalid: 422,
        };
        return sendJson(
          res,
          result.ok ? 200 : (codes[result.code] ?? 409),
          result,
        );
      }

      if (route === "POST /matinee/verify") {
        const body = await readJson(req);
        const result = await verifier.issue(body?.claim, body?.proof);
        sendJson(
          res,
          result.ok ? 200 : (statusForCode[result.code] ?? 422),
          result,
        );
        return;
      }

      if (route === "POST /matinee/redeem") {
        const body = await readJson(req);
        const result = await verifier.redeem(body?.receipt);
        sendJson(
          res,
          result.ok ? 200 : (statusForCode[result.code] ?? 422),
          result,
        );
        return;
      }

      if (
        url.pathname === "/matinee/verify" ||
        url.pathname === "/matinee/redeem"
      ) {
        sendJson(res, 405, {
          ok: false,
          code: "method_not_allowed",
          message: "Use POST with a JSON body.",
        });
        return;
      }

      sendJson(res, 404, {
        ok: false,
        code: "not_found",
        message: "Unknown route.",
      });
    } catch (error) {
      if (error instanceof SyntaxError) {
        sendJson(res, 400, {
          ok: false,
          code: "bad_json",
          message: "The request body must be valid JSON.",
        });
        return;
      }
      if (error?.message === "bad_content_type") {
        sendJson(res, 415, {
          ok: false,
          code: "bad_content_type",
          message: "Use application/json.",
        });
        return;
      }
      if (error?.message === "payload_too_large") {
        sendJson(res, 413, {
          ok: false,
          code: "payload_too_large",
          message: "The request body is too large.",
        });
        return;
      }
      if (error?.message === "empty_body") {
        sendJson(res, 400, {
          ok: false,
          code: "empty_body",
          message: "A JSON body is required.",
        });
        return;
      }
      sendJson(res, 500, {
        ok: false,
        code: "server_error",
        message: "The verifier could not complete the request.",
      });
    }
  });
}

if (
  process.argv[1] &&
  fileURLToPath(import.meta.url) === resolve(process.argv[1])
) {
  const port = Number(process.env.PORT ?? 8787);
  const secret = process.env.MATINEE_SERVER_SECRET;
  if (!secret) {
    process.stderr.write(
      "Set MATINEE_SERVER_SECRET before starting the verifier.\n",
    );
    process.exit(1);
  }
  const { server } = await createMatineeServer({
    secret,
    maxAds: Number(process.env.MATINEE_MAX_ADS ?? 3),
  });
  server.listen(port, "127.0.0.1", () => {
    const url = `http://127.0.0.1:${server.address().port}/`;
    process.stdout.write(`Matinee verifier: ${url}\n`);
    process.stdout.write("Press Ctrl+C to stop.\n");
  });
}
