import type { Metadata } from "next";
import Link from "next/link";
import { CabinetForm } from "@/components/admin/storage/cabinet-form";
import { ShelfCount } from "@/components/admin/storage/shelf-count";
import { isAiReady } from "@/lib/ai";
import { readShop } from "@/lib/admin/garage";
import { requireAdmin } from "@/lib/auth";
import { readCabinets } from "@/lib/storage";

export const metadata: Metadata = { title: "Scanner les rangées" };

type Props = { searchParams: Promise<{ etagere?: string | string[] }> };

export default async function CountPage({ searchParams }: Props) {
  await requireAdmin();
  const { etagere } = await searchParams;
  const garage = await readShop();
  const cabinets = await readCabinets(garage);
  return (
    <>
      <div className="page-head">
        <h1 className="title title-lg mr-auto">Scanner les rangées</h1>
        <a href="/admin/export/produits" download className="btn btn-line">
          Télécharger la liste
        </a>
        <Link href="/admin/rangement" className="btn btn-line">
          Terminé
        </Link>
      </div>
      {cabinets.length > 0 && <ShelfCount key={String(etagere)} open={Number(etagere)} cabinets={cabinets} canSearch={isAiReady()} />}
      <details open={cabinets.length === 0} className="mt-8 max-w-xl border-t border-line pt-3">
        <summary className="min-h-11 cursor-pointer py-2 font-bold">Ajouter une armoire</summary>
        <p className="mb-4">Une lettre par armoire, puis son nombre d&apos;étagères.</p>
        <CabinetForm site={garage} />
      </details>
    </>
  );
}
