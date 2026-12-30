"use client";

import { Camera } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { addPart, linkBarcode, moveOne, openPart, placePart, scan } from "@/app/actions/admin-storage";
import type { AdminResult } from "@/app/actions/admin";
import { attempt } from "@/components/admin/attempt";
import type { Category } from "@/components/admin/category-field";
import { useAnnounce } from "@/components/admin/notice";
import type { PartAnswer } from "@/app/api/piece/route";
import { sendPhoto } from "@/components/admin/send-photo";
import { askPart } from "@/components/admin/storage/ask-part";
import { Cabinets } from "@/components/admin/storage/cabinets";
import { CameraScanner } from "@/components/admin/storage/camera-scanner";
import { NewPart } from "@/components/admin/storage/new-part";
import { PartView } from "@/components/admin/storage/part-view";
import { useScannerKeys } from "@/components/admin/storage/use-scanner-keys";
import { WebPrices } from "@/components/admin/storage/web-prices";
import { compact, isProductBarcode, readCode, spotBarcode, spotCode } from "@/lib/barcode";
import { productLabel } from "@/lib/format";
import type { Cabinet, Part, Spot } from "@/lib/storage";

type View =
  | { kind: "idle" }
  | { kind: "part"; part: Part; waiting: boolean }
  | { kind: "parts"; parts: Part[]; more: boolean }
  | { kind: "spot"; spot: Spot; parts: Part[] }
  | { kind: "unknown"; code: string }
  | { kind: "new"; reference: string };

/** `barcode` : un code scanné que personne ne connaît encore, à rattacher à la pièce qu'on cherche ensuite. */
type State = { view: View; barcode: string | null };

const hasMouse = () => window.matchMedia("(pointer: fine)").matches;

/** « filt » oublié dans le champ, puis un scan : seul le code compte. */
function dropLeftover(raw: string) {
  const code = /\D(\d{13})$/.exec(raw.trim())?.[1];
  return code && isProductBarcode(code) ? code : raw;
}

type Props = { cabinets: Cabinet[]; categories: Category[]; start: Part | null; queue: { parts: Part[]; total: number }; canSearch: boolean };

export function StoragePad({ cabinets, categories, start, queue: toStore, canSearch }: Props) {
  const [state, setState] = useState<State>({ view: start ? { kind: "part", part: start, waiting: !start.spot } : { kind: "idle" }, barcode: null });
  const [camera, setCamera] = useState(false);
  const [sending, setSending] = useState<string[]>([]);
  const photo = useRef<HTMLInputElement>(null);
  /** La pièce photographiée : un scan peut en afficher une autre avant la fin de la prise de vue.
      Le téléphone ne prête son objectif qu'à un seul à la fois : le lecteur s'arrête, puis reprend. */
  const aim = useRef<{ part: Part; resume: boolean } | null>(null);
  const [jobs, setJobs] = useState(0);
  const now = useRef(state);
  const searched = useRef(new Set<string>());
  const line = useRef(Promise.resolve());
  const field = useRef<HTMLInputElement>(null);
  const announce = useAnnounce();
  const { view, barcode } = state;
  /** Ce qu'internet dit de chaque code scanné. Vide tant que la réponse n'est pas là. */
  const [answers, setAnswers] = useState<Record<string, PartAnswer | null>>({});
  const found = barcode ? answers[barcode] : undefined;

  async function search(code: string) {
    setAnswers((all) => ({ ...all, [code]: null }));
    const answer = await askPart({ code });
    setAnswers((all) => ({ ...all, [code]: answer }));
  }
  /** « A9 » mal tapé ne fait pas perdre la pièce qu'on a en main ; la référence « OC 90 » d'une autre boîte, si. */
  const looksLikeShelf = (code: string) => cabinets.some(({ name }) => new RegExp(`^${name}\\d{1,2}$`).test(compact(code)));
  const placing = view.kind === "part" && view.waiting;

  function show(next: View, code: string | null = null) {
    now.current = { view: next, barcode: code };
    setState(now.current);
  }

  /** Une douchette va plus vite que le réseau : chaque geste attend la fin du précédent, aucun n'est perdu. */
  const enqueue = useCallback((job: () => Promise<void>) => {
    setJobs((count) => count + 1);
    line.current = line.current.then(job).catch(console.error).finally(() => {
      setJobs((count) => count - 1);
      if (hasMouse() && (!document.activeElement || document.activeElement === document.body)) field.current?.focus();
    });
  }, []);

  /** Affiche la pièce telle que le serveur la connaît, sans prendre la place d'une autre scannée entre-temps. */
  async function change(id: string, call: () => Promise<AdminResult & { part?: Part }>, waiting = false) {
    const result: AdminResult & { part?: Part } = await attempt(call);
    const { view: seen, barcode: orphan } = now.current;
    const shown = seen.kind === "part" && seen.part.id === id;
    if (result.part && shown) show({ kind: "part", part: result.part, waiting }, result.part.barcode ? null : orphan);
    if (!result.ok) announce({ ok: false, message: result.message });
    return result.ok ? { shown, message: result.message } : null;
  }

  async function place(part: Part, spotId: string | null) {
    const before = part.spot?.id ?? null;
    const saved = await change(part.id, () => placePart(part.id, spotId, before));
    if (!saved) return;
    announce({
      ok: true,
      message: saved.message,
      undo: () =>
        enqueue(async () => {
          const undone = await change(part.id, () => placePart(part.id, before, spotId), before === null);
          if (undone && !undone.shown) announce({ ok: true, message: `${part.reference ?? productLabel(part)} : ${undone.message}` });
        }),
    });
  }

  /** Rien n'est rangé sur un doute : la pièce affichée n'attend plus d'étagère. */
  function stopWaiting() {
    const { view: seen, barcode: orphan } = now.current;
    if (seen.kind === "part") show({ ...seen, waiting: false }, orphan);
  }

  const step = (part: Part, by: 1 | -1) =>
    enqueue(async () => {
      const { view: seen } = now.current;
      // Deux appuis rapides : le second part du stock que le premier vient d'écrire.
      const current = seen.kind === "part" && seen.part.id === part.id ? seen : { part, waiting: false };
      const next = current.part.stock + by;
      if (next < 0 || next > 9999) return;
      await change(part.id, () => moveOne(part.id, by, current.part.stock), current.waiting);
    });

  const read = (typed: string) =>
    enqueue(async () => {
      const raw = dropLeftover(typed);
      const { view: seen, barcode: orphan } = now.current;
      if (seen.kind === "new") return announce({ ok: false, message: "Terminez l'ajout de la pièce, ou annulez-le, puis scannez." });
      const waiting = seen.kind === "part" && seen.waiting ? seen.part : null;
      const found = await attempt(() => scan(raw, waiting !== null));
      if ("ok" in found) {
        stopWaiting();
        return announce(waiting ? { ok: false, message: "La réponse n'est pas arrivée. Scannez de nouveau la pièce, puis l'étagère." } : found);
      }
      // Un code scanné sans fiche reste en attente tant qu'on tape une référence ; un autre scan le remplace.
      // Huit chiffres peuvent être les deux : seule la pièce trouvée par ce code tranche.
      const code = readCode(raw);
      const scanned = isProductBarcode(code) && (code.length > 8 || (found.kind === "part" && found.part.barcode === code));
      const kept = scanned ? null : orphan;
      switch (found.kind) {
        case "nothing":
          return announce({ ok: false, message: found.message });
        case "spot":
          if (waiting && waiting.spot?.id !== found.spot.id) return place(waiting, found.spot.id);
          return show(found);
        case "part":
          return show({ kind: "part", part: found.part, waiting: !found.part.spot && kept === null }, kept);
        case "parts":
          return show(found, kept);
        case "unknown":
          if (found.isBarcode && (scanned || !orphan)) {
            if (canSearch && !searched.current.has(found.code)) {
              searched.current.add(found.code);
              void search(found.code);
            }
            return show({ kind: "unknown", code: found.code }, found.code);
          }
          if (waiting && looksLikeShelf(found.code)) return announce({ ok: false, message: `Rien ne s'appelle « ${found.code} ».` });
          return show({ kind: "unknown", code: found.code }, kept);
      }
    });

  useEffect(() => {
    if (hasMouse()) field.current?.focus();
  }, []);

  useScannerKeys(field);

  const pick = ({ id }: Part) =>
    enqueue(async () => {
      const { part, ...result }: AdminResult & { part?: Part } = await attempt(() => openPart(id));
      if (!part) return announce(result);
      const { barcode: orphan } = now.current;
      show({ kind: "part", part, waiting: !part.spot && orphan === null }, orphan);
    });
  function takePhoto(part: Part) {
    aim.current = { part, resume: camera };
    setCamera(false);
    photo.current?.click();
  }

  /** L'envoi se fait hors de la file : on scanne la suite pendant que la photo part. */
  async function sendTaken(file: File | undefined) {
    const taken = aim.current;
    aim.current = null;
    if (taken?.resume) setCamera(true);
    if (!taken || !file) return;
    await upload(taken.part, file);
  }

  async function upload(part: Part, file: File) {
    setSending((ids) => [...ids, part.id]);
    const sent = () => setSending((ids) => ids.filter((id) => id !== part.id));
    try {
      await sendPhoto(part.id, file);
    } catch (error) {
      sent();
      return announce({ ok: false, message: error instanceof Error ? error.message : "L'envoi a échoué, réessayez." });
    }
    enqueue(async () => {
      const { part: fresh }: AdminResult & { part?: Part } = await attempt(() => openPart(part.id));
      sent();
      const { view: seen, barcode: orphan } = now.current;
      if (fresh && seen.kind === "part" && seen.part.id === part.id) show({ ...seen, part: fresh }, orphan);
      else announce({ ok: true, message: `${part.reference ?? productLabel(part)} : photo ajoutée` });
    });
  }
  // React ne connaît pas l'annulation d'un choix de fichier : on l'écoute ici, pour rouvrir le lecteur.
  useEffect(() => {
    const input = photo.current;
    const onCancel = () => void sendTaken(undefined);
    input?.addEventListener("cancel", onCancel);
    return () => input?.removeEventListener("cancel", onCancel);
  });

  const link = (part: Part, code: string) => enqueue(async () => void (await change(part.id, () => linkBarcode(part.id, code), !part.spot)));
  // Dans la même file que les scans : l'étagère scannée aussitôt attend que la pièce existe.
  const add = (form: FormData, label: File | null) =>
    new Promise<AdminResult>((resolve, reject) =>
      enqueue(async () => {
        try {
          const result = await addPart(form);
          if (result.part) {
            show({ kind: "part", part: result.part, waiting: true });
            if (label) void upload(result.part, label);
          }
          resolve(result);
        } catch (error) {
          reject(error);
        }
      }),
    );

  const prompt = placing
    ? "Scannez l'étagère"
    : barcode && view.kind === "unknown"
      ? "Tapez la référence écrite sur la boîte"
      : "Scannez une pièce, ou tapez sa référence";
  const spoken = view.kind === "part"
    ? `${view.part.reference ?? ""} ${productLabel(view.part)}, ${view.part.spot ? `étagère ${spotCode(view.part.spot)}` : "pas encore rangée"}, ${view.part.stock} en stock`
    : view.kind === "spot"
      ? `Étagère ${spotCode(view.spot)}, ${view.parts.length} ${view.parts.length > 1 ? "références" : "référence"}`
      : view.kind === "parts"
        ? `${view.parts.length} pièces possibles`
        : view.kind === "unknown"
          ? `${view.code} est inconnu`
          : "";
  const lit = view.kind === "spot" ? view.spot.id : view.kind === "part" ? view.part.spot?.id : undefined;

  return (
    <div className="scan-page">
      <div className="min-w-0">
        <form
          data-scan
          onSubmit={(event) => {
            event.preventDefault();
            const input = field.current;
            if (!input?.value.trim()) return;
            read(input.value);
            input.value = "";
          }}
        >
          <label htmlFor="scan" className="mb-2 block text-lg font-bold">
            {prompt}
          </label>
          <div className={`flex gap-2 ${camera && !barcode ? "max-md:hidden" : ""}`}>
            <input
              ref={field}
              id="scan"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="search"
              maxLength={120}
              className="field min-h-14 text-lg font-semibold"
            />
            <button type="submit" className="btn btn-action min-h-14">
              Chercher
            </button>
          </div>
        </form>
        {/* Pendant la saisie, relire la boîte ferait perdre ce qui est tapé. */}
        {view.kind === "new" ? null : camera ? (
          <CameraScanner onCode={read} onClose={() => setCamera(false)} />
        ) : (
          <button type="button" onClick={() => setCamera(true)} className="btn btn-line mt-2 w-full">
            <Camera aria-hidden className="size-5" />
            Scanner avec l&apos;appareil photo
          </button>
        )}

        <input
          ref={photo}
          type="file"
          accept="image/*"
          capture="environment"
          tabIndex={-1}
          aria-hidden
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            void sendTaken(file);
          }}
        />
        <p role="status" className="sr-only">
          {spoken}
        </p>
        <div aria-busy={jobs > 0} className="scan-result">
          {view.kind === "part" && (
            <>
              <PartView
                part={view.part}
                waiting={view.waiting}
                busy={jobs > 0}
                sending={sending.includes(view.part.id)}
                onMove={() => show({ ...view, waiting: true })}
                onTakeOut={() => enqueue(() => place(view.part, null))}
                onStep={(by) => step(view.part, by)}
                onPhoto={() => takePhoto(view.part)}
              />
              {barcode && (
                <button type="button" disabled={jobs > 0} onClick={() => link(view.part, barcode)} className="btn btn-action mt-4 w-full">
                  Retenir le code {barcode} pour cette pièce
                </button>
              )}
            </>
          )}

          {view.kind === "parts" && (
            <>
              <p className="font-bold">Laquelle ?</p>
              <PartList parts={view.parts} onPick={pick} />
              {view.more && <p className="mt-3 text-dim">Il y en a d&apos;autres. Tapez un mot de plus.</p>}
            </>
          )}

          {view.kind === "spot" && (
            <>
              <div className="scan-place" data-found="">
                <b>{spotCode(view.spot)}</b>
                <span>{view.parts.length ? `${view.parts.length} ${view.parts.length > 1 ? "références" : "référence"}` : "Cette étagère est vide."}</span>
              </div>
              <PartList parts={view.parts} onPick={pick} hideSpot />
            </>
          )}

          {view.kind === "unknown" && (
            <>
              <p className="text-lg font-bold">
                {view.code === barcode ? `Le code ${view.code} n'est encore sur aucune pièce.` : `Aucune pièce ne s'appelle « ${view.code} ».`}
              </p>
              {view.code === barcode && <p className="mt-1 text-dim">Déjà dans vos produits ? Tapez sa référence, le code sera retenu pour la prochaine fois.</p>}
              {view.code === barcode && found !== undefined && (
                <div role="status" className="mt-5">
                  {found === null ? (
                    <p className="font-bold">Recherche du nom et du prix. Vous pouvez continuer à scanner.</p>
                  ) : "message" in found ? (
                    <p>
                      {found.message}{" "}
                      <button type="button" onClick={() => void search(view.code)} className="min-h-11 font-bold underline">
                        Réessayer
                      </button>
                    </p>
                  ) : (
                    <>
                      <p className="text-2xl font-bold leading-tight">{found.hint.name}</p>
                      <p className="mb-3 text-lg">{[found.hint.brand, found.hint.reference].filter(Boolean).join(" ")}</p>
                      <WebPrices prices={found.hint.prices} />
                      {found.known && (
                        <button type="button" onClick={() => found.known && pick(found.known)} className="btn btn-action mt-4 w-full">
                          Déjà dans vos produits : {found.known.reference}
                        </button>
                      )}
                    </>
                  )}
                </div>
              )}
              <button
                type="button"
                onClick={() => show({ kind: "new", reference: view.code === barcode ? "" : view.code }, barcode)}
                className={`btn mt-4 ${found && "hint" in found && !found.known ? "btn-action" : "btn-line"}`}
              >
                Ajouter cette pièce
              </button>
            </>
          )}

          {view.kind === "new" && (
            <NewPart
              barcode={barcode}
              reference={view.reference}
              hint={found && "hint" in found ? found.hint : null}
              canRead={canSearch}
              categories={categories}
              onAdd={add}
              onKnown={pick}
              onCancel={() => show({ kind: "idle" })}
            />
          )}

          {toStore.total > 0 && (view.kind === "idle" || (view.kind === "part" && !view.waiting && !barcode)) && (
            <section aria-label="Pièces à ranger" className="mt-8 border-t border-line pt-5">
              <div className="flex items-baseline justify-between gap-4">
                <h2 className="text-lg font-bold">
                  {toStore.total} {toStore.total > 1 ? "pièces à ranger" : "pièce à ranger"}
                </h2>
                {toStore.total > toStore.parts.length && (
                  <Link href="/admin/produits?statut=ranger" className="link py-2.5">
                    Tout voir
                  </Link>
                )}
              </div>
              <PartList parts={toStore.parts} onPick={pick} hideSpot />
            </section>
          )}
        </div>
      </div>
      <Cabinets cabinets={cabinets} lit={lit} placing={placing} onOpen={(number) => read(spotBarcode(number))} />
    </div>
  );
}

function PartList({ parts, onPick, hideSpot }: { parts: Part[]; onPick: (part: Part) => void; hideSpot?: boolean }) {
  const pictured = parts.some(({ images }) => images.length > 0);
  return (
    <ul className="-mx-2 mt-2 divide-y divide-line">
      {parts.map((part) => (
        <li key={part.id}>
          <button type="button" onClick={() => onPick(part)} className="flex min-h-14 w-full items-center gap-4 rounded px-2 py-2 text-left hover:bg-mist">
            {pictured && (
              <span className="relative size-14 shrink-0 overflow-hidden rounded bg-mist">
                {part.images[0] && <Image src={`/media/${part.images[0].id}`} alt="" fill sizes="56px" className="object-cover" />}
              </span>
            )}
            <span className="min-w-0 flex-1">
              <span className="row-title">{productLabel(part)}</span>
              <span className="row-detail">
                {[part.reference, `${part.stock} en stock`].filter(Boolean).join(", ")}
              </span>
            </span>
            {!hideSpot && <b className="shrink-0">{part.spot ? spotCode(part.spot) : "À ranger"}</b>}
          </button>
        </li>
      ))}
    </ul>
  );
}
