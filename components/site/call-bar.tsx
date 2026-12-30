import { Phone } from "lucide-react";
import Link from "next/link";
import { telHref } from "@/lib/format";

/** Sur téléphone, appeler reste toujours sous le pouce. */
export function CallBar({ phone, booking, label }: { phone: string; booking: string; label: string }) {
  return (
    <div className="call-bar">
      <a href={telHref(phone)} className="btn btn-action">
        <Phone aria-hidden className="size-5" />
        Appeler
      </a>
      <Link href={booking} className="btn btn-line">
        {label}
      </Link>
    </div>
  );
}
