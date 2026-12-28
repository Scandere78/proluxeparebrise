import type { Metadata } from "next";
import { BookingPage } from "@/components/site/booking-page";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Prendre rendez-vous",
  description: "Montage de pneus, pose de roues ou pneu à trouver : choisissez votre horaire en ligne.",
  alternates: { canonical: "/centrale-des-pneus/rendez-vous" },
};

export default function CentraleBooking() {
  return (
    <BookingPage
      site="CENTRALE"
      title="Réservez votre passage à l'atelier"
      intro="Choisissez un horaire pour un montage ou une pose. Pour un pneu à trouver, on vous rappelle avec un prix."
    />
  );
}
