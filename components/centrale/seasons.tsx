import Link from "next/link";
import { SHOP_PATH } from "@/lib/sites";

const SEASONS = [
  { key: "ETE", name: "Été", text: "Une gomme ferme, qui freine court quand la route est chaude.", look: "bg-sun text-ink" },
  {
    key: "HIVER",
    name: "Hiver",
    text: "Une gomme qui reste souple dans le froid. Du 1er novembre au 31 mars, certaines communes de montagne l'exigent, ou des chaînes dans le coffre.",
    look: "on-dark bg-deep text-white",
  },
  {
    key: "QUATRE_SAISONS",
    name: "4 saisons",
    text: "Un seul jeu, rien à changer quand l'hiver arrive. Avec le flocon dans la montagne gravé sur le flanc, il compte comme un pneu hiver.",
    look: "on-dark bg-action text-white",
  },
] as const;

/** Les trois saisons, chacune sa couleur, chacune sa page de la boutique. */
export function Seasons() {
  return (
    <ul className="grid lg:grid-cols-3">
      {SEASONS.map(({ key, name, text, look }) => (
        <li key={key} className={look}>
          <Link
            href={`${SHOP_PATH}?rayon=pneus&saison=${key}`}
            className="group flex h-full flex-col px-5 py-7 sm:px-8 sm:py-10 lg:min-h-80 lg:px-12 lg:py-14"
          >
            <h3 className="title text-[clamp(2.5rem,5.4vw,5rem)]">{name}</h3>
            <p className="mb-4 mt-2 max-w-sm sm:mb-7 sm:mt-4 sm:text-lg">{text}</p>
            <span className="mt-auto font-bold underline decoration-2 underline-offset-4 group-hover:decoration-4">
              Voir les pneus {name.toLowerCase()}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
