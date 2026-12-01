export const MAX_EXPORT_RECORDS = 10_000;

export const exportColumns = {
  applicants: ["Account ID", "Email", "Role", "Company", "Contact", "Created at (UTC)"],
  applications: [
    "Application ID", "Reference", "Applicant ID", "Company", "Email", "Amount (AED)",
    "Tenor (months)", "Products", "Status", "Created at (UTC)", "Updated at (UTC)",
  ],
} as const;

// Quote every field, escape embedded quotes, and neutralize formula prefixes
// even when hidden behind whitespace/control characters (including BOM).
export function csvCell(value: unknown): string {
  const text = value == null ? "" : String(value);
  const safe = /^[\s\u0000-\u001f\u007f-\u009f]*[=+\-@]/u.test(text)
    || /^[\t\r\n]/u.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function makeCsv(columns: readonly string[], rows: unknown[][]): string {
  // A BOM lets common spreadsheet software detect UTF-8 company/contact names.
  return "\uFEFF" + [columns, ...rows].map(row => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
