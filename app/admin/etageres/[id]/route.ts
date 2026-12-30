import { getSession } from "@/lib/auth";
import { acceptPhoto, photoResponse } from "@/lib/car-photo";
import { db } from "@/lib/db";

type Props = { params: Promise<{ id: string }> };

/** La photo d'une étagère remplace la précédente. `id` est ici celui de l'étagère. */
export async function POST(request: Request, { params }: Props) {
  if (!(await getSession())) return Response.json({ message: "Reconnectez-vous." }, { status: 401 });
  const { id: spotId } = await params;
  if (!(await db.storageSpot.count({ where: { id: spotId } }))) return Response.json({ message: "Cette étagère n'existe plus." }, { status: 404 });
  return acceptPhoto(request, 1600, async (data) => {
    const id = crypto.randomUUID();
    const takenAt = new Date();
    await db.shelfPhoto.upsert({ where: { spotId }, create: { id, spotId, data, takenAt }, update: { id, data, takenAt } });
    return { id };
  });
}

export async function GET(_: Request, { params }: Props) {
  if (!(await getSession())) return new Response("Reconnectez-vous", { status: 401 });
  const photo = await db.shelfPhoto.findUnique({ where: { id: (await params).id }, select: { data: true } });
  return photo ? photoResponse(photo.data) : new Response("Photo introuvable", { status: 404 });
}
