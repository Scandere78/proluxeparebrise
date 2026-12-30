import { parseCsv } from "@/lib/csv";
import { slugify } from "@/lib/format";
import { fieldErrors, productSchema, type ProductInput } from "@/lib/validation";

export const IMPORT_COLUMNS = [
  "nom", "marque", "reference", "rayon", "prix", "ancien prix", "stock",
  "largeur", "hauteur", "diametre", "indices", "saison", "etat", "description", "code barres",
] as const;

export const MAX_ROWS = 500;

/** `update` ne porte que les colonnes présentes : une liste de prix n'efface ni stock ni description, ni un code scanné. */
type Row = ProductInput & { category: string; update: Partial<Omit<ProductInput, "published" | "categoryId">> };
export type ImportPreview = { rows: Row[]; errors: string[] };

const OPTIONAL = {
  marque: "brand", description: "description", etat: "condition", "ancien prix": "beforeCents", stock: "stock",
  largeur: "width", hauteur: "height", diametre: "diameter", indices: "loadSpeed", saison: "season",
  "code barres": "barcode",
} as const;

const SEASONS: Record<string, string> = {
  ete: "ETE", hiver: "HIVER", "4-saisons": "QUATRE_SAISONS", "quatre-saisons": "QUATRE_SAISONS",
};

/** Un pneu usé ne se vend jamais comme neuf : tout autre mot est refusé. */
const CONDITIONS: Record<string, string> = { neuf: "NEUF", occasion: "OCCASION" };

/** Une ligne fausse est signalée avec son numéro et ne bloque pas les autres. */
export function readProductCsv(source: string): ImportPreview {
  const [header, ...lines] = parseCsv(source);
  if (!header) return { rows: [], errors: ["Le fichier est vide."] };
  const columns = header.map((name) => slugify(name).replace(/-/g, " "));
  const missing = ["nom", "rayon", "prix"].filter((name) => !columns.includes(name));
  // Un code-barres suffit à reconnaître une pièce déjà scannée.
  if (!columns.includes("reference") && !columns.includes("code barres")) missing.push("reference ou code barres");
  if (missing.length) return { rows: [], errors: [`Colonnes manquantes : ${missing.join(", ")}.`] };
  if (lines.length > MAX_ROWS) return { rows: [], errors: [`${MAX_ROWS} lignes au maximum par fichier.`] };

  const rows: Row[] = [];
  const errors: string[] = [];
  const seen = new Set<string>();
  const barcodes = new Set<string>();
  lines.forEach((cells, index) => {
    const line = index + 2;
    const get = (name: (typeof IMPORT_COLUMNS)[number]) => cells[columns.indexOf(name)] ?? "";
    const season = get("saison");
    const parsed = productSchema.safeParse({
      name: get("nom"),
      brand: get("marque"),
      reference: get("reference"),
      // Une colonne absente n'efface pas les codes déjà scannés.
      barcode: columns.includes("code barres") ? get("code barres") : undefined,
      description: get("description"),
      condition: get("etat") === "" ? "NEUF" : CONDITIONS[slugify(get("etat"))],
      priceCents: get("prix"),
      beforeCents: get("ancien prix"),
      stock: get("stock") || "0",
      published: true,
      categoryId: "import",
      width: get("largeur"),
      height: get("hauteur"),
      diameter: get("diametre").replace(/^r/i, ""),
      loadSpeed: get("indices"),
      // L'étiquette européenne se remplit sur la fiche : une liste de prix ne la porte pas.
      labelFuel: "", labelWet: "", labelNoise: "", labelNoiseDb: "", labelSnow: false, eprelId: "",
      season: season ? (SEASONS[slugify(season)] ?? "inconnue") : "",
    });
    const category = get("rayon");
    if (!parsed.success) {
      const [field, message] = Object.entries(fieldErrors(parsed.error))[0];
      errors.push(`Ligne ${line} (${get("nom") || "sans nom"}) : ${field === "season" ? "saison inconnue" : field === "condition" ? "état inconnu, écrivez neuf ou occasion" : field === "barcode" ? "code-barres illisible, dans Excel mettez cette colonne au format Texte" : message}`);
    } else if (!category || !slugify(category)) errors.push(`Ligne ${line} : rayon manquant`);
    else if (!parsed.data.reference && !parsed.data.barcode) errors.push(`Ligne ${line} : il faut une référence ou un code-barres`);
    else if (parsed.data.reference && seen.has(parsed.data.reference)) errors.push(`Ligne ${line} : référence ${parsed.data.reference} en double`);
    else if (parsed.data.barcode && barcodes.has(parsed.data.barcode)) errors.push(`Ligne ${line} : code-barres ${parsed.data.barcode} en double`);
    else {
      if (parsed.data.reference) seen.add(parsed.data.reference);
      if (parsed.data.barcode) barcodes.add(parsed.data.barcode);
      const given = Object.entries(OPTIONAL)
        .filter(([column]) => columns.includes(column) && (!["stock", "etat", "code barres"].includes(column) || get(column as "stock" | "etat" | "code barres") !== ""))
        .map(([, key]) => [key, parsed.data[key]]);
      const { name, priceCents } = parsed.data;
      rows.push({ ...parsed.data, category, update: { name, priceCents, ...Object.fromEntries(given) } });
    }
  });
  return { rows, errors };
}
