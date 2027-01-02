import { copyFile, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";

// Development reads the same public files directly so edits show up on reload.
export const siteFiles = [
  "index.html",
  "publisher.html",
  "styles.css",
  "app.mjs",
  "LICENSE",
  "studio.html",
  "studio.css",
  "studio.mjs",
  "sponsor.mjs",
  "sponsor.css",
  "hosts.html",
  "hosts.css",
  "hosts.mjs",
  "src/index.mjs",
  "src/protocol.mjs",
  "src/issuer.mjs",
  "src/element.mjs",
  "src/campaign.mjs",
  "src/pilot.mjs",
  "src/collection.mjs",
  "src/publisher.mjs",
  "examples/ad.json",
  "examples/rewrites.mjs",
  "examples/publisher.mjs",
  "examples/still-ad.mjs",
  "examples/campaign.mjs",
  "assets/mark.svg",
  "assets/matinee-og.png",
  "assets/still-matinee.mp4",
  "assets/still-matinee.jpg",
  "assets/still-morning.jpg",
  "assets/still-sequence.jpg",
];

if (process.argv[1] && import.meta.filename === resolve(process.argv[1])) {
  const output = resolve("_site");
  await rm(output, { recursive: true, force: true });
  for (const file of siteFiles) {
    const target = resolve(output, file);
    await mkdir(dirname(target), { recursive: true });
    await copyFile(file, target);
  }

  const html = await readFile(resolve(output, "index.html"), "utf8");
  if (!html.includes("connect-src 'none'"))
    throw new Error("The built page lost its no-network policy.");
  await writeFile(resolve(output, ".nojekyll"), "");
  process.stdout.write(
    "Static site built in _site/. Only local modules and assets were copied.\n",
  );
}
