import { photoResponse, receivePhoto } from "@/lib/car-photo";
import { db } from "@/lib/db";
import { allowVisitor } from "@/lib/rate-limit";
import { tokenSchema } from "@/lib/validation";

type Props = { params: Promise<{ token: string }> };

/** Photo du dégât, envoyée par le client depuis sa page de suivi. */
export async function POST(request: Request, { params }: Props) {
  const token = tokenSchema.safeParse((await params).token).data;
  if (!token || !(await allowVisitor("photo", 20, 600))) return Response.json({ message: "Envoi refusé, réessayez plus tard." }, { status: 429 });
  const appointment = await db.appointment.findUnique({ where: { token }, select: { id: true, status: true } });
  if (!appointment || appointment.status === "ANNULE" || appointment.status === "TERMINE") {
    return Response.json({ message: "Ce rendez-vous n'accepte plus de photo." }, { status: 404 });
  }
  return receivePhoto(request, appointment.id, false);
}

/** Le client ne revoit que ses propres photos. */
export async function GET(request: Request, { params }: Props) {
  const token = tokenSchema.safeParse((await params).token).data;
  const id = new URL(request.url).searchParams.get("photo") ?? "";
  const photo = token && (await db.appointmentPhoto.findFirst({ where: { id, byGarage: false, appointment: { token } }, select: { data: true } }));
  return photo ? photoResponse(photo.data) : new Response("Photo introuvable", { status: 404 });
}
