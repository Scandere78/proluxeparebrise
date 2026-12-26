"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { MiniCar, type CarPart } from "@/components/centrale/mini-car";
import { SHOP_PATH } from "@/lib/sites";

type Size = { width: number; height: number; diameter: number };
type Props = { categories: { name: string; slug: string }[]; sizes: Size[] };

/** Les rayons que la voiture sait montrer. */
const ON_CAR: Record<string, CarPart> = { freinage: "freins", phares: "phares", pneus: "pneus", jantes: "pneus" };

const label = ({ width, height, diameter }: Size) => `${width}/${height} R${diameter}`;

/** On choisit un rayon, la voiture montre la pièce, et la boutique s'ouvre déjà triée. */
export function PartFinder({ categories, sizes }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [category, setCategory] = useState(categories.find(({ slug }) => slug in ON_CAR)?.slug ?? categories[0]?.slug ?? "");
  const [touched, setTouched] = useState(false);
  const tyres = category === "pneus" && sizes.length > 0;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const query = new URLSearchParams({ rayon: category });
    const size = sizes.find((item) => label(item) === form.get("taille"));
    if (size) {
      query.set("largeur", String(size.width));
      query.set("hauteur", String(size.height));
      query.set("diametre", String(size.diameter));
    }
    const words = String(form.get("mot") ?? "").trim();
    if (words) query.set("q", words);
    startTransition(() => router.push(`${SHOP_PATH}?${query}`));
  }

  return (
    <>
      <form onSubmit={submit} className="part-finder">
        <label>
          Rayon
          <select
            value={category}
            onChange={(event) => {
              setCategory(event.target.value);
              setTouched(true);
            }}
          >
            {categories.map(({ name, slug }) => (
              <option key={slug} value={slug}>
                {name}
              </option>
            ))}
          </select>
        </label>
        {tyres ? (
          <label key="taille">
            Taille
            <select name="taille" defaultValue="">
              <option value="">Toutes</option>
              {sizes.map((size) => (
                <option key={label(size)}>{label(size)}</option>
              ))}
            </select>
          </label>
        ) : (
          <label key="mot">
            Marque ou référence
            <input name="mot" maxLength={60} placeholder="Facultatif" autoComplete="off" />
          </label>
        )}
        <button type="submit" disabled={pending}>
          {pending ? "Un instant" : "Trouver"}
        </button>
      </form>
      <MiniCar part={touched ? (ON_CAR[category] ?? null) : undefined} />
    </>
  );
}
