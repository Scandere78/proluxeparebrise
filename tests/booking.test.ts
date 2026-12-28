import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { isHoliday } from "@/lib/holidays";
import { freeTimes, openDays } from "@/lib/slots";
import { fromParisInput } from "@/lib/paris-time";
import { withdrawalEnd } from "@/lib/terms";

vi.mock("next/cache", () => ({ revalidatePath: () => {}, revalidateTag: () => {}, unstable_cache: (read: unknown) => read }));
vi.mock("next/server", () => ({ after: (job: () => unknown) => void job() }));
vi.mock("@/lib/rate-limit", () => ({ allowVisitor: async () => true, allowEmail: async () => true }));

const { GET } = await import("@/app/api/cron/rappels/route");
const { cancelMine, changeSlot, readSlots } = await import("@/app/actions/tracking");
const { holdSlot, readOpenDays } = await import("@/lib/booking");
const { db } = await import("@/lib/db");
const { dropTakenLoan } = await import("@/lib/loans");

const day = { open: "09:00", close: "18:00", pause: { from: "12:00", to: "14:00" } };
const OPENING = { hours: [day, day, day, day, day, null, null], bays: 1, closedDays: [], openHolidays: false };
const LONG_AGO = new Date("2027-01-01T08:00:00Z");
const at = (value: string) => fromParisInput(value)!;

describe("créneaux", () => {
  it("respecte l'ouverture, la pause et la fermeture", () => {
    expect(freeTimes("2027-01-12", 90, OPENING, [], LONG_AGO)).toEqual([
      "09:00", "09:30", "10:00", "10:30", "14:00", "14:30", "15:00", "15:30", "16:00", "16:30",
    ]);
  });
  it("ferme le week-end, les jours fériés et les congés", () => {
    expect(freeTimes("2027-01-16", 30, OPENING, [], LONG_AGO)).toEqual([]);
    expect(freeTimes("2027-05-06", 30, OPENING, [], LONG_AGO)).toEqual([]);
    expect(freeTimes("2027-05-06", 30, { ...OPENING, openHolidays: true }, [], LONG_AGO)).not.toEqual([]);
    expect(freeTimes("2027-01-12", 30, { ...OPENING, closedDays: ["2027-01-12"] }, [], LONG_AGO)).toEqual([]);
  });
  it("compte les voitures présentes en même temps, pas celles qui se suivent", () => {
    const busy = [{ start: at("2027-01-12T09:00"), durationMin: 60 }, { start: at("2027-01-12T10:00"), durationMin: 60 }];
    expect(freeTimes("2027-01-12", 120, OPENING, busy, LONG_AGO)).toEqual(["14:00", "14:30", "15:00", "15:30", "16:00"]);
    expect(freeTimes("2027-01-12", 120, { ...OPENING, bays: 2 }, busy, LONG_AGO)).toContain("09:00");
  });
  it("laisse deux heures au garage et tient au changement d'heure", () => {
    expect(freeTimes("2027-01-12", 30, OPENING, [], at("2027-01-12T09:10"))[0]).toBe("11:30");
    const days = openDays(30, OPENING, [], at("2027-03-26T08:00"));
    expect(days.find(({ day: name }) => name === "2027-03-29")).toBeUndefined(); // lundi de Pâques
    expect(days.find(({ day: name }) => name === "2027-03-30")!.times[0]).toBe("09:00");
  });
  it("connaît les fêtes mobiles", () => {
    for (const date of ["2027-03-29", "2027-05-06", "2027-05-17", "2026-04-06", "2028-06-05"]) expect(isHoliday(date), date).toBe(true);
    expect(isHoliday("2027-03-30")).toBe(false);
  });
});

it("le délai de rétractation finit un jour ouvrable", () => {
  // Retrait vendredi 1er janvier 2027 : quatorze jours pleins, fin le vendredi 15 à minuit.
  expect(withdrawalEnd(at("2027-01-01T15:00")).toISOString().slice(0, 10)).toBe("2027-01-16");
  // Retrait samedi 2 : le délai tombe un samedi, il court jusqu'au lundi soir.
  expect(withdrawalEnd(at("2027-01-02T15:00")).toISOString().slice(0, 10)).toBe("2027-01-19");
});

describe("agenda partagé", () => {
  let customerId = "";
  const free = async (minutes = 60) => {
    const [first] = await readOpenDays("PROLUXE", minutes);
    return `${first.day}T${first.times[0]}`;
  };
  const book = (slot: string, plate = "") =>
    holdSlot("PROLUXE", slot, 60, async (tx, scheduledAt) => {
      await tx.appointment.create({ data: { site: "PROLUXE", service: "Vitre latérale", customerId, scheduledAt, plate } });
    });
  beforeEach(async () => {
    await db.invoice.updateMany({ data: { creditedById: null } });
    await db.invoice.deleteMany();
    await db.appointment.deleteMany();
    await db.order.deleteMany();
    await db.customer.deleteMany();
    await db.siteSettings.deleteMany();
    customerId = (await db.customer.create({ data: { name: "Test", phone: "+33639981300" } })).id;
  });
  afterAll(async () => {
    await db.siteSettings.deleteMany();
    await db.$disconnect();
  });

  it("vingt clients sur la même heure : autant de places que de ponts", async () => {
    const slot = await free();
    const results = await Promise.allSettled(Array.from({ length: 20 }, () => book(slot)));
    const served = results.filter(({ status }) => status === "fulfilled").length;
    expect(served).toBe((await import("@/lib/settings-defaults")).DEFAULT_SETTINGS.PROLUXE.bays);
  });
  it("refuse une heure inventée, passée ou trop lointaine", async () => {
    const slot = await free();
    for (const wrong of [slot.replace(/T.*/, "T03:00"), "2020-01-07T10:00", "2099-01-06T10:00", "n'importe quoi", `${slot.slice(0, 8)}32${slot.slice(10)}`]) {
      await expect(book(wrong), wrong).rejects.toThrow();
    }
  });
  it("le client déplace puis annule, et l'atelier garde la main une fois la voiture là", async () => {
    await book(await free());
    const a = await db.appointment.findFirstOrThrow();
    await db.appointment.update({ where: { id: a.id }, data: { status: "CONFIRME", toldFor: a.scheduledAt } });
    const days = await readSlots(a.token);
    const last = days.at(-1)!;
    expect((await changeSlot(a.token, `${last.day}T${last.times.at(-1)}`)).ok).toBe(true);
    expect(await db.appointment.findFirstOrThrow()).toMatchObject({ status: "NOUVEAU", toldFor: null });
    await db.appointment.updateMany({ data: { startedAt: new Date(), status: "CONFIRME" } });
    expect((await cancelMine(a.token)).ok).toBe(false);
    await db.appointment.updateMany({ data: { startedAt: null } });
    expect((await cancelMine(a.token)).ok).toBe(true);
    expect((await cancelMine("inconnu")).ok).toBe(false);
  });
  it("une voiture de prêt déjà promise ce jour-là ne suit pas un changement de date", async () => {
    const car = await db.loanCar.create({ data: { site: "PROLUXE", name: "Clio de prêt" } });
    const scheduledAt = at("2027-02-02T10:00");
    const lent = { site: "PROLUXE" as const, service: "Vitre", customerId, loanCarId: car.id, status: "NOUVEAU" as const };
    await db.appointment.create({ data: { ...lent, scheduledAt, contactName: "Léa" } });
    const moved = await db.appointment.create({ data: { ...lent, scheduledAt: at("2027-02-04T10:00") } });
    expect(await dropTakenLoan(moved.id)).toBe("");
    await db.appointment.update({ where: { id: moved.id }, data: { scheduledAt: at("2027-02-02T15:00") } });
    expect(await dropTakenLoan(moved.id)).toContain("Léa");
    expect((await db.appointment.findUniqueOrThrow({ where: { id: moved.id } })).loanCarId).toBeNull();
    await db.loanCar.deleteMany();
  });
  it("la tâche du soir demande sa clé", async () => {
    vi.stubEnv("CRON_SECRET", "cle-de-test");
    const run = (key: string) => GET(new Request("http://localhost/api/cron/rappels", { headers: { authorization: `Bearer ${key}` } }));
    expect((await run("fausse")).status).toBe(401);
    expect((await run("cle-de-test")).status).toBe(200);
    vi.stubEnv("CRON_SECRET", "");
    expect((await run("")).status).toBe(401);
    vi.unstubAllEnvs();
  });
});
