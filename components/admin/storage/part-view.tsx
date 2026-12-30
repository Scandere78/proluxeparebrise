import { Camera, Minus, Plus } from "lucide-react";
import Link from "next/link";
import { ProductImage } from "@/components/centrale/product-image";
import { spotCode } from "@/lib/barcode";
import { formatEuros, productLabel, tyreSize } from "@/lib/format";
import type { Part } from "@/lib/storage";

type Props = {
  part: Part;
  waiting: boolean;
  busy: boolean;
  sending: boolean;
  onMove: () => void;
  onTakeOut: () => void;
  onStep: (step: 1 | -1) => void;
  onPhoto: () => void;
};

/** La pièce trouvée : sa place, puis sa photo, sa référence et son nom. On la reconnaît sans ouvrir la boîte. */
export function PartView({ part, waiting, busy, sending, onMove, onTakeOut, onStep, onPhoto }: Props) {
  const { spot, stock } = part;
  return (
    <div>
      <div className="scan-place" data-found={spot && !waiting ? "" : undefined}>
        <b>{waiting ? "?" : spot ? spotCode(spot) : "?"}</b>
        <span>
          {waiting
            ? spot
              ? `En ${spotCode(spot)} pour l'instant. Scannez ou touchez la nouvelle étagère.`
              : "Scannez ou touchez l'étagère où vous la posez."
            : spot
              ? `Armoire ${spot.cabinet}, étagère ${spot.shelf}`
              : "Pas encore rangée"}
        </span>
      </div>
      <div className="mt-4 flex items-center gap-4">
        <div className="w-32 shrink-0">
          {part.images.length > 0 || tyreSize(part) ? (
            <ProductImage product={part} sizes="128px" />
          ) : (
            <button type="button" disabled={sending} onClick={onPhoto} className="scan-photo">
              <Camera aria-hidden className="size-6" />
              {sending ? "Envoi" : "Ajouter une photo"}
            </button>
          )}
        </div>
        <div className="min-w-0">
          <p className="break-words text-2xl font-bold leading-tight">{part.reference ?? "Sans référence"}</p>
          <p className="mt-1 text-lg font-semibold leading-snug">{productLabel(part)}</p>
          {part.priceCents > 0 && <p className="price mt-2 text-3xl">{formatEuros(part.priceCents)}</p>}
          <Link href={`/admin/produits/${part.id}`} className="inline-block py-2.5 underline">
            {part.priceCents ? "Ouvrir la fiche" : "Mettre un prix"}
          </Link>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-3">
        <div role="group" aria-label="Stock" className="flex items-center gap-1">
          <button type="button" aria-label="En prendre une" disabled={stock === 0} onClick={() => onStep(-1)} className="btn btn-line size-12 p-0">
            <Minus aria-hidden className="size-5" />
          </button>
          <span className="min-w-20 text-center">
            <b className="text-lg tabular-nums">{stock}</b> en stock
          </span>
          <button type="button" aria-label="En ajouter une" disabled={stock === 9999} onClick={() => onStep(1)} className="btn btn-line size-12 p-0">
            <Plus aria-hidden className="size-5" />
          </button>
        </div>
        {!waiting && (
          <button type="button" disabled={busy} onClick={onMove} className="min-h-12 font-bold underline">
            {spot ? "Changer de place" : "Ranger"}
          </button>
        )}
        {spot && (
          <button type="button" aria-label="Retirer de l'étagère" disabled={busy} onClick={onTakeOut} className="min-h-12 font-bold underline">
            Retirer
          </button>
        )}
      </div>
    </div>
  );
}
