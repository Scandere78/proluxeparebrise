import Image from "next/image";
import { productVisual } from "@/lib/visuals";

type Props = {
  product: Parameters<typeof productVisual>[0] & { name: string; images: { id: string }[] };
  sizes: string;
  priority?: boolean;
};

export function ProductImage({ product, sizes, priority }: Props) {
  const photo = product.images[0];
  const src = photo ? `/media/${photo.id}` : productVisual(product);
  return (
    <div className="relative aspect-square overflow-hidden rounded-md bg-mist">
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
        <span className="absolute inset-0 grid place-items-center px-4 text-center text-sm font-bold text-dim">
          Photo sur demande
        </span>
      )}
    </div>
  );
}
