/**
 * Escape a single CSV cell value:
 *  - Wrap in quotes if it contains a comma, quote, newline, or leading/trailing whitespace
 *  - Escape embedded quotes by doubling them ("" per RFC 4180)
 */
function escapeCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const s = String(value);
  if (
    s.includes(",") ||
    s.includes('"') ||
    s.includes("\n") ||
    s.includes("\r") ||
    s !== s.trim()
  ) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export type CsvColumn<T> = {
  header: string;
  value: (row: T) => unknown;
};

/**
 * Convert rows to a CSV string (RFC 4180 compliant).
 * Adds a UTF-8 BOM so Excel opens NGN amounts correctly.
 */
export function toCsv<T>(rows: T[], columns: CsvColumn<T>[]): string {
  const headerLine = columns.map((c) => escapeCell(c.header)).join(",");
  const bodyLines = rows.map((row) =>
    columns.map((c) => escapeCell(c.value(row))).join(",")
  );
  return "\uFEFF" + [headerLine, ...bodyLines].join("\r\n");
}

/**
 * Trigger a browser download of a CSV string.
 * Only callable from client components.
 */
export function downloadCsv(filename: string, csv: string) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Format for filenames: my-report-2026-10-12.csv */
export function datedFilename(base: string, ext = "csv") {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${base}-${yyyy}-${mm}-${dd}.${ext}`;
}
