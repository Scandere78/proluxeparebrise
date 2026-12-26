"use client";

import { ShoppingCart } from "lucide-react";
import Link from "next/link";
import { useCart } from "@/lib/cart";
import { CART_PATH } from "@/lib/sites";

export function CartLink() {
  const count = useCart().reduce((sum, line) => sum + line.quantity, 0);
  return (
    <Link
      href={CART_PATH}
      className="relative grid size-12 place-items-center rounded"
      aria-label={count ? `Ma sélection, ${count} article${count > 1 ? "s" : ""}` : "Ma sélection, vide"}
    >
      <ShoppingCart aria-hidden className="size-6" />
      {count > 0 && (
        <span className="absolute right-0.5 top-0.5 grid h-5 min-w-5 place-items-center rounded bg-sun px-1 text-xs font-bold text-ink">
          {count}
        </span>
      )}
    </Link>
  );
}
