import { ChevronDown, ChevronsUpDown, ChevronUp, Plus, Search } from "lucide-react";
import Link from "next/link";
import { ADMIN_PAGE_SIZE, type ListParams } from "@/lib/admin/list";

const href = (base: string, params: Partial<ListParams>) => {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value && !(key === "page" && value === 1)) query.set(key, String(value));
  const text = query.toString();
  return text ? `${base}?${text}` : base;
};

/** Titre de l'écran et son action principale, toujours à la même place. */
export function PageHead(props: { title: string; action?: { href: string; label: string }; children?: React.ReactNode }) {
  return (
    <div className="page-head">
      <h1 className="title title-lg mr-auto">{props.title}</h1>
      {props.children}
      {props.action && (
        <Link href={props.action.href} scroll={!props.action.href.startsWith("/admin/rendez-vous/")} className="btn btn-action max-sm:size-12 max-sm:p-0">
          <Plus aria-hidden className="size-5" />
          <span className="max-sm:sr-only">{props.action.label}</span>
        </Link>
      )}
    </div>
  );
}

export function Filters({ children }: { children: React.ReactNode }) {
  return <div className="toolbar">{children}</div>;
}

export function StatusTabs(props: {
  base: string;
  params: ListParams;
  options: Record<string, string>;
  counts?: Record<string, number>;
}) {
  const { base, params, options, counts } = props;
  return (
    <nav aria-label="Filtrer" className="segments no-scrollbar">
      {[["", "Tout"], ...Object.entries(options)].map(([value, label]) => (
        <Link
          key={value}
          href={href(base, { q: params.q, statut: value, tri: params.tri })}
          aria-current={params.statut === value ? "true" : undefined}
        >
          {label}
          {counts?.[value] ? <span className="font-medium tabular-nums text-dim">{counts[value]}</span> : null}
        </Link>
      ))}
    </nav>
  );
}

export function SearchBox({ base, params, placeholder }: { base: string; params: ListParams; placeholder: string }) {
  return (
    <form action={base} role="search" className="toolbar-search">
      {params.tri && <input type="hidden" name="tri" value={params.tri} />}
      {params.statut && <input type="hidden" name="statut" value={params.statut} />}
      <input
        type="search"
        name="q"
        defaultValue={params.q}
        placeholder={placeholder}
        aria-label={placeholder}
        className="field pr-12"
      />
      <button type="submit" aria-label="Rechercher" className="absolute inset-y-0 right-0 grid w-11 place-items-center">
        <Search aria-hidden className="size-5" />
      </button>
    </form>
  );
}

/** Un titre de colonne qui trie : une fois dans un sens, une fois dans l'autre. */
export function SortHead(props: { base: string; params: ListParams; by: string; className?: string; children: React.ReactNode }) {
  const { base, params, by, className, children } = props;
  const isUp = params.tri === by;
  const isDown = params.tri === `-${by}`;
  return (
    <th scope="col" aria-sort={isUp ? "ascending" : isDown ? "descending" : undefined} className={className}>
      <Link href={href(base, { q: params.q, statut: params.statut, tri: isUp ? `-${by}` : by })}>
        {children}
        {isUp ? <ChevronUp aria-hidden /> : isDown ? <ChevronDown aria-hidden /> : <ChevronsUpDown aria-hidden className="opacity-40" />}
      </Link>
    </th>
  );
}

export function Pager({ base, params, total }: { base: string; params: ListParams; total: number }) {
  const pages = Math.ceil(total / ADMIN_PAGE_SIZE);
  if (pages <= 1) return null;
  return (
    <nav aria-label="Pages" className="mt-5 flex items-center gap-5">
      {params.page > 1 && (
        <Link href={href(base, { ...params, page: params.page - 1 })} className="btn btn-line">
          Précédent
        </Link>
      )}
      <span className="tabular-nums">
        Page {params.page} sur {pages}
      </span>
      {params.page < pages && (
        <Link href={href(base, { ...params, page: params.page + 1 })} className="btn btn-line">
          Suivant
        </Link>
      )}
    </nav>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-10 text-dim">{children}</p>;
}

export function StatusText({ status, label }: { status: string; label: string }) {
  // Ce qui attend quelqu'un se lit en noir, le reste s'efface.
  const waits = status === "NOUVELLE" || status === "NOUVEAU";
  return <span className={waits ? "font-semibold" : "text-dim"}>{label}</span>;
}

/** Coordonnées données cette fois-ci, différentes de la fiche. */
export function GivenContact({ values }: { values: string[] }) {
  return values.length ? <p className="break-words">Cette fois, a donné : {values.join(", ")}</p> : null;
}
