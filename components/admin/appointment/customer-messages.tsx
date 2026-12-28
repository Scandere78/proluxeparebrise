import { writeToCustomer } from "@/app/actions/admin-shop";
import { QuickButton } from "@/components/admin/quick-button";
import { formatDateTime } from "@/lib/format";
import type { Appointment } from "@/lib/generated/prisma/client";
import { isMailReady } from "@/lib/mail";
import { spokenDate } from "@/lib/notify";
import { getSettings } from "@/lib/settings";
import { SITE_URL } from "@/lib/site-url";
import { SITES, trackingPath } from "@/lib/sites";

type Message = { news: "date" | "ready" | "review"; label: string; text: string; sentAt: Date | null };

/** Prévenir le client : par mail en un clic, ou par un SMS ou WhatsApp déjà écrit, envoyé du téléphone du garage. */
export async function CustomerMessages({ appointment: a, phone, email }: { appointment: Appointment; phone: string; email: string }) {
  const garage = SITES[a.site].name;
  const { googleUrl } = await getSettings(a.site);
  const follow = `${SITE_URL}${trackingPath(a.site, a.token)}`;
  const messages: Message[] = [];
  if (a.status === "CONFIRME" && !a.startedAt && a.scheduledAt) {
    messages.push({
      news: "date",
      label: "Horaire confirmé",
      text: `Bonjour, votre rendez-vous chez ${garage} est confirmé : ${spokenDate(a.scheduledAt)}. Suivi : ${follow}`,
      sentAt: a.toldFor?.getTime() === a.scheduledAt.getTime() ? a.toldFor && a.updatedAt : null,
    });
  }
  if (a.status === "TERMINE" && !a.pickedUpAt) {
    messages.push({ news: "ready", label: "Voiture prête", text: `Bonjour, votre voiture est prête chez ${garage}. Vous pouvez venir la chercher.`, sentAt: a.readyToldAt });
  }
  if (a.status === "TERMINE" && a.pickedUpAt && googleUrl) {
    messages.push({ news: "review", label: "Avis Google", text: `Bonjour, merci d'avoir choisi ${garage}. Votre avis nous aide : ${googleUrl}`, sentAt: a.reviewAskedAt });
  }
  if (!messages.length) return null;
  const byMail = email !== "" && isMailReady(a.site);

  return (
    <section aria-label="Prévenir le client" className="border-t border-line py-4">
      {messages.map(({ news, label, text, sentAt }) => (
        <div key={news} className="space-y-2">
          <p className="font-bold">
            Prévenir : {label.toLowerCase()}
            {sentAt && <span className="font-medium text-dim">, mail envoyé{news === "date" ? "" : ` le ${formatDateTime(sentAt)}`}</span>}
          </p>
          <div className="flex flex-wrap gap-2">
            {byMail && (
              <QuickButton className={sentAt ? "act" : "act act-main"} action={writeToCustomer.bind(null, a.id, news)}>
                {sentAt ? "Renvoyer le mail" : "Par mail"}
              </QuickButton>
            )}
            <a href={`sms:${phone}?body=${encodeURIComponent(text)}`} className="act">
              SMS
            </a>
            <a href={`https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" className="act">
              WhatsApp
            </a>
          </div>
        </div>
      ))}
    </section>
  );
}
