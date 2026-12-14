import { createPublicKey } from "node:crypto";
import { readFile } from "node:fs/promises";
import { openCampaignStore } from "./campaigns.mjs";
import { configuredSandbox } from "./stripe.mjs";
import { createMarketServer } from "./index.mjs";
import { createProviderVerifier, createAuditVerifier } from "./provider.mjs";

const {
  MATINEE_MARKET_DB: path,
  MATINEE_PROVIDER_ID: providerId,
  MATINEE_PROVIDER_PUBLIC_KEY_FILE: keyFile,
} = process.env;
if (!path || path === ":memory:" || !keyFile || !providerId)
  throw new Error(
    "Configure the market database, provider ID and provider public key file.",
  );
const publicKey = createPublicKey(await readFile(keyFile));
const auditFile = process.env.MATINEE_AUDIT_PUBLIC_KEY_FILE;
const auditKey = auditFile
  ? createPublicKey(await readFile(auditFile))
  : publicKey;
const store = openCampaignStore({
  path,
  payments: await configuredSandbox(process.env),
  independent: process.env.MATINEE_INDEPENDENT === "1",
  verifyAudit: createAuditVerifier({ providerId, publicKey: auditKey }),
  verifyCompletion: createProviderVerifier({ providerId, publicKey }),
});
const server = createMarketServer(store.market, {
  origin: process.env.MATINEE_RETURN_ORIGIN,
});
let draining;
function retire() {
  if (!draining)
    draining = store.market
      .retireCheckouts()
      .then((result) => {
        if (result.results?.some((row) => !row.ok))
          console.error(
            "Checkout retirement pending. Inspect the measurement review queue.",
          );
      })
      .catch(() =>
        console.error("Could not read the Checkout retirement queue."),
      )
      .finally(() => {
        draining = null;
      });
}
const timer = setInterval(retire, 5000);
timer.unref();
retire();
server.listen(Number(process.env.PORT || 8788), "127.0.0.1", () => {
  console.log(
    "Matinee account API listening on 127.0.0.1:" + server.address().port,
  );
});
function close() {
  clearInterval(timer);
  server.close(async () => {
    await draining;
    store.close();
  });
}
process.once("SIGINT", close);
process.once("SIGTERM", close);
