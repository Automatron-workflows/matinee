import { readFile } from "node:fs/promises";
import { DatabaseSync } from "node:sqlite";
import { reconcileFinance } from "./finance.mjs";

const path = process.env.MATINEE_MARKET_DB;
if (!path || !process.argv[2])
  throw new Error(
    "Set MATINEE_MARKET_DB and supply a private JSON statement file.",
  );
const statement = JSON.parse(await readFile(process.argv[2], "utf8"));
const db = new DatabaseSync(path, { readOnly: true });
try {
  db.exec("BEGIN");
  const report = reconcileFinance(db, statement);
  db.exec("COMMIT");
  console.log(JSON.stringify(report, null, 2));
  if (!report.ok) process.exitCode = 2;
} finally {
  db.close();
}
