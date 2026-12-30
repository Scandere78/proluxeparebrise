import Image from "next/image";
import { Package } from "lucide-react";
import { tyreSize } from "@/lib/format";
import { productVisual } from "@/lib/visuals";

import type { Season } from "@/lib/generated/prisma/enums";

const GROUND = { ETE: "bg-sun text-ink", HIVER: "bg-deep text-white", QUATRE_SAISONS: "bg-action text-white" };

type Props = {
  product: Parameters<typeof productVisual>[0] & { name: string; images: { id: string }[]; season: Season | null } & Parameters<typeof tyreSize>[0];
  sizes: string;
  priority?: boolean;
};

export function ProductImage({ product, sizes, priority }: Props) {
  const photo = product.images[0];
  const size = tyreSize(product);
  // Un pneu se choisit à sa taille : sans photo de l'atelier, c'est elle qu'on montre.
  if (!photo && size) {
    const [profile, rim] = size.split(" ");
    return (
      <div
        aria-hidden
        className={`relative aspect-square overflow-hidden rounded-md [container-type:inline-size] ${product.season ? GROUND[product.season] : "bg-mist"}`}
      >
        <p className="title px-[8cqw] pt-[9cqw] text-[23cqw] !leading-[0.92]">
          {profile}
          <br />
          {rim}
        </p>
        <Image
          src="/pieces/gomme.webp"
          alt=""
          width={820}
          height={215}
          sizes={sizes}
          priority={priority}
          className="absolute inset-x-0 bottom-0 h-[36%] w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.04]"
        />
      </div>
    );
  }
  const src = photo ? `/media/${photo.id}` : productVisual(product);
  return (
    <div className="relative aspect-square overflow-hidden rounded-md bg-mist [container-type:inline-size]">
      {src ? (
        <Image
          src={src}
          alt={photo ? product.name : ""}
          fill
          sizes={sizes}
          priority={priority}
          className={`transition-transform duration-300 ease-out group-hover:scale-[1.03] ${photo ? "object-cover" : "object-contain p-[12%]"}`}
        />
      ) : (
        <span className="absolute inset-0 grid place-items-center text-center text-sm font-bold text-dim">
          {/* Dans une vignette, la phrase ne tient pas. */}
          <Package aria-hidden className="size-6 [@container(min-width:8rem)]:hidden" />
          <span className="hidden px-4 [@container(min-width:8rem)]:block">Photo sur demande</span>
        </span>
      )}
    </div>
  );
}
