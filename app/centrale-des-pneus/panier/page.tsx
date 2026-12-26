import type { Metadata } from "next";
import { CartView } from "@/components/centrale/cart-view";

export const metadata: Metadata = { title: "Ma sélection", robots: { index: false } };

export default function CartPage() {
  return (
    <div className="wrap py-10 lg:py-14">
      <CartView />
    </div>
  );
}
