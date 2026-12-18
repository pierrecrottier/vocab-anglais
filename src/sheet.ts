export const SHEET_ID = '1hs1ds2s9Z18ATle4z4s4J_bAHie3kyRINcHqNk87EHw';

export function sheetCsvUrl(tab: string): string {
  return `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(tab)}`;
}

/** Analyse CSV (RFC 4180) : guillemets, virgules et retours à la ligne dans les cellules. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
      } else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      rows.push(row); row = [];
    } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

export async function fetchTab(tab: string): Promise<Record<string, string>[]> {
  const res = await fetch(sheetCsvUrl(tab));
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const [header, ...lines] = parseCsv(await res.text());
  const names = header.map((h) => h.trim());
  return lines
    .filter((l) => l.some((c) => c.trim() !== ''))
    .map((l) => Object.fromEntries(names.map((n, i) => [n, l[i] ?? ''])));
}
