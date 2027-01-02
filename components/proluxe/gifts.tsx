import { Fragment } from "react";
import { GIFTS } from "@/lib/proluxe-content";

/** L'offre du flyer : la franchise d'un côté, le cadeau au choix de l'autre. */
export function Gifts() {
  return (
    <section className="gifts">
      <div className="wrap">
        <h2 className="title title-lg text-center">
          Pare-brise remplacé&nbsp;?
          <br />
          Choisissez votre cadeau
        </h2>
        <ul>
          {GIFTS.map(({ big, small }, index) => (
            <Fragment key={small}>
              {index > 0 && (
                <li aria-hidden className="gift-or">
                  ou
                </li>
              )}
              <li className="title">
                {big}
                <span>{small}</span>
              </li>
            </Fragment>
          ))}
        </ul>
        <p className="text-center text-lg font-semibold">
          En plus de la franchise offerte. Vous repartez avec le jour même. Conditions à l&apos;atelier.
        </p>
      </div>
    </section>
  );
}
