"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const EVERY_MS = 60_000;

/** Le téléphone de l'atelier et l'ordinateur du bureau montrent la même chose, sans recharger. */
export function KeepFresh() {
  const router = useRouter();
  useEffect(() => {
    function update() {
      // Une fiche ouverte garde ce qu'elle montrait : sa saisie serait comparée à d'autres valeurs.
      if (document.visibilityState === "visible" && !document.querySelector("dialog[open]")) router.refresh();
    }
    const timer = setInterval(update, EVERY_MS);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, [router]);
  return null;
}
