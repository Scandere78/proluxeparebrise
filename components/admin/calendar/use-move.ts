"use client";

import { startTransition, type RefObject } from "react";
import { moveAppointment } from "@/app/actions/admin-shop";
import { useAnnounce } from "@/components/admin/notice";
import { clockOf } from "@/lib/admin/calendar";

export type Place = {
  status: "NOUVEAU" | "CONFIRME" | "TERMINE";
  /** Heure de Paris, « 2026-12-26T10:00 ». Vide tant que la demande attend une réponse. */
  at: string | null;
  durationMin: number;
};

const longDay = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

/** Une voiture terminée ne se déplace pas : l'écran l'écarte avant d'arriver ici. */
const movable = ({ status, at, durationMin }: Place) => ({ status: status === "NOUVEAU" ? ("NOUVEAU" as const) : ("CONFIRME" as const), at, durationMin });

/** Échap a rendu la voiture à sa place, mais le bouton est encore enfoncé : son relâchement n'ouvre pas la fiche. */
export function swallowNextClick(flag: RefObject<boolean>) {
  // Après la remise à zéro que `stop` vient de programmer.
  setTimeout(() => (flag.current = true));
  window.addEventListener("pointerup", () => setTimeout(() => (flag.current = false)), { once: true });
}

/** `waiting` : l'écran la montre pas encore commencée ; si l'atelier vient de la commencer, elle ne bouge pas.
    Déplace une voiture : à l'écran tout de suite, puis sur le serveur, avec un retour possible. */
export function useMove(patch: (change: { id: string } & Place) => void, { waiting }: { waiting?: true } = {}) {
  const announce = useAnnounce();
  return function save(id: string, from: Place, to: Place) {
    startTransition(async () => {
      patch({ id, ...to });
      try {
        const result = await moveAppointment({ id, seen: movable(from), next: movable(to), waiting });
        const message = result.ok && to.at ? `${longDay.format(new Date(`${to.at.slice(0, 10)}T12:00:00Z`))}, ${clockOf(to.at)}` : result.message;
        announce({
          ok: result.ok,
          message: message.charAt(0).toUpperCase() + message.slice(1),
          undo: result.ok ? () => save(id, to, from) : undefined,
        });
      } catch {
        announce({ ok: false, message: "La réponse n'est pas arrivée. Vérifiez la connexion." });
      }
    });
  };
}
