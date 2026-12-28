"use client";

import { useEffect, useState } from "react";

/**
 * Next perd parfois le signal de fin d'une réponse serveur : tout est arrivé, mais l'écran garde l'ancien contenu
 * (vercel/next.js#96243, #97990 ; ici plus d'une fois sur deux sur certaines pages). N'importe quelle mise à jour
 * de React relance l'affichage en attente. On en provoque donc quelques-unes après chaque réponse.
 */
const DELAYS = [30, 150, 600, 1500];

export function ScreenWaker() {
  const [, wake] = useState(0);
  useEffect(() => {
    let timers: ReturnType<typeof setTimeout>[] = [];
    const observer = new PerformanceObserver((list) => {
      if (!list.getEntriesByType("resource").some((entry) => (entry as PerformanceResourceTiming).initiatorType === "fetch")) return;
      timers.forEach(clearTimeout);
      timers = DELAYS.map((delay) => setTimeout(() => wake((count) => count + 1), delay));
    });
    observer.observe({ type: "resource" });
    return () => {
      observer.disconnect();
      timers.forEach(clearTimeout);
    };
  }, []);
  return null;
}
