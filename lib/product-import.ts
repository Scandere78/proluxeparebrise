import { parseCsv } from "@/lib/csv";
import { slugify } from "@/lib/format";
import { fieldErrors, productSchema, type ProductInput } from "@/lib/validation";

export const IMPORT_COLUMNS = [
  "nom", "marque", "reference", "rayon", "prix", "ancien prix", "stock",
  "largeur", "hauteur", "diametre", "indices", "saison", "etat", "description",
] as const;

export const MAX_ROWS = 500;

/** `update` ne porte que les colonnes présentes : une liste de prix n'efface ni stock ni description. */
type Row = ProductInput & { category: string; update: Partial<Omit<ProductInput, "published" | "categoryId">> };
export type ImportPreview = { rows: Row[]; errors: string[] };

const OPTIONAL = {
  marque: "brand", description: "description", etat: "condition", "ancien prix": "beforeCents", stock: "stock",
  largeur: "width", hauteur: "height", diametre: "diameter", indices: "loadSpeed", saison: "season",
} as const;

const SEASONS: Record<string, string> = {
  ete: "ETE", hiver: "HIVER", "4-saisons": "QUATRE_SAISONS", "quatre-saisons": "QUATRE_SAISONS",
};

/** Une ligne fausse est signalée avec son numéro et ne bloque pas les autres. */
export function readProductCsv(source: string): ImportPreview {
  const [header, ...lines] = parseCsv(source);
  if (!header) return { rows: [], errors: ["Le fichier est vide."] };
  const columns = header.map((name) => slugify(name).replace(/-/g, " "));
  const missing = ["nom", "reference", "rayon", "prix"].filter((name) => !columns.includes(name));
  if (missing.length) return { rows: [], errors: [`Colonnes manquantes : ${missing.join(", ")}.`] };
  if (lines.length > MAX_ROWS) return { rows: [], errors: [`${MAX_ROWS} lignes au maximum par fichier.`] };

  const rows: Row[] = [];
  const errors: string[] = [];
  const seen = new Set<string>();
  lines.forEach((cells, index) => {
    const line = index + 2;
    const get = (name: (typeof IMPORT_COLUMNS)[number]) => cells[columns.indexOf(name)] ?? "";
    const season = get("saison");
    const parsed = productSchema.safeParse({
      name: get("nom"),
      brand: get("marque"),
      reference: get("reference"),
      description: get("description"),
      condition: slugify(get("etat")) === "occasion" ? "OCCASION" : "NEUF",
      priceCents: get("prix"),
      beforeCents: get("ancien prix"),
      stock: get("stock") || "0",
      published: true,
      categoryId: "import",
      width: get("largeur"),
      height: get("hauteur"),
      diameter: get("diametre").replace(/^r/i, ""),
      loadSpeed: get("indices"),
      season: season ? (SEASONS[slugify(season)] ?? "inconnue") : "",
    });
    const category = get("rayon");
    if (!parsed.success) {
      const [field, message] = Object.entries(fieldErrors(parsed.error))[0];
      errors.push(`Ligne ${line} (${get("nom") || "sans nom"}) : ${field === "season" ? "saison inconnue" : message}`);
    } else if (!category || !slugify(category)) errors.push(`Ligne ${line} : rayon manquant`);
    else if (!parsed.data.reference) errors.push(`Ligne ${line} : référence manquante`);
    else if (seen.has(parsed.data.reference)) errors.push(`Ligne ${line} : référence ${parsed.data.reference} en double`);
    else {
      seen.add(parsed.data.reference);
      const given = Object.entries(OPTIONAL)
        .filter(([column]) => columns.includes(column) && (column !== "stock" || get("stock") !== ""))
        .map(([, key]) => [key, parsed.data[key]]);
      const { name, priceCents } = parsed.data;
      rows.push({ ...parsed.data, category, update: { name, priceCents, ...Object.fromEntries(given) } });
    }
  });
  return { rows, errors };
}
