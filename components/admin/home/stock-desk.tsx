import { Plus } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { ScanSearch } from "@/components/admin/home/scan-search";
import { PriceInput } from "@/components/admin/price-input";
import { StockInput } from "@/components/admin/stock-input";
import { PARTS, readPartsStock, readPartsWork } from "@/lib/admin/parts-work";
import { spotCode } from "@/lib/barcode";
import { db } from "@/lib/db";
import { formatEuros } from "@/lib/format";

const SHOWN = 12;
const count = new Intl.NumberFormat("fr-FR");

/** Le stock de La Centrale des Pièces, pièce par pièce. */
export async function StockDesk() {
  const [work, stock, latest] = await Promise.all([
    readPartsWork(),
    readPartsStock(),
    db.product.findMany({
      where: PARTS,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      take: SHOWN,
      select: {
        id: true, name: true, brand: true, reference: true, barcode: true, stock: true, priceCents: true,
        spot: { select: { cabinet: true, shelf: true } },
        images: { select: { id: true }, orderBy: { position: "asc" }, take: 1 },
      },
    }),
  ]);

  return (
    <>
      <header className="page-head">
        <h1 className="title title-lg mr-auto">Stock des pièces</h1>
        <Link href="/admin/produits/import" className="btn btn-line max-md:hidden">
          Importer une liste
        </Link>
        <Link href="/admin/produits/nouveau" className="btn btn-line max-md:hidden">
          <Plus aria-hidden className="size-5" />
          Pièce
        </Link>
        <Link href="/admin/rangement/scan" className="btn btn-action max-sm:w-full">
          Scanner les rangées
        </Link>
      </header>
      <div className="desk">
        <section aria-label="Pièces" className="desk-list">
          <ScanSearch placeholder="Scannez un code-barres, ou tapez un nom ou une référence" />
          <p className="desk-sum">
            <b>{count.format(stock.references)}</b> {stock.references > 1 ? "références" : "référence"}, <b>{count.format(stock.pieces)}</b>{" "}
            {stock.pieces > 1 ? "pièces" : "pièce"}, <b>{formatEuros(stock.cents)}</b> au prix de vente
          </p>
          {latest.length ? (
            <table className="grid-table">
              <thead>
                <tr>
                  <th scope="col" className="w-14">
                    <span className="sr-only">Photo</span>
                  </th>
                  <th scope="col" className="max-lg:hidden">Référence</th>
                  <th scope="col">Dernières entrées</th>
                  <th scope="col">Étagère</th>
                  <th scope="col" className="is-number">Stock</th>
                  <th scope="col" className="is-number max-sm:hidden">Prix TTC</th>
                </tr>
              </thead>
              <tbody>
                {latest.map((part) => {
                  const name = [part.brand, part.name].filter(Boolean).join(" ");
                  return (
                    <tr key={part.id}>
                      <td>
                        <span className="thumb">
                          {part.images[0] ? <Image src={`/media/${part.images[0].id}`} alt="" fill sizes="40px" className="object-cover" /> : null}
                        </span>
                      </td>
                      <td className="whitespace-nowrap tabular-nums max-lg:hidden">{part.reference ?? part.barcode}</td>
                      <td className="w-full">
                        <Link href={`/admin/produits/${part.id}`} className="row-link">
                          {name}
                        </Link>
                        <span className="block break-all text-dim lg:hidden">{part.reference ?? part.barcode}</span>
                      </td>
                      <td className="font-bold tabular-nums">{part.spot && spotCode(part.spot)}</td>
                      <td className="is-number">
                        <StockInput key={part.stock} id={part.id} stock={part.stock} name={name} />
                      </td>
                      <td className="is-number max-sm:hidden">
                        <PriceInput key={part.priceCents} id={part.id} cents={part.priceCents} name={name} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <p className="px-[--pad] py-8">Aucune pièce. Scannez une première rangée, ou importez votre liste Excel.</p>
          )}
        </section>
        <nav aria-label="À faire" className="desk-work">
          <h2 className="title title-md">À faire</h2>
          <ul>
            {work.map(({ label, value, href }) => (
              <li key={label}>
                <Link href={href} data-empty={value === 0 ? "" : undefined}>
                  {label}
                  <b>{count.format(value)}</b>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </>
  );
}
