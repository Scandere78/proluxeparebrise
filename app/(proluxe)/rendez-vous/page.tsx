import type { Metadata } from "next";
import { BookingPage } from "@/components/site/booking-page";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Prendre rendez-vous pour un pare-brise à Épône | Proluxe Pare-Brise",
  description: "Demandez un créneau pour réparer ou remplacer votre pare-brise à Épône. L'atelier vous rappelle.",
  alternates: { canonical: "/rendez-vous" },
};

export default function ProluxeBooking() {
  return (
    <BookingPage
      site="PROLUXE"
      title="Dites-nous ce qui est cassé"
      intro="On vous rappelle pour confirmer le créneau et vérifier votre garantie bris de glace."
    />
  );
}
