import type { NextRequest } from "next/server";
import { readGarage } from "@/lib/admin/garage";
import { searchAdmin } from "@/lib/admin/search";
import { requireAdmin } from "@/lib/auth";

export async function GET(request: NextRequest) {
  await requireAdmin();
  const hits = await searchAdmin(request.nextUrl.searchParams.get("q") ?? "", await readGarage());
  return Response.json(hits, { headers: { "Cache-Control": "private, no-store" } });
}
