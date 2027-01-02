import type { Metadata } from "next";
import { BookingPage } from "@/components/site/booking-page";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Demander une pièce auto",
  description: "Dites-nous la pièce qu'il vous faut et votre plaque : on vous rappelle avec un prix.",
  alternates: { canonical: "/centrale-des-pieces/demande" },
};

export default function PartRequest() {
  return <BookingPage site="PIECES" title="Quelle pièce vous faut-il ?" intro="Son nom et votre plaque suffisent, pas besoin de la référence. On vous rappelle avec un prix, vous décidez ensuite." />;
}
