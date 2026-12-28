import "server-only";
import sharp from "sharp";
import { db } from "@/lib/db";

const MAX_BYTES = 4_000_000; // Vercel refuse les corps au-delà de 4,5 Mo.
export const MAX_CAR_PHOTOS = 6;

class PhotoError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

/** Les anciens Safari n'envoient pas `Sec-Fetch-Site` : l'origine de la page répond à sa place. */
function isOurPage(headers: Headers) {
  const from = headers.get("sec-fetch-site");
  if (from) return from === "same-origin";
  const origin = headers.get("origin");
  return origin !== null && URL.canParse(origin) && new URL(origin).host === headers.get("host");
}

/** Reçoit une photo de voiture, du client ou de l'atelier. Le réencodage valide l'image et retire sa position GPS. */
export async function receivePhoto(request: Request, appointmentId: string, byGarage: boolean) {
  try {
    if (!isOurPage(request.headers)) throw new PhotoError("Envoi refusé.", 403);
    if (Number(request.headers.get("content-length") ?? 0) > MAX_BYTES + 10_000) throw new PhotoError("Photo trop lourde, 4 Mo au maximum.", 413);
    const file = (await request.formData()).get("photo");
    if (!(file instanceof File) || file.size > MAX_BYTES) throw new PhotoError("Photo absente ou trop lourde.", 400);
    const data = await sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 50_000_000 })
      .rotate()
      .resize(1200, 1200, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 72 })
      .toBuffer()
      .catch(() => {
        throw new PhotoError("Ce fichier n'est pas une image lisible.", 400);
      });
    await db.$transaction(async (tx) => {
      // Le verrou fait compter les photos une par une : dix envois d'un coup n'en passent pas dix.
      await tx.$queryRaw`SELECT 1 FROM "Appointment" WHERE "id" = ${appointmentId} FOR UPDATE`;
      if ((await tx.appointmentPhoto.count({ where: { appointmentId, byGarage } })) >= MAX_CAR_PHOTOS) {
        throw new PhotoError(`${MAX_CAR_PHOTOS} photos au maximum.`, 400);
      }
      await tx.appointmentPhoto.create({ data: { appointmentId, byGarage, data: new Uint8Array(data) } });
    });
    return Response.json({ ok: true });
  } catch (error) {
    if (error instanceof PhotoError) return Response.json({ message: error.message }, { status: error.status });
    throw error;
  }
}

/** Une plaque et une adresse peuvent se lire dessus : jamais de cache partagé. */
export const photoResponse = (data: Uint8Array) =>
  new Response(new Uint8Array(data), {
    headers: { "Content-Type": "image/webp", "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" },
  });
