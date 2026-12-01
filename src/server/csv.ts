export function parseCsv(raw: string): string[][] {
  const text = raw.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        cell += char;
      }
      continue;
    }
    if (char === '"') {
      quoted = true;
      continue;
    }
    if (char === ",") {
      row.push(cell.trim());
      cell = "";
      continue;
    }
    if (char === "\n") {
      row.push(cell.trim());
      if (row.some((value) => value.length > 0)) rows.push(row);
      row = [];
      cell = "";
      continue;
    }
    cell += char;
  }
  row.push(cell.trim());
  if (row.some((value) => value.length > 0)) rows.push(row);
  return rows;
}

export function csvTable(raw: string) {
  const rows = parseCsv(raw);
  if (rows.length === 0) return { columns: [] as string[], rows: [] as string[][] };
  const width = Math.max(...rows.map((row) => row.length));
  const columns = rows[0].map((name, index) => name || `列${index + 1}`);
  while (columns.length < width) columns.push(`列${columns.length + 1}`);
  const body = rows.slice(1).map((row) => {
    const next = row.slice();
    while (next.length < columns.length) next.push("");
    return next;
  });
  return { columns, rows: body };
}
