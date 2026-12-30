"use client";

import { useRef, useState, type FormEvent } from "react";
import { submitInvoice } from "@/app/actions/admin-invoices";
import { AdminForm, AdminInput, AdminSelect, FormStatus, SubmitButton } from "@/components/admin/admin-form";
import { IdentityCheck } from "@/components/admin/identity-check";
import { InvoiceLines, type DraftLine, type PriceBook } from "@/components/admin/invoice-lines";
import { InvoiceSentence } from "@/components/admin/invoice-sentence";
import { InvoiceSheet } from "@/components/admin/invoice-sheet";
import { sameBuyer } from "@/lib/buyer-name";
import { formatEuros } from "@/lib/format";
import type { Site } from "@/lib/generated/prisma/enums";
import type { InvoiceDraft } from "@/lib/invoice-draft";
import type { InvoiceLine } from "@/lib/invoice-math";
import { PAYMENT_METHODS, type IssuerData } from "@/lib/invoice-schemas";
import { parseEuros } from "@/lib/validation";

export type InvoiceDefaults = {
  id: string;
  site: Site;
  customerId: string;
  customerCode: string;
  orderId: string;
  buyerName: string;
  buyerAddress: string;
  buyerEmail: string;
  buyerSiren: string;
  vehicle: string;
  plate: string;
  serviceDate: string;
  lines: DraftLine[];
  /// Déjà payé en ligne : déduit d'office, l'écran ne fait que le montrer.
  paidCents: number;
  refundedCents: number;
};

type Props = {
  defaults: InvoiceDefaults;
  seller: IssuerData;
  /** Première facture du garage : son identité vient du registre et attend son accord. */
  confirmSeller: boolean;
  /** L'IA est reliée : une phrase peut remplir le formulaire. */
  canDescribe: boolean;
  book: PriceBook;
  today: string;
};

/** Les champs qu'une phrase peut remplir. */
const DESCRIBED = ["buyerName", "buyerAddress", "buyerEmail", "buyerSiren", "vehicle", "plate", "vin", "firstRegistration", "serviceDate", "paymentMethod", "depositCents"];

/** « 2026-12-26 » à midi : le jour reste le même dans tous les fuseaux. */
const noon = (day: string) => (/^\d{4}-\d{2}-\d{2}$/.test(day) ? new Date(`${day}T12:00:00Z`) : null);

export function InvoiceForm({ defaults, seller, confirmSeller, canDescribe, book, today }: Props) {
  // Gardé d'un envoi à l'autre : recommencer après une coupure ne crée pas une seconde facture.
  const [id] = useState(defaults.id);

  const fieldsBox = useRef<HTMLDivElement>(null);
  const filled = useRef<InvoiceDraft["fields"]>({});
  const hasTypedLines = useRef(false);
  const [described, setDescribed] = useState({ turn: 0, lines: defaults.lines });
  const [lines, setLines] = useState<InvoiceLine[]>([]);
  const [payment, setPayment] = useState({ paymentMethod: "", depositCents: defaults.paidCents });
  const [typed, setTyped] = useState({
    code: defaults.customerCode,
    vin: "",
    firstRegistration: "",
    name: defaults.buyerName,
    address: defaults.buyerAddress,
    siren: defaults.buyerSiren,
    vehicle: defaults.vehicle,
    plate: defaults.plate,
    serviceDate: defaults.serviceDate,
  });

  /** Recopie la saisie sur l'aperçu ; les champs restent seuls maîtres de leur valeur. */
  function preview(event: FormEvent<HTMLDivElement>) {
    const form = event.currentTarget.closest("form");
    if (!form) return;
    const data = new FormData(form);
    const read = (name: string) => String(data.get(name) ?? "").trim();
    setPayment({ paymentMethod: read("paymentMethod"), depositCents: defaults.paidCents || (parseEuros(read("depositCents")) ?? 0) });
    setTyped({
      code: defaults.customerCode,
      vin: read("vin").toUpperCase(),
      firstRegistration: read("firstRegistration"),
      name: read("buyerName"),
      address: read("buyerAddress"),
      siren: read("buyerSiren"),
      vehicle: read("vehicle"),
      plate: read("plate").toUpperCase(),
      serviceDate: read("serviceDate"),
    });
  }

  /**
   * Chaque phrase décrit toute la facture : ce qu'elle dit remplace, et ce que la phrase d'avant avait rempli s'en va.
   * Si le client change, tout repart de zéro, sinon l'e-mail ou l'adresse du premier resterait sur la facture du second.
   */
  function fill(draft: InvoiceDraft) {
    const hasNewLines = draft.lines.length > 0 || described.turn > 0;
    if (hasNewLines && hasTypedLines.current && !window.confirm("Remplacer les lignes que vous avez modifiées ?")) return false;

    const find = (name: string) => fieldsBox.current?.querySelector<HTMLInputElement | HTMLSelectElement>(`[name="${name}"]`);
    const before = filled.current;
    const buyer = find("buyerName")?.value.trim();
    // Sur une fiche ouverte, le serveur a déjà vérifié que c'est le même client.
    const isAnotherBuyer = !defaults.customerId && !!buyer && (draft.fields.buyerName ? !sameBuyer(buyer, draft.fields.buyerName) : buyer === before.buyerName);
    for (const name of DESCRIBED) {
      const input = find(name);
      if (!input) continue;
      const value = draft.fields[name];
      if (value === undefined && !isAnotherBuyer && (before[name] === undefined || input.value !== before[name])) continue;
      input.value = value ?? (input instanceof HTMLInputElement ? input.defaultValue : "");
      // Comme une frappe : l'aperçu se met à jour et le message d'erreur du champ s'en va.
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }
    filled.current = draft.fields;

    if (hasNewLines) {
      hasTypedLines.current = false;
      setDescribed(({ turn }) => ({ turn: turn + 1, lines: draft.lines.length ? draft.lines : defaults.lines }));
    }
    return true;
  }

  return (
    <AdminForm action={submitInvoice} className="grid items-start gap-8 pt-6 xl:grid-cols-[27rem_minmax(0,1fr)] xl:gap-10">
      <div ref={fieldsBox} onInput={preview} className="[&>section+section]:mt-7 [&>section+section]:border-t [&>section+section]:border-line [&>section+section]:pt-6">
      <input type="hidden" name="id" value={id} />
      {(["site", "customerId", "orderId"] as const).map((name) => (
        <input key={name} type="hidden" name={name} value={defaults[name]} />
      ))}

      {canDescribe && (
        <section>
          <h2 className="title title-md mb-4">Décrire la facture</h2>
          <InvoiceSentence site={defaults.site} buyer={defaults.customerId && defaults.buyerName} onRead={fill} />
        </section>
      )}

      <section onInput={() => { hasTypedLines.current = true; }}>
        <h2 className="title title-md mb-4">Ce qui est facturé</h2>
        <InvoiceLines key={described.turn} keepBlank={described.turn > 0} first={described.lines} book={book} onChange={setLines} />
      </section>

      <section>
        <h2 className="title title-md mb-4">Le client et la voiture</h2>
        <div className="grid gap-6 sm:grid-cols-2">
          <AdminInput label="Nom ou société" name="buyerName" defaultValue={defaults.buyerName} />
          <AdminInput
            label="E-mail"
            name="buyerEmail"
            type="email"
            defaultValue={defaults.buyerEmail}
            hint="La facture part à cette adresse."
          />
          <AdminInput
            label="Adresse"
            name="buyerAddress"
            defaultValue={defaults.buyerAddress}
            hint="Obligatoire sur la facture, sauf si un particulier refuse de la donner."
            className="sm:col-span-2"
          />
          <AdminInput label="Voiture" name="vehicle" defaultValue={defaults.vehicle} />
          <AdminInput label="Immatriculation" name="plate" defaultValue={defaults.plate} />
          <div className="sm:col-span-2">
            <AdminInput label="Numéro VIN" name="vin" maxLength={20} autoCapitalize="characters" />
          </div>
          <AdminInput label="Mise en circulation" name="firstRegistration" type="date" />
          <AdminInput label="Date du travail ou de la vente" name="serviceDate" type="date" defaultValue={defaults.serviceDate} />
          <AdminInput
            label="SIREN, pour une entreprise"
            name="buyerSiren"
            inputMode="numeric"
            defaultValue={defaults.buyerSiren}
            hint="Dès le 1er septembre 2027, une facture entre entreprises devra passer par une plateforme agréée."
          />
        </div>
      </section>

      <section>
        <h2 className="title title-md mb-4">Le règlement</h2>
        <div className="grid gap-6 sm:grid-cols-2">
          <AdminSelect label="Mode de règlement" name="paymentMethod">
            <option value="">À préciser</option>
            {PAYMENT_METHODS.map((method) => (
              <option key={method}>{method}</option>
            ))}
          </AdminSelect>
          {defaults.paidCents ? (
            <p>
              <b>{formatEuros(defaults.paidCents)}</b> déjà payés en ligne, déduits de cette facture.
              {defaults.refundedCents > 0 && ` ${formatEuros(defaults.refundedCents)} ont été rendus : retirez des lignes ce que le client a rapporté.`}
            </p>
          ) : (
            <AdminInput label="Acompte déjà versé" name="depositCents" inputMode="decimal" placeholder="0,00" />
          )}
        </div>
      </section>

      </div>

      <div className="xl:sticky xl:top-6">
        <InvoiceSheet
          site={defaults.site}
          isCredit={false}
          number=""
          {...payment}
          issuedAt={noon(today)!}
          serviceDate={noon(typed.serviceDate)}
          seller={seller}
          buyer={typed}
          lines={lines}
        />
        <div className="mt-5 grid gap-2.5">
          {confirmSeller && <IdentityCheck site={defaults.site} />}
          <SubmitButton name="send" value="oui">
            Créer et envoyer par mail
          </SubmitButton>
          <SubmitButton className="btn btn-line" name="send" value="non">
            Créer sans envoyer
          </SubmitButton>
          <FormStatus />
          <p className="text-sm text-dim">
            Une facture créée ne se modifie plus. En cas d&apos;erreur, un avoir l&apos;annule.
          </p>
        </div>
      </div>
    </AdminForm>
  );
}
