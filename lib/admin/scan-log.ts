import { countPart } from "@/app/actions/admin-count";
import type { PartHint, WebPrice } from "@/lib/find-part";
import { toParisInput } from "@/lib/paris-time";
import type { Part } from "@/lib/storage";

/** Un code scanné sur une étagère. `sent` rattrape `scans` quand le serveur a tout reçu. */
export type Line = {
  spotId: string;
  code: string;
  scans: number;
  sent: number;
  /** Le paquet en route. Il garde son numéro et sa taille jusqu'à la réponse, même si d'autres scans arrivent. */
  batch?: { id: string; quantity: number; day: string; photo?: boolean };
  /** Vu sur une photo, pas encore envoyé : le serveur complète le compte au lieu d'additionner. */
  photo?: boolean;
  /** Boîtes scannées aujourd'hui d'après le serveur, tous téléphones réunis. */
  counted?: number;
  /** Lu sur l'étiquette, à écrire dès que la pièce est enregistrée. */
  hint?: PartHint;
  day: string;
  part?: Part;
  /** Déjà rangée ailleurs, ou refusée : attend une décision. */
  stop?: "elsewhere" | "refused";
  message?: string;
  /** La recherche du nom a eu lieu. */
  asked?: true;
  prices?: WebPrice[];
  twin?: Part;
};

const KEY = "prolux-comptage";
const NONE: Line[] = [];
const listeners = new Set<() => void>();
let lines: Line[] | null = null;
/** Mémoire du téléphone pleine : seule la page garde le compte. */
let isStored = true;
let sending: Promise<boolean> | null = null;
/** Une ligne refusée par le serveur ne doit pas bloquer les autres. Trois échecs de suite : le réseau manque. */
const MAX_FAILURES = 3;

const today = () => toParisInput(new Date()).slice(0, 10);

export const pending = ({ scans, sent }: Line) => scans - sent;

/** Le compte de la veille repart de zéro ; ce qui n'est pas parti reste. */
function load(): Line[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(saved) ? (saved as Line[]).filter((line) => pending(line) > 0 || line.day === today()) : [];
  } catch {
    return [];
  }
}

export const readLog = () => (lines ??= load());
/** Deux pages peuvent scanner à la fois : avant d'écrire, on repart de ce que l'autre a enregistré. */
const latest = () => (isStored ? (lines = load()) : readLog());
export const emptyLog = () => NONE;
export function watchLog(listener: () => void) {
  function onStorage({ key }: StorageEvent) {
    if (key !== KEY) return;
    latest();
    listener();
  }
  listeners.add(listener);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function write(next: Line[]) {
  lines = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
    isStored = true;
  } catch {
    // Le compte continue à l'écran et part quand même.
    isStored = false;
  }
  listeners.forEach((listener) => listener());
}

const isSame = (a: Line, spotId: string, code: string) => a.spotId === spotId && a.code === code;
export const findLine = (spotId: string, code: string) => readLog().find((line) => isSame(line, spotId, code));

export const patchLine = (spotId: string, code: string, change: Partial<Line>) =>
  write(latest().map((line) => (isSame(line, spotId, code) ? { ...line, ...change } : line)));

export const removeLine = (spotId: string, code: string) => write(latest().filter((line) => !isSame(line, spotId, code)));

/** Un scan de plus, remonté en tête de liste. */
export function addScan(spotId: string, code: string) {
  const all = latest();
  const line = all.find((other) => isSame(other, spotId, code));
  // Des boîtes de la veille attendent encore de partir : elles gardent leur jour.
  const next: Line = line ? { ...line, scans: line.scans + 1, day: pending(line) ? line.day : today() } : { spotId, code, scans: 1, sent: 0, day: today() };
  write([next, ...all.filter((other) => other !== line)]);
}

/** Une photo dit combien de boîtes sont là, pas combien en ajouter : elle complète le compte. Rend le nombre de boîtes en plus. */
export function addSeen(spotId: string, code: string, boxes: number) {
  const all = latest();
  const line = all.find((other) => other.spotId === spotId && (other.code === code || other.part?.barcode === code));
  const missing = boxes - Math.max(line?.scans ?? 0, line?.counted ?? 0);
  if (missing <= 0 || line?.stop) return 0;
  const next: Line = line ? { ...line, scans: line.scans + missing, day: pending(line) ? line.day : today() } : { spotId, code, scans: boxes, sent: 0, day: today(), photo: true };
  write([next, ...all.filter((other) => other !== line)]);
  return missing;
}

/** Envoie tout ce qui attend, dans l'ordre des scans. Rend faux quand il en reste : on réessaie plus tard. */
export function sendScans(): Promise<boolean> {
  // Une seule page envoie à la fois, sinon les mêmes boîtes partiraient deux fois.
  const run = async () => (navigator.locks ? await navigator.locks.request(KEY, sendAll) : await sendAll());
  return (sending ??= run().finally(() => {
    sending = null;
  }));
}

async function sendAll(): Promise<boolean> {
  const failed = new Set<string>();
  while (failed.size < MAX_FAILURES) {
    const line = latest().findLast((line) => pending(line) > 0 && !line.stop && !failed.has(line.spotId + line.code));
    if (!line) break;
    const { spotId, code } = line;
    const batch = line.batch ?? { id: crypto.randomUUID(), quantity: Math.min(pending(line), 999), day: line.day, ...(line.photo && { photo: true }) };
    patchLine(spotId, code, { batch, photo: undefined });
    try {
      const answer = await countPart(spotId, code, batch);
      const now = findLine(spotId, code);
      if (!now) continue;
      if (answer.kind === "here") patchLine(spotId, code, { sent: now.sent + batch.quantity, batch: undefined, part: answer.part, counted: answer.counted });
      else if (answer.kind === "elsewhere") patchLine(spotId, code, { part: answer.part, stop: "elsewhere" });
      else patchLine(spotId, code, { stop: "refused", message: answer.message });
    } catch {
      failed.add(spotId + code);
    }
  }
  return failed.size === 0;
}
