import { revalidateTag } from "next/cache";
import sharp from "sharp";
import { getSession } from "@/lib/auth";
import { CATALOG_TAG } from "@/lib/catalog";
import { db } from "@/lib/db";

const MAX_BYTES = 4_000_000; // Vercel refuse les corps au-delà de 4,5 Mo.
const MAX_IMAGES = 8;

export async function POST(request: Request) {
  if (!(await getSession())) return Response.json({ message: "Reconnectez-vous." }, { status: 401 });
  // Le cookie est SameSite=Lax ; on vérifie en plus que l'envoi vient bien du site.
  if (request.headers.get("sec-fetch-site") !== "same-origin") {
    return Response.json({ message: "Envoi refusé." }, { status: 403 });
  }
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BYTES + 10_000) {
    return Response.json({ message: "Photo trop lourde (4 Mo au maximum)." }, { status: 413 });
  }

  const form = await request.formData();
  const file = form.get("photo");
  const productId = String(form.get("productId") ?? "");
  if (!(file instanceof File) || file.size > MAX_BYTES) {
    return Response.json({ message: "Photo absente ou trop lourde." }, { status: 400 });
  }
  const product = await db.product.findUnique({
    where: { id: productId },
    select: { images: { select: { position: true }, orderBy: { position: "desc" } } },
  });
  if (!product) return Response.json({ message: "Produit introuvable." }, { status: 404 });
  if (product.images.length >= MAX_IMAGES) {
    return Response.json({ message: `${MAX_IMAGES} photos au maximum.` }, { status: 400 });
  }

  let data: Buffer;
  try {
    // Le réencodage valide le contenu réel et retire les métadonnées (dont la position GPS).
    data = await sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 50_000_000 })
      .rotate()
      .resize(1400, 1400, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();
  } catch {
    return Response.json({ message: "Ce fichier n'est pas une image lisible." }, { status: 400 });
  }

  const image = await db.productImage.create({
    data: { productId, data: new Uint8Array(data), position: (product.images[0]?.position ?? -1) + 1 },
    select: { id: true },
  });
  revalidateTag(CATALOG_TAG);
  return Response.json(image);
}
