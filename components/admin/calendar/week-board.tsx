"use client";

import Link from "next/link";
import {
  startTransition,
  useEffect,
  useOptimistic,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { moveAppointment } from "@/app/actions/admin-shop";
import { useAnnounce } from "@/components/admin/notice";
import { clockOf, minutesOf, placeDay, shiftSlot, slotTime } from "@/lib/admin/calendar";
import { SITE_LABEL } from "@/lib/admin/labels";
import type { Site } from "@/lib/generated/prisma/enums";
import { toParisInput } from "@/lib/paris-time";

export type BoardCar = {
  id: string;
  site: Site;
  status: "NOUVEAU" | "CONFIRME" | "TERMINE";
  /** Heure de Paris, « 2026-12-26T10:00 ». Vide tant que la demande attend une réponse. */
  at: string | null;
  durationMin: number;
  title: string;
  plate: string;
  service: string;
  customer: string;
  wish: string;
};
type Place = Pick<BoardCar, "status" | "at" | "durationMin">;
type OnGrid = BoardCar & { at: string };

type Props = {
  days: string[];
  today: string;
  cars: BoardCar[];
  waiting: number;
  openHour: number;
  closeHour: number;
};

const HOUR = 64;
const STEP = 15;
const MIN_DURATION = 15;
const MAX_DURATION = 600;
/** En dessous, c'est un clic : on ouvre la fiche. */
const DRAG_THRESHOLD = 5;

const weekday = new Intl.DateTimeFormat("fr-FR", { weekday: "short", timeZone: "UTC" });
const longDay = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const noon = (day: string) => new Date(`${day}T12:00:00Z`);
const TINT = { PROLUXE: "bg-[#ffdfdf] text-[#8a0f09]", CENTRALE: "bg-[#d6eafc] text-[#00468a]" };

const isWaiting = (car: BoardCar) => car.status === "NOUVEAU";
const isOnGrid = (car: BoardCar): car is OnGrid => !isWaiting(car) && car.at !== null;
const placeOf = ({ status, at, durationMin }: Place): Place => ({ status, at, durationMin });

function subscribeToMinutes(onChange: () => void) {
  const timer = setInterval(onChange, 20_000);
  return () => clearInterval(timer);
}

/** La semaine de l'atelier. On glisse une voiture pour la déplacer, son bord bas pour l'allonger. */
export function WeekBoard({ days, today, cars: saved, waiting, openHour, closeHour }: Props) {
  const announce = useAnnounce();
  const [cars, patch] = useOptimistic(saved, (list, change: { id: string } & Place) =>
    list.map((car) => (car.id === change.id ? { ...car, ...change } : car)),
  );
  const [drag, setDrag] = useState<{ id: string; place: Place | null; x: number; y: number } | null>(null);
  const layer = useRef<HTMLDivElement>(null);
  const stopDrag = useRef<(() => void) | null>(null);
  const justDragged = useRef(false);
  const refocus = useRef<string | null>(null);
  const now = useSyncExternalStore(subscribeToMinutes, () => toParisInput(new Date()), () => null);

  // Pendant le geste, la voiture tenue est déjà à sa nouvelle place : les autres s'écartent.
  const shownCars = drag?.place ? cars.map((car) => (car.id === drag.id ? { ...car, ...drag.place } : car)) : cars;
  const onGrid = shownCars.filter(isOnGrid);
  const requests = cars.filter(isWaiting);

  // La grille ne change pas de taille sous le doigt : elle se règle sur ce qui est posé.
  const settled = cars.filter(isOnGrid).filter(({ at }) => days.includes(at.slice(0, 10)));
  const first = Math.min(openHour, ...settled.map(({ at }) => Math.floor(minutesOf(at) / 60)));
  const last = Math.min(24, Math.max(closeHour, ...settled.map((car) => Math.ceil((minutesOf(car.at) + car.durationMin) / 60))));
  const hours = Array.from({ length: last - first }, (_, index) => first + index);
  // Le dimanche ne prend de la place que s'il sert.
  const shownDays = days.filter((day, index) => index < 6 || settled.some(({ at }) => at.startsWith(day)));
  const byDay = shownDays.map((day) => ({ day, slots: placeDay(onGrid.filter(({ at }) => at.startsWith(day))) }));

  useEffect(() => () => stopDrag.current?.(), []);
  useEffect(() => {
    if (!refocus.current) return;
    layer.current?.querySelector<HTMLElement>(`[data-car="${refocus.current}"]`)?.focus();
    refocus.current = null;
  });

  function move(id: string, from: Place, to: Place) {
    if (from.at === to.at && from.durationMin === to.durationMin && from.status === to.status) return;
    startTransition(async () => {
      patch({ id, ...to });
      try {
        const result = await moveAppointment({ id, seen: movable(from), next: movable(to) });
        const message = result.ok && to.at ? `${longDay.format(noon(to.at.slice(0, 10)))}, ${clockOf(to.at)}` : result.message;
        announce({
          ok: result.ok,
          message: message.charAt(0).toUpperCase() + message.slice(1),
          undo: result.ok ? () => move(id, to, from) : undefined,
        });
      } catch {
        announce({ ok: false, message: "La réponse n'est pas arrivée. Vérifiez la connexion." });
      }
    });
  }

  function grab(event: ReactPointerEvent<HTMLElement>, car: BoardCar, mode: "move" | "resize") {
    // Au doigt, glisser fait défiler la page : la date se change dans la fiche.
    if (event.button !== 0 || event.pointerType === "touch" || car.status === "TERMINE") return;
    event.stopPropagation();
    const startX = event.clientX;
    const startY = event.clientY;
    const box = event.currentTarget.getBoundingClientRect();
    const grip = mode === "move" && isOnGrid(car) ? startY - box.top : (car.durationMin / 60) * HOUR * 0.25;
    const from = placeOf(car);
    let place: Place | null = null;
    let moving = false;

    const aim = (x: number, y: number): Place | null => {
      const area = layer.current!.getBoundingClientRect();
      const snap = (px: number) => Math.round(((px / HOUR) * 60) / STEP) * STEP;
      if (mode === "resize") {
        const top = minutesOf(car.at!);
        const end = Math.min(24 * 60, first * 60 + snap(y - area.top));
        return { ...from, durationMin: Math.max(MIN_DURATION, Math.min(MAX_DURATION, end - top)) };
      }
      const margin = 24;
      const outside = x < area.left - margin || x > area.right + margin || y < area.top - margin || y > area.bottom + margin;
      if (outside) return null;
      const column = Math.floor(((x - area.left) / area.width) * shownDays.length);
      const day = shownDays[Math.max(0, Math.min(shownDays.length - 1, column))];
      const latest = Math.max(first * 60, last * 60 - car.durationMin);
      const minutes = Math.max(first * 60, Math.min(latest, first * 60 + snap(y - area.top - grip)));
      return { status: "CONFIRME", at: `${day}T${slotTime(minutes)}`, durationMin: car.durationMin };
    };

    const onMove = (next: PointerEvent) => {
      if (!moving && Math.hypot(next.clientX - startX, next.clientY - startY) < DRAG_THRESHOLD) return;
      moving = true;
      place = aim(next.clientX, next.clientY);
      setDrag({ id: car.id, place, x: next.clientX, y: next.clientY });
    };
    const stop = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", stop);
      window.removeEventListener("keydown", onKey, true);
      stopDrag.current = null;
      setDrag(null);
      if (moving) {
        // Le clic qui suit le relâchement n'ouvre pas la fiche.
        justDragged.current = true;
        setTimeout(() => (justDragged.current = false));
      }
    };
    const onUp = () => {
      const target = place;
      stop();
      if (target) move(car.id, from, target);
    };
    const onKey = (key: globalThis.KeyboardEvent) => {
      if (key.key !== "Escape") return;
      key.preventDefault();
      stop();
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", stop);
    window.addEventListener("keydown", onKey, true);
    stopDrag.current = stop;
  }

  function onBlockKey(event: KeyboardEvent, car: OnGrid) {
    if (!event.altKey || car.status !== "CONFIRME") return;
    const vertical = { ArrowUp: -STEP, ArrowDown: STEP }[event.key] ?? 0;
    const sideways = { ArrowLeft: -1, ArrowRight: 1 }[event.key] ?? 0;
    if (!vertical && !sideways) return;
    event.preventDefault();
    const next = event.shiftKey
      ? { ...placeOf(car), durationMin: Math.max(MIN_DURATION, Math.min(MAX_DURATION, car.durationMin + vertical)) }
      : { ...placeOf(car), at: shiftSlot(car.at, sideways, vertical) };
    // Une voiture ne sort pas de la semaine affichée sans qu'on la voie partir.
    if (!days.includes(next.at!.slice(0, 10))) return;
    refocus.current = car.id;
    move(car.id, placeOf(car), next);
  }

  const held = drag && cars.find(({ id }) => id === drag.id);
  const swallowClick = (event: React.MouseEvent) => {
    if (justDragged.current) {
      event.preventDefault();
      event.stopPropagation();
    }
  };

  return (
    <div className={drag ? "cursor-grabbing select-none [&_*]:cursor-grabbing" : ""}>
      {requests.length > 0 && (
        <section className="mb-10">
          <div className="flex items-baseline justify-between gap-4">
            <h2 className="title title-md">À rappeler</h2>
            {waiting > saved.filter(isWaiting).length && (
              <Link href="/admin/rendez-vous?statut=NOUVEAU" className="link py-2">
                Voir les {waiting}
              </Link>
            )}
          </div>
          <ul className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {requests.map((car) => (
              <li key={car.id} className="min-w-0">
                <Link
                  scroll={false} href={`/admin/rendez-vous/${car.id}`}
                  draggable={false}
                  onPointerDown={(event) => grab(event, car, "move")}
                  onClickCapture={swallowClick}
                  className={`block h-full rounded-tile px-5 py-4 leading-snug md:cursor-grab ${TINT[car.site]} ${
                    drag?.id === car.id ? "opacity-40" : ""
                  }`}
                >
                  <span className="block truncate text-[1.0625rem] font-bold">{car.customer}</span>
                  <span className="block truncate">{[car.title, car.service].filter(Boolean).join(", ")}</span>
                  {car.wish && <span className="block truncate">{car.wish}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="hidden md:grid" style={{ gridTemplateColumns: "3rem minmax(0, 1fr)" }}>
        <span />
        <div className="grid pb-3" style={{ gridTemplateColumns: `repeat(${shownDays.length}, minmax(0, 1fr))` }}>
          {shownDays.map((day) => (
            <p key={day} aria-current={day === today ? "date" : undefined} className="text-center text-dim">
              <span className="first-letter:uppercase">{weekday.format(noon(day))}</span>{" "}
              <span
                className={`ml-0.5 inline-grid size-8 place-items-center rounded-full text-lg font-bold tabular-nums ${
                  day === today ? "bg-brand text-white" : "text-ink"
                }`}
              >
                {Number(day.slice(8))}
              </span>
            </p>
          ))}
        </div>
        <div aria-hidden className="text-sm tabular-nums text-dim">
          {hours.map((hour) => (
            <p key={hour} style={{ height: HOUR }}>
              <span className="relative -top-2.5">{hour} h</span>
            </p>
          ))}
        </div>
        <div ref={layer} className="relative border-b border-line" style={{ height: hours.length * HOUR }}>
          <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${shownDays.length}, minmax(0, 1fr))` }}>
            {shownDays.map((day, index) => (
              <div key={day} className={index ? "border-l border-line" : ""}>
                {hours.map((hour) => (
                  <Link
                    key={hour}
                    prefetch={false}
                    tabIndex={-1}
                    scroll={false} href={`/admin/rendez-vous/nouveau?le=${day}T${slotTime(hour * 60)}`}
                    aria-label={`Nouveau rendez-vous le ${longDay.format(noon(day))} à ${hour} h`}
                    style={{ height: HOUR }}
                    className={`block border-t border-line ${drag ? "pointer-events-none" : "hover:bg-mist"}`}
                  />
                ))}
              </div>
            ))}
          </div>

          {byDay.flatMap(({ slots }, dayIndex) =>
            slots.map(({ item: car, startMin, endMin, column, columns }) => {
              const height = ((Math.min(endMin, last * 60) - startMin) / 60) * HOUR;
              const isHeld = drag?.id === car.id;
              return (
                <div
                  key={car.id}
                  className={`board-car ${isHeld ? "z-20" : ""}`}
                  style={{
                    top: ((startMin - first * 60) / 60) * HOUR + 1,
                    height: Math.max(26, height) - 2,
                    left: `calc(${((dayIndex + column / columns) / shownDays.length) * 100}% + 3px)`,
                    width: `calc(${100 / columns / shownDays.length}% - 5px)`,
                  }}
                >
                  <Link
                    data-car={car.id}
                    scroll={false} href={`/admin/rendez-vous/${car.id}`}
                    draggable={false}
                    aria-keyshortcuts={car.status === "CONFIRME" ? "Alt+ArrowUp Alt+ArrowDown Alt+ArrowLeft Alt+ArrowRight" : undefined}
                    onPointerDown={(event) => grab(event, car, "move")}
                    onClickCapture={swallowClick}
                    onKeyDown={(event) => onBlockKey(event, car)}
                    className={`block h-full overflow-hidden rounded-lg px-2.5 text-sm leading-[1.35] ${height >= 40 ? "py-1.5" : "py-[3px]"} ${
                      car.status === "TERMINE" ? "bg-mist text-dim" : `md:cursor-grab ${TINT[car.site]}`
                    } ${isHeld ? "shadow-[0_10px_26px_rgb(20_22_40/.22)]" : ""}`}
                  >
                    <span className="block truncate font-bold">{car.title || car.plate || car.customer}</span>
                    {height >= 40 && (
                      <span className="block truncate tabular-nums">
                        {clockOf(car.at)}
                        {isHeld ? ` à ${clockOf(shiftSlot(car.at, 0, car.durationMin))}` : height < 70 && `, ${car.service}`}
                      </span>
                    )}
                    {height >= 70 && <span className="block truncate">{car.service}</span>}
                    <span className="sr-only">
                      {height < 40 && `${clockOf(car.at)}, `}
                      {car.customer}, {SITE_LABEL[car.site]}
                      {car.status === "TERMINE" && ", terminé"}
                    </span>
                  </Link>
                  {car.status === "CONFIRME" && (
                    <span
                      aria-hidden
                      onPointerDown={(event) => grab(event, car, "resize")}
                      onClickCapture={swallowClick}
                      className="absolute inset-x-0 bottom-0 h-2 cursor-ns-resize"
                    />
                  )}
                </div>
              );
            }),
          )}

          {now && shownDays.includes(now.slice(0, 10)) && minutesOf(now) >= first * 60 && minutesOf(now) <= last * 60 && (
            <span
              aria-hidden
              className="pointer-events-none absolute z-10 h-0.5 bg-ink before:absolute before:-left-1 before:-top-1 before:size-2.5 before:rounded-full before:bg-ink"
              style={{
                top: ((minutesOf(now) - first * 60) / 60) * HOUR - 1,
                left: `${(shownDays.indexOf(now.slice(0, 10)) / shownDays.length) * 100}%`,
                width: `${100 / shownDays.length}%`,
              }}
            />
          )}
        </div>
      </div>

      {held && !drag.place && (
        <p
          aria-hidden
          className={`pointer-events-none fixed z-50 max-w-56 -translate-x-1/2 -translate-y-1/2 truncate rounded-lg px-4 py-2 font-bold shadow-[0_10px_26px_rgb(20_22_40/.22)] ${TINT[held.site]}`}
          style={{ left: drag.x, top: drag.y }}
        >
          {held.title || held.customer}
        </p>
      )}

      <ol className="space-y-7 md:hidden">
        {byDay.map(({ day, slots }) => (
          <li key={day}>
            <div className="flex items-center justify-between border-b border-line">
              <h2 className={`font-bold first-letter:uppercase ${day === today ? "" : "text-dim"}`}>
                {day === today ? "Aujourd'hui" : longDay.format(noon(day))}
              </h2>
              <Link
                scroll={false} href={`/admin/rendez-vous/nouveau?le=${day}T${slotTime(openHour * 60)}`}
                aria-label={`Nouveau rendez-vous le ${longDay.format(noon(day))}`}
                className="flex min-h-11 items-center pl-4 font-semibold underline underline-offset-4"
              >
                Ajouter
              </Link>
            </div>
            {slots.length > 0 ? (
              <ul className="mt-3 space-y-2">
                {slots.map(({ item: car }) => (
                  <li key={car.id}>
                    <Link
                      scroll={false} href={`/admin/rendez-vous/${car.id}`}
                      className={`grid grid-cols-[4.25rem_1fr] rounded-xl px-4 py-3 leading-snug ${
                        car.status === "TERMINE" ? "bg-mist text-dim" : TINT[car.site]
                      }`}
                    >
                      <span className="font-bold tabular-nums">{clockOf(car.at)}</span>
                      <span className="min-w-0">
                        <span className="block truncate font-bold">{car.title || car.plate || car.customer}</span>
                        <span className="block truncate">{car.service}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="py-3 text-dim">Libre</p>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Une voiture terminée ne se déplace pas : `grab` et le clavier l'écartent avant d'arriver ici. */
function movable({ status, at, durationMin }: Place) {
  return { status: status === "NOUVEAU" ? ("NOUVEAU" as const) : ("CONFIRME" as const), at, durationMin };
}
