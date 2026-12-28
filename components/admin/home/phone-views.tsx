"use client";

import { useState, type ReactNode } from "react";

/** Sur téléphone, un écran à la fois ; sur ordinateur, tout est visible et les onglets disparaissent. */
export function PhoneViews({ plan, children }: { plan: ReactNode; children: ReactNode }) {
  const [view, setView] = useState<"plan" | "cars">("cars");
  return (
    <>
      <div role="group" aria-label="Affichage" className="views lg:hidden">
        <button type="button" aria-pressed={view === "cars"} onClick={() => setView("cars")}>
          Voitures
        </button>
        <button type="button" aria-pressed={view === "plan"} onClick={() => setView("plan")}>
          Planning
        </button>
      </div>
      <div className={view === "plan" ? "" : "max-lg:hidden"}>{plan}</div>
      <div className={view === "cars" ? "home-work" : "home-work max-lg:hidden"}>{children}</div>
    </>
  );
}
