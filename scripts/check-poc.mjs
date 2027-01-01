import { spawnSync } from "node:child_process";
import {
  accessSync,
  constants,
  statSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { delimiter, join } from "node:path";
import { createRequire } from "node:module";

const directory = "output/poc";
const reportPath = join(directory, "verification.json");
mkdirSync(directory, { recursive: true });
const report = {
  started: new Date().toISOString(),
  node: process.version,
  platform: process.platform,
  version: JSON.parse(readFileSync("package.json")).version,
  scope: "Local Chrome and synthetic events. No customer data or payments.",
  checks: [],
  status: "running",
};
function save() {
  writeFileSync(reportPath, JSON.stringify(report, null, 2) + "\n");
}
function fail(message) {
  report.status = "failed";
  report.error = message;
  report.finished = new Date().toISOString();
  save();
  console.error(message);
  process.exit(1);
}
save();
const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 22 || (major === 22 && minor < 12))
  fail("Use Node 22.12 or newer. Run nvm install and nvm use in this folder.");
const require = createRequire(import.meta.url);
for (const dependency of ["esbuild", "stripe", "playwright-core"]) {
  try {
    require.resolve(dependency);
  } catch {
    fail(`Missing ${dependency}. Run npm ci --ignore-scripts first.`);
  }
}
const chrome =
  process.env.CHROME_PATH ||
  {
    darwin: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    win32: join(
      process.env.ProgramFiles || "C:\\Program Files",
      "Google/Chrome/Application/chrome.exe",
    ),
  }[process.platform] ||
  "google-chrome";
// Check that the executable exists without opening a normal browser window.
const candidates =
  chrome === "google-chrome"
    ? (process.env.PATH || "").split(delimiter).map((dir) => join(dir, chrome))
    : [chrome];
const executable = candidates.find((file) => {
  try {
    accessSync(file, constants.X_OK);
    return statSync(file).isFile();
  } catch {
    return false;
  }
});
if (!executable)
  fail(
    "Google Chrome is missing. Install Chrome or set CHROME_PATH to its executable.",
  );
process.env.CHROME_PATH = executable;
if (!process.env.npm_execpath)
  fail("Run this check through npm run check:poc.");
for (const name of [
  "check",
  "demo:verifier",
  "demo:campaign",
  "test:browser",
]) {
  const start = Date.now();
  const result = spawnSync(
    process.execPath,
    [process.env.npm_execpath, "run", name],
    { stdio: "inherit" },
  );
  report.checks.push({
    name,
    elapsedMs: Date.now() - start,
    passed: result.status === 0,
  });
  if (result.status !== 0)
    fail(`Check failed. See the first error above and rerun npm run ${name}.`);
  save();
}
report.browser = JSON.parse(readFileSync("output/browser/summary.json")).checks;
report.finished = new Date().toISOString();
report.status = "passed";
save();
console.log("Local PoC checks passed. Report written to " + reportPath);
