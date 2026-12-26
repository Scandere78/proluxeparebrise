import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import { Document, Font, Image, Page, renderToBuffer, StyleSheet, Text, View } from "@react-pdf/renderer";
import { formatEuros } from "@/lib/format";
import type { Invoice } from "@/lib/generated/prisma/client";
import type { Site } from "@/lib/generated/prisma/enums";
import { lineTotal, netUnit, VAT_RATE, type InvoiceLine } from "@/lib/invoice-math";
import type { IssuerData } from "@/lib/invoice-schemas";
import { SITES } from "@/lib/sites";

const file = (...parts: string[]) => path.join(process.cwd(), ...parts);

for (const [family, subset] of [["Manrope", "latin"], ["Manrope Ext", "latin-ext"]]) {
  Font.register({
    family,
    fonts: ([400, 700] as const).map((fontWeight) => ({
      src: file("assets", "fonts", `manrope-${subset}-${fontWeight}-normal.ttf`),
      fontWeight,
    })),
  });
}
Font.registerHyphenationCallback((word) => [word]);

// Lu ici : la librairie prend un chemin Windows (« C:\\… ») pour une adresse web.
const readLogo = (site: Site) => readFileSync(file("public", SITES[site].logo.src));
const LOGO = { PROLUXE: readLogo("PROLUXE"), CENTRALE: readLogo("CENTRALE") };

const COLOR = { PROLUXE: "#E4121C", CENTRALE: "#0070C4" } as const;

const s = StyleSheet.create({
  page: {
    fontFamily: ["Manrope", "Manrope Ext"],
    fontSize: 9.5,
    lineHeight: 1.45,
    color: "#0B1D36",
    paddingTop: 44,
    paddingBottom: 92,
    paddingHorizontal: 48,
  },
  row: { flexDirection: "row", justifyContent: "space-between" },
  // Le bandeau du garage va d'un bord à l'autre : il ressort des marges de la page.
  banner: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: -44,
    marginHorizontal: -48,
    paddingVertical: 22,
    paddingHorizontal: 48,
    color: "#FFFFFF",
  },
  logo: { width: 84, height: 84, objectFit: "contain" },
  title: { fontSize: 32, fontWeight: 700, lineHeight: 1.15, textAlign: "right" },
  bold: { fontWeight: 700 },
  dim: { color: "#4E5A70" },
  head: { flexDirection: "row", borderBottomWidth: 1.5, paddingBottom: 6, marginTop: 18, fontWeight: 700 },
  line: { flexDirection: "row", borderBottomWidth: 0.5, borderBottomColor: "#D0DAE4", paddingVertical: 8 },
  label: { flex: 1, paddingRight: 12 },
  quantity: { width: 46, textAlign: "right" },
  amount: { width: 84, textAlign: "right" },
  totals: { alignSelf: "flex-end", width: 230, marginTop: 16 },
  sum: { paddingHorizontal: 12, paddingVertical: 2 },
  total: { marginTop: 6, paddingVertical: 9, borderRadius: 4, color: "#FFFFFF", fontSize: 13, fontWeight: 700 },
  // Placé depuis le haut : avec « bottom », la librairie le perd (4.9.2).
  footer: { position: "absolute", left: 48, right: 48, fontSize: 7.5, color: "#4E5A70" },
});

// Les polices PDF n'ont pas l'espace fine insécable que pose Intl.
const plain = (value: string) => value.replace(/\u202f/g, "\u00a0");
const euros = (cents: number) => plain(formatEuros(cents));
const longDate = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "Europe/Paris" });

type Props = Omit<Invoice, "lines" | "seller"> & { lines: InvoiceLine[]; seller: IssuerData };

function InvoiceDocument({ lines, seller, ...invoice }: Props) {
  const isCredit = invoice.kind === "AVOIR";
  const isPro = invoice.buyerSiren !== "";
  const color = COLOR[invoice.site];
  const word = isCredit ? "Avoir" : "Facture";
  return (
    <Document title={`${word} ${invoice.number}`} author={seller.legalName} language="fr">
      <Page size="A4" style={s.page}>
        <View style={[s.banner, { backgroundColor: color }]}>
          {/* Image de @react-pdf : elle n'a pas d'attribut alt. */}
          {/* eslint-disable-next-line jsx-a11y/alt-text */}
          <Image src={{ data: LOGO[invoice.site], format: "png" }} style={s.logo} />
          <View style={{ alignItems: "flex-end" }}>
            <Text style={s.title}>
              {word}
            </Text>
            <Text style={{ fontSize: 11 }}>{invoice.number}</Text>
          </View>
        </View>

        <View style={[s.row, { marginTop: 30 }]}>
          <View style={{ width: 230 }}>
            <Text style={s.bold}>{seller.legalName}</Text>
            <Text>{[seller.legalForm, seller.capital && `au capital de ${seller.capital}`].filter(Boolean).join(" ")}</Text>
            <Text>{seller.headOffice}</Text>
            <Text>SIREN {seller.siren}</Text>
            {seller.rcs !== "" && <Text>{seller.rcs}</Text>}
            {!seller.vatExempt && <Text>TVA {seller.vatNumber}</Text>}
          </View>
          <View style={{ width: 210 }}>
            <Text style={s.dim}>Client</Text>
            <Text style={s.bold}>{invoice.buyerName}</Text>
            {invoice.buyerAddress !== "" && <Text>{invoice.buyerAddress}</Text>}
            {isPro && <Text>SIREN {invoice.buyerSiren}</Text>}
            {(invoice.vehicle || invoice.plate) !== "" && (
              <Text style={{ marginTop: 6 }}>
                Véhicule : {[invoice.vehicle, invoice.plate].filter(Boolean).join(", ")}
              </Text>
            )}
          </View>
        </View>

        <Text style={[s.dim, { marginTop: 24 }]}>
          Émis{isCredit ? "" : "e"} le {longDate.format(invoice.issuedAt)}, prestation ou vente du{" "}
          {longDate.format(invoice.serviceDate)}
        </Text>

        <View style={[s.head, { borderBottomColor: color }]} fixed>
          <Text style={s.label}>Désignation</Text>
          <Text style={s.quantity}>Qté</Text>
          <Text style={s.amount}>{seller.vatExempt ? "Prix unitaire" : "Prix unit. HT"}</Text>
          <Text style={s.amount}>{seller.vatExempt ? "Total" : "Total TTC"}</Text>
        </View>
        {lines.map((line, index) => (
          <View key={index} style={s.line} wrap={false}>
            <Text style={s.label}>{line.label}</Text>
            <Text style={s.quantity}>{String(line.quantity).replace(".", ",")}</Text>
            <Text style={s.amount}>{euros(netUnit(line.unitCents, seller.vatExempt))}</Text>
            <Text style={s.amount}>{euros(lineTotal(line))}</Text>
          </View>
        ))}

        <View style={s.totals} wrap={false}>
          {!seller.vatExempt && (
            <>
              <View style={[s.row, s.sum]}>
                <Text>Total HT</Text>
                <Text>{euros(invoice.netCents)}</Text>
              </View>
              <View style={[s.row, s.sum]}>
                <Text>TVA {VAT_RATE} %</Text>
                <Text>{euros(invoice.vatCents)}</Text>
              </View>
            </>
          )}
          <View style={[s.row, s.sum, s.total, { backgroundColor: color }]}>
            <Text>{isCredit ? "Total de l'avoir" : seller.vatExempt ? "Total à payer" : "Total TTC"}</Text>
            <Text>{euros(invoice.totalCents)}</Text>
          </View>
        </View>

        {seller.vatExempt && <Text style={{ marginTop: 14 }}>TVA non applicable, art. 293 B du code général des impôts</Text>}
        {!isCredit && (
          <View style={{ marginTop: 22 }} wrap={false}>
            <Text>{seller.paymentTerms}. Règlement au plus tard le {longDate.format(invoice.issuedAt)}.</Text>
            <Text>Escompte pour paiement anticipé : néant.</Text>
            <Text>
              En cas de retard : pénalités au taux de trois fois l&apos;intérêt légal
              {isPro ? ", et indemnité forfaitaire de 40 € pour frais de recouvrement" : ""}.
            </Text>
          </View>
        )}

        {seller.insurance !== "" && (
          <Text style={[s.footer, { top: 782 }]} fixed>
            Assurance professionnelle : {seller.insurance}
          </Text>
        )}
        <Text
          style={[s.footer, { top: 795 }]}
          fixed
          render={({ pageNumber, totalPages }) =>
            `${seller.legalName}, SIREN ${seller.siren}${totalPages > 1 ? `, page ${pageNumber} sur ${totalPages}` : ""}`
          }
        />
      </Page>
    </Document>
  );
}

export const renderInvoice = (props: Props) => renderToBuffer(<InvoiceDocument {...props} />);
