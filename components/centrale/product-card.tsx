import Link from "next/link";
import { ProductImage } from "@/components/centrale/product-image";
import { TyreLabel } from "@/components/centrale/tyre-label";
import type { ProductCard as Product } from "@/lib/catalog";
import { formatEuros, SEASON_LABEL, tyreSize } from "@/lib/format";
import { productPath } from "@/lib/sites";

export function ProductCard({ product, priority }: { product: Product; priority?: boolean }) {
  const details = [
    [tyreSize(product), product.loadSpeed].filter(Boolean).join(" "),
    product.season && SEASON_LABEL[product.season],
    product.condition === "OCCASION" && "Occasion",
  ].filter(Boolean);

  return (
    <Link prefetch={false} href={productPath(product.category.site, product.slug)} className="group block active:opacity-80">
      <ProductImage product={product} priority={priority} sizes="(min-width: 1024px) 18rem, (min-width: 640px) 33vw, 50vw" />
      <div className="mt-3">
        <span className="price text-2xl">{formatEuros(product.priceCents)}</span>
        {product.beforeCents && (
          <s className="ml-2 text-sm text-dim">
            <span className="sr-only">Ancien prix </span>
            {formatEuros(product.beforeCents)}
          </s>
        )}
      </div>
      <h3 className="mt-2 font-bold leading-snug decoration-action decoration-2 underline-offset-4 group-hover:underline">
        {[product.brand, product.name].filter(Boolean).join(" ")}
      </h3>
      {details.length > 0 && <p className="text-sm text-dim">{details.join(", ")}</p>}
      <TyreLabel label={{ ...product, eprelId: "" }} className="my-1.5" />
      <p className={`text-sm ${product.stock ? "text-dim" : "font-bold text-action"}`}>
        {product.stock === 0 ? "Sur commande" : product.stock <= 4 ? `Plus que ${product.stock} en stock` : "En stock"}
      </p>
    </Link>
  );
}
