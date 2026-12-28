import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageTop } from "@/components/site/page-top";
import { WithdrawForm } from "@/components/tracking/withdraw-form";
import { TERMS_PATH, WITHDRAW_PATH } from "@/lib/sites";

export const metadata: Metadata = {
  title: "Renoncer au contrat ici",
  alternates: { canonical: WITHDRAW_PATH },
  robots: { index: false },
};

export default function WithdrawPage() {
  return (
    <>
      <PageTop title="Renoncer au contrat ici">
        <p>Pour une commande payée en ligne, jusqu&apos;à quatorze jours après le retrait. Aucune raison à donner.</p>
      </PageTop>
      <div className="wrap max-w-2xl py-12 lg:py-16">
        <Suspense fallback={<div className="min-h-[30rem]" />}>
          <WithdrawForm />
        </Suspense>
        <p className="mt-10 border-t border-line pt-6 text-dim">
          Une réservation non payée s&apos;annule depuis sa page de suivi, ou par téléphone.{" "}
          <Link href={TERMS_PATH} className="link text-ink">
            Lire les conditions de vente
          </Link>
        </p>
      </div>
    </>
  );
}
