import { describe, expect, it } from "vitest";
import { checkedPrices } from "@/lib/find-part";

const page = "https://www.boutique.test/w962";
const cents = (price: string, text: string, url = page) => checkedPrices([{ price, url }], text).map((found) => found.cents);

describe("prix vus sur internet", () => {
  it("garde un prix écrit avec son adresse", () => {
    expect(checkedPrices([{ price: "17,99 €", url: page }], `MANN W 962/15. 17,99 € ${page}`)).toEqual([{ cents: 1799, shop: "boutique.test", url: page }]);
    expect(cents("1 049,00 €", `Turbo à 1\u202f049,00 € ${page}`)).toEqual([104900]);
    expect(cents("1.049,00 €", `Turbo à 1.049,00 € ${page}`)).toEqual([104900]);
    expect(cents("25 €", `25 € ${page}`)).toEqual([2500]);
  });
  it("écarte ce que la recherche n'a pas écrit", () => {
    expect(cents("9,99 €", `17,99 € ${page}`)).toEqual([]);
    expect(cents("7,99 €", `17,99 € ${page}`)).toEqual([]);
    expect(cents("17,99 €", `17,99 € sur un site`)).toEqual([]);
    expect(cents("17,99 €", `17,99 € http://a.test/x`, "http://a.test/x")).toEqual([]);
    expect(cents("24,90 €", `24,90 € ${"x".repeat(400)} ${page}`)).toEqual([]);
    expect(cents("17 €", `Jante R17 € et 17,99 € ${page}`)).toEqual([]);
    expect(cents("17,99 $", `17,99 $ ${page}`)).toEqual([]);
    expect(cents("0,10 €", `0,10 € ${page}`)).toEqual([]);
    expect(cents("gratuit", `gratuit ${page}`)).toEqual([]);
  });
  it("ne montre qu'un prix par boutique, du moins cher au plus cher", () => {
    const text = `30,00 € ${page} puis 20,00 € https://autre.test/a puis 31,00 € https://boutique.test/b`;
    const offers = [{ price: "30,00", url: page }, { price: "20,00", url: "https://autre.test/a" }, { price: "31,00", url: "https://boutique.test/b" }];
    expect(checkedPrices(offers, text).map(({ cents }) => cents)).toEqual([2000, 3000]);
  });
});
