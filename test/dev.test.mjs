import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline";
import test from "node:test";
import { startDemo } from "../scripts/serve.mjs";
import { siteFiles } from "../scripts/build-site.mjs";

test("the film supports precise seeks inside the sponsor report", async (t) => {
  const demo = await startDemo();
  t.after(demo.close);
  const film = demo.url + "assets/still-matinee.mp4";
  const size = Number(
    (await fetch(film, { method: "HEAD" })).headers.get("content-length"),
  );
  const part = (range) => fetch(film, { headers: { range } });
  const start = await part("bytes=0-7");
  assert.equal(start.status, 206);
  assert.equal(start.headers.get("content-range"), "bytes 0-7/" + size);
  assert.equal((await start.arrayBuffer()).byteLength, 8);
  assert.equal((await (await part("bytes=-12")).arrayBuffer()).byteLength, 12);
  assert.equal(
    (await (await part("bytes=" + (size - 16) + "-")).arrayBuffer()).byteLength,
    16,
  );
  assert.equal((await part("bytes=" + size + "-")).status, 416);
});

test("the verifier prints a reachable URL when the OS picks a port", async (t) => {
  const child = spawn(process.execPath, ["server/index.mjs"], {
    env: { ...process.env, PORT: "0", MATINEE_SERVER_SECRET: randomUUID() },
    timeout: 10_000,
  });
  t.after(() => child.kill());
  const lines = createInterface({ input: child.stdout });
  const { value } = await lines[Symbol.asyncIterator]().next();
  assert.match(value, /^Matinee verifier: http:\/\/127\.0\.0\.1:[1-9]\d*\/$/);
  const url = value.slice("Matinee verifier: ".length);
  const health = await fetch(url + "health");
  assert.deepEqual(await health.json(), { ok: true });
});

test("the dev server serves the public demo and keeps the checkout private", async (t) => {
  const demo = await startDemo();
  t.after(demo.close);
  for (const page of [
    "",
    "index.html?partner",
    "index.html?placement=limit",
    ...siteFiles,
  ]) {
    const response = await fetch(demo.url + page, { method: "HEAD" });
    assert.equal(response.status, 200, page);
    assert.match(
      response.headers.get("content-security-policy"),
      /connect-src 'none'/,
    );
  }
  for (const path of [
    "server/verifier.mjs",
    "examples/verifier.mjs",
    "package.json",
    "scripts/serve.mjs",
    ".agents/skills/matinee-placement/SKILL.md",
    "scripts/placements.html",
    "output/placements/index.html",
    ".git/config",
  ]) {
    const response = await fetch(demo.url + path, { method: "HEAD" });
    assert.equal(response.status, 404, path);
  }
});
