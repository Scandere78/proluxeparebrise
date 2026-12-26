"use client";

import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, type ReactNode } from "react";

/** Fiche qui s'ouvre par-dessus l'écran en cours. Son adresse est la vraie : on peut la partager ou recharger. */
export function Drawer({ label, children }: { label: string; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const leaving = useRef(false);
  const router = useRouter();

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  const close = useCallback(async () => {
    if (leaving.current) return;
    leaving.current = true;
    const element = dialog.current;
    element?.classList.add("leaving");
    await Promise.allSettled(element?.getAnimations().map(({ finished }) => finished) ?? []);
    router.back();
  }, [router]);

  return (
    <dialog
      ref={dialog}
      aria-label={label}
      // Une boîte ouverte dans la fiche remonte aussi ses événements : seuls ceux de la fiche comptent.
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        close();
      }}
      // Deux fois Échap dans Chrome ferme sans passer par onCancel : l'adresse doit suivre quand même.
      onClose={(event) => event.target === event.currentTarget && close()}
      onClick={(event) => event.target === event.currentTarget && close()}
      className="drawer"
    >
      <div className="relative min-h-full px-5 pb-8 pt-7 sm:px-9">
        {children}
        {/* Après le contenu : à l'ouverture, le clavier arrive sur le premier champ. */}
        <button
          type="button"
          aria-label="Fermer"
          onClick={close}
          className="absolute right-3 top-5 z-10 grid size-11 place-items-center rounded hover:bg-mist sm:right-6"
        >
          <X aria-hidden className="size-[22px]" />
        </button>
      </div>
    </dialog>
  );
}
