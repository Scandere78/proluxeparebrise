"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type MouseEvent } from "react";
import { LogoSwitch } from "@/components/site/logo-switch";
import type { Site } from "@/lib/generated/prisma/enums";
import { SITES } from "@/lib/sites";

// Les sites ont chacun leur mise en page : la barre qui part n'est pas celle
// qui arrive. Le signal d'arrivée vit donc hors du composant.
let onArrival: (() => void) | null = null;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function heroReady() {
  const hero = document.querySelector<HTMLImageElement>("[data-hero]");
  if (hero) await Promise.race([hero.decode().catch(() => undefined), wait(700)]);
}

export function BrandTabs({ current }: { current: Site }) {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    onArrival?.();
    onArrival = null;
  }, [pathname]);

  function open(event: MouseEvent<HTMLAnchorElement>, href: string) {
    const plainClick = !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!plainClick || still || !document.startViewTransition) return;
    event.preventDefault();

    const root = document.documentElement;
    const logo = event.currentTarget.getBoundingClientRect();
    root.style.setProperty("--from-x", `${logo.left + logo.width / 2}px`);
    root.style.setProperty("--from-y", `${logo.top + logo.height / 2}px`);
    root.dataset.switch = "";

    document
      .startViewTransition(async () => {
        const arrived = new Promise<void>((resolve) => {
          onArrival = resolve;
        });
        router.push(href);
        await Promise.race([arrived, wait(2500)]);
        await heroReady();
      })
      .finished.catch(() => undefined)
      .finally(() => delete root.dataset.switch);
  }

  return (
    <LogoSwitch current={current} label="Nos trois sites" className="site-logos">
      {(site, slot) => (
        <Link
          key={site}
          href={SITES[site].home}
          aria-label={site === current ? `${SITES[site].name}, accueil` : `Passer à ${SITES[site].name}`}
          aria-current={site === current ? "true" : undefined}
          onClick={site === current ? undefined : (event) => open(event, SITES[site].home)}
          className={slot.className}
        >
          {slot.image}
        </Link>
      )}
    </LogoSwitch>
  );
}
