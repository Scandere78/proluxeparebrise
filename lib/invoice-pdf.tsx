import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";
import { Document, Font, Image, Page, renderToBuffer, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { Invoice } from "@/lib/generated/prisma/client";
import type { Site } from "@/lib/generated/prisma/enums";
import type { InvoiceLine } from "@/lib/invoice-math";
import type { IssuerData } from "@/lib/invoice-schemas";
import { invoiceView } from "@/lib/invoice-view";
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
const LOGO = { PROLUXE: readLogo("PROLUXE"), CENTRALE: readLogo("CENTRALE"), PIECES: readLogo("PIECES") };

const COLOR = {
  PROLUXE: { main: "#E4121C", tint: "#FDE9EA" },
  CENTRALE: { main: "#0070C4", tint: "#E2F0FB" },
  PIECES: { main: "#0070C4", tint: "#E2F0FB" },
} as const;
const RULE = "#C3D0DE";

const s = StyleSheet.create({
  page: {
    fontFamily: ["Manrope", "Manrope Ext"],
    fontSize: 9,
    lineHeight: 1.4,
    color: "#0B1D36",
    paddingTop: 36,
    paddingBottom: 66,
    paddingHorizontal: 36,
  },
  row: { flexDirection: "row", justifyContent: "space-between" },
  logo: { width: 92, height: 92, objectFit: "contain" },
  bold: { fontWeight: 700 },
  title: {
    alignSelf: "flex-start",
    marginTop: 14,
    paddingVertical: 7,
    paddingHorizontal: 24,
    color: "#FFFFFF",
    fontSize: 19,
    fontWeight: 700,
    lineHeight: 1.15,
  },
  // Le trait gauche vient du tableau, chaque case pose son trait droit.
  table: { flexDirection: "row", borderLeftWidth: 0.75, borderColor: RULE },
  cell: { borderRightWidth: 0.75, borderColor: RULE, paddingHorizontal: 5, paddingVertical: 4 },
  head: { fontWeight: 700, borderTopWidth: 0.75, textAlign: "center" },
  closed: { borderBottomWidth: 0.75 },
  right: { textAlign: "right" },
  small: { fontSize: 7.5, color: "#4E5A70" },
  sum: { flexDirection: "row", borderColor: RULE, borderLeftWidth: 0.75, borderRightWidth: 0.75 },
  sumLabel: { width: 112, paddingHorizontal: 8, paddingVertical: 3 },
  sumValue: { width: 100, paddingHorizontal: 8, paddingVertical: 3, textAlign: "right" },
  // Placé depuis le haut : avec « bottom », la librairie le perd (4.9.2).
  footer: { position: "absolute", left: 36, right: 36, fontSize: 7.5, color: "#4E5A70", textAlign: "center" },
});

const META_WIDTH = [88, 70, 66, 78, 118, 103];
const LINE_WIDTH = { code: 60, label: 197, quantity: 40, net: 56, unit: 58, total: 76, vat: 36 };
const COLUMNS = [
  ["code", "Code"],
  ["label", "Description"],
  ["quantity", "Qté"],
  ["net", "P.U. HT"],
  ["unit", "P.U. TTC"],
  ["total", "Montant TTC"],
  ["vat", "TVA"],
] as const;

// Les polices PDF n'ont pas l'espace fine insécable que pose Intl.
const plain = (value: string) => value.replace(/\u202f/g, "\u00a0");

type Props = Omit<Invoice, "lines" | "seller"> & { lines: InvoiceLine[]; seller: IssuerData };

function InvoiceDocument({ lines, seller, ...invoice }: Props) {
  const view = invoiceView({
    isCredit: invoice.kind === "AVOIR",
    number: invoice.number,
    issuedAt: invoice.issuedAt,
    serviceDate: invoice.serviceDate,
    seller,
    buyer: {
      name: invoice.buyerName,
      address: invoice.buyerAddress,
      code: invoice.buyerCode,
      siren: invoice.buyerSiren,
      vehicle: invoice.vehicle,
      plate: invoice.plate,
      vin: invoice.vin,
      firstRegistration: invoice.firstRegistration,
    },
    paymentMethod: invoice.paymentMethod,
    depositCents: invoice.depositCents,
    lines,
  });
  const { main, tint } = COLOR[invoice.site];
  return (
    <Document title={`${view.title} ${invoice.number}`} author={seller.legalName} language="fr">
      <Page size="A4" style={s.page}>
        <View style={s.row}>
          <View style={{ width: 300 }}>
            <Text style={[s.bold, { fontSize: 12.5, lineHeight: 1.2, marginBottom: 5 }]}>{view.seller.name}</Text>
            {view.seller.lines.map((line) => (
              <Text key={line}>{line}</Text>
            ))}
          </View>
          {/* Image de @react-pdf : elle n'a pas d'attribut alt. */}
          {/* eslint-disable-next-line jsx-a11y/alt-text */}
          <Image src={{ data: LOGO[invoice.site], format: "png" }} style={s.logo} />
        </View>
        <View style={{ alignSelf: "flex-end", width: 200, minHeight: 54, marginTop: 8, fontSize: 10.5 }}>
          <Text style={s.bold}>{view.buyer.name}</Text>
          {view.buyer.lines.map((line) => (
            <Text key={line}>{line}</Text>
          ))}
        </View>

        <Text style={[s.title, { backgroundColor: main }]}>{view.title}</Text>

        <View style={[s.table, { marginTop: 22 }]}>
          {view.meta.map(({ label, value }, index) => (
            <View key={label} style={{ width: META_WIDTH[index] }}>
              <Text style={[s.cell, s.head, s.closed, { backgroundColor: tint }]}>{label}</Text>
              <Text style={[s.cell, s.closed, { textAlign: "center", minHeight: 21 }]}>{value}</Text>
            </View>
          ))}
        </View>

        <View style={[s.table, { marginTop: 8 }]} fixed>
          {COLUMNS.map(([key, label]) => (
            <Text key={key} style={[s.cell, s.head, s.closed, { width: LINE_WIDTH[key], backgroundColor: tint }]}>
              {label}
            </Text>
          ))}
        </View>
        {view.vehicle.length > 0 && (
          <View style={s.table} wrap={false}>
            {COLUMNS.map(([key]) => (
              <Text key={key} style={[s.cell, { width: LINE_WIDTH[key] }]}>
                {key === "label" ? view.vehicle.join("\n") : ""}
              </Text>
            ))}
          </View>
        )}
        {view.lines.map((line, index) => (
          <View key={index} style={s.table} wrap={false}>
            {COLUMNS.map(([key]) => (
              <Text
                key={key}
                style={[s.cell, { width: LINE_WIDTH[key] }, key === "code" || key === "label" ? {} : s.right]}
              >
                {plain(line[key])}
              </Text>
            ))}
          </View>
        ))}
        {/* Les colonnes descendent jusqu'au bas de la feuille, même avec une seule ligne. */}
        <View style={[s.table, s.closed, { flexGrow: 1, minHeight: 10 }]}>
          {COLUMNS.map(([key]) => (
            <View key={key} style={[s.cell, { width: LINE_WIDTH[key] }]} />
          ))}
        </View>

        <View wrap={false} style={{ marginTop: 10 }}>
          {view.note !== "" && (
            <View style={{ marginBottom: 6 }}>
              <Text style={s.bold}>Important</Text>
              <Text>{view.note}</Text>
            </View>
          )}
          {view.legal.map((line) => (
            <Text key={line} style={s.small}>
              {line}
            </Text>
          ))}
          <View style={[s.row, { marginTop: 12 }]}>
            {view.vat ? (
              <View style={[s.table, { alignSelf: "flex-start" }]}>
                {[
                  ["Taux", view.vat.rate],
                  ["Base HT", view.vat.net],
                  ["Montant TVA", view.vat.amount],
                ].map(([label, value], index) => (
                  <View key={label} style={{ width: [46, 72, 82][index] }}>
                    <Text style={[s.cell, s.head, s.closed, { backgroundColor: tint }]}>{label}</Text>
                    <Text style={[s.cell, s.closed, s.right]}>{plain(value)}</Text>
                  </View>
                ))}
              </View>
            ) : (
              <View />
            )}
            <View>
              {view.sums.map(({ label, value }, index) => (
                <View key={label} style={[s.sum, index === 0 ? { borderTopWidth: 0.75 } : {}]}>
                  <Text style={[s.sumLabel, { backgroundColor: tint }]}>{label}</Text>
                  <Text style={s.sumValue}>{plain(value)}</Text>
                </View>
              ))}
              <View style={{ flexDirection: "row", backgroundColor: main, color: "#FFFFFF", fontSize: 11.5, fontWeight: 700 }}>
                <Text style={[s.sumLabel, { paddingVertical: 6 }]}>{view.due.label}</Text>
                <Text style={[s.sumValue, { paddingVertical: 6 }]}>{plain(view.due.value)}</Text>
              </View>
            </View>
          </View>
        </View>

        <Text style={[s.footer, { top: 788 }]} fixed>
          {plain(view.registration)}
        </Text>
        <Text
          style={[s.footer, { top: 806, textAlign: "right" }]}
          fixed
          render={({ pageNumber, totalPages }) => `${pageNumber} sur ${totalPages}`}
        />
      </Page>
    </Document>
  );
}

export const renderInvoice = (props: Props) => renderToBuffer(<InvoiceDocument {...props} />);
