import type { Metadata } from "next";
import Link from "next/link";
import { CabinetForm } from "@/components/admin/storage/cabinet-form";
import { StoragePad } from "@/components/admin/storage/storage-pad";
import { isAiReady } from "@/lib/ai";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import { readShop } from "@/lib/admin/garage";
import { readCabinets, readPart, readQueue } from "@/lib/storage";

export const metadata: Metadata = { title: "Rangement" };

type Props = { searchParams: Promise<{ piece?: string | string[] }> };

export default async function StoragePage({ searchParams }: Props) {
  await requireAdmin();
  const { piece } = await searchParams;
  const garage = await readShop();
  const [cabinets, categories, queue, start] = await Promise.all([
    readCabinets(garage),
    db.category.findMany({ where: { site: garage }, orderBy: [{ position: "asc" }, { name: "asc" }], select: { id: true, name: true, site: true } }),
    readQueue(garage),
    typeof piece === "string" ? readPart(piece.slice(0, 40)) : null,
  ]);

  return (
    <>
      <div className="page-head">
        <h1 className="title title-lg mr-auto">Rangement</h1>
        {cabinets.length > 0 && (
          <>
            <Link href="/admin/rangement/etiquettes" className="btn btn-line max-sm:hidden">
              Armoires et étiquettes
            </Link>
            <Link href="/admin/rangement/scan" className="btn btn-action">
              Scanner les rangées
            </Link>
          </>
        )}
      </div>
      {cabinets.length ? (
        <StoragePad key={start?.id} cabinets={cabinets} categories={categories} start={start} queue={queue} canSearch={isAiReady()} />
      ) : (
        <>
          <p className="mb-6 max-w-prose text-lg">
            Donnez une lettre à chaque armoire et dites combien elle a d&apos;étagères. Vous imprimerez ensuite une étiquette à coller sur chacune.
          </p>
          <CabinetForm site={garage} />
        </>
      )}
    </>
  );
}
