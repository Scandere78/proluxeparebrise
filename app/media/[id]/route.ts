import { db } from "@/lib/db";

/** Une photo ne change jamais sous le même identifiant : le CDN peut la garder un an. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const image = /^[a-z0-9]{20,40}$/.test(id)
    ? await db.productImage.findUnique({ where: { id }, select: { data: true } })
    : null;
  if (!image) return new Response(null, { status: 404 });
  return new Response(image.data, {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}
