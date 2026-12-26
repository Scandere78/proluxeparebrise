import Image from "next/image";
import Link from "next/link";
import { SHOP_PATH } from "@/lib/sites";
import { productVisual } from "@/lib/visuals";

/** Les rayons en grand, reconnus à leur pièce. */
export function Aisles({ categories }: { categories: { name: string; slug: string }[] }) {
  const shelves = categories.flatMap((category) => {
    const visual = productVisual({ name: category.name, category });
    return visual ? [{ ...category, visual }] : [];
  });
  return (
    <ul className="max-lg:divide-y divide-line lg:flex lg:h-[30rem] lg:divide-x">
      {shelves.map(({ name, slug, visual }) => (
          <li key={slug} className="lg:min-w-0 lg:flex-1">
            <Link
              href={`${SHOP_PATH}?rayon=${slug}`}
              className="group relative flex h-36 items-center overflow-hidden bg-white px-6 transition-colors hover:bg-mist sm:h-44 sm:px-8 lg:h-full lg:items-start lg:px-7 lg:pt-10"
            >
              <h3 className="title relative z-10 max-w-[55%] hyphens-auto text-[1.75rem] decoration-[3px] underline-offset-[6px] group-hover:underline lg:max-w-none">
                {name}
              </h3>
              <Image
                src={visual}
                alt=""
                width={820}
                height={820}
                sizes="(min-width: 1024px) 24rem, 50vw"
                className="absolute right-4 top-1/2 h-[78%] w-[42%] -translate-y-1/2 object-contain transition-transform duration-300 ease-out group-hover:scale-105 lg:inset-x-5 lg:bottom-10 lg:top-auto lg:h-[17rem] lg:w-[calc(100%-2.5rem)] lg:translate-y-0"
              />
            </Link>
          </li>
      ))}
    </ul>
  );
}
