/** L'export protège « +33 » en « '+33 » et un code-barres en « ="0404" » : la relecture retire cet habillage. */
const clean = (cell: string) => cell.trim().replace(/^="(\d*)"$/, "$1").replace(/^'(?=[=+\-@])/, "");

/** Lecture d'un CSV d'Excel français : « ; » ou « , » ou tabulation, guillemets, accents en UTF-8. */
export function parseCsv(source: string): string[][] {
  const text = source.replace(/^\uFEFF/, "");
  const firstLine = text.slice(0, text.search(/\r?\n|$/));
  const separator = [";", "\t", ","].reduce((best, s) =>
    firstLine.split(s).length > firstLine.split(best).length ? s : best,
  );
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"' && cell === "") quoted = true;
    else if (char === separator) {
      row.push(clean(cell));
      cell = "";
    } else if (char === "\n") {
      rows.push([...row, clean(cell)]);
      row = [];
      cell = "";
    } else if (char !== "\r") cell += char;
  }
  rows.push([...row, clean(cell)]);
  return rows.filter((cells) => cells.some(Boolean));
}

/** Excel arrondit un code-barres et perd son zéro de tête, sauf écrit comme ceci. */
export const digitsCell = (digits: string) => ({ digits });

/** Une cellule qui commence par = + - @ serait exécutée par Excel : on la neutralise. */
export function toCsv(rows: (string | number | { digits: string })[][]) {
  const escape = (value: string | number | { digits: string }) => {
    if (typeof value === "object") return /^\d+$/.test(value.digits) ? `"=""${value.digits}"""` : '""';
    const safe = typeof value === "string" && /^[=+\-@\t\r]/.test(value) ? `'${value}` : String(value);
    return `"${safe.replace(/"/g, '""')}"`;
  };
  return `\uFEFF${rows.map((row) => row.map(escape).join(";")).join("\r\n")}`;
}
