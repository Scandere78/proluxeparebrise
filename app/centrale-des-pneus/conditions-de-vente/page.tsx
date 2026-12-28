import type { Metadata } from "next";
import Link from "next/link";
import { TERMS_PATH, WITHDRAW_PATH } from "@/lib/sites";
import { TERMS_VERSION } from "@/lib/terms";
import { readTerms } from "@/lib/terms-text";

export const revalidate = 3600;
export const metadata: Metadata = { title: "Conditions de vente", alternates: { canonical: TERMS_PATH } };

const date = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "UTC" });

export default async function TermsPage() {
  const clauses = await readTerms();
  return (
    <article className="wrap max-w-3xl space-y-10 py-14 lg:py-20">
      <header>
        <h1 className="title title-lg">Conditions de vente</h1>
        <p className="mt-3 text-dim">En vigueur depuis le {date.format(new Date(TERMS_VERSION))}</p>
        <Link href={WITHDRAW_PATH} className="link mt-4 inline-block py-1">
          Renoncer au contrat ici
        </Link>
      </header>
      {clauses.map(({ title, paragraphs, boxed }) => (
        <section key={title} className={`space-y-3 ${boxed ? "border-2 border-ink p-5 sm:p-7" : ""}`}>
          <h2 className="title title-md">{title}</h2>
          {paragraphs.map((text) => (
            <p key={text} className="break-words">
              {text}
            </p>
          ))}
        </section>
      ))}
    </article>
  );
}
