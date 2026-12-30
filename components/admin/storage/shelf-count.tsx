"use client";

import { Camera, ChevronRight, Minus, Plus, ScanBarcode, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { dropCounted, joinPart, namePart } from "@/app/actions/admin-count";
import { moveOne, openPart, placePart } from "@/app/actions/admin-storage";
import { setPrice, type AdminResult } from "@/app/actions/admin";
import type { SeenPart } from "@/app/api/piece/route";
import { attempt } from "@/components/admin/attempt";
import { useAnnounce } from "@/components/admin/notice";
import { sendPhoto } from "@/components/admin/send-photo";
import { askPart } from "@/components/admin/storage/ask-part";
import { beep } from "@/components/admin/storage/beep";
import { Cabinets } from "@/components/admin/storage/cabinets";
import { CameraScanner } from "@/components/admin/storage/camera-scanner";
import { askShelf, readPhotoCodes, saveShelfPhoto } from "@/components/admin/storage/shelf-photo";
import { useScannerKeys } from "@/components/admin/storage/use-scanner-keys";
import { addScan, addSeen, emptyLog, findLine, patchLine, pending, readLog, removeLine, sendScans, watchLog, type Line } from "@/lib/admin/scan-log";
import { compact, isProductBarcode, readCode, spotCode, spotNumber } from "@/lib/barcode";
import { formatEuros, productLabel } from "@/lib/format";
import type { Cabinet, Part } from "@/lib/storage";
import { UNNAMED } from "@/lib/unnamed";

/** L'offre gratuite accepte dix recherches par minute. */
const ASK_EVERY_MS = 7000;
const LIMIT_PAUSE_MS = 65_000;
const RETRY_MS = 5000;

/** La quantité à l'écran : le stock connu, plus les boîtes pas encore envoyées. */
const shown = (line: Line) => (line.part?.stock ?? 0) + pending(line);

/** Écrit le nom lu sur l'étiquette, une fois la pièce enregistrée. */
async function writeHint({ spotId, code, part, hint }: Line) {
  if (!part || !hint) return;
  const named = await namePart(part.id, hint);
  patchLine(spotId, code, { asked: true, hint: undefined, prices: hint.prices, part: named.part ?? part, twin: named.twin ?? undefined });
}

/** `open` : l'étagère touchée sur le tableau de bord. */
type Props = { cabinets: Cabinet[]; canSearch: boolean; open?: number };
type Shelf = Cabinet["shelves"][number] & { cabinet: string };
type Aim = { spotId: string; code: string; part: Part } | "label" | "shelf";

/** Une étagère ouverte, puis ses boîtes scannées l'une après l'autre. Rien à valider : chaque scan est gardé. */
export function ShelfCount({ cabinets, canSearch, open }: Props) {
  const lines = useSyncExternalStore(watchLog, readLog, emptyLog);
  const shelves: Shelf[] = cabinets.flatMap(({ name, shelves }) => shelves.map((shelf) => ({ ...shelf, cabinet: name })));
  const [spotId, setSpotId] = useState<string | null>(() => shelves.find(({ number }) => number === open)?.id ?? null);
  const [camera, setCamera] = useState(false);
  const [offline, setOffline] = useState(false);
  const [busy, setBusy] = useState("");
  /** Lus par l'IA sur la photo, sans code-barres : une personne confirme chacun. */
  const [seen, setSeen] = useState<{ spotId: string; parts: SeenPart[] } | null>(null);
  const router = useRouter();
  const field = useRef<HTMLInputElement>(null);
  const photo = useRef<HTMLInputElement>(null);
  const aim = useRef<{ target: Aim; resume: boolean } | null>(null);
  const announce = useAnnounce();
  useScannerKeys(field);

  const place = shelves.findIndex(({ id }) => id === spotId);
  const shelf = place < 0 ? null : shelves[place];
  const next = shelves[place + 1];
  const here = lines.filter((line) => line.spotId === spotId);
  const waiting = lines.filter((line) => pending(line) > 0 && !line.stop).length;
  const boxes = here.reduce((sum, line) => sum + (line.stop ? 0 : shown(line)), 0);

  const flush = () => void sendScans().then((ok) => setOffline(!ok));

  // Ce qui n'est pas parti repart seul, même après avoir rouvert la page.
  useEffect(() => {
    const send = () => void sendScans().then((ok) => setOffline(!ok));
    const first = setTimeout(send);
    const timer = setInterval(send, RETRY_MS);
    window.addEventListener("online", send);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      window.removeEventListener("online", send);
    };
  }, []);

  // Les noms se cherchent un par un, derrière les scans.
  useEffect(() => {
    if (!canSearch) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    async function look() {
      let pause = ASK_EVERY_MS;
      const read = readLog().find(({ part, hint, stop }) => part && hint && !stop);
      if (read) await writeHint(read).catch(() => undefined);
      const line = readLog().findLast(({ part, asked, code, stop }) => part?.name === UNNAMED && !asked && !stop && isProductBarcode(code));
      if (line?.part) {
        const { spotId, code, part } = line;
        const answer = await askPart({ code });
        if (stopped) return;
        try {
          if ("hint" in answer) {
            const named = await namePart(part.id, answer.hint);
            patchLine(spotId, code, { asked: true, prices: answer.hint.prices, part: named.part ?? part, twin: named.twin ?? undefined });
          } else if (answer.retry) pause = LIMIT_PAUSE_MS;
          else patchLine(spotId, code, { asked: true });
        } catch {
          // Coupure entre la recherche et l'enregistrement : la recherche reste en mémoire, on repassera.
        }
      }
      if (!stopped) timer = setTimeout(() => void look(), pause);
    }
    timer = setTimeout(() => void look(), 500);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [canSearch]);

  function openShelf(id: string) {
    setSpotId(id);
    window.scrollTo({ top: 0 });
  }

  function read(raw: string) {
    const code = readCode(raw);
    if (code.length < 3) return announce({ ok: false, message: "Code trop court." });
    const label = spotNumber(code);
    if (label !== null) {
      const scanned = shelves.find(({ number }) => number === label);
      beep(scanned ? "shelf" : "no");
      return scanned ? openShelf(scanned.id) : announce({ ok: false, message: "Cette étiquette n'est pas dans les armoires de ce garage." });
    }
    if (!spotId) {
      beep("no");
      return announce({ ok: false, message: "Choisissez d'abord l'étagère." });
    }
    addScan(spotId, code);
    beep("yes");
    flush();
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const typed = field.current?.value.trim();
    if (!typed) return;
    field.current!.value = "";
    read(typed);
  }

  /** Corrige la quantité à la main, une fois les scans en attente bien comptés. */
  async function step({ spotId, code }: Line, by: 1 | -1) {
    setBusy(code);
    const sent = await sendScans();
    setOffline(!sent);
    const line = findLine(spotId, code);
    if (!line?.part || line.stop || pending(line)) {
      announce({ ok: false, message: "Pas de réseau. Les scans partent d'abord, corrigez ensuite." });
      return setBusy("");
    }
    const part = line.part;
    const result: AdminResult & { part?: Part } = await attempt(() => moveOne(part.id, by, part.stock));
    if (result.part) patchLine(spotId, code, { part: result.part, counted: undefined });
    if (!result.ok) announce(result);
    setBusy("");
  }

  async function drop(line: Line) {
    if (line.part && line.stop !== "elsewhere") {
      const { id, stock } = line.part;
      const result = await attempt(() => dropCounted(id, stock));
      if (!result.ok) return announce(result);
    }
    removeLine(line.spotId, line.code);
  }

  /** La même référence sur deux étagères : on la garde à un seul endroit, avec tout son stock. */
  async function gather(line: Line) {
    const { part, spotId, code } = line;
    if (!part?.spot) return;
    setBusy(code);
    const from = part.spot.id;
    const result: AdminResult & { part?: Part } = await attempt(() => placePart(part.id, spotId, from));
    if (result.ok && result.part) {
      patchLine(spotId, code, { stop: undefined, part: result.part });
      flush();
    } else announce(result);
    setBusy("");
  }

  async function join(line: Line) {
    const { part, twin } = line;
    if (!part || !twin) return;
    setBusy(line.code);
    const result: AdminResult & { part?: Part } = await attempt(() => joinPart(part.id, twin.id));
    if (result.part) patchLine(line.spotId, line.code, { part: result.part, twin: undefined, counted: undefined });
    announce(result);
    setBusy("");
  }

  async function take(line: Line, cents: number) {
    const { part } = line;
    if (!part) return;
    const result = await attempt(() => setPrice(part.id, part.priceCents, cents));
    if (result.ok) patchLine(line.spotId, line.code, { part: { ...part, priceCents: cents } });
    else announce(result);
  }

  /** Le téléphone ne prête son objectif qu'à un seul à la fois : le lecteur s'arrête, puis reprend. */
  function shoot(target: Aim) {
    aim.current = { target, resume: camera };
    setCamera(false);
    photo.current?.click();
  }

  async function taken(file: File | undefined) {
    const shot = aim.current;
    aim.current = null;
    if (shot?.resume) setCamera(true);
    if (!shot || !file) return;
    if (shot.target === "shelf") return readShelf(file);
    if (shot.target !== "label") return attach(shot.target, file);
    if (!spotId) return;
    // Pas de code-barres : la référence lue sur l'étiquette sert de code.
    setBusy("label");
    const answer = await askPart({ photo: file });
    setBusy("");
    if (!("hint" in answer)) return announce({ ok: false, message: answer.message });
    const code = readCode(answer.hint.reference);
    if (code.length < 3) return announce({ ok: false, message: "Référence illisible. Tapez-la dans le champ." });
    addScan(spotId, code);
    patchLine(spotId, code, { hint: answer.hint });
    beep("yes");
    const sent = await sendScans();
    setOffline(!sent);
    const line = findLine(spotId, code);
    if (!line?.part) return announce({ ok: false, message: "Pas de réseau. L'étiquette est gardée, la photo sera à reprendre." });
    if (line.stop) return;
    await writeHint(line).catch(() => undefined);
    if (!line.part.images.length) await attach({ spotId, code, part: line.part }, file);
  }

  /** Une photo de l'étagère : chaque code-barres lu dessus compte comme un scan, et la photo reste sur l'étagère. */
  async function readShelf(file: File) {
    setBusy("shelf");
    setSeen(null);
    try {
      const { boxes, labels } = await readPhotoCodes(file).catch(() => {
        throw new Error("Cette photo est illisible. Reprenez-la.");
      });
      const labelled = shelves.filter(({ number }) => labels.includes(number));
      if (labelled.length > 1) throw new Error("Plusieurs étagères sur la photo. Prenez-les une par une, de plus près.");
      if (labels.length && !labelled.length) throw new Error("L'étiquette sur la photo n'est pas à ce garage. Changez de garage, puis reprenez la photo.");
      const target = labelled[0] ?? shelf;
      if (!target) throw new Error("Touchez d'abord l'étagère, ou cadrez aussi son étiquette.");
      if (target.id !== spotId) openShelf(target.id);
      // Une photo reprise, ou des boîtes déjà scannées : elles ne comptent pas deux fois.
      const added = [...boxes].reduce((sum, [code, count]) => sum + addSeen(target.id, code, count), 0);
      if (boxes.size) beep("yes");
      const [sent] = await Promise.all([sendScans(), saveShelfPhoto(target.id, file)]);
      setOffline(!sent);
      router.refresh();
      const total = [...boxes.values()].reduce((sum, count) => sum + count, 0);
      const read = `${total} ${total > 1 ? "codes-barres lus" : "code-barres lu"}, ${added ? `${added} ${added > 1 ? "boîtes ajoutées" : "boîte ajoutée"}` : "tout était déjà compté"}`;
      announce({
        ok: true,
        message: `Photo gardée en ${spotCode(target)}. ${total ? read : "Aucun code-barres lisible"}.`,
      });
      if (!canSearch) return;
      const parts = await askShelf(file);
      const counts = readLog().filter((line) => line.spotId === target.id);
      const isCounted = ({ reference, known }: SeenPart) =>
        counts.some(({ code, part }) => (known && part?.id === known.id) || [code, part?.reference ?? ""].some((one) => compact(one) === compact(reference)));
      setSeen({ spotId: target.id, parts: parts.filter((part) => !isCounted(part)) });
    } catch (error) {
      announce({ ok: false, message: error instanceof Error ? error.message : "La photo n'a pas pu être lue." });
    } finally {
      setBusy("");
    }
  }

  function keep(part: SeenPart) {
    if (!seen) return;
    const code = readCode(part.known?.barcode ?? part.known?.reference ?? part.reference);
    addScan(seen.spotId, code);
    if (!part.known) patchLine(seen.spotId, code, { hint: { name: part.name, brand: part.brand, reference: part.reference, prices: [] } });
    setSeen({ ...seen, parts: seen.parts.filter((other) => other !== part) });
    beep("yes");
    flush();
  }

  async function attach({ spotId, code, part }: Exclude<Aim, string>, file: File) {
    setBusy(code);
    try {
      await sendPhoto(part.id, file);
      const { part: fresh }: AdminResult & { part?: Part } = await attempt(() => openPart(part.id));
      if (fresh) patchLine(spotId, code, { part: fresh });
    } catch (error) {
      announce({ ok: false, message: error instanceof Error ? error.message : "L'envoi a échoué, réessayez." });
    }
    setBusy("");
  }

  // React ne connaît pas l'annulation d'un choix de fichier : on l'écoute ici, pour rouvrir le lecteur.
  useEffect(() => {
    const input = photo.current;
    const onCancel = () => void taken(undefined);
    input?.addEventListener("cancel", onCancel);
    return () => input?.removeEventListener("cancel", onCancel);
  });

  return (
    <div className="count-page">
      <div className="count-tools">
        {shelf ? (
          <div className="count-shelf">
            <b>{spotCode(shelf)}</b>
            <p>
              <span className="block font-semibold tabular-nums">
                {boxes} {boxes > 1 ? "boîtes" : "boîte"}, {here.length} {here.length > 1 ? "références" : "référence"}
              </span>
              <button type="button" onClick={() => setSpotId(null)} className="min-h-9 underline">
                Changer d&apos;étagère
              </button>
            </p>
            {next && (
              <button type="button" onClick={() => openShelf(next.id)} className="count-next">
                {spotCode(next)}
                <ChevronRight aria-hidden className="size-5" />
                <span className="sr-only">Étagère suivante</span>
              </button>
            )}
          </div>
        ) : (
          <p className="text-lg font-bold">Quelle étagère ?</p>
        )}
        {camera ? (
          <CameraScanner onCode={read} onClose={() => setCamera(false)} />
        ) : (
          <button
            type="button"
            onClick={() => {
              beep("ready");
              setCamera(true);
            }}
            className="btn btn-action w-full"
          >
            <ScanBarcode aria-hidden className="size-5" />
            Scanner boîte par boîte
          </button>
        )}
        <button type="button" disabled={busy === "shelf"} onClick={() => shoot("shelf")} className="btn btn-line w-full">
          <Camera aria-hidden className="size-5" />
          {busy === "shelf" ? "Lecture de la photo" : shelf?.photo ? "Reprendre l'étagère en photo" : "Prendre l'étagère en photo"}
        </button>
        <form onSubmit={submit} className="flex gap-2">
          <input ref={field} aria-label="Code-barres ou référence" placeholder="Code ou référence" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={80} className="field min-w-0" />
          <button type="submit" className="btn btn-line">
            Ajouter
          </button>
        </form>
        {shelf && canSearch && (
          <button type="button" disabled={busy === "label"} onClick={() => shoot("label")} className="min-h-11 text-left underline">
            {busy === "label" ? "Lecture de l'étiquette" : "Pas de code-barres ? Photographiez l'étiquette"}
          </button>
        )}
        <p role="status" className={offline && waiting ? "font-bold" : "sr-only"}>
          {offline && waiting ? `Pas de réseau. ${waiting} ${waiting > 1 ? "références gardées" : "référence gardée"} dans ce téléphone, elles partiront seules.` : here[0] ? `${here[0].part ? productLabel(here[0].part) : here[0].code}, ${shown(here[0])}` : ""}
        </p>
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
            void taken(file);
          }}
        />
      </div>

      {!shelf ? (
        <Cabinets cabinets={cabinets} placing={false} onOpen={(number) => openShelf(shelves.find((other) => other.number === number)!.id)} />
      ) : (
        <div className="count-list">
        {shelf.photo && (
          <a href={`/admin/etageres/${shelf.photo}`} target="_blank" rel="noreferrer" className="count-shot">
            {/* Photo privée, déjà réduite : le service d'images de Next n'y a pas accès. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/admin/etageres/${shelf.photo}`} alt={`Étagère ${spotCode(shelf)}, voir la photo en grand`} />
          </a>
        )}
        {seen?.spotId === shelf.id && seen.parts.length > 0 && (
          <section aria-label="Vu sur la photo" className="count-seen">
            <h2 className="font-bold">Lu sans code-barres, à confirmer</h2>
            <ul>
              {seen.parts.map((part) => (
                <li key={part.reference}>
                  <p className="min-w-0">
                    <b className="block truncate">{part.known ? productLabel(part.known) : [part.brand, part.name].filter(Boolean).join(" ") || UNNAMED}</b>
                    <span className="text-dim">
                      {part.reference}, {part.known ? "déjà dans vos produits" : "nouveau"}
                    </span>
                  </p>
                  <button type="button" onClick={() => keep(part)} aria-label={`Ajouter ${part.reference}`} className="act">
                    Ajouter
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
        {here.length === 0 && (
          <p className="count-none">
            {shelf.parts ? `${shelf.parts} ${shelf.parts > 1 ? "références déjà rangées" : "référence déjà rangée"} ici. ` : ""}Scannez la première boîte, ou prenez l&apos;étagère en photo : ses codes-barres se lisent d&apos;un coup.
          </p>
        )}
        <ul className="count-lines">
          {here.map((line) => (
            <CountLine
              key={line.code}
              line={line}
              busy={busy === line.code}
              searching={canSearch && isProductBarcode(line.code)}
              onPhoto={() => line.part && shoot({ spotId: line.spotId, code: line.code, part: line.part })}
              onStep={(by) => void step(line, by)}
              onDrop={() => void drop(line)}
              onGather={() => void gather(line)}
              onJoin={() => void join(line)}
              onTake={(cents) => void take(line, cents)}
            />
          ))}
        </ul>
        </div>
      )}
    </div>
  );
}

type LineProps = {
  line: Line;
  busy: boolean;
  searching: boolean;
  onPhoto: () => void;
  onStep: (by: 1 | -1) => void;
  onDrop: () => void;
  onGather: () => void;
  onJoin: () => void;
  onTake: (cents: number) => void;
};

function CountLine({ line, busy, searching, onPhoto, onStep, onDrop, onGather, onJoin, onTake }: LineProps) {
  const { part, code, stop, twin } = line;
  const named = part && part.name !== UNNAMED;
  const price = line.prices?.[0];
  return (
    <li data-stop={stop}>
      <button type="button" onClick={onPhoto} disabled={!part || busy || Boolean(stop)} aria-label="Prendre en photo" className="count-photo">
        {part?.images[0] ? <Image src={`/media/${part.images[0].id}`} alt="" fill sizes="56px" className="object-cover" /> : <Camera aria-hidden className="size-5" />}
      </button>
      <div className="min-w-0">
        {named ? (
          <Link href={`/admin/produits/${part.id}`} className="block font-bold leading-snug underline-offset-4 hover:underline">
            {productLabel(part)}
          </Link>
        ) : (
          <p className="font-bold leading-snug">{!part ? "Envoi" : searching && !line.asked ? "Recherche du nom" : UNNAMED}</p>
        )}
        <p className="break-words tabular-nums text-dim">
          {[part?.reference, code === part?.reference ? "" : code].filter(Boolean).join(", ")}
          {part && part.priceCents > 0 && <b className="text-ink">, {formatEuros(part.priceCents)}</b>}
        </p>
        {part && !stop && line.counted !== undefined && line.counted < part.stock && (
          <p>
            {line.counted} {line.counted > 1 ? "comptées" : "comptée"} sur {part.stock} en stock
          </p>
        )}
        {stop === "refused" && <p className="font-semibold">{line.message}</p>}
        {stop === "elsewhere" && part?.spot && (
          <p>
            Déjà en {spotCode(part.spot)}, {part.stock} en stock.{" "}
            <button type="button" disabled={busy} onClick={onGather} className="min-h-11 font-bold underline">
              Tout mettre ici
            </button>
          </p>
        )}
        {twin && !stop && (
          <button type="button" disabled={busy} onClick={onJoin} className="min-h-11 text-left font-bold underline">
            Déjà en fiche : {twin.reference}. Réunir les deux
          </button>
        )}
        {part && !stop && part.priceCents === 0 && price && (
          <p>
            Vu à {formatEuros(price.cents)} sur{" "}
            <a href={price.url} target="_blank" rel="noreferrer" className="underline">
              {price.shop}
            </a>
            , à vérifier.{" "}
            <button type="button" onClick={() => onTake(price.cents)} className="min-h-11 font-bold underline">
              Prendre ce prix
            </button>
          </p>
        )}
      </div>
      {stop ? (
        <button type="button" aria-label="Retirer la ligne" onClick={onDrop} className="count-key">
          <X aria-hidden className="size-5" />
        </button>
      ) : (
        <div role="group" aria-label={`Quantité, ${code}`} className="count-amount">
          {part?.stock === 1 && !named && !pending(line) ? (
            <button type="button" aria-label="Retirer la ligne" disabled={busy} onClick={onDrop} className="count-key">
              <X aria-hidden className="size-5" />
            </button>
          ) : (
            <button type="button" aria-label="Une de moins" disabled={!part || busy || part.stock === 0} onClick={() => onStep(-1)} className="count-key">
              <Minus aria-hidden className="size-5" />
            </button>
          )}
          <b>{shown(line)}</b>
          <button type="button" aria-label="Une de plus" disabled={!part || busy} onClick={() => onStep(1)} className="count-key">
            <Plus aria-hidden className="size-5" />
          </button>
        </div>
      )}
    </li>
  );
}
