import { Phone } from "lucide-react";
import { telHref } from "@/lib/format";

/** Le numéro est écrit en toutes lettres : sur ordinateur, on le lit et on le compose. */
export function CallButton({ phone, className }: { phone: string; className: string }) {
  return (
    <a href={telHref(phone)} className={`btn btn-call ${className}`}>
      <Phone aria-hidden />
      <span className="sr-only">Appeler le </span>
      {phone}
    </a>
  );
}
