"use client";

import { unstable_rethrow, useRouter } from "next/navigation";
import { useState, useTransition } from "react";

type Answer = { ok: boolean; message: string; goTo?: string };

/** Un geste du client sur sa page de suivi : attente, réponse, puis page à jour. */
export function useAnswer() {
  const router = useRouter();
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [pending, start] = useTransition();

  function run(call: () => Promise<Answer>) {
    start(async () => {
      try {
        const result = await call();
        if (result.goTo) window.location.assign(result.goTo);
        setAnswer(result);
        router.refresh();
      } catch (error) {
        unstable_rethrow(error);
        setAnswer({ ok: false, message: "La connexion a coupé. Rechargez la page pour voir où ça en est." });
      }
    });
  }
  return { answer, pending, run };
}
