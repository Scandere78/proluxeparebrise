"use client";

import { useOptimistic, useTransition } from "react";
import { setCategoryShop } from "@/app/actions/admin";
import { attempt } from "@/components/admin/attempt";
import { useAnnounce } from "@/components/admin/notice";
import { SITE_LABEL } from "@/lib/admin/labels";
import type { Site } from "@/lib/generated/prisma/enums";
import type { Shop } from "@/lib/sites";

type Category = { id: string; name: string; site: Site; _count: { products: number } };
const SHOPS: Shop[] = ["CENTRALE", "PIECES"];

/** Dit dans quelle boutique se vend chaque rayon. Ses articles le suivent. */
export function Shelves({ categories }: { categories: Category[] }) {
  return (
    <table className="grid-table">
      <thead>
        <tr>
          <th scope="col">Rayon</th>
          <th scope="col" className="is-number">Articles</th>
          <th scope="col">Se vend sur</th>
        </tr>
      </thead>
      <tbody>
        {categories.toSorted((a, b) => a.name.localeCompare(b.name, "fr")).map((category) => (
          <Shelf key={category.id} {...category} />
        ))}
      </tbody>
    </table>
  );
}

function Shelf({ id, name, site, _count }: Category) {
  const [shown, show] = useOptimistic(site);
  const [pending, startTransition] = useTransition();
  const announce = useAnnounce();
  return (
    <tr>
      <td className="font-bold">{name}</td>
      <td className="is-number">{_count.products}</td>
      <td>
        <select
          aria-label={`Boutique du rayon ${name}`}
          value={shown}
          disabled={pending}
          onChange={(event) => {
            const next = event.target.value as Shop;
            startTransition(async () => {
              show(next);
              announce(await attempt(() => setCategoryShop(id, next)));
            });
          }}
          className="field cell-field w-28"
        >
          {SHOPS.map((shop) => (
            <option key={shop} value={shop}>
              {SITE_LABEL[shop]}
            </option>
          ))}
        </select>
      </td>
    </tr>
  );
}
