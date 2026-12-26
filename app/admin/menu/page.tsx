import Link from "next/link";
import { SignOut } from "@/components/admin/sign-out";
import { readGarage } from "@/lib/admin/garage";
import { adminLinks, ON_PHONE_BAR } from "@/lib/admin/nav";
import { requireAdmin } from "@/lib/auth";

/** Le reste du menu, sur téléphone. */
export default async function MenuPage() {
  await requireAdmin();
  const links = [...adminLinks(await readGarage()).slice(ON_PHONE_BAR), { href: "/", label: "Voir le site" }];
  return (
    <>
      <h1 className="title title-lg">Menu</h1>
      <ul className="mt-6 divide-y divide-line">
        {links.map(({ href, label }) => (
          <li key={href}>
            <Link href={href} className="flex min-h-16 items-center text-lg font-semibold">
              {label}
            </Link>
          </li>
        ))}
      </ul>
      <div className="mt-6">
        <SignOut />
      </div>
    </>
  );
}
