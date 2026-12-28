"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { readCart, submitOrder } from "@/app/actions/public";
import { Quantity } from "@/components/centrale/quantity";
import { BotTrap, CheckField, Field, FormError, TextField } from "@/components/site/form-parts";
import { useFormAction } from "@/components/site/use-form-action";
import { clearCart, markPaying, setQuantity, useCart, usePaying } from "@/lib/cart";
import { fittingCents } from "@/lib/fitting";
import { formatEuros, tyreSize } from "@/lib/format";
import { SHOP_PATH, TERMS_PATH } from "@/lib/sites";

type Product = Awaited<ReturnType<typeof readCart>>[number];

/** `canPay` : les clés Stripe sont en place. Sinon, tout se règle à l'atelier. */
export function CartView({ canPay, rates }: { canPay: boolean; rates: string }) {
  const [payment, setPayment] = useState<"ligne" | "atelier">(canPay ? "ligne" : "atelier");
  const [fitting, setFitting] = useState(false);
  const lines = useCart();
  const [products, setProducts] = useState<Product[] | null>(null);
  const [failed, setFailed] = useState(false);
  const { result, pending, formProps, errors, message } = useFormAction(submitOrder);
  const ids = lines.map((line) => line.id).join(",");
  const sent = result.status === "sent";
  const payNow = payment === "ligne";
  const paying = usePaying();

  useEffect(() => {
    if (result.status !== "sent") return;
    if (result.goTo?.startsWith("/")) clearCart();
    else if (result.resume) markPaying(result.resume);
    if (result.goTo) window.location.assign(result.goTo);
  }, [result]);

  // Revenue par la flèche du navigateur, la page est figée sur « Ouverture du paiement » : on la recharge.
  useEffect(() => {
    const thaw = (event: PageTransitionEvent) => event.persisted && window.location.reload();
    window.addEventListener("pageshow", thaw);
    return () => window.removeEventListener("pageshow", thaw);
  }, []);

  // Relu à chaque changement d'articles, et après un refus : le stock a pu bouger.
  useEffect(() => {
    if (!ids) return;
    let stale = false;
    readCart(ids.split(","))
      .then((rows) => {
        if (stale) return;
        setProducts(rows);
        setFailed(false);
      })
      .catch(() => {
        if (!stale) setFailed(true);
      });
    return () => {
      stale = true;
    };
  }, [ids, result]);

  if (sent) {
    return (
      <div role="status" className="mx-auto max-w-xl py-12 text-center">
        <h1 className="title title-lg">{payNow ? "Ouverture du paiement" : "C'est mis de côté"}</h1>
      </div>
    );
  }

  if (lines.length === 0) {
    return (
      <div className="mx-auto max-w-xl py-12 text-center">
        <h1 className="title title-lg">Votre sélection est vide</h1>
        <Link href={SHOP_PATH} className="btn btn-action mt-8">
          Voir la boutique
        </Link>
      </div>
    );
  }

  const rows = lines.map((line) => ({ ...line, product: products?.find((p) => p.id === line.id) }));
  const available = rows.filter((row) => row.product && row.product.stock > 0);
  const total = available.reduce((sum, row) => sum + row.product!.priceCents * row.quantity, 0);
  const mounting = available.map((row) => (fittingCents(rates, row.product!.diameter) ?? 0) * row.quantity);
  const mountingTotal = mounting.reduce((sum, cents) => sum + cents, 0);

  return (
    <>
      <h1 className="title title-lg">Ma sélection</h1>
      {paying && (
        <p className="mt-5 rounded bg-mist p-4">
          Un paiement est resté ouvert, vos articles sont gardés une demi-heure.{" "}
          <Link href={paying} className="link">
            Le reprendre ou l&apos;annuler
          </Link>
        </p>
      )}
      {failed && <FormError message="La sélection n'a pas pu être chargée. Rechargez la page." />}
      <div className="mt-8 grid gap-14 lg:grid-cols-[1.2fr_1fr] lg:gap-20">
        <div>
          <ul aria-busy={!products} className="divide-y divide-line border-y border-line">
            {rows.map(({ id, quantity, product }) => (
              <li key={id} className="flex min-h-32 gap-4 py-5">
                <div className="relative size-20 shrink-0 overflow-hidden rounded bg-mist sm:size-24">
                  {product?.images[0] && (
                    <Image src={`/media/${product.images[0].id}`} alt="" fill sizes="96px" className="object-cover" />
                  )}
                </div>
                {product ? (
                  <div className="flex flex-1 flex-wrap items-start justify-between gap-3">
                    <div>
                      <Link href={`${SHOP_PATH}/${product.slug}`} className="font-bold hover:underline">
                        {[product.brand, product.name].filter(Boolean).join(" ")}
                      </Link>
                      <p className="text-dim">{[tyreSize(product), `${formatEuros(product.priceCents)} pièce`].filter(Boolean).join(", ")}</p>
                      {quantity > product.stock && (
                        <p className="text-sm font-bold text-action">
                          {product.stock === 0 ? "Plus en stock, retirez cet article" : `Seulement ${product.stock} en stock`}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-4">
                      <Quantity
                        value={quantity}
                        max={Math.min(product.stock, 20)}
                        onChange={(value) => setQuantity(id, value)}
                        label={`Quantité, ${product.name}`}
                      />
                      <button type="button" onClick={() => setQuantity(id, 0)} className="min-h-12 text-sm underline">
                        Retirer
                      </button>
                    </div>
                  </div>
                ) : products ? (
                  <div className="flex flex-1 items-start justify-between gap-3">
                    <p className="text-dim">Cet article n&apos;est plus en vente.</p>
                    <button type="button" onClick={() => setQuantity(id, 0)} className="min-h-12 text-sm underline">
                      Retirer
                    </button>
                  </div>
                ) : (
                  <span className="sr-only">Chargement</span>
                )}
              </li>
            ))}
          </ul>
          <p className="mt-6 flex items-center justify-between text-lg">
            {payNow ? "À payer maintenant" : "À régler à l'atelier"}
            <span className="price text-4xl">{products ? formatEuros(total) : "…"}</span>
          </p>
          {fitting && mountingTotal > 0 && (
            <p className="mt-2 flex items-center justify-between text-dim">
              Montage, à régler à l&apos;atelier
              <b className="tabular-nums text-ink">{formatEuros(mountingTotal)}</b>
            </p>
          )}
        </div>

        <form {...formProps} className="relative grid content-start gap-5">
          <h2 className="title title-md">Vos coordonnées</h2>
          <BotTrap />
          <input type="hidden" name="items" value={JSON.stringify(lines)} />
          <TextField label="Nom" name="name" autoComplete="name" error={errors.name} />
          <TextField label="Téléphone" name="phone" type="tel" autoComplete="tel" error={errors.phone} />
          <TextField
            label={payNow ? "E-mail" : "E-mail (facultatif)"}
            name="email"
            type="email"
            autoComplete="email"
            hint="Pour la confirmation et le suivi"
            error={errors.email}
          />
          <label className="flex min-h-11 cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              name="withFitting"
              checked={fitting}
              onChange={(event) => setFitting(event.target.checked)}
              className="size-5 accent-[rgb(var(--action))]"
            />
            Je veux aussi le montage
          </label>
          {canPay ? (
            <fieldset>
              <legend className="mb-1.5 font-bold">Paiement</legend>
              <div className="divide-y divide-line border-y border-line">
                {(
                  [
                    ["ligne", "Par carte, maintenant"],
                    ["atelier", "À l'atelier, au retrait"],
                  ] as const
                ).map(([value, label]) => (
                  <label key={value} className="flex min-h-14 cursor-pointer items-center gap-3 has-[:checked]:font-bold">
                    <input
                      type="radio"
                      name="payment"
                      value={value}
                      checked={payment === value}
                      onChange={() => setPayment(value)}
                      className="size-5 accent-[rgb(var(--action))]"
                    />
                    {label}
                  </label>
                ))}
              </div>
            </fieldset>
          ) : (
            <input type="hidden" name="payment" value="atelier" />
          )}
          <Field label="Message (facultatif)" error={errors.message}>
            {(props) => <textarea {...props} name="message" rows={3} maxLength={1000} className="field" />}
          </Field>
          <FormError message={errors.items ?? message} />
          {payNow && (
            <CheckField name="terms" error={errors.terms}>
              J&apos;accepte les{" "}
              <Link href={TERMS_PATH} target="_blank" className="underline">
                conditions de vente
              </Link>
            </CheckField>
          )}
          <button type="submit" disabled={pending || !products} className="btn btn-action min-h-14 text-lg">
            {pending ? "Un instant" : payNow ? "Commander avec obligation de paiement" : "Réserver, sans payer maintenant"}
          </button>
          <p className="text-sm text-dim">
            {payNow ? "Paiement sur la page sécurisée de Stripe, le garage ne voit jamais votre carte. " : ""}Vos coordonnées servent uniquement à cette commande.{" "}
            <Link href="/confidentialite" className="underline">
              En savoir plus
            </Link>
          </p>
        </form>
      </div>
    </>
  );
}
