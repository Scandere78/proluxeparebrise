import type { Metadata } from "next";
import { BookingPage } from "@/components/site/booking-page";
import { telHref } from "@/lib/format";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Prendre rendez-vous pour un pare-brise à Mézières-sur-Seine | Proluxe Pare-Brise",
  description: "Choisissez votre horaire en ligne pour réparer ou remplacer votre pare-brise à Mézières-sur-Seine.",
  alternates: { canonical: "/rendez-vous" },
};

export default function ProluxeBooking() {
  return (
    <BookingPage
      site="PROLUXE"
      title="Dites-nous ce qui est cassé"
      intro="Choisissez votre horaire, l'atelier vous le confirme. Avant de commencer, on vérifie avec vous la garantie bris de glace."
    >
      <div>
        <h2 className="font-bold">À Rouen</h2>
        <p className="mt-1">33 rue Charles Muller. Pour cet atelier, appelez directement.</p>
        <a href={telHref("02 79 91 74 93")} className="title title-md mt-1 block hover:text-action">
          02 79 91 74 93
        </a>
      </div>
    </BookingPage>
  );
}
