import * as XLSX from "xlsx";
import {
  importSchema,
  type ImportSheet,
  type Rejection,
} from "../../packages/shared/src/schemas.js";

export const HEADERS = Object.keys(importSchema.shape);
function date(value: unknown, date1904: boolean) {
  if (typeof value === "number" && Number.isInteger(value)) {
    const d = XLSX.SSF.parse_date_code(value, { date1904 });
    if (d)
      return [
        d.y,
        String(d.m).padStart(2, "0"),
        String(d.d).padStart(2, "0"),
      ].join("-");
  }
  if (typeof value === "string")
    return value.replace(/^(\d{2})[-/](\d{2})[-/](\d{4})$/, "$3-$2-$1");
  return value;
}

export function readSheet(buffer: Buffer): ImportSheet {
  const workbook = XLSX.read(buffer, { type: "buffer", cellFormula: true });
  if (workbook.SheetNames.length !== 1) throw Error("Expected one worksheet");
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  if (!sheet["!ref"]) throw Error("Empty sheet");
  const range = XLSX.utils.decode_range(sheet["!ref"]);
  if (range.e.c >= HEADERS.length || range.e.r > 100000)
    throw Error("Worksheet too large or unsupported columns");
  const columns = new Map<string, number>();
  for (let c = 0; c <= range.e.c; c++) {
    const header = sheet[XLSX.utils.encode_cell({ r: 0, c })] as
      | XLSX.CellObject
      | undefined;
    const key = String(header?.v ?? "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "_");
    if (header?.f || !HEADERS.includes(key) || columns.has(key))
      throw Error("Unexpected, blank or repeated header");
    columns.set(key, c);
  }
  if (!columns.has("phone")) throw Error("Missing phone header");
  const result: ImportSheet = { accepted: [], rejected: [] };
  for (let r = 1; r <= range.e.r; r++) {
    const raw: Record<string, unknown> = {};
    const problems: string[] = [];
    const cells = HEADERS.map((key) => {
      const c = columns.get(key);
      const cell =
        c === undefined
          ? undefined
          : (sheet[XLSX.utils.encode_cell({ r, c })] as
              | XLSX.CellObject
              | undefined);
      if (cell?.f || cell?.t === "e")
        problems.push(key + ": replace formula or Excel error with a value");
      const value = typeof cell?.v === "string" ? cell.v.trim() : cell?.v;
      if (value !== undefined && value !== null && value !== "") {
        raw[key] =
          key === "purchase_date"
            ? date(value, !!workbook.Workbook?.WBProps?.date1904)
            : value;
      }
      return cell?.f ? "=" + cell.f : String(cell?.v ?? "");
    });
    if (!problems.length && !cells.some((s) => s.length)) continue;
    const parsed = importSchema.safeParse(raw);
    const source = { row: r + 1, cells };
    if (!parsed.success || problems.length) {
      for (const issue of parsed.error?.issues ?? []) {
        const field = issue.path.join(".");
        problems.push(
          field +
            ": " +
            (issue.code === "custom"
              ? issue.message
              : field === "purchase_date"
                ? "Invalid date (DD-MM-YYYY)"
                : "Invalid value"),
        );
      }
      result.rejected.push({ ...source, reason: problems.join(" | ") });
    } else result.accepted.push({ ...source, data: parsed.data });
  }
  if (!result.accepted.length && !result.rejected.length)
    throw Error("No data rows");
  return result;
}

export function rejectionCsv(rejected: Rejection[]) {
  const quote = (value: string) =>
    '"' +
    (/^\s*[=+@-]/.test(value) ? "'" : "") +
    value.replaceAll('"', '""') +
    '"';
  const rows = [
    ["excel_row", "reason", ...HEADERS],
    ...rejected.map((r) => [String(r.row), r.reason, ...r.cells]),
  ];
  return (
    "\uFEFF" + rows.map((row) => row.map(quote).join(",")).join("\r\n") + "\r\n"
  );
}
