"use client";

import Image from "next/image";
import { useState, type ComponentProps } from "react";
import { ProductImage } from "@/components/centrale/product-image";
import { productVisual } from "@/lib/visuals";

export function ProductGallery({ product }: Pick<ComponentProps<typeof ProductImage>, "product">) {
  const [index, setIndex] = useState(0);
  const shown = product.images[index];
  return (
    <div>
      <ProductImage
        product={{ ...product, images: shown ? [shown] : [] }}
        priority
        sizes="(min-width: 1024px) 40rem, 100vw"
      />
      {!shown && productVisual(product) && <p className="mt-2 text-sm text-dim">Visuel d&apos;illustration, le modèle exact peut différer.</p>}
      {product.images.length > 1 && (
        <div className="mt-3 flex flex-wrap gap-3">
          {product.images.map(({ id }, i) => (
            <button
              key={id}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={`Photo ${i + 1}`}
              aria-pressed={i === index}
              className={`relative size-16 overflow-hidden rounded border-2 ${
                i === index ? "border-action" : "border-transparent"
              }`}
            >
              <Image src={`/media/${id}`} alt="" fill sizes="64px" className="object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
