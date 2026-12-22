type Cell = string | number | null | undefined;

/**
 * Builds RFC 4180 CSV. Also blocks "CSV injection": a cell that starts with = + - @ could run
 * as a formula in Excel, so we prefix it with a single quote.
 */
export function toCsv(header: string[], rows: Cell[][]): string {
  const escape = (cell: Cell) => {
    let text = cell == null ? "" : String(cell);
    if (typeof cell === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  return [header, ...rows].map((row) => row.map(escape).join(",")).join("\r\n") + "\r\n";
}
