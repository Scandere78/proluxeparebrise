import { getSession } from "@/lib/auth";
import { photoResponse, receivePhoto } from "@/lib/car-photo";
import { db } from "@/lib/db";

type Props = { params: Promise<{ id: string }> };

/** L'état de la voiture relevé par l'atelier. `id` est ici celui du rendez-vous. */
export async function POST(request: Request, { params }: Props) {
  if (!(await getSession())) return Response.json({ message: "Reconnectez-vous." }, { status: 401 });
  const { id } = await params;
  if (!(await db.appointment.count({ where: { id } }))) return Response.json({ message: "Rendez-vous introuvable." }, { status: 404 });
  return receivePhoto(request, id, true);
}

export async function GET(_: Request, { params }: Props) {
  if (!(await getSession())) return new Response("Reconnectez-vous", { status: 401 });
  const photo = await db.appointmentPhoto.findUnique({ where: { id: (await params).id }, select: { data: true } });
  return photo ? photoResponse(photo.data) : new Response("Photo introuvable", { status: 404 });
}
