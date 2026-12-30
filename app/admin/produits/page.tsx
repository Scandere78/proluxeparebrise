import Image from "next/image";
import Link from "next/link";
import { publishReady } from "@/app/actions/admin-count";
import { Empty, Filters, PageHead, Pager, SearchBox, SortHead, StatusTabs } from "@/components/admin/list-parts";
import { PriceInput } from "@/components/admin/price-input";
import { QuickButton } from "@/components/admin/quick-button";
import { StockInput } from "@/components/admin/stock-input";
import { readGarage } from "@/lib/admin/garage";
import { paging, readListParams } from "@/lib/admin/list";
import { requireAdmin } from "@/lib/auth";
import { readCode, spotCode } from "@/lib/barcode";
import { db } from "@/lib/db";
import { formatEuros, tyreSize } from "@/lib/format";
import { literal } from "@/lib/like";
import { PART_TO_STORE } from "@/lib/storage";
import { READY_TO_SELL, TO_COMPLETE } from "@/lib/unnamed";
import type { Prisma } from "@/lib/generated/prisma/client";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const VIEWS = { ligne: "En ligne", masques: "Masqués", bas: "Stock bas", ranger: "À ranger" };
/** Une pièce scannée passe par là avant la vente. Les pneus, eux, arrivent complets. */
const PART_VIEWS = { completer: "À compléter", prets: "Prêts à vendre" };
const VIEW_FILTER: Record<string, Prisma.ProductWhereInput> = {
  ligne: { published: true },
  masques: { published: false },
  bas: { published: true, stock: { lte: 2 } },
  ranger: PART_TO_STORE,
  completer: TO_COMPLETE,
  prets: READY_TO_SELL,
};
const SORT: Record<string, (way: Prisma.SortOrder) => Prisma.ProductOrderByWithRelationInput[]> = {
  ref: (way) => [{ reference: { sort: way, nulls: "last" } }],
  nom: (way) => [{ name: way }],
  rayon: (way) => [{ category: { name: way } }],
  place: (way) => [{ spot: { cabinet: way } }, { spot: { shelf: way } }],
  stock: (way) => [{ stock: way }],
  prix: (way) => [{ priceCents: way }],
};

export default async function ProductsPage({ searchParams }: Props) {
  await requireAdmin();
  const params = readListParams(await searchParams);
  const site = await readGarage();
  const contains = { contains: literal(params.q), mode: "insensitive" as const };
  const where: Prisma.ProductWhereInput = {
    AND: [
      VIEW_FILTER[params.statut] ?? {},
      site ? { category: { site } } : {},
      params.q ? { OR: [{ name: contains }, { brand: contains }, { reference: contains }, { barcode: readCode(params.q) }] } : {},
    ],
  };
  const sort = SORT[params.tri.replace("-", "")]?.(params.tri.startsWith("-") ? "desc" : "asc") ?? [{ updatedAt: "desc" }];
  const [products, total] = await Promise.all([
    db.product.findMany({
      where,
      orderBy: [...sort, { id: "asc" }],
      include: {
        category: { select: { name: true } },
        spot: { select: { cabinet: true, shelf: true } },
        images: { select: { id: true }, orderBy: { position: "asc" }, take: 1 },
      },
      ...paging(params.page),
    }),
    db.product.count({ where }),
  ]);

  const head = { base: "/admin/produits", params };

  return (
    <>
      <PageHead title="Produits" action={{ href: "/admin/produits/nouveau", label: "Produit" }}>
        <a href="/admin/export/produits" download className="btn btn-line max-md:hidden">
          Exporter
        </a>
        <Link href="/admin/produits/import" className="btn btn-line max-sm:hidden">
          Importer une liste
        </Link>
      </PageHead>
      <Filters>
        <StatusTabs base="/admin/produits" params={params} options={site === "CENTRALE" ? VIEWS : { ...VIEWS, ...PART_VIEWS }} />
        <SearchBox base="/admin/produits" params={params} placeholder="Nom, marque ou référence" />
      </Filters>
      {products.length ? (
        <>
          {params.statut === "prets" && (
            <p className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-line py-3">
              Nom, prix, stock et rayon sont remplis.
              <QuickButton action={publishReady.bind(null, products.map(({ id }) => id))} className="act act-main">
                {products.length > 1 ? `Mettre ces ${products.length} pièces en ligne` : "Mettre cette pièce en ligne"}
              </QuickButton>
            </p>
          )}
          <table className="grid-table">
            <thead>
              <tr>
                <th scope="col" className="w-14">
                  <span className="sr-only">Photo</span>
                </th>
                <SortHead {...head} by="ref" className="max-lg:hidden">Référence</SortHead>
                <SortHead {...head} by="nom">Désignation</SortHead>
                <SortHead {...head} by="rayon" className="max-xl:hidden">Rayon</SortHead>
                <SortHead {...head} by="place" className="max-md:hidden">Étagère</SortHead>
                <SortHead {...head} by="stock" className="is-number">Stock</SortHead>
                <SortHead {...head} by="prix" className="is-number max-sm:hidden">Prix TTC</SortHead>
                <th scope="col" className="max-md:hidden">Boutique</th>
              </tr>
            </thead>
            <tbody>
              {products.map((product) => {
                const name = [product.brand, product.name].filter(Boolean).join(" ");
                const place = product.spot && spotCode(product.spot);
                return (
                  <tr key={product.id}>
                    <td>
                      <span className="thumb">
                        {product.images[0] ? (
                          <Image src={`/media/${product.images[0].id}`} alt="" fill sizes="40px" className="object-cover" />
                        ) : null}
                      </span>
                    </td>
                    <td className="whitespace-nowrap tabular-nums max-lg:hidden">{product.reference ?? product.barcode}</td>
                    <td className="w-full">
                      <Link href={`/admin/produits/${product.id}`} className="row-link">
                        {name}
                      </Link>
                      {tyreSize(product) && <span className="text-dim"> {tyreSize(product)}</span>}
                      <span className="block break-all text-dim lg:hidden">
                        {[product.reference ?? product.barcode, place].filter(Boolean).join(", ")}
                      </span>
                      <span className="block sm:hidden">
                        {product.priceCents ? formatEuros(product.priceCents) : "Sans prix"}
                        {!product.published && ", masqué"}
                      </span>
                    </td>
                    <td className="whitespace-nowrap max-xl:hidden">{product.category.name}</td>
                    <td className="font-bold tabular-nums max-md:hidden">{place}</td>
                    <td className="is-number">
                      <StockInput key={product.stock} id={product.id} stock={product.stock} name={name} />
                    </td>
                    <td className="is-number max-sm:hidden">
                      <PriceInput key={product.priceCents} id={product.id} cents={product.priceCents} name={name} />
                    </td>
                    <td className="whitespace-nowrap max-md:hidden">{product.published ? "En ligne" : <b>Masqué</b>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </>
      ) : (
        <Empty>
          {params.q || params.statut ? "Aucun produit ici." : "Aucun produit. Ajoutez le premier ou importez votre liste."}
        </Empty>
      )}
      <Pager base="/admin/produits" params={params} total={total} />
    </>
  );
}
