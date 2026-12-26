"use client";

import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { CartLink } from "@/components/centrale/cart-link";
import { BrandTabs } from "@/components/site/brand-tabs";
import { CallButton } from "@/components/site/call-button";
import { MobileMenu } from "@/components/site/mobile-menu";
import { NavLinks } from "@/components/site/nav-links";
import type { Site } from "@/lib/generated/prisma/enums";
import { SITES } from "@/lib/sites";

function onScroll(refresh: () => void) {
  window.addEventListener("scroll", refresh, { passive: true });
  return () => window.removeEventListener("scroll", refresh);
}
const hasMoved = () => window.scrollY > 24;

/** Sur l'accueil, l'en-tête se pose sur l'image. Ailleurs, il porte la couleur du garage. */
export function SiteHeader({ site, phone }: { site: Site; phone: string }) {
  const { home, nav } = SITES[site];
  const onHome = usePathname() === home;
  const moved = useSyncExternalStore(onScroll, hasMoved, () => false);
  return (
    <header
      data-moved={moved || undefined}
      className={`site-header ${onHome ? "over-photo" : ""} ${moved ? "" : "on-dark"}`}
    >
      <div className="site-bar">
        <div className="mx-auto grid h-full max-w-[1440px] grid-cols-[1fr_auto] items-center gap-4 px-5 sm:px-8 md:grid-cols-[1fr_auto_1fr]">
          <BrandTabs current={site} />
          <NavLinks items={nav} className="site-nav hidden md:flex" />
          <div className="flex items-center justify-end gap-2 lg:gap-4">
            {site === "CENTRALE" && <CartLink />}
            <CallButton phone={phone} className="btn-action hidden md:inline-flex" />
            <MobileMenu site={site} phone={phone} />
          </div>
        </div>
      </div>
    </header>
  );
}
