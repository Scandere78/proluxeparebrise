import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/admin/login-form";
import { LogoSwitch } from "@/components/site/logo-switch";
import { getSession } from "@/lib/auth";

export const metadata: Metadata = { title: "Connexion au back-office", robots: { index: false, follow: false } };

export default async function LoginPage() {
  if (await getSession()) redirect("/admin");
  return (
    <main data-site="ADMIN" className="login">
      <div className="w-full max-w-md rounded-tile bg-white px-6 py-9 shadow-[0_24px_70px_rgb(11_29_54/.3)] sm:px-10">
        <LogoSwitch current={null} label="Proluxe Pare-Brise, La Centrale des Pneus et La Centrale des Pièces" className="mx-auto mb-7">
          {(site, slot) => (
            <span key={site} className={slot.className}>
              {slot.image}
            </span>
          )}
        </LogoSwitch>
        <h1 className="title title-lg text-center">Espace garage</h1>
        <p className="mb-7 mt-2 text-center text-dim">Rendez-vous, factures et produits.</p>
        <LoginForm />
        <Link href="/" className="mt-6 block py-2 text-center font-semibold text-dim hover:text-ink">
          Retour au site
        </Link>
      </div>
    </main>
  );
}
