"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";

export type CarPart = "freins" | "phares" | "pneus";

const TOUR: CarPart[] = ["freins", "phares", "pneus", "freins"];
const OUT = "cubic-bezier(.22,1,.36,1)";
const FALL = "cubic-bezier(.5,0,.9,.5)";

/** Où chaque pièce se pose, en fractions de la largeur de la voiture : x, y, échelle. */
type Spot = [number, number, number];
const SPOTS: Record<"wide" | "tall", { wheel: Spot; disc: Spot; lamp: Spot }> = {
  wide: { wheel: [0.29, -0.005, 1.3], disc: [0.12, 0.01, 1.55], lamp: [-0.36, -0.13, 2.3] },
  tall: { wheel: [0.17, 0.33, 1.8], disc: [-0.2, 0.34, 2.1], lamp: [-0.22, -0.1, 1.9] },
};

/** Démonte la voiture pièce par pièce. `play` coupe le tour en cours : le dernier choix gagne toujours. */
function mechanic(car: HTMLElement, still: boolean) {
  const part = (name: string) => car.querySelector<HTMLElement>(`[data-part="${name}"]`)!;
  const [wheel, oldDisc, newDisc, oldLamp, newLamp] = ["wheel", "old-disc", "new-disc", "old-lamp", "new-lamp"].map(part);
  let turn = 0;

  const rest = (ms: number) => new Promise((resolve) => setTimeout(resolve, still ? 0 : ms));

  async function move(target: HTMLElement, [x, y, scale]: Spot, opacity: number, ms: number, rotate = 0, easing = OUT) {
    const from = getComputedStyle(target);
    const width = car.offsetWidth;
    const animation = target.animate(
      [
        { transform: from.transform, opacity: from.opacity },
        { transform: `translate(${x * width}px,${y * width}px) rotate(${rotate}deg) scale(${scale})`, opacity },
      ],
      { duration: still ? 0 : ms, easing, fill: "forwards" },
    );
    try {
      await animation.finished;
      animation.commitStyles();
      animation.cancel();
    } catch {
      // Page quittée en plein mouvement : rien à finir.
    }
  }

  async function show(name: CarPart, mine: number) {
    const spots = SPOTS[matchMedia("(orientation: portrait)").matches ? "tall" : "wide"];
    const steps: Record<CarPart, (() => Promise<unknown>)[]> = {
      freins: [
        () => move(oldDisc, [0, 0, 1], 1, 0),
        () => move(newDisc, [0.5, -0.1, 1.4], 0, 0),
        () => move(wheel, spots.wheel, 1, 620),
        () => rest(260),
        () => move(oldDisc, [0.03, 0.3, 1.1], 0, 520, 40, FALL),
        () => move(newDisc, spots.disc, 1, 760),
      ],
      phares: [
        () => move(oldLamp, [0, 0, 1], 1, 0),
        () => move(newLamp, [-0.6, -0.2, 2], 0, 0),
        () => rest(450),
        () => move(oldLamp, [-0.1, 0.3, 1.1], 0, 560, -50, FALL),
        () => move(newLamp, spots.lamp, 1, 760),
      ],
      pneus: [
        () => move(wheel, [0.1, 0.02, 1.15], 1, 350),
        () => move(wheel, [0.7, 0.1, 1.2], 0, 560, 0, FALL),
        () => move(wheel, [0.5, -0.25, 1.6], 0, 0),
        () => move(wheel, [spots.wheel[0], spots.wheel[1], spots.wheel[2] * 1.05], 1, 760),
      ],
    };
    for (const step of steps[name]) {
      if (mine !== turn) return;
      await step();
    }
  }

  async function close() {
    await Promise.all([
      move(newDisc, [0, 0, 1], 1, 420),
      move(oldDisc, [0, 0, 1], 0, 0),
      move(oldLamp, [0, 0, 1], 0, 200),
      move(newLamp, [0, 0, 1], 1, 480),
    ]);
    await move(wheel, [0, 0, 1], 1, 460);
  }

  return {
    async play(names: CarPart[]) {
      const mine = ++turn;
      for (const [index, name] of names.entries()) {
        await close();
        if (mine !== turn) return;
        await show(name, mine);
        if (mine !== turn) return;
        if (index < names.length - 1) await rest(1500);
        if (mine !== turn) return;
      }
      if (names.length === 0) await close();
    },
    stop: () => void turn++,
  };
}

/** `part` absent : la voiture fait son tour toute seule. `null` : une pièce qu'on ne sait pas montrer, tout se remonte. */
export function MiniCar({ part }: { part?: CarPart | null }) {
  const car = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const hands = mechanic(car.current!, still);
    const tour = still ? TOUR.slice(0, 1) : TOUR;
    const names = part === undefined ? tour : part ? [part] : [];
    const start = setTimeout(() => hands.play(names), part === undefined ? 650 : 0);

    let width = window.innerWidth;
    const onResize = () => {
      if (window.innerWidth === width) return; // La barre d'adresse du téléphone ne change que la hauteur.
      width = window.innerWidth;
      hands.play(names.slice(-1));
    };
    window.addEventListener("resize", onResize);
    return () => {
      clearTimeout(start);
      window.removeEventListener("resize", onResize);
      hands.stop();
    };
  }, [part]);

  return (
    <div ref={car} aria-hidden className="mini-car">
      <Image data-hero src="/heros/mini-corps.webp" alt="" fill priority sizes="(orientation: portrait) 112vw, 78vw" />
      <Piece name="old-disc" src="/pieces/disque.webp" width={609} height={759} worn />
      <Piece name="new-disc" src="/pieces/disque.webp" width={609} height={759} />
      <Piece name="wheel" src="/heros/mini-roue.webp" width={224} height={316} />
      <Piece name="old-lamp" src="/heros/mini-phare.webp" width={134} height={148} worn />
      <Piece name="new-lamp" src="/heros/mini-phare.webp" width={134} height={148} />
    </div>
  );
}

function Piece(props: { name: string; src: string; width: number; height: number; worn?: boolean }) {
  return (
    <Image
      data-part={props.name}
      src={props.src}
      alt=""
      width={props.width}
      height={props.height}
      priority
      sizes="24vw"
      className={`piece piece-${props.name.split("-").at(-1)} ${props.worn ? "worn" : ""}`}
    />
  );
}
