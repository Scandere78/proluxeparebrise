import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { invoicePdf } from "@/lib/invoices";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await getSession())) return new Response("Reconnectez-vous.", { status: 401 });
  const invoice = await db.invoice.findUnique({ where: { id: (await params).id } });
  if (!invoice) return new Response("Introuvable", { status: 404 });
  return new Response(await invoicePdf(invoice), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${invoice.number}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
