"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type Item = { href: string; label: string };

export function NavLinks({ items, className }: { items: readonly Item[]; className?: string }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Navigation principale" className={className}>
      {items.map(({ href, label }) => {
        const active = pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
                      >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
