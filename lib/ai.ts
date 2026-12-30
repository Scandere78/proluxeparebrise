import "server-only";
import { z } from "zod";

const URL = "https://api.groq.com/openai/v1/chat/completions";
/** Un des deux modèles de Groq qui suivent un schéma JSON à la lettre. */
const MODEL = "openai/gpt-oss-120b";
/** Celui qui ouvre des pages web. Ses limites gratuites se comptent à part de celles du premier. */
const SEARCH_MODEL = "openai/gpt-oss-20b";
/** Celui qui lit une photo. */
const PHOTO_MODEL = "qwen/qwen3.8-27b";
const replySchema = z.object({ choices: z.array(z.object({ message: z.object({ content: z.string() }) })).min(1) });

class AiError extends Error {
  constructor(readonly status: number) {
    super("Réponse de l'IA inutilisable");
    this.name = "AiError";
  }
}

export const isAiReady = () => Boolean(process.env.GROQ_API_KEY);

async function ask(body: object, seconds: number) {
  const response = await fetch(URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(seconds * 1000),
  });
  if (!response.ok) throw new AiError(response.status);
  return replySchema.parse(await response.json()).choices[0].message.content;
}

/** Interroge le modèle et rend sa réponse vérifiée par le schéma. Lève une erreur si le service ne répond pas. */
export async function askJson<T extends z.ZodType>(instructions: string, input: string, schema: T): Promise<z.output<T>> {
  const { $schema: _, ...jsonSchema } = z.toJSONSchema(schema);
  const messages = [
    { role: "system", content: instructions },
    { role: "user", content: input },
  ];
  const format = { type: "json_schema", json_schema: { name: "reponse", strict: true, schema: jsonSchema } };
  return schema.parse(JSON.parse(await ask({ model: MODEL, messages, reasoning_effort: "low", include_reasoning: false, response_format: format }, 15)));
}

/** Cherche sur internet et rend du texte libre : la recherche de Groq ne sait pas suivre un schéma. */
export const searchWeb = (question: string) =>
  ask(
    {
      model: SEARCH_MODEL,
      messages: [{ role: "user", content: question }],
      reasoning_effort: "low",
      tools: [{ type: "browser_search" }],
      tool_choice: "required",
    },
    35,
  );

/** Lit une photo JPEG. */
export async function readPhoto<T extends z.ZodType>(instructions: string, photo: Buffer, schema: T): Promise<z.output<T>> {
  const content = [
    { type: "text", text: instructions },
    { type: "image_url", image_url: { url: `data:image/jpeg;base64,${photo.toString("base64")}` } },
  ];
  const reply = await ask({ model: PHOTO_MODEL, messages: [{ role: "user", content }], reasoning_effort: "none", response_format: { type: "json_object" } }, 20);
  return schema.parse(JSON.parse(reply));
}

/** Ce qu'on dit à l'écran. Le journal ne garde que le nom de l'erreur : le détail peut contenir la phrase, donc un client. */
export function explainAiError(error: unknown, byHand: string) {
  const { name, status } = error as { name?: string; status?: number };
  console.error("L'IA n'a pas répondu", name, status);
  return status === 429
    ? `L'IA gratuite a atteint sa limite. Réessayez dans une minute, ou ${byHand}.`
    : `L'IA n'a pas répondu. Réessayez, ou ${byHand}.`;
}
