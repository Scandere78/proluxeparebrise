import type { Metadata } from "next";
import Link from "next/link";
import { deleteCabinet } from "@/app/actions/admin-storage";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { Empty } from "@/components/admin/list-parts";
import { CabinetForm } from "@/components/admin/storage/cabinet-form";
import { PrintButton } from "@/components/admin/storage/print-button";
import { readShop } from "@/lib/admin/garage";
import { requireAdmin } from "@/lib/auth";
import { ean13Modules, spotBarcode, spotCode } from "@/lib/barcode";
import { readCabinets } from "@/lib/storage";

export const metadata: Metadata = { title: "Étiquettes des armoires" };

/** Neuf blancs à gauche et à droite : sans cette marge, la douchette ne voit pas où le code commence. */
function Bars({ code }: { code: string }) {
  const bars = [...ean13Modules(code).matchAll(/1+/g)].map(({ index, 0: run }) => `M${index + 11} 0h${run.length}v40h-${run.length}z`);
  return (
    <svg viewBox="0 0 117 40" preserveAspectRatio="none" shapeRendering="crispEdges" role="img" aria-label={`Code-barres ${code}`}>
      <path d={bars.join("")} />
    </svg>
  );
}

export default async function LabelsPage() {
  await requireAdmin();
  const garage = await readShop();
  const cabinets = await readCabinets(garage);

  return (
    <>
      <div className="print:hidden">
        <Link href="/admin/rangement" className="link inline-block py-2">
          Retour au rangement
        </Link>
        <div className="mb-8 mt-2 flex flex-wrap items-center gap-x-6 gap-y-3">
          <h1 className="title title-lg mr-auto">Armoires et étiquettes</h1>
          {cabinets.length > 0 && <PrintButton />}
        </div>
        <CabinetForm site={garage} />
        <p className="mb-10 mt-3 max-w-prose text-dim">Pour agrandir une armoire, redonnez son nom avec le nouveau nombre d&apos;étagères.</p>
      </div>
      {cabinets.length === 0 && <Empty>Aucune armoire pour l&apos;instant.</Empty>}
      {cabinets.map(({ name, shelves }) => {
        const parts = shelves.reduce((total, shelf) => total + shelf.parts, 0);
        return (
          <section key={name} aria-label={`Armoire ${name}`} className="mb-10 print:mb-0">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-x-6 print:hidden">
              <h2 className="title title-md">Armoire {name}</h2>
              <ConfirmButton
                label="Retirer cette armoire"
                title={`Retirer l'armoire ${name} ?`}
                text={`${parts ? `Les pièces rangées dedans (${parts}) restent dans vos produits, mais n'auront plus de place. ` : ""}Ses étiquettes déjà collées ne marcheront plus.`}
                action={deleteCabinet.bind(null, garage, name)}
              />
            </div>
            <ul className="labels">
              {shelves.map(({ id, number, shelf }) => (
                <li key={id}>
                  <b>{spotCode({ cabinet: name, shelf })}</b>
                  <Bars code={spotBarcode(number)} />
                  <span>{spotBarcode(number)}</span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </>
  );
}
