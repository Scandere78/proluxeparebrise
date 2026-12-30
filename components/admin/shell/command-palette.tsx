"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { authClient } from "@/lib/auth-client";
import { adminLinks } from "@/lib/admin/nav";
import type { SearchHit } from "@/lib/admin/search";
import type { Site } from "@/lib/generated/prisma/enums";
import { SITES } from "@/lib/sites";

type Item = { group: string; title: string; detail?: string; shortcut?: string; href?: string; run?: () => void };

const NEW_APPOINTMENT = "/admin/rendez-vous/nouveau";
const NEW_INVOICE = "/admin/factures/nouvelle";

const commandsOf = (garage: Site): Item[] => [
  { group: "Créer", title: "Ajouter une voiture", shortcut: "N", href: NEW_APPOINTMENT },
  { group: "Créer", title: "Nouvelle facture", shortcut: "F", href: NEW_INVOICE },
  { group: "Créer", title: "Nouveau client", href: "/admin/clients/nouveau" },
  { group: "Créer", title: "Nouveau produit", href: "/admin/produits/nouveau" },
  ...adminLinks(garage).map(({ href, label }) => ({ group: "Aller à", title: label, href })),
  { group: "Session", title: "Voir le site", href: SITES[garage].home },
  {
    group: "Session",
    title: "Se déconnecter",
    run: async () => {
      await authClient.signOut();
      window.location.assign("/connexion");
    },
  },
];

const plain = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

/** Ctrl K : retrouver une voiture, un client ou une facture, ou lancer une action, sans la souris. */
export function CommandPalette({ garage }: { garage: Site }) {
  const commands = useMemo(() => commandsOf(garage), [garage]);
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const request = useRef<AbortController | null>(null);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [state, setState] = useState<"idle" | "loading" | "error">("idle");
  const [active, setActive] = useState(0);
  const listId = useId();

  const words = plain(query.trim());
  const items: Item[] = [...commands.filter(({ title }) => plain(title).includes(words)).slice(0, words ? 4 : undefined), ...hits];
  // Ce qu'on a trouvé passe devant les commandes, sauf quand rien n'est tapé.
  if (words) items.sort((a, b) => Number(commands.includes(a)) - Number(commands.includes(b)));

  function open() {
    if (dialog.current?.open) return;
    request.current?.abort();
    setQuery("");
    setHits([]);
    setState("idle");
    setActive(0);
    dialog.current?.showModal();
  }

  useEffect(() => {
    function onKey(event: globalThis.KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (dialog.current?.open) dialog.current.close();
        else open();
        return;
      }
      if (event.ctrlKey || event.metaKey || event.altKey || isTyping(event.target) || document.querySelector("dialog[open]")) return;
      if (event.key === "/") {
        event.preventDefault();
        open();
      }
      if (event.key === "n") router.push(NEW_APPOINTMENT, { scroll: false });
      if (event.key === "f") router.push(NEW_INVOICE);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);

  async function search(value: string) {
    setQuery(value);
    setActive(0);
    request.current?.abort();
    if (value.trim().length < 2) {
      setHits([]);
      setState("idle");
      return;
    }
    const mine = new AbortController();
    request.current = mine;
    setState("loading");
    // Court silence : on cherche le mot, pas chaque lettre.
    await new Promise((resolve) => setTimeout(resolve, 110));
    if (mine.signal.aborted) return;
    try {
      const response = await fetch(`/admin/recherche?${new URLSearchParams({ q: value })}`, { signal: mine.signal });
      if (response.redirected) return window.location.assign("/connexion");
      if (!response.ok) throw new Error(String(response.status));
      const found = (await response.json()) as SearchHit[];
      if (mine.signal.aborted) return;
      setHits(found);
      setState("idle");
    } catch {
      if (!mine.signal.aborted) setState("error");
    }
  }

  /** Une fiche de rendez-vous s'ouvre par-dessus : l'écran derrière garde sa place. */
  const go = (href: string) => router.push(href, { scroll: !href.startsWith("/admin/rendez-vous/") });

  function choose(item: Item | undefined) {
    if (!item) return;
    dialog.current?.close();
    if (item.run) item.run();
    else if (item.href) go(item.href);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      // Pendant la recherche, la liste montre encore les résultats du mot précédent.
      if (state !== "loading") choose(items[active]);
      return;
    }
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!step || items.length === 0) return;
    event.preventDefault();
    const next = (active + step + items.length) % items.length;
    setActive(next);
    list.current?.querySelector(`[data-index="${next}"]`)?.scrollIntoView({ block: "nearest" });
  }

  return (
    <>
      <button type="button" onClick={open} aria-label="Rechercher" className="search-button">
        <span className="rail-tile">
          <Search aria-hidden strokeWidth={1.8} className="size-[22px]" />
        </span>
        <span className="nav-label">Rechercher</span>
      </button>
      <dialog
        ref={dialog}
        aria-label="Rechercher"
        onClick={(event) => event.target === event.currentTarget && dialog.current?.close()}
        className="palette"
      >
        <div className="flex items-center gap-3 border-b border-line px-5">
          <Search aria-hidden className="size-5 shrink-0 text-dim" />
          <input
            autoFocus
            role="combobox"
            aria-expanded
            aria-controls={listId}
            aria-activedescendant={items.length ? `${listId}-${active}` : undefined}
            aria-label="Plaque, client, facture, pièce ou action"
            placeholder="Plaque, client, facture, pièce"
            value={query}
            maxLength={60}
            onChange={(event) => search(event.target.value)}
            onKeyDown={onKeyDown}
            className="h-16 w-full bg-transparent text-lg font-semibold placeholder:font-medium placeholder:text-dim focus-visible:outline-none"
          />
        </div>
        <div ref={list} id={listId} role="listbox" aria-label="Résultats" className="no-scrollbar max-h-[min(27rem,60dvh)] overflow-y-auto p-2">
          {items.map((item, index) => (
            <div key={`${item.group}-${item.href ?? item.title}`} role="presentation">
              {item.group !== items[index - 1]?.group && (
                <p role="presentation" className="px-3 pb-1 pt-3 text-sm text-dim">
                  {item.group}
                </p>
              )}
              <div
                id={`${listId}-${index}`}
                data-index={index}
                role="option"
                aria-selected={index === active}
                onPointerMove={() => index !== active && setActive(index)}
                onClick={() => choose(item)}
                className={`flex min-h-12 cursor-pointer items-center gap-4 rounded px-3 ${index === active ? "bg-mist" : ""}`}
              >
                <span className="min-w-0 truncate font-semibold">{item.title}</span>
                <span className="ml-auto truncate text-dim">{item.detail}</span>
                {item.shortcut && <kbd className="key max-md:hidden">{item.shortcut}</kbd>}
              </div>
            </div>
          ))}
          <p role="status" className={items.length ? "sr-only" : "px-3 py-8 text-center text-dim"}>
            {state === "error"
              ? "La recherche n'a pas répondu. Vérifiez la connexion."
              : state === "loading"
                ? "Recherche"
                : items.length
                  ? `${items.length} résultats`
                  : "Rien trouvé."}
          </p>
        </div>
      </dialog>
    </>
  );
}
