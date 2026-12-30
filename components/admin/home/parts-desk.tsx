import { Camera } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { ScanSearch } from "@/components/admin/home/scan-search";
import { DeskHead, MoneyWidget, Widget, WorkList } from "@/components/admin/home/widget";
import { StockInput } from "@/components/admin/stock-input";
import { PARTS, readPartsStock, readPartsWork } from "@/lib/admin/parts-work";
import { spotCode } from "@/lib/barcode";
import { db } from "@/lib/db";
import { formatEuros } from "@/lib/format";
import { readCabinets } from "@/lib/storage";

const SITE = "PIECES";
const PARTS_SHOWN = 3;
const SHELVES_SHOWN = 10;
const count = new Intl.NumberFormat("fr-FR");

/** La Centrale des Pièces vit dans ses armoires : on les voit, on scanne, et on sait ce qui manque pour vendre. */
export async function PartsDesk() {
  const [cabinets, work, stock, parts] = await Promise.all([
    readCabinets(SITE),
    readPartsWork(),
    readPartsStock(),
    db.product.findMany({
      where: PARTS,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      take: PARTS_SHOWN,
      select: {
        id: true, name: true, brand: true, reference: true, barcode: true, stock: true,
        spot: { select: { cabinet: true, shelf: true } },
        images: { select: { id: true }, orderBy: { position: "asc" }, take: 1 },
      },
    }),
  ]);
  const shelves = cabinets.flatMap(({ name, shelves }) => shelves.map((shelf) => ({ ...shelf, code: spotCode({ cabinet: name, shelf: shelf.shelf }) })));
  const isMore = shelves.length > SHELVES_SHOWN;

  return (
    <div className="desk-home">
      <DeskHead site={SITE}>
        <Link href="/admin/factures/nouvelle" className="btn btn-line">
          Nouvelle facture
        </Link>
        <Link href="/admin/rangement/scan" className="btn btn-action">
          <Camera aria-hidden className="size-5" />
          Scanner une étagère
        </Link>
      </DeskHead>

      <div className="widget widget-scan col-span-12">
        <ScanSearch placeholder="Scannez le code-barres d'une pièce, ou tapez son nom ou sa référence" />
      </div>

      <Widget name="shelves" className="col-span-8" title="Armoires" href="/admin/rangement" more={isMore ? `Voir les ${shelves.length} étagères` : "Rangement"}>
        {shelves.length ? (
          <ul className="shelf-grid">
            {shelves.slice(0, SHELVES_SHOWN).map(({ id, number, code, parts, photo }) => (
              <li key={id}>
                <Link href={`/admin/rangement/scan?etagere=${number}`}>
                  <span className="shelf-shot">
                    {photo ? (
                      // Photo privée, déjà réduite : le service d'images de Next n'y a pas accès.
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={`/admin/etageres/${photo}`} alt="" loading="lazy" />
                    ) : (
                      <Camera aria-hidden className="size-6" />
                    )}
                  </span>
                  <b>{code}</b>
                  <span>{parts ? `${parts} ${parts > 1 ? "références" : "référence"}` : "Vide"}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="widget-empty">
            Aucune armoire.{" "}
            <Link href="/admin/rangement/scan" className="link">
              Ajoutez la première
            </Link>
            , puis prenez ses étagères en photo.
          </p>
        )}
      </Widget>

      <Widget name="work" className="col-span-4" title="À faire">
        <WorkList work={work} />
      </Widget>

      <Widget name="latest" className="col-span-8" title="Dernières pièces entrées" href="/admin/stock" more="Tout le stock">
        <ul className="widget-list">
          {parts.map((part) => {
            const name = [part.brand, part.name].filter(Boolean).join(" ");
            return (
              <li key={part.id} className="part-line">
                <span className="thumb">{part.images[0] && <Image src={`/media/${part.images[0].id}`} alt="" fill sizes="40px" className="object-cover" />}</span>
                <Link href={`/admin/produits/${part.id}`}>
                  <b>{name}</b>
                  {part.reference ?? part.barcode}
                </Link>
                <strong>{part.spot ? spotCode(part.spot) : "À ranger"}</strong>
                <StockInput key={part.stock} id={part.id} stock={part.stock} name={name} />
              </li>
            );
          })}
          {parts.length === 0 && <li className="widget-empty">Aucune pièce. Scannez une première étagère.</li>}
        </ul>
        {stock.pieces > 0 && (
          <p className="mt-auto pt-2 text-dim">
            {count.format(stock.references)} {stock.references > 1 ? "références" : "référence"}, {count.format(stock.pieces)} {stock.pieces > 1 ? "pièces" : "pièce"}, {formatEuros(stock.cents)} au prix de vente
          </p>
        )}
      </Widget>
      <MoneyWidget site={SITE} className="col-span-4" />
    </div>
  );
}
