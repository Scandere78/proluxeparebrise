"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition, type FormEvent } from "react";
import type { Filters } from "@/lib/catalog";
import { SEASON_LABEL } from "@/lib/format";
import { SHOP_PATH } from "@/lib/sites";

type Props = {
  filters: Filters;
  categories: { name: string; slug: string }[];
  sizes: { width: number; height: number; diameter: number }[];
};

export function ShopFilters({ filters, categories, sizes }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const showTyres = sizes.length > 0 && (!filters.rayon || filters.rayon === "pneus");

  function apply(form: HTMLFormElement) {
    const query = new URLSearchParams();
    new FormData(form).forEach((value, key) => {
      if (value) query.set(key, String(value));
    });
    startTransition(() => router.push(`${SHOP_PATH}?${query}`, { scroll: false }));
  }

  const options = (values: number[]) =>
    [...new Set(values)]
      .sort((a, b) => a - b)
      .map((value) => (
        <option key={value} value={value}>
          {value}
        </option>
      ));

  return (
    <form
      key={JSON.stringify(filters)}
      onSubmit={(event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        apply(event.currentTarget);
      }}
      onChange={(event) => {
        if ((event.target as HTMLElement).tagName === "SELECT") apply(event.currentTarget);
      }}
      aria-busy={pending}
      className={`grid grid-cols-2 gap-3 text-ink transition-opacity md:grid-cols-4 xl:flex ${pending ? "opacity-60" : ""}`}
    >
      <div className="relative col-span-2 xl:min-w-48 xl:flex-1">
        <label htmlFor="recherche" className="sr-only">
          Rechercher
        </label>
        <input
          id="recherche"
          type="search"
          name="q"
          defaultValue={filters.q}
          placeholder="Marque, pièce, référence"
          maxLength={60}
          className="field pr-12"
        />
        <button type="submit" className="absolute right-0 top-0 grid size-12 place-items-center" aria-label="Rechercher">
          <Search aria-hidden className="size-5" />
        </button>
      </div>
      <Select name="rayon" label="Rayon" all="Tous les rayons" value={filters.rayon}>
        {categories.map(({ name, slug }) => (
          <option key={slug} value={slug}>
            {name}
          </option>
        ))}
      </Select>
      {showTyres && (
        <>
          <Select name="largeur" label="Largeur" all="Largeur" value={filters.largeur}>
            {options(sizes.map((s) => s.width))}
          </Select>
          <Select name="hauteur" label="Hauteur" all="Hauteur" value={filters.hauteur}>
            {options(sizes.map((s) => s.height))}
          </Select>
          <Select name="diametre" label="Diamètre" all="Diamètre" value={filters.diametre}>
            {options(sizes.map((s) => s.diameter))}
          </Select>
          <Select name="saison" label="Saison" all="Saison" value={filters.saison}>
            {Object.entries(SEASON_LABEL).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </Select>
        </>
      )}
      <Select name="tri" label="Trier" all="Nouveautés" value={filters.tri}>
        <option value="prix">Moins chers</option>
        <option value="prix-desc">Plus chers</option>
      </Select>
    </form>
  );
}

function Select(props: {
  name: string;
  label: string;
  all: string;
  value?: string | number;
  children: React.ReactNode;
}) {
  return (
    <select name={props.name} aria-label={props.label} defaultValue={props.value ?? ""} className="field lg:w-auto">
      <option value="">{props.all}</option>
      {props.children}
    </select>
  );
}
