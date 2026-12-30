import sharp from "sharp";
import { explainAiError, isAiReady } from "@/lib/ai";
import { getSession } from "@/lib/auth";
import { isProductBarcode } from "@/lib/barcode";
import { findByCode, findByPhoto, NothingFound, type PartHint } from "@/lib/find-part";
import { consume } from "@/lib/rate-limit";
import { readSamePart, type Part } from "@/lib/storage";

export const maxDuration = 60;
const MAX_BYTES = 4_000_000;

/** `retry` : l'IA était occupée ou coupée, la même demande peut aboutir plus tard. */
export type PartAnswer = { hint: PartHint; known: Part | null } | { message: string; retry?: boolean };
const say = (message: string, status: number, retry = false) => Response.json({ message, retry } satisfies PartAnswer, { status });

/** Le nom et les prix d'une boîte, d'après son code-barres ou sa photo. Une route et non une action : les scans continuent pendant la recherche. */
export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return say("Reconnectez-vous.", 401);
  if (request.headers.get("sec-fetch-site") !== "same-origin") return say("Envoi refusé.", 403);
  if (!isAiReady()) return say("L'IA n'est pas reliée.", 503);
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BYTES + 10_000) return say("Photo trop lourde.", 413);
  if (!(await consume(`piece:${session.user.id}`, 20, 60))) return say("Trop de recherches d'un coup. Attendez une minute.", 429, true);

  const form = await request.formData();
  const code = form.get("code");
  const photo = form.get("photo");
  try {
    let hint: PartHint;
    if (typeof code === "string" && isProductBarcode(code)) hint = await findByCode(code);
    else if (photo instanceof File && photo.size <= MAX_BYTES) {
      const jpeg = await sharp(Buffer.from(await photo.arrayBuffer()), { limitInputPixels: 50_000_000 })
        .rotate()
        .resize(1400, 1400, { fit: "inside", withoutEnlargement: true })
        .jpeg({ quality: 85 })
        .toBuffer()
        .catch(() => null);
      if (!jpeg) return say("Cette photo est illisible.", 400);
      hint = await findByPhoto(jpeg);
    } else return say("Il faut un code-barres ou une photo.", 400);
    return Response.json({ hint, known: await readSamePart(hint.reference) } satisfies PartAnswer);
  } catch (error) {
    if (error instanceof NothingFound) return say("Rien de sûr sur internet. Remplissez à la main.", 200);
    return say(explainAiError(error, "remplissez à la main"), 502, (error as { status?: number }).status === 429);
  }
}
