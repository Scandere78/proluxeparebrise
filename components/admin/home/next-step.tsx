import Link from "next/link";
import { resendInvoice } from "@/app/actions/admin-invoices";
import { confirmRequest } from "@/app/actions/admin-shop";
import { moveCar } from "@/app/actions/admin-workshop";
import { QuickButton } from "@/components/admin/quick-button";
import type { WorkshopCar } from "@/lib/admin/workshop";

type Props = Pick<WorkshopCar, "id" | "stage" | "invoice" | "canConfirm"> & { className?: string };

/** Le geste suivant d'une voiture, celui qui la fait avancer d'une étape. */
export function NextStep({ id, stage, invoice, canConfirm, className = "act" }: Props) {
  const sheet = (label: string) => (
    <Link scroll={false} href={`/admin/rendez-vous/${id}`} className={className}>
      {label}
    </Link>
  );
  if (stage === "call" && canConfirm) {
    return (
      <QuickButton className={`${className} act-main`} action={() => confirmRequest(id)}>
        Confirmer
      </QuickButton>
    );
  }
  if (stage === "call") return sheet("Donner une date");
  if (stage === "wait") {
    return (
      <QuickButton className={className} action={() => moveCar(id, "start")} undo={() => moveCar(id, "unstart")}>
        Commencer
      </QuickButton>
    );
  }
  if (stage === "work") {
    return (
      <QuickButton className={`${className} act-main`} action={() => moveCar(id, "finish")} undo={() => moveCar(id, "unfinish")}>
        C&apos;est terminé
      </QuickButton>
    );
  }
  if (stage === "bill") return sheet("Facturer");
  if (stage === "send" && invoice) {
    return invoice.byMail ? (
      <QuickButton className={className} action={() => resendInvoice(invoice.id)}>
        Envoyer par mail
      </QuickButton>
    ) : (
      <Link href={`/admin/factures/${invoice.id}`} className={className}>
        Ouvrir la facture
      </Link>
    );
  }
  return (
    <QuickButton className={className} action={() => moveCar(id, "giveBack")} undo={() => moveCar(id, "ungiveBack")}>
      Voiture rendue
    </QuickButton>
  );
}
