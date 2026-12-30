"use client";

import { useState } from "react";
import { cancelMine, changeSlot, readSlots } from "@/app/actions/tracking";
import { SlotPicker } from "@/components/site/slot-picker";
import { useAnswer } from "@/components/tracking/use-answer";
import type { OpenDay } from "@/lib/slots";

/** Déplacer ou annuler, sans appeler. */
export function AppointmentActions({ token, isPart, hasDate, canPick }: { token: string; isPart: boolean; hasDate: boolean; canPick: boolean }) {
  const { answer, pending, run } = useAnswer();
  const [open, setOpen] = useState<"slot" | "cancel" | null>(null);
  const [days, setDays] = useState<OpenDay[] | null>(null);

  async function showSlots() {
    setOpen("slot");
    setDays(null);
    setDays(await readSlots(token).catch(() => []));
  }

  return (
    <div>
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        {canPick && (
          <button type="button" onClick={showSlots} aria-expanded={open === "slot"} className="link min-h-11">
            {hasDate ? "Changer d'horaire" : "Choisir un horaire"}
          </button>
        )}
        <button type="button" onClick={() => setOpen("cancel")} aria-expanded={open === "cancel"} className="link min-h-11">
          {isPart ? "Annuler cette demande" : "Annuler ce rendez-vous"}
        </button>
      </div>
      {open === "slot" && (
        <form
          className="mt-4 max-w-xl"
          aria-busy={!days}
          onSubmit={(event) => {
            event.preventDefault();
            const slot = String(new FormData(event.currentTarget).get("slot") ?? "");
            if (slot) run(() => changeSlot(token, slot).then((result) => (setOpen(null), result)));
          }}
        >
          {!days ? (
            <p className="text-dim">On regarde l&apos;agenda de l&apos;atelier</p>
          ) : days.length === 0 ? (
            <p>Pas d&apos;autre horaire en ligne pour l&apos;instant. Appelez l&apos;atelier.</p>
          ) : (
            <>
              <SlotPicker days={days} />
              <button type="submit" disabled={pending} className="btn btn-action mt-5">
                {pending ? "Un instant" : "Garder cet horaire"}
              </button>
            </>
          )}
        </form>
      )}
      {open === "cancel" && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <p className="mr-3">{isPart ? "On arrête de chercher la pièce." : "Votre place sera rendue à un autre client."}</p>
          <button type="button" disabled={pending} onClick={() => run(() => cancelMine(token))} className="btn btn-action">
            {pending ? "Un instant" : "Oui, annuler"}
          </button>
          <button type="button" onClick={() => setOpen(null)} className="btn btn-line">
            Garder
          </button>
        </div>
      )}
      <p role="status" className={`mt-3 font-bold ${answer && !answer.ok ? "text-action" : ""}`}>
        {answer?.message}
      </p>
    </div>
  );
}
