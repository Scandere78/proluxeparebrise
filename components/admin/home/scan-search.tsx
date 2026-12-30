"use client";

import { ScanBarcode } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useTransition, type FormEvent } from "react";
import { scan } from "@/app/actions/admin-storage";
import { attempt } from "@/components/admin/attempt";
import { useAnnounce } from "@/components/admin/notice";
import { useScannerKeys } from "@/components/admin/storage/use-scanner-keys";

/** Un code scanné n'importe où sur l'accueil ouvre l'article : son nom, sa photo, son étagère. */
export function ScanSearch({ placeholder }: { placeholder: string }) {
  const field = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const announce = useAnnounce();
  useScannerKeys(field);

  function find(event: FormEvent) {
    event.preventDefault();
    const code = field.current?.value.trim();
    if (!code || pending) return;
    startTransition(async () => {
      const found = await attempt(() => scan(code, false));
      if ("ok" in found) return announce(found);
      field.current!.value = "";
      if (found.kind === "part") router.push(`/admin/rangement?piece=${found.part.id}`);
      else if (found.kind === "spot") router.push(`/admin/rangement/scan?etagere=${found.spot.number}`);
      else if (found.kind === "parts") router.push(`/admin/produits?q=${encodeURIComponent(code)}`);
      else announce({ ok: false, message: found.kind === "nothing" ? found.message : `${code} n'est dans aucun de vos articles. Scannez-le sur son étagère pour l'ajouter.` });
    });
  }

  return (
    <form onSubmit={find} role="search" aria-busy={pending} className="desk-scan">
      <ScanBarcode aria-hidden className="size-5 shrink-0" />
      <input ref={field} name="q" type="search" required maxLength={60} autoComplete="off" aria-label="Scanner ou chercher un article" placeholder={placeholder} />
      <button type="submit" className="btn btn-line">
        {pending ? "Recherche" : "Chercher"}
      </button>
    </form>
  );
}
