import { build } from "esbuild";
import { mkdir, readFile, writeFile } from "node:fs/promises";

const { version } = JSON.parse(await readFile("package.json", "utf8"));
const outfile = `output/sdk/matinee-publisher-${version}.mjs`;
const { metafile, outputFiles } = await build({
  entryPoints: ["src/publisher.mjs"],
  write: false,
  outfile,
  bundle: true,
  format: "esm",
  platform: "browser",
  target: "es2022",
  metafile: true,
  banner: { js: `/* Matinee publisher SDK ${version} · MIT */` },
});
const allowed = new Set([
  "src/publisher.mjs",
  "src/campaign.mjs",
  "src/element.mjs",
  "src/protocol.mjs",
]);
for (const file of Object.keys(metafile.inputs)) {
  if (!allowed.has(file))
    throw new Error(`Unexpected publisher module: ${file}`);
}
await mkdir("output/sdk", { recursive: true });
await writeFile(outfile, outputFiles[0].contents);
console.log("Publisher SDK written to " + outfile);
