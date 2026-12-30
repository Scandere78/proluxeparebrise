import { getSession } from "@/lib/auth";
import { spotCode } from "@/lib/barcode";
import { digitsCell, toCsv } from "@/lib/csv";
import { db } from "@/lib/db";
import { SEASON_LABEL } from "@/lib/format";
import { IMPORT_COLUMNS } from "@/lib/product-import";
import { formatPhone } from "@/lib/validation";

const euros = (cents: number | null) => (cents ? (cents / 100).toFixed(2).replace(".", ",") : "");

async function productRows() {
  const products = await db.product.findMany({ include: { category: true, spot: true }, orderBy: { name: "asc" } });
  return [
    [...IMPORT_COLUMNS, "etagere"],
    ...products.map((p) => [
      p.name, p.brand, /^\d+$/.test(p.reference ?? "") ? digitsCell(p.reference!) : (p.reference ?? ""), p.category.name, euros(p.priceCents), euros(p.beforeCents), p.stock,
      p.width ?? "", p.height ?? "", p.diameter ?? "", p.loadSpeed, p.season ? SEASON_LABEL[p.season] : "",
      p.condition === "NEUF" ? "Neuf" : "Occasion", p.description, digitsCell(p.barcode ?? ""), p.spot ? spotCode(p.spot) : "",
    ]),
  ];
}

async function customerRows() {
  const customers = await db.customer.findMany({
    include: { _count: { select: { orders: true, appointments: true } } },
    orderBy: { createdAt: "desc" },
  });
  return [
    ["nom", "telephone", "email", "commandes", "rendez-vous", "note", "premier contact"],
    ...customers.map((c) => [
      c.name, formatPhone(c.phone), c.email, c._count.orders, c._count.appointments, c.note,
      c.createdAt.toISOString().slice(0, 10),
    ]),
  ];
}

export async function GET(_request: Request, { params }: { params: Promise<{ type: string }> }) {
  if (!(await getSession())) return new Response("Reconnectez-vous.", { status: 401 });
  const { type } = await params;
  if (type !== "clients" && type !== "produits") return new Response("Introuvable", { status: 404 });
  const rows = type === "clients" ? await customerRows() : await productRows();
  return new Response(toCsv(rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${type}-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
