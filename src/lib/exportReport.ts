/**
 * Safe client-side CSV and JSON report download utilities.
 * Escapes double quotes and neutralizes spreadsheet formula injection prefixes.
 */

function sanitizeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const needsFormulaGuard = /^[=+\-@\t\r]/.test(raw);
  const guarded = needsFormulaGuard ? `'${raw}` : raw;
  const escaped = guarded.replace(/"/g, '""');
  return `"${escaped}"`;
}

function triggerBlobDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadJsonReport(filename: string, payload: unknown): void {
  const safeName = filename.endsWith('.json') ? filename : `${filename}.json`;
  triggerBlobDownload(JSON.stringify(payload, null, 2), safeName, 'application/json;charset=utf-8');
}

export function downloadCsvReport(
  filename: string,
  headers: string[],
  rows: Array<Array<unknown>>
): void {
  const safeName = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  const lines = [
    headers.map(sanitizeCsvCell).join(','),
    ...rows.map((row) => row.map(sanitizeCsvCell).join(',')),
  ];
  triggerBlobDownload(lines.join('\r\n'), safeName, 'text/csv;charset=utf-8');
}
