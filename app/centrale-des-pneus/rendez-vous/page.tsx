import type { Metadata } from "next";
import { BookingPage } from "@/components/site/booking-page";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Prendre rendez-vous",
  description: "Montage de pneus, mécanique, carrosserie ou pièce à trouver : demandez un créneau à Épône.",
  alternates: { canonical: "/centrale-des-pneus/rendez-vous" },
};

export default function CentraleBooking() {
  return (
    <BookingPage
      site="CENTRALE"
      title="Réservez votre passage à l'atelier"
      intro="Montage, mécanique, carrosserie ou pièce à trouver : on vous rappelle avec un créneau et un prix."
    />
  );
}
