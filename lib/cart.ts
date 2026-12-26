"use client";

import { useSyncExternalStore } from "react";

export type CartLine = { id: string; quantity: number };

/** Même borne que `orderSchema` : au-delà, la réservation serait refusée en entier. */
export const MAX_ARTICLES = 30;
const KEY = "centrale-panier";
const EMPTY: CartLine[] = [];
const listeners = new Set<() => void>();
let raw: string | null = null;
let lines: CartLine[] = EMPTY;

function parse(value: string | null): CartLine[] {
  try {
    const data: unknown = JSON.parse(value ?? "[]");
    if (!Array.isArray(data)) return EMPTY;
    return data
      .filter((l): l is CartLine => typeof l?.id === "string" && Number.isInteger(l?.quantity) && l.quantity > 0)
      .slice(0, MAX_ARTICLES);
  } catch {
    return EMPTY;
  }
}

function read(): CartLine[] {
  let value: string | null = null;
  try {
    value = localStorage.getItem(KEY);
  } catch {
    return lines; // Stockage bloqué : le panier vit le temps de la visite.
  }
  if (value !== raw) {
    raw = value;
    lines = parse(value);
  }
  return lines;
}

function write(next: CartLine[]) {
  lines = next;
  raw = JSON.stringify(next);
  try {
    localStorage.setItem(KEY, raw);
  } catch {
    // Voir read().
  }
  listeners.forEach((notify) => notify());
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  window.addEventListener("storage", notify);
  return () => {
    listeners.delete(notify);
    window.removeEventListener("storage", notify);
  };
}

export const useCart = () => useSyncExternalStore(subscribe, read, () => EMPTY);

export function addToCart(id: string, quantity: number, max: number) {
  const current = read();
  const line = current.find((l) => l.id === id);
  if (!line && current.length >= MAX_ARTICLES) return;
  const total = Math.min((line?.quantity ?? 0) + quantity, max, 20);
  write(line ? current.map((l) => (l.id === id ? { id, quantity: total } : l)) : [...current, { id, quantity: total }]);
}

export function setQuantity(id: string, quantity: number) {
  write(
    quantity <= 0
      ? read().filter((l) => l.id !== id)
      : read().map((l) => (l.id === id ? { id, quantity: Math.min(quantity, 20) } : l)),
  );
}

export const clearCart = () => write([]);
