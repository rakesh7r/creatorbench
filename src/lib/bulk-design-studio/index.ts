import Papa from "papaparse";

type Roster = { headers: string[]; rows: string[][] };
type Problem = { error: string };

export function parseRoster(csv: string): Roster | Problem {
  if (csv.length > 2_000_000) return { error: "Split the CSV into files under 2 MB." };
  if (csv.includes("\0")) return { error: "Choose a UTF-8 CSV file." };
  // Papa's preview limit counts skipped blank lines, which can silently drop records.
  const data: string[][] = [];
  let malformed = false;
  Papa.parse<string[]>(csv, {
    delimiter: ",",
    skipEmptyLines: true,
    step(result, parser) {
      malformed = result.errors.length > 0;
      data.push(result.data.map(cell => cell.trim()));
      if (malformed || data.length > 501) parser.abort();
    },
  });
  if (malformed) return { error: "Check the quotation marks in your CSV. Double any quotes inside a field." };
  const [headers, ...rows] = data;
  if (!headers) return { error: "Paste a header and at least one row, or try the sample." };
  const seen = new Set<string>();
  for (const [index, header] of headers.entries()) {
    if (!header) return { error: `Add a header for column ${index + 1}.` };
    if (seen.has(header.toLowerCase())) return { error: `Duplicate header “${header}”. Give each column a unique name.` };
    seen.add(header.toLowerCase());
  }
  if (!rows.length) return { error: "Add a row below the headers." };
  if (rows.length > 500) return { error: "Split the CSV into batches of up to 500 rows." };
  const bad = rows.findIndex(row => row.length !== headers.length);
  if (bad >= 0) return { error: `Row ${bad + 2} needs ${headers.length} fields. Put quotes around values containing commas.` };
  return { headers, rows };
}

export type Fields = { name: string; detail: string; date: string };

export function assignFields({ headers, rows }: Roster, fields: Fields): Fields[] | Problem {
  const name = headers.indexOf(fields.name);
  const detail = headers.indexOf(fields.detail);
  const date = headers.indexOf(fields.date);
  if (name < 0) return { error: "Choose a name column to personalize each design." };
  if (fields.detail && detail < 0) return { error: "Choose another detail column or hide it." };
  if (fields.date && date < 0) return { error: "Choose another date column or hide it." };
  const empty = rows.findIndex(row => !row[name]);
  if (empty >= 0) return { error: `Fill in the missing name in row ${empty + 2}.` };
  return rows.map(row => ({ name: row[name], detail: row[detail] ?? "", date: row[date] ?? "" }));
}

export function designFilenames(names: string[]) {
  const used = new Set<string>();
  return names.map((name, index) => {
    const safe = name.normalize("NFKC").replace(/[^\p{L}\p{M}\p{N}_-]+/gu, "-");
    let base = Array.from(safe).slice(0, 60).join("").replace(/^-+|-+$/g, "") || `design-${index + 1}`;
    if (/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(base)) base = "_" + base;
    let candidate = base;
    for (let n = 2; used.has(candidate.toUpperCase()); n++) candidate = `${base}-${n}`;
    used.add(candidate.toUpperCase());
    return candidate + ".png";
  });
}
