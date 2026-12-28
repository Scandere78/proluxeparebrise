import type { Site } from "@/lib/generated/prisma/enums";
import type { SettingsData } from "@/lib/validation";

const day = { open: "10:00", close: "19:00" };
const hours = [day, day, day, day, day, day, null];

export const DEFAULT_SETTINGS: Record<Site, SettingsData> = {
  PROLUXE: {
    phone: "09 81 29 66 68",
    email: "proluxeparebrise@gmail.com",
    addressLine: "ZI des Ardilles, chemin des Ardilles",
    city: "78680 Épône",
    hours,
    bays: 1,
    closedDays: [],
    openHolidays: false,
    mediator: "",
    mediatorUrl: "",
    offerTitle: "200 €, 4 pneus neufs ou une révision offerts",
    offerText: "Pour tout remplacement de pare-brise. Conditions à l'atelier.",
    notice: "",
    googleUrl: "https://www.google.com/maps/search/?api=1&query=ProLuxe%20Pare-Brise%20%C3%89p%C3%B4ne",
    // Relevé sur la fiche Google le 26 décembre 2026.
    googleRating: "4,9",
    googleCount: 219,
    rates: "",
  },
  CENTRALE: {
    phone: "07 63 90 72 78",
    email: "lacentraldespneus@gmail.com",
    addressLine: "ZI des Ardilles, chemin des Ardilles",
    city: "78680 Épône",
    hours,
    bays: 1,
    closedDays: [],
    openHolidays: false,
    mediator: "",
    mediatorUrl: "",
    offerTitle: "",
    offerText: "",
    notice: "",
    googleUrl: "",
    googleRating: "",
    googleCount: 0,
    // Relevé sur la fiche Allopneus du garage le 26 décembre 2026.
    rates: [
      "Pneu de 10 à 19 pouces : 25 € par pneu",
      "Pneu de 20 à 22 pouces : 30 € par pneu",
      "Pneu runflat : 30 € par pneu",
      "Utilitaire ou camping-car : 25 € par pneu",
      "Pose de deux roues complètes : 20 €",
    ].join("\n"),
  },
};
