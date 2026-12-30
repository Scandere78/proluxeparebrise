import type { CarMove } from "@/app/actions/admin-workshop";
import type { Site } from "@/lib/generated/prisma/enums";
import type { PAYMENT_METHODS } from "@/lib/invoice-schemas";

export type Hit = { title: string; detail: string; href: string; sentence?: string; site?: Site };
type Slot = { status: "NOUVEAU" | "CONFIRME"; at: string | null; durationMin: number };

/** Un geste préparé, avec ce que montrait la base : si elle a changé entre-temps, l'action refuse. */
export type Job =
  | { do: "car"; id: string; move: CarMove; back: CarMove }
  | { do: "confirm"; id: string }
  | { do: "move"; id: string; seen: Slot; next: Slot }
  | { do: "write"; id: string; news: "date" | "ready" | "review" }
  | { do: "add"; fields: Record<string, string> }
  | { do: "bill"; fields: Record<string, string> }
  | { do: "paid"; id: string; method: (typeof PAYMENT_METHODS)[number] }
  | { do: "send"; id: string }
  | { do: "orderReady"; id: string }
  | { do: "stock"; id: string; seen: number; stock: number }
  | { do: "price"; id: string; seen: number; cents: number };

export type Proposal = {
  title: string;
  /** Tout ce qui va être écrit ou envoyé, relu par le garage avant d'accepter. */
  facts: string[];
  button: string;
  job: Job;
  /** Proposé une fois le geste fait. */
  next?: { button: string; job: Job };
};

export type Part =
  | { kind: "say"; text: string; hits?: Hit[] }
  | { kind: "ask"; text: string; hits?: Hit[] }
  | { kind: "choose"; text: string; choices: { label: string; detail: string; proposal: Proposal }[] }
  | { kind: "act"; proposal: Proposal }
  | { kind: "open"; text: string; href: string; sentence?: string; site?: Site };

export type Reply = { ok: true; parts: Part[] } | { ok: false; message: string };
