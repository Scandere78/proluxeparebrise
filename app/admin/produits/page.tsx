import Link from "next/link";
import { Empty, Filters, PageHead, Pager, SearchBox, StatusTabs } from "@/components/admin/list-parts";
import { StockInput } from "@/components/admin/stock-input";
import { ProductImage } from "@/components/centrale/product-image";
import { paging, readListParams } from "@/lib/admin/list";
import { requireAdmin } from "@/lib/auth";
import { readCode, spotCode } from "@/lib/barcode";
import { db } from "@/lib/db";
import { formatEuros, tyreSize } from "@/lib/format";
import { literal } from "@/lib/like";
import { PART_TO_STORE } from "@/lib/storage";
import type { Prisma } from "@/lib/generated/prisma/client";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const VIEWS = { ligne: "En ligne", masques: "Masqués", bas: "Stock bas", ranger: "À ranger" };
const VIEW_FILTER: Record<string, Prisma.ProductWhereInput> = {
  ligne: { published: true },
  masques: { published: false },
  bas: { published: true, stock: { lte: 2 } },
  ranger: PART_TO_STORE,
};

export default async function ProductsPage({ searchParams }: Props) {
  await requireAdmin();
  const params = readListParams(await searchParams);
  const contains = { contains: literal(params.q), mode: "insensitive" as const };
  const where: Prisma.ProductWhereInput = {
    ...VIEW_FILTER[params.statut],
    OR: params.q ? [{ name: contains }, { brand: contains }, { reference: contains }, { barcode: readCode(params.q) }] : undefined,
  };
  const [products, total] = await Promise.all([
    db.product.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      include: {
        category: { select: { name: true, slug: true } },
        spot: { select: { cabinet: true, shelf: true } },
        images: { select: { id: true }, orderBy: { position: "asc" }, take: 1 },
      },
      ...paging(params.page),
    }),
    db.product.count({ where }),
  ]);

  return (
    <>
      <PageHead title="Produits" action={{ href: "/admin/produits/nouveau", label: "Produit" }}>
        <Link href="/admin/produits/import" className="btn btn-line max-sm:hidden">
          Importer une liste
        </Link>
      </PageHead>
      <Filters>
        <StatusTabs base="/admin/produits" params={params} options={VIEWS} />
        <SearchBox base="/admin/produits" params={params} placeholder="Nom, marque ou référence" />
      </Filters>
      {products.length ? (
        <ul className="divide-y divide-line">
          {products.map((product) => {
            const name = [product.brand, product.name].filter(Boolean).join(" ");
            // Une pièce scannée au rangement attend encore son prix.
            const price = product.priceCents ? formatEuros(product.priceCents) : "Sans prix";
            return (
              <li key={product.id} className="flex items-center gap-4 py-3">
                <div className="w-16 shrink-0">
                  <ProductImage product={product} sizes="64px" />
                </div>
                <Link href={`/admin/produits/${product.id}`} className="min-w-0 flex-1 py-1">
                  <span className="row-title underline-offset-4 hover:underline">{name}</span>
                  <span className="row-detail">
                    {[product.category.name, tyreSize(product), product.reference, product.spot && `étagère ${spotCode(product.spot)}`].filter(Boolean).join(", ")}
                    {!product.published && <strong className="font-semibold text-ink"> Masqué</strong>}
                  </span>
                  <span className="tabular-nums sm:hidden">{price}</span>
                </Link>
                <span className="hidden font-bold tabular-nums sm:block">{price}</span>
                <StockInput key={product.stock} id={product.id} stock={product.stock} name={name} />
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty>
          {params.q || params.statut ? "Aucun produit ici." : "Aucun produit. Ajoutez le premier ou importez votre liste."}
        </Empty>
      )}
      <Pager base="/admin/produits" params={params} total={total} />
    </>
  );
}
