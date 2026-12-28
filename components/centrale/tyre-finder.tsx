"use client";

import { useRouter } from "next/navigation";
import { useTransition, type FormEvent } from "react";
import { SEASON_LABEL } from "@/lib/format";
import { SHOP_PATH } from "@/lib/sites";

type Size = { width: number; height: number; diameter: number };

const label = ({ width, height, diameter }: Size) => `${width}/${height} R${diameter}`;

/** La taille et la saison, et la boutique s'ouvre déjà triée. */
export function TyreFinder({ sizes }: { sizes: Size[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const query = new URLSearchParams({ rayon: "pneus" });
    const size = sizes.find((item) => label(item) === form.get("taille"));
    if (size) {
      query.set("largeur", String(size.width));
      query.set("hauteur", String(size.height));
      query.set("diametre", String(size.diameter));
    }
    const season = String(form.get("saison") ?? "");
    if (season) query.set("saison", season);
    startTransition(() => router.push(`${SHOP_PATH}?${query}`));
  }

  return (
    <form onSubmit={submit} className="part-finder">
      <label>
        Taille
        <select name="taille" defaultValue="">
          <option value="">Toutes</option>
          {sizes.map((size) => (
            <option key={label(size)}>{label(size)}</option>
          ))}
        </select>
      </label>
      <label>
        Saison
        <select name="saison" defaultValue="">
          <option value="">Toutes</option>
          {Object.entries(SEASON_LABEL).map(([key, name]) => (
            <option key={key} value={key}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <button type="submit" disabled={pending}>
        {pending ? "Un instant" : "Voir les pneus"}
      </button>
    </form>
  );
}
