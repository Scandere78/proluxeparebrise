import { NextResponse, type NextRequest } from "next/server";

/**
 * Premier filtre, en mémoire et par instance : il arrête une rafale avant qu'elle
 * n'atteigne la base. Les limites qui comptent (formulaires, connexion) sont
 * partagées en base, voir lib/rate-limit.ts et lib/auth.ts.
 */
const WINDOW_MS = 10_000;
// Large exprès : sur mobile, des centaines de clients partagent la même adresse chez l'opérateur.
const MAX_REQUESTS = 300;
const MAX_TRACKED = 10_000;

const hits = new Map<string, { count: number; resetAt: number }>();

export function middleware(request: NextRequest) {
  const ip = request.headers.get("x-real-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0].trim();
  if (!ip) return NextResponse.next();

  const now = Date.now();
  let entry = hits.get(ip);
  if (!entry || entry.resetAt <= now) {
    if (hits.size >= MAX_TRACKED) hits.clear();
    entry = { count: 0, resetAt: now + WINDOW_MS };
    hits.set(ip, entry);
  }
  entry.count += 1;
  if (entry.count <= MAX_REQUESTS) return NextResponse.next();

  return new NextResponse("Trop de demandes, réessayez dans quelques secondes.", {
    status: 429,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Retry-After": String(Math.ceil((entry.resetAt - now) / 1000)),
    },
  });
}

// Seulement ce qui peut coûter une requête en base : les pages en cache passent tout droit,
// et le back-office renvoie les inconnus à la connexion sans lire la base.
export const config = {
  matcher: [
    "/centrale-des-pneus/boutique/:path*",
    "/centrale-des-pneus/panier",
    "/centrale-des-pieces/stock/:path*",
    "/centrale-des-pieces/demande",
    "/rendez-vous",
    "/centrale-des-pneus/rendez-vous",
    "/connexion",
    // Stripe et la tâche du soir ont leur propre clé, et ne doivent jamais être refusés.
    "/api/((?!stripe|cron).*)",
    "/media/:path*",
  ],
};
