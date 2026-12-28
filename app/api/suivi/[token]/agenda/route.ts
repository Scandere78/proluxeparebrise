import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { SITES } from "@/lib/sites";
import { tokenSchema } from "@/lib/validation";

const utc = (date: Date) => date.toISOString().replace(/[-:]|\.\d{3}/g, "");
/** Règles du format iCalendar : ces signes s'échappent, une ligne longue se replie. */
const safe = (value: string) => value.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");
const fold = (line: string) => line.match(/.{1,60}/gu)!.join("\r\n ");

/** Le rendez-vous, pour l'agenda du téléphone. */
export async function GET(_: Request, { params }: { params: Promise<{ token: string }> }) {
  const token = tokenSchema.safeParse((await params).token).data;
  const a = token && (await db.appointment.findUnique({ where: { token } }));
  if (!a || a.status !== "CONFIRME" || !a.scheduledAt) return new Response("Rendez-vous introuvable", { status: 404 });
  const { addressLine, city, phone } = await getSettings(a.site);
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Garage//Rendez-vous//FR", "BEGIN:VEVENT",
    `UID:${a.id}`, `DTSTAMP:${utc(new Date())}`, `DTSTART:${utc(a.scheduledAt)}`,
    `DTEND:${utc(new Date(a.scheduledAt.getTime() + a.durationMin * 60_000))}`,
    `SUMMARY:${safe(`${SITES[a.site].name}, ${a.service}`)}`, `LOCATION:${safe(`${addressLine}, ${city}`)}`,
    `DESCRIPTION:${safe(`Téléphone : ${phone}`)}`,
    "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:-PT2H", `DESCRIPTION:${safe(a.service)}`, "END:VALARM", "END:VEVENT", "END:VCALENDAR",
  ];
  return new Response(`${lines.map(fold).join("\r\n")}\r\n`, {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'attachment; filename="rendez-vous.ics"' },
  });
}
