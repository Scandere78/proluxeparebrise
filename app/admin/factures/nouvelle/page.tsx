import { randomUUID } from "node:crypto";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { InvoiceForm, type InvoiceDefaults } from "@/components/admin/invoice-form";
import { readGarage } from "@/lib/admin/garage";
import { readPriceBook } from "@/lib/admin/price-book";
import { isAiReady } from "@/lib/ai";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/db";
import type { Customer } from "@/lib/generated/prisma/client";
import { toParisInput } from "@/lib/paris-time";
import { SITE_KEYS, SITES } from "@/lib/sites";
import { customerCode } from "@/lib/invoices";
import { issuerSchema } from "@/lib/invoice-schemas";
import { KNOWN_ISSUERS } from "@/lib/known-issuer";
import { siteSchema } from "@/lib/validation";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

const today = () => toParisInput(new Date()).slice(0, 10);
const euros = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");

const buyer = (customer: Customer | null) => ({
  customerId: customer?.id ?? "",
  customerCode: customer ? customerCode(customer.number) : "",
  buyerName: customer?.company || customer?.name || "",
  buyerAddress: customer?.address ?? "",
  buyerEmail: customer?.email ?? "",
  buyerSiren: customer?.siren ?? "",
});

/** Repart de ce qui est déjà connu : commande ou fiche client. */
async function readDefaults(get: (name: string) => string): Promise<InvoiceDefaults> {
  const blank = { id: randomUUID(), orderId: "", vehicle: "", plate: "", serviceDate: today(), lines: [], paidCents: 0, refundedCents: 0 };
  if (get("commande")) {
    const order = await db.order.findUnique({
      where: { id: get("commande") },
      include: { customer: true, items: { include: { product: { select: { reference: true } } } } },
    });
    if (order) {
      return {
        ...blank,
        ...buyer(order.customer),
        buyerEmail: order.contactEmail || order.customer.email,
        site: "CENTRALE",
        orderId: order.id,
        paidCents: order.paidAt ? order.totalCents - order.refundedCents : 0,
        refundedCents: order.refundedCents,
        lines: [
          ...order.items.map(({ name, quantity, unitCents, product }) => ({
            code: product?.reference ?? "",
            label: name,
            quantity: String(quantity),
            price: euros(unitCents),
          })),
          ...(order.withFitting ? [{ label: "Montage", quantity: "1", price: "" }] : []),
        ],
      };
    }
  }
  const customer = get("client") ? await db.customer.findUnique({ where: { id: get("client") } }) : null;
  return { ...blank, ...buyer(customer), site: siteSchema.safeParse(get("garage")).data ?? (await readGarage()) ?? "PROLUXE" };
}

export default async function NewInvoicePage({ searchParams }: Props) {
  await requireAdmin();
  const params = await searchParams;
  const get = (name: string) => (typeof params[name] === "string" ? params[name] : "");
  // Le site s'écrit dans l'adresse : en changer ailleurs ne vide pas une facture commencée.
  if (!get("garage") && !get("commande")) {
    const query = new URLSearchParams({ garage: (await readGarage()) ?? "PROLUXE" });
    if (get("client")) query.set("client", get("client"));
    redirect(`/admin/factures/nouvelle?${query}`);
  }
  const defaults = await readDefaults(get);
  const [issuer, book] = await Promise.all([
    db.issuer.findUnique({ where: { site: defaults.site } }),
    readPriceBook(defaults.site),
  ]);

  return (
    <>
      <div className="page-head">
        <h1 className="title title-lg mr-auto">Nouvelle facture</h1>
        <Link href="/admin/factures" className="btn btn-line">
          Toutes les factures
        </Link>
      </div>
      {defaults.orderId ? (
        <p className="py-3">{SITES[defaults.site].name}</p>
      ) : (
        <nav aria-label="Garage" className="toolbar segments">
          {SITE_KEYS.map((site) => (
            <Link
              key={site}
              href={`/admin/factures/nouvelle?${new URLSearchParams({ garage: site, client: get("client") })}`}
              aria-current={site === defaults.site ? "true" : undefined}
              className="garage-choice"
            >
              <Image {...SITES[site].logo} alt="" sizes="40px" className="size-9 object-contain" />
              {SITES[site].name}
            </Link>
          ))}
        </nav>
      )}
      <InvoiceForm
        key={defaults.site}
        defaults={defaults}
        seller={issuer ? issuerSchema.parse(issuer) : KNOWN_ISSUERS[defaults.site]}
        confirmSeller={!issuer}
        canDescribe={isAiReady() && !defaults.orderId}
        book={book}
        today={today()}
      />
    </>
  );
}
