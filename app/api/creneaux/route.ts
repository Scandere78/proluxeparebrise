import { NextResponse, type NextRequest } from "next/server";
import { minutesFor, readOpenDays } from "@/lib/booking";
import { siteSchema } from "@/lib/validation";

/** Les heures libres d'une prestation. Dix secondes de cache absorbent la foule : le créneau est revérifié à l'envoi. */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const site = siteSchema.safeParse(searchParams.get("garage")).data;
  const minutes = site && minutesFor(site, searchParams.get("prestation") ?? "");
  if (!site || !minutes) return NextResponse.json({ message: "Prestation inconnue" }, { status: 400 });
  return NextResponse.json({ days: await readOpenDays(site, minutes) }, { headers: { "Cache-Control": "public, s-maxage=10" } });
}
