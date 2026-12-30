import { useId, type ReactNode } from "react";
import type { AdminLink } from "@/lib/admin/nav";

type GlyphName = AdminLink["icon"];

/** Le contour d'une icône d'iPhone : un coin continu, pas un simple arrondi. */
const TILE =
  "M20.5 0H39.5C45.4 0 48.3 0 51.5 1 55 2.300 57.700 5 59 8.500 60 11.700 60 14.600 60 20.500V39.500C60 45.400 60 48.300 59 51.500 57.700 55 55 57.700 51.500 59 48.300 60 45.400 60 39.500 60H20.500C14.600 60 11.700 60 8.500 59 5 57.700 2.300 55 1 51.500 0 48.300 0 45.400 0 39.500V20.500C0 14.600 0 11.700 1 8.500 2.300 5 5 2.300 8.500 1 11.700 0 14.600 0 20.500 0Z";

/** Une forme pleine par appli. Blanc : visible. Noir : en creux. Gris : estompé. */
const SHAPES: Record<GlyphName, ReactNode> = {
  home: (
    <path d="M27.300 10.600a4 4 0 0 1 5.400 0l17 15.300c1.700 1.500.6 4.300-1.600 4.300H46V45a5 5 0 0 1-5 5h-6V38.500a3 3 0 0 0-3-3h-4a3 3 0 0 0-3 3V50h-6a5 5 0 0 1-5-5V30.200h-2.100c-2.200 0-3.300-2.800-1.600-4.300Z" fill="#fff" />
  ),
  workshop: (
    <>
      <path d="M19.300 12h21.400c2.500 0 4.700 1.600 5.500 4l3 8.700c2 .9 3.300 2.900 3.300 5.200V46a3.500 3.500 0 0 1-3.500 3.500h-2.500A3.500 3.500 0 0 1 43 46v-2.500H17V46a3.500 3.500 0 0 1-3.500 3.500H11A3.500 3.500 0 0 1 7.500 46V29.900c0-2.300 1.300-4.300 3.300-5.200l3-8.700a5.800 5.800 0 0 1 5.500-4Z" fill="#fff" />
      <path d="M20.300 17h19.400c.8 0 1.500.5 1.800 1.300l2 5.700h-27l2-5.700c.3-.8 1-1.300 1.800-1.300Z" fill="#000" />
      <circle cx="16" cy="34" r="3.300" fill="#000" />
      <circle cx="44" cy="34" r="3.300" fill="#000" />
    </>
  ),
  calendar: (
    <>
      <rect x="9.500" y="11" width="41" height="39" rx="8" fill="#fff" />
      <path d="M14 23.500h32v18a4 4 0 0 1-4 4H18a4 4 0 0 1-4-4Z" fill="#000" />
      {[30, 38.500].flatMap((y) => [20.500, 30, 39.500].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="2.700" fill="#fff" />))}
    </>
  ),
  scan: (
    <>
      <path d="M10.500 20v-4.500a5 5 0 0 1 5-5H20M40 10.500h4.500a5 5 0 0 1 5 5V20M49.500 40v4.500a5 5 0 0 1-5 5H40M20 49.500h-4.500a5 5 0 0 1-5-5V40" fill="none" stroke="#fff" strokeWidth="4.400" strokeLinecap="round" />
      <path d="M20 21v18M40 21v18" stroke="#fff" strokeWidth="4.400" strokeLinecap="round" />
      <path d="M27 21v18M33 21v18" stroke="#fff" strokeWidth="2.800" strokeLinecap="round" />
    </>
  ),
  stock: (
    <>
      <path d="M27.600 9.600a5 5 0 0 1 4.800 0l15.800 8.600L30 28 11.800 18.200Z" fill="#fff" />
      <path d="M9.500 22.500 28 32.500v18.300l-15.900-8.600a5 5 0 0 1-2.600-4.400Z" fill="#b4b4b4" />
      <path d="M50.500 22.500 32 32.500v18.300l15.900-8.600a5 5 0 0 0 2.600-4.400Z" fill="#fff" />
    </>
  ),
  invoices: (
    <>
      <path d="M19 8.500h14.500L46 21v25.500a5 5 0 0 1-5 5H19a5 5 0 0 1-5-5v-33a5 5 0 0 1 5-5Z" fill="#fff" />
      <path d="M33.500 8.500V18a3 3 0 0 0 3 3H46" fill="none" stroke="#000" strokeWidth="2.600" />
      <path d="M21.500 30h17M21.500 36.500h17M21.500 43h9" stroke="#000" strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  products: (
    <>
      <path d="M14 9.500h15.700a5 5 0 0 1 3.500 1.500l16.300 16.300a5 5 0 0 1 0 7L34.300 49.500a5 5 0 0 1-7 0L11 33.200a5 5 0 0 1-1.500-3.500V14A4.500 4.500 0 0 1 14 9.500Z" fill="#fff" />
      <circle cx="20.500" cy="20.500" r="4" fill="#000" />
    </>
  ),
  storage: (
    <>
      <path d="M13 9v42M47 9v42" stroke="#fff" strokeWidth="4.400" strokeLinecap="round" />
      <path d="M13 28h34M13 46h34" stroke="#fff" strokeWidth="4" />
      <rect x="18.500" y="13.500" width="12" height="12" rx="2.500" fill="#fff" />
      <rect x="33" y="17.500" width="9" height="8" rx="2" fill="#b4b4b4" />
      <rect x="18.500" y="34.500" width="9" height="9" rx="2" fill="#b4b4b4" />
      <rect x="30" y="31.500" width="12" height="12" rx="2.500" fill="#fff" />
    </>
  ),
  orders: (
    <>
      <path d="M22.500 22v-3.500a7.500 7.500 0 0 1 15 0V22" fill="none" stroke="#fff" strokeWidth="4" />
      <path d="M15.300 20.500h29.400c1.300 0 2.400 1 2.500 2.300l2 23.700a4.500 4.500 0 0 1-4.500 4.900H15.300a4.500 4.500 0 0 1-4.500-4.900l2-23.700c.1-1.300 1.200-2.300 2.500-2.300Z" fill="#fff" />
      <path d="M22.500 22v5.500M37.500 22v5.500" stroke="#000" strokeWidth="4" strokeLinecap="round" />
    </>
  ),
  customers: (
    <>
      <circle cx="24" cy="21.500" r="8.800" fill="#fff" />
      <path d="M8.800 46.200C8.800 37.600 15.600 33 24 33s15.200 4.600 15.200 13.200c0 1.500-1.200 2.600-2.600 2.600H11.400a2.600 2.600 0 0 1-2.600-2.600Z" fill="#fff" />
      <circle cx="42" cy="24" r="6.600" fill="#fff" />
      <path d="M42 34c5.800 0 10.400 3.400 10.400 9.600 0 1.200-1 2.100-2.100 2.100h-6.200c-.2-4.400-1.600-8.100-4.400-11.500.8-.1 1.500-.2 2.300-.2Z" fill="#fff" />
    </>
  ),
  suppliers: (
    <>
      <path d="M11 15h20a4 4 0 0 1 4 4v23H11a4 4 0 0 1-4-4V19a4 4 0 0 1 4-4Z" fill="#fff" />
      <path d="M38 23h6.500a4 4 0 0 1 3.300 1.800l4.500 6.700c.5.700.7 1.500.7 2.300V38a4 4 0 0 1-4 4H38Z" fill="#fff" />
      <circle cx="18.500" cy="42.500" r="7" fill="#000" />
      <circle cx="43" cy="42.500" r="7" fill="#000" />
      <circle cx="18.500" cy="42.500" r="4.600" fill="#fff" />
      <circle cx="43" cy="42.500" r="4.600" fill="#fff" />
    </>
  ),
  settings: (
    <>
      {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => (
        <rect key={angle} x="26.500" y="8.500" width="7" height="10" rx="2" fill="#fff" transform={`rotate(${angle} 30 30)`} />
      ))}
      <circle cx="30" cy="30" r="15" fill="#fff" />
      <circle cx="30" cy="30" r="6.500" fill="#000" />
    </>
  ),
};

/** Le dessin seul, dans la couleur du texte. */
export function Glyph({ name, className }: { name: GlyphName; className?: string }) {
  const id = useId();
  return (
    <svg aria-hidden viewBox="6 6 48 48" className={className}>
      <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="60" height="60">
        {SHAPES[name]}
      </mask>
      <rect width="60" height="60" fill="currentColor" mask={`url(#${id})`} />
    </svg>
  );
}

const weekday = new Intl.DateTimeFormat("fr-FR", { weekday: "short", timeZone: "Europe/Paris" });
const number = new Intl.DateTimeFormat("fr-FR", { day: "numeric", timeZone: "Europe/Paris" });

/** L'icône d'une appli. Celle du calendrier montre le jour, comme sur un téléphone. */
export function AppIcon({ name, className }: { name: GlyphName; className?: string }) {
  const id = useId();
  const now = new Date();
  return (
    <svg aria-hidden viewBox="0 0 60 60" data-icon={name} className={`app-icon ${className ?? ""}`}>
      <defs>
        <linearGradient id={`${id}t`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: "var(--tile-1)" }} />
          <stop offset="1" style={{ stopColor: "var(--tile-2)" }} />
        </linearGradient>
        <mask id={`${id}m`} maskUnits="userSpaceOnUse" x="0" y="0" width="60" height="60">
          {SHAPES[name]}
        </mask>
      </defs>
      <path d={TILE} fill={`url(#${id}t)`} />
      {name === "calendar" ? (
        <g textAnchor="middle">
          <text suppressHydrationWarning x="30" y="17.500" fontSize="10.500" fontWeight="700" fill="rgb(var(--live))">
            {weekday.format(now).replace(".", "")}
          </text>
          <text suppressHydrationWarning x="30" y="48" fontSize="33" fontWeight="400" letterSpacing="-1.500" fill="rgb(var(--ink))">
            {number.format(now)}
          </text>
        </g>
      ) : (
        <rect width="60" height="60" fill="#fff" mask={`url(#${id}m)`} transform="translate(4.200 4.200) scale(.86)" />
      )}
    </svg>
  );
}
