import { readFile, stat } from "node:fs/promises";

const required = [
  ".agents/skills/matinee-placement/SKILL.md",
  ".agents/skills/matinee-placement/agents/openai.yaml",
  "scripts/placement-check.mjs",
  "scripts/placements.html",
  "README.md",
  "CONTRIBUTING.md",
  "docs/PITCH.md",
  "docs/PILOT.md",
  "docs/ARCHITECTURE.md",
  "scripts/check-poc.mjs",
  "examples/verifier.mjs",
  "server/rehearse.mjs",
  "index.html",
  "publisher.html",
  "studio.html",
  "studio.css",
  "hosts.html",
  "styles.css",
  "hosts.css",
  "app.mjs",
  "hosts.mjs",
  "src/index.mjs",
  "src/protocol.mjs",
  "src/issuer.mjs",
  "src/element.mjs",
  "server/index.mjs",
  "server/verifier.mjs",
  "server/completion-proof.mjs",
  "examples/ad.json",
  "examples/still-ad.mjs",
  "assets/mark.svg",
  "assets/matinee-og.png",
  "assets/still-matinee.mp4",
  "assets/still-matinee.jpg",
  "assets/still-morning.jpg",
  "assets/still-sequence.jpg",
  "assets/demo.png",
  "assets/demo-mobile.png",
  "assets/matinee-demo.mp4",
  "assets/matinee-studio.mp4",
  "assets/matinee-partner.mp4",
  "assets/matinee-writing.mp4",
  "assets/writing-demo.png",
  "assets/partner.png",
  "assets/partner-mobile.png",
  "assets/hosts.png",
];

const campaignFiles = [
  "examples/rewrites.mjs",
  "examples/publisher.mjs",
  "studio.mjs",
  "sponsor.mjs",
  "sponsor.css",
  "src/publisher.mjs",
  "src/campaign.mjs",
  "examples/campaign.mjs",
  "server/campaigns.mjs",
  "server/market.mjs",
  "server/stripe.mjs",
  "server/portal.mjs",
  "server/portal.css",
  "server/adjustments.mjs",
  "server/settlement.mjs",
  "server/checkout-holds.mjs",
  "server/finance.mjs",
  "server/reconcile.mjs",
  "src/collection.mjs",
  "server/serve-market.mjs",
  "server/provider.mjs",
  "src/pilot.mjs",
];
required.push(...campaignFiles);

const failures = [];

for (const file of required) {
  try {
    await stat(file);
  } catch {
    failures.push(`Missing required file: ${file}`);
  }
}

const packageJson = JSON.parse(await readFile("package.json", "utf8"));
if (Object.keys(packageJson.dependencies ?? {}).length > 0)
  failures.push("The package must not have runtime dependencies.");

const sources = [
  ...campaignFiles,
  "app.mjs",
  "hosts.mjs",
  "server/verifier.mjs",
  "server/completion-proof.mjs",
  "server/index.mjs",
  "src/protocol.mjs",
  "src/issuer.mjs",
  "src/element.mjs",
];
const networkPrimitives = [
  ["fetch(", "fetch"],
  ["XMLHttpRequest", "XMLHttpRequest"],
  ["sendBeacon", "sendBeacon"],
  ["WebSocket", "WebSocket"],
  ["EventSource", "EventSource"],
];
for (const file of sources) {
  const body = await readFile(file, "utf8");
  for (const [needle, name] of networkPrimitives) {
    if (body.includes(needle))
      failures.push(`${file} contains a network primitive: ${name}`);
  }
  if (body.includes("document.cookie"))
    failures.push(`${file} reads or writes cookies.`);
  if (body.includes("localStorage") || body.includes("sessionStorage"))
    failures.push(`${file} persists local state.`);
  if (body.includes("eval(") || body.includes("new Function("))
    failures.push(`${file} evaluates dynamic code.`);
}

const html = await readFile("index.html", "utf8");
if (!html.includes("<matinee-card"))
  failures.push("index.html does not mount <matinee-card>.");
if (!html.includes("connect-src 'none'"))
  failures.push("index.html must keep connect-src 'none' in its CSP.");
if (!html.includes("media-src 'self'"))
  failures.push("index.html must allow the local film with media-src 'self'.");
if (!html.includes("Content-Security-Policy"))
  failures.push("index.html must declare a Content Security Policy.");
if (!html.includes('lang="en"'))
  failures.push("index.html must declare its language.");

try {
  const film = await stat("assets/still-matinee.mp4");
  if (film.size < 100_000)
    failures.push("assets/still-matinee.mp4 is too small to be the film.");
} catch {
  failures.push("Missing required film: assets/still-matinee.mp4");
}

const publisher = await readFile("publisher.html", "utf8");
if (
  !publisher.includes("connect-src 'none'") ||
  !publisher.includes("media-src 'self'") ||
  !publisher.includes("Content-Security-Policy")
)
  failures.push("The publisher example must keep the local demo policy.");

const studio = await readFile("studio.html", "utf8");
if (
  !studio.includes("connect-src 'none'") ||
  !studio.includes("media-src 'self'") ||
  !studio.includes("Content-Security-Policy")
)
  failures.push("Campaign studio must keep the local demo policy.");

const hosts = await readFile("hosts.html", "utf8");
if (!hosts.includes("connect-src 'none'"))
  failures.push("hosts.html must keep connect-src 'none' in its CSP.");
if (!hosts.includes("Content-Security-Policy"))
  failures.push("hosts.html must declare a Content Security Policy.");
if (!hosts.includes("Illustrative host chrome"))
  failures.push("hosts.html must disclose the illustrative host chrome.");
if (!hosts.includes("trademarks"))
  failures.push("hosts.html must disclose the host trademarks.");

const css = await readFile("styles.css", "utf8");
if (!css.includes(".mt-app"))
  failures.push("styles.css is missing the app shell.");
if (!css.includes(".mt-ad"))
  failures.push("styles.css is missing the sponsored film card.");

if (failures.length > 0) {
  process.stderr.write(`${failures.join("\n")}\n`);
  process.exit(1);
}

process.stdout.write(
  `Static checks passed: ${required.length} required files, no runtime dependencies, no network primitives, CSP intact.\n`,
);
