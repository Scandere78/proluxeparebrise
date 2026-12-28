import type { Metadata } from "next";
import { connection } from "next/server";
import { CartView } from "@/components/centrale/cart-view";
import { getSettings } from "@/lib/settings";
import { isPaymentReady } from "@/lib/stripe";

export const metadata: Metadata = { title: "Ma sélection", robots: { index: false } };

export default async function CartPage() {
  await connection();
  const { rates } = await getSettings("CENTRALE");
  return (
    <div className="wrap py-10 lg:py-14">
      <CartView canPay={isPaymentReady()} rates={rates} />
    </div>
  );
}
