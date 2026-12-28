"use client";

import { moveCar } from "@/app/actions/admin-workshop";
import { QuickButton } from "@/components/admin/quick-button";
import { spell } from "@/lib/admin/calendar";
import type { Stage } from "@/lib/admin/stages";

type Props = { id: string; stage: Stage; durationMin: number; startedAt: string | null };

/** Faire avancer la voiture depuis sa fiche, et corriger le temps annoncé. */
export function CarSteps({ id, stage, durationMin, startedAt }: Props) {
  const open = stage === "wait" || stage === "work";
  return (
    <section aria-label="Avancement" className="space-y-4 border-b border-line py-5">
      {open && (
        <div className="flex items-center justify-between gap-4">
          <p>
            Temps prévu <strong className="tabular-nums">{spell(durationMin)}</strong>
            {stage === "work" && startedAt && <span className="block text-sm text-dim">Commencée à {startedAt}</span>}
          </p>
          <div className="flex gap-2">
            <QuickButton action={() => moveCar(id, "shorter")}>− 30 min</QuickButton>
            <QuickButton action={() => moveCar(id, "longer")}>+ 30 min</QuickButton>
          </div>
        </div>
      )}
      {stage === "wait" && (
        <QuickButton className="btn btn-action min-h-14 w-full" action={() => moveCar(id, "start")} undo={() => moveCar(id, "unstart")}>
          La voiture est là, commencer
        </QuickButton>
      )}
      {stage === "work" && (
        <QuickButton className="btn btn-action min-h-14 w-full" action={() => moveCar(id, "finish")} undo={() => moveCar(id, "unfinish")}>
          C&apos;est terminé
        </QuickButton>
      )}
      {!open && (
        <QuickButton
          className={`btn min-h-14 w-full ${stage === "return" ? "btn-action" : "btn-line"}`}
          action={() => moveCar(id, "giveBack")}
          undo={() => moveCar(id, "ungiveBack")}
        >
          {stage === "bill" ? "Rendue sans facture" : "Voiture rendue"}
        </QuickButton>
      )}
    </section>
  );
}
