"use server";

import { z } from "zod";
import { prepare } from "@/lib/admin/assistant";
import type { Reply } from "@/lib/admin/assistant-parts";
import { readGarage } from "@/lib/admin/garage";
import { askJson, explainAiError, isAiReady } from "@/lib/ai";
import { assistantInstructions, conversation, requestSchema } from "@/lib/assistant";
import { requireAdmin } from "@/lib/auth";
import { toParisInput } from "@/lib/paris-time";
import { consume } from "@/lib/rate-limit";

const text = z.string().trim().min(1).max(600);
const inputSchema = z.object({
  text: text.min(2),
  earlier: z.array(z.object({ text, done: z.boolean() })).max(3),
  page: z.string().max(200),
});
const PER_HOUR = 120;
const BY_HAND = "faites-le à la main";

/** Lit une demande et prépare les gestes. Rien n'est écrit ni envoyé : le garage accepte chaque geste à l'écran. */
export async function askAssistant(input: z.input<typeof inputSchema>): Promise<Reply> {
  await requireAdmin();
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "Écrivez votre demande en une ou deux phrases." };
  if (!isAiReady()) return { ok: false, message: "L'assistant n'est pas relié. Voyez les Réglages." };
  if (!(await consume("assistant", PER_HOUR, 3600))) return { ok: false, message: `Trop de demandes en une heure : ${BY_HAND}.` };
  const { text: last, earlier, page } = parsed.data;
  const now = new Date();
  let steps;
  try {
    ({ steps } = await askJson(assistantInstructions(toParisInput(now).slice(0, 10)), conversation(last, earlier), requestSchema));
  } catch (error) {
    return { ok: false, message: explainAiError(error, BY_HAND) };
  }
  const join = (texts: { text: string }[]) => [...texts.map((message) => message.text), last].join(" . ");
  return { ok: true, parts: await prepare(steps, { last, said: join(earlier.filter(({ done }) => !done)), known: join(earlier), garage: await readGarage(), page, now }) };
}
