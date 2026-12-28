import { readFile, mkdir, writeFile, mkdtemp } from "node:fs/promises";
import { join } from "node:path";
import { Pool } from "pg";
import { z } from "zod";
import { importConfig } from "../../apps/bot/src/config/env.js";
import { importCustomers } from "../../apps/bot/src/services/importCustomers.js";
import { readSheet, rejectionCsv } from "./workbook.js";

const file = z.string().regex(/\.xlsx$/i);
const args = z.union([
  z.tuple([z.literal("--dry-run"), file]),
  z.tuple([z.literal("--apply"), file, z.string().regex(/^[0-9a-f]{64}$/)]),
]);
async function main() {
  const options = args.safeParse(process.argv.slice(2));
  if (!options.success) throw Error("usage");
  const [mode, path, approval] = options.data;
  const sheet = readSheet(await readFile(path));
  const pool = new Pool(importConfig());
  try {
    const result = await importCustomers(pool, sheet, approval);
    console.log(
      mode === "--dry-run"
        ? "Preview only. No database writes."
        : "Import committed.",
      result.summary,
    );
    if (mode === "--dry-run") {
      await mkdir("import-reports", { recursive: true, mode: 0o700 });
      const dir = await mkdtemp(join("import-reports", "review-"));
      const report = join(dir, "rejected_rows.csv");
      await writeFile(report, rejectionCsv(result.rejected), { mode: 0o600 });
      console.log("Rejected rows:", report);
      console.log("Review code:", result.token);
    }
  } finally {
    await pool.end();
  }
}
try {
  await main();
} catch (error) {
  const message = error instanceof Error ? error.message : "";
  const known = [
    "Expected one worksheet",
    "Empty sheet",
    "Worksheet too large or unsupported columns",
    "Unexpected, blank or repeated header",
    "Missing phone header",
    "No data rows",
    "Review changed",
    "Invalid import database URL",
  ];
  if (message === "usage")
    console.error("Use --dry-run file.xlsx or --apply file.xlsx REVIEW_CODE");
  else if (known.includes(message))
    console.error(message + ". Check the template and run --dry-run again.");
  else
    console.error(
      "Import failed. Check the workbook, report path and database connection. Verify database state with --dry-run before retrying.",
    );
  process.exitCode = 1;
}
