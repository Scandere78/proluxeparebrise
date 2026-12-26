import { parseCsv } from "@/lib/csv";
import { slugify } from "@/lib/format";
import { VAT_RATE } from "@/lib/invoice-math";
import { parseEuros } from "@/lib/validation";

/** Une fiche telle que le fournisseur la publie, ramenée à du texte simple. */
export type SupplierProduct = {
  externalId: string;
  name: string;
  brand: string;
  reference: string;
  description: string;
  category: string;
  imageUrl: string;
  priceCents: number | null;
  /** Prix affiché hors taxe : la TVA reste à ajouter pour vendre. */
  priceIsNet: boolean;
  inStock: boolean;
};

/** Prix de vente proposé, toujours TTC : la marge, puis la TVA quand le fournisseur parle hors taxe. */
export const salePrice = (item: Pick<SupplierProduct, "priceCents" | "priceIsNet">, marginPercent: number) =>
  Math.round(((item.priceCents ?? 0) * (100 + marginPercent) * (item.priceIsNet ? 100 + VAT_RATE : 100)) / 10_000);

const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", euro: "€", eacute: "é", egrave: "è", agrave: "à",
  ecirc: "ê", ccedil: "ç", ocirc: "ô", icirc: "î", ucirc: "û", acirc: "â", ugrave: "ù", rsquo: "'", lsquo: "'",
  ldquo: '"', rdquo: '"', hellip: "...", ndash: "-", mdash: ",", deg: "°", times: "×",
};

const decode = (text: string) =>
  text.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]+);/gi, (whole, code: string) => {
    if (code[0] !== "#") return ENTITIES[code.toLowerCase()] ?? whole;
    const point = code[1].toLowerCase() === "x" ? Number.parseInt(code.slice(2), 16) : Number(code.slice(1));
    return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : "";
  });

/** Garde les paragraphes et les listes, jette tout le balisage. */
export function htmlToText(html: string) {
  return decode(
    html
      .replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, "")
      .replace(/<li\b[^>]*>/gi, "\n- ")
      .replace(/<br\s*\/?>|<\/(p|div|h[1-6]|ul|ol|tr)\s*>/gi, "\n")
      .replace(/<[^>]*>/g, ""),
  )
    .replace(/[ \t\u00a0]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, 3000);
}

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : value === undefined || value === null ? [] : [value]);
const str = (value: unknown, max = 200) =>
  typeof value === "string" || typeof value === "number" ? htmlToText(String(value)).replace(/\s+/g, " ").slice(0, max) : "";

export function imageLink(value: unknown, base: URL): string {
  const first = list(value)[0];
  const link = isObject(first) ? (first.url ?? first.contentUrl ?? first.src) : first;
  if (typeof link !== "string" || !link) return "";
  try {
    const url = new URL(decode(link), base);
    return url.protocol === "https:" ? url.href.slice(0, 1000) : "";
  } catch {
    return "";
  }
}

/** « 1 234,50 € », « 1,234.50 » ou 89.9 → centimes. */
export function readPrice(value: unknown): number | null {
  let text = String(value ?? "").replace(/[^\d.,]/g, "");
  const decimal = Math.max(text.lastIndexOf(","), text.lastIndexOf("."));
  if (decimal >= 0 && text.length - decimal - 1 <= 2) {
    text = `${text.slice(0, decimal).replace(/[.,]/g, "")}.${text.slice(decimal + 1)}`;
  } else if (decimal >= 0) {
    // « 1.234 » est un millier ; « 89.9000 » garde ses décimales.
    const padded = /^(\d+)[.,](\d{2})0{2,}$/.exec(text);
    text = padded ? `${padded[1]}.${padded[2]}` : text.replace(/[.,]/g, "");
  }
  return parseEuros(text) || null;
}

/** Boutiques Shopify : /products.json */
export function fromShopify(data: unknown, base: URL): SupplierProduct[] {
  if (!isObject(data) || !Array.isArray(data.products)) return [];
  return data.products.filter(isObject).flatMap((product) => {
    const variants = list(product.variants).filter(isObject);
    return variants.map((variant) => ({
      externalId: str(variant.id, 80),
      name: [str(product.title), variants.length > 1 ? str(variant.title) : ""].filter(Boolean).join(", ").slice(0, 120),
      brand: str(product.vendor, 60),
      reference: str(variant.sku, 60),
      description: typeof product.body_html === "string" ? htmlToText(product.body_html) : "",
      category: str(product.product_type, 60),
      imageUrl: imageLink(variant.featured_image ?? product.images, base),
      priceCents: readPrice(variant.price),
      priceIsNet: false,
      inStock: variant.available !== false,
    }));
  });
}

/** Boutiques WooCommerce : /wp-json/wc/store/v1/products, prix déjà en centimes. */
export function fromWooCommerce(data: unknown, base: URL): SupplierProduct[] {
  if (!Array.isArray(data)) return [];
  return data.filter(isObject).map((product) => {
    const prices = isObject(product.prices) ? product.prices : {};
    const cents = Number(prices.price) * 10 ** (2 - Number(prices.currency_minor_unit ?? 2));
    const brand = list(product.brands).find(isObject);
    const category = list(product.categories).find(isObject);
    return {
      externalId: str(product.id, 80),
      name: str(product.name, 120),
      brand: str(brand?.name, 60),
      reference: str(product.sku, 60),
      description: htmlToText(String(product.description || product.short_description || "")),
      category: str(category?.name, 60),
      imageUrl: imageLink(product.images, base),
      priceCents: Number.isFinite(cents) && cents > 0 ? Math.round(cents) : null,
      priceIsNet: false,
      inStock: product.is_in_stock !== false,
    };
  });
}

const COLUMNS = {
  name: ["nom", "name", "titre", "title", "designation", "libelle", "produit"],
  reference: ["reference", "ref", "sku", "code", "code-article", "id"],
  brand: ["marque", "brand", "fabricant", "vendor"],
  price: ["prix", "price", "prix-ht", "prix-ttc", "tarif", "pu-ht", "prix-achat"],
  stock: ["stock", "quantite", "quantity", "availability", "disponibilite"],
  description: ["description", "descriptif", "details", "body-html"],
  image: ["image", "photo", "image-link", "image-url", "url-image", "images"],
  category: ["rayon", "categorie", "category", "famille", "product-type", "type"],
};

export function fromCsv(text: string, base: URL): SupplierProduct[] {
  const [header, ...rows] = parseCsv(text);
  const names = (header ?? []).map((cell) => slugify(cell));
  const column = (key: keyof typeof COLUMNS) => names.findIndex((name) => COLUMNS[key].includes(name));
  const at = Object.fromEntries(Object.keys(COLUMNS).map((key) => [key, column(key as keyof typeof COLUMNS)]));
  if (at.name < 0 || at.reference < 0) return [];
  return rows.map((cells) => {
    const get = (key: keyof typeof COLUMNS) => cells[at[key]] ?? "";
    const stock = slugify(get("stock"));
    return {
      externalId: str(get("reference"), 80),
      name: str(get("name"), 120),
      brand: str(get("brand"), 60),
      reference: str(get("reference"), 60),
      description: htmlToText(get("description")),
      category: str(get("category"), 60),
      imageUrl: imageLink(get("image").split(/[,|]/)[0], base),
      priceCents: readPrice(get("price")),
      priceIsNet: /(^|-)ht$/.test(names[at.price] ?? ""),
      inStock: !["0", "out-of-stock", "rupture", "non"].includes(stock),
    };
  });
}

/** Une seule page produit : données schema.org, sinon balises de partage. */
export function fromProductPage(html: string, base: URL): SupplierProduct | null {
  const found: Json[] = [];
  const collect = (node: unknown, depth = 0) => {
    if (depth > 6) return;
    for (const item of list(node)) {
      if (!isObject(item)) continue;
      if (list(item["@type"]).some((type) => type === "Product" || type === "ProductGroup")) found.push(item);
      collect(item["@graph"], depth + 1);
      collect(item.mainEntity, depth + 1);
    }
  };
  for (const [, source] of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      collect(JSON.parse(source));
    } catch {
      // Bloc mal formé chez le fournisseur : on essaie les suivants.
    }
  }
  const meta = new Map<string, string>();
  for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
    const key = /\b(?:property|name)\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1].toLowerCase();
    const content = /\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag);
    if (key && content && !meta.has(key)) meta.set(key, decode(content[1] ?? content[2] ?? ""));
  }

  const product = found[0] ?? {};
  const variant = list(product.hasVariant).find(isObject);
  const offer = list(product.offers ?? variant?.offers).find(isObject) ?? {};
  const name = str(product.name, 120) || str(meta.get("og:title"), 120);
  const price = offer.price ?? offer.lowPrice ?? meta.get("product:price:amount") ?? meta.get("og:price:amount");
  // Sans fiche ni prix, « og:title » ne décrit qu'une page quelconque.
  if (!name || (!found.length && price === undefined && meta.get("og:type") !== "product")) return null;
  const brand = isObject(product.brand) ? product.brand.name : (product.brand ?? meta.get("product:brand"));
  return {
    externalId: base.href.slice(0, 500),
    name,
    brand: str(brand, 60),
    reference: str(product.mpn ?? product.sku ?? variant?.sku ?? product.gtin13, 60),
    description: htmlToText(String(product.description ?? meta.get("og:description") ?? "")),
    category: "",
    imageUrl: imageLink(product.image ?? variant?.image ?? meta.get("og:image"), base),
    priceCents: readPrice(price),
    priceIsNet: false,
    inStock: !/OutOfStock|SoldOut|Discontinued/i.test(String(offer.availability ?? "")),
  };
}
