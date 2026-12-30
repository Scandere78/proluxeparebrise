"use client";

import { ChevronRight, Menu, X } from "lucide-react";
import Link from "next/link";
import { useRef } from "react";
import { telHref } from "@/lib/format";
import type { Site } from "@/lib/generated/prisma/enums";
import { SITES } from "@/lib/sites";

export function MobileMenu({ site, phone }: { site: Site; phone: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { name, nav, home, booking, bookingLabel } = SITES[site];
  const close = () => dialog.current?.close();

  return (
    <div className="md:hidden">
      <button
        type="button"
        onClick={() => dialog.current?.showModal()}
        className="-mr-3 grid size-12 place-items-center"
        aria-label="Ouvrir le menu"
      >
        <Menu aria-hidden className="size-7" />
      </button>
      <dialog
        ref={dialog}
        aria-label="Menu"
        className="on-dark no-scrollbar m-0 h-dvh max-h-none w-full max-w-none bg-hero text-white"
      >
        <div className="flex h-full flex-col px-5 pb-6 pt-4">
          <div className="flex items-center justify-between">
            <span className="text-lg font-semibold">{name}</span>
            <button
              type="button"
              onClick={close}
              className="-mr-2 grid size-12 place-items-center"
              aria-label="Fermer le menu"
            >
              <X aria-hidden className="size-7" />
            </button>
          </div>
          <nav aria-label="Menu" className="mt-6 flex-1 divide-y divide-white/20 border-y border-white/20 self-stretch max-h-fit">
            {[{ href: home, label: "Accueil" }, ...nav].map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                onClick={close}
                className="title flex items-center justify-between gap-4 py-4 text-3xl"
              >
                {label}
                <ChevronRight aria-hidden className="size-6 shrink-0 opacity-70" />
              </Link>
            ))}
          </nav>
          <div className="mt-auto grid gap-3 pt-6">
            <a href={telHref(phone)} className="btn btn-white">
              Appeler le {phone}
            </a>
            <Link href={booking} onClick={close} className="btn border-2 border-white">
              {bookingLabel}
            </Link>
          </div>
        </div>
      </dialog>
    </div>
  );
}
