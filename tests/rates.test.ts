import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "@/lib/settings-defaults";
import { parseRates, rateGroups, settingsSchema } from "@/lib/validation";

describe("tarifs rangés sous un titre", () => {
  it("range chaque prix sous le titre qui le précède", () => {
    expect(rateGroups("Seul : 5 €\nBatteries :\nBatterie 50 Ah : 50 €\n\nVide :\nFreinage :\nDisques : dès 50 €")).toEqual([
      { title: "Batteries", lines: [{ label: "Batterie 50 Ah", price: "50 €" }] },
      { title: "Freinage", lines: [{ label: "Disques", price: "dès 50 €" }] },
    ]);
  });

  it("un titre n'est jamais pris pour un prix", () => {
    expect(parseRates("Batteries :\nBatterie 50 Ah : 50 €")).toHaveLength(1);
  });

  it("les tarifs d'origine passent par le formulaire des réglages sans perdre une ligne", () => {
    const { rates } = DEFAULT_SETTINGS.PIECES;
    expect(settingsSchema.shape.rates.safeParse(rates).success).toBe(true);
    const groups = rateGroups(rates);
    expect(groups.length + groups.flatMap(({ lines }) => lines).length).toBe(rates.split("\n").length);
  });
});
