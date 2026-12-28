"use client";

import Link from "next/link";
import { useState } from "react";
import { Quantity } from "@/components/centrale/quantity";
import { bookingFor } from "@/lib/centrale-content";
import { addToCart, MAX_ARTICLES, useCart } from "@/lib/cart";
import { CART_PATH } from "@/lib/sites";

export function AddToCart({ id, stock, pack, canPay }: { id: string; stock: number; pack: number; canPay: boolean }) {
  const [quantity, setQuantity] = useState(Math.min(pack, Math.max(stock, 1)));
  const cart = useCart();
  const inCart = cart.find((line) => line.id === id)?.quantity ?? 0;
  const full = !inCart && cart.length >= MAX_ARTICLES;
  const max = Math.min(stock, 20);

  if (stock === 0) {
    return (
      <div>
        <p className="font-bold text-action">Plus en stock, mais on peut le commander</p>
        <Link
          href={bookingFor("Recherche de pneu")}
          className="btn btn-action mt-4"
        >
          Demander cet article
        </Link>
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-wrap gap-3">
        <Quantity value={quantity} max={max} onChange={setQuantity} label="Quantité" />
        <button
          type="button"
          className="btn btn-action"
          disabled={full || inCart >= max}
          onClick={() => addToCart(id, quantity, max)}
        >
          Ajouter à ma sélection
        </button>
      </div>
      <p role="status" className="mt-3 text-dim">
        {inCart > 0 ? (
          <>
            {inCart} dans votre sélection.{" "}
            <Link href={CART_PATH} className="link text-ink">
              Voir ma sélection
            </Link>
          </>
        ) : full ? (
          <>
            Votre sélection est pleine, {MAX_ARTICLES} articles différents au plus.{" "}
            <Link href={CART_PATH} className="link text-ink">
              La voir
            </Link>
          </>
        ) : (
          `${stock} en stock. ${canPay ? "Payez par carte en ligne, ou à l'atelier." : "Vous réglez à l'atelier."}`
        )}
      </p>
    </div>
  );
}
