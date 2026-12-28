"use client";

import { useState } from "react";
import { cancelOrder, resumePayment } from "@/app/actions/tracking";
import { useAnswer } from "@/components/tracking/use-answer";

/** Reprendre le paiement resté ouvert, ou annuler tant que rien n'est payé. */
export function OrderActions({ token, waiting }: { token: string; waiting: boolean }) {
  const { answer, pending, run } = useAnswer();
  const [sure, setSure] = useState(false);
  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        {waiting && (
          <button type="button" disabled={pending} onClick={() => run(() => resumePayment(token))} className="btn btn-action btn-big">
            {pending ? "Un instant" : "Reprendre le paiement"}
          </button>
        )}
        {sure ? (
          <>
            <button type="button" disabled={pending} onClick={() => run(() => cancelOrder(token))} className="btn btn-line">
              {pending ? "Un instant" : "Oui, annuler"}
            </button>
            <button type="button" onClick={() => setSure(false)} className="link min-h-11">
              Garder
            </button>
          </>
        ) : (
          <button type="button" onClick={() => setSure(true)} className="link min-h-11">
            Annuler
          </button>
        )}
      </div>
      <p role="status" className={`mt-3 font-bold ${answer && !answer.ok ? "text-action" : ""}`}>
        {answer?.message}
      </p>
    </div>
  );
}
