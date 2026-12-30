import type { SeenPart, ShelfAnswer } from "@/app/api/piece/route";
import { loadDetector } from "@/components/admin/storage/load-detector";
import { isProductBarcode, readCode, spotNumber } from "@/lib/barcode";
import { shrink } from "@/lib/shrink-photo";

/** Au-delà, un iPhone refuse de lire l'image d'un coup. */
const MAX_READ = 4000;
const AI_SIDE = 2400;

/**
 * Tous les codes-barres d'une photo, dans le téléphone. `boxes` : chaque code et le nombre de boîtes vues.
 * `labels` : les étiquettes d'étagère. Les EAN à huit chiffres sont laissés : sur une image entière, un décor en imite trop facilement un.
 */
export async function readPhotoCodes(file: File) {
  const [detector, photo] = await Promise.all([loadDetector(["ean_13", "upc_a"]), createImageBitmap(file, { imageOrientation: "from-image" })]);
  const scale = Math.min(1, MAX_READ / Math.max(photo.width, photo.height));
  const image = scale < 1 ? await createImageBitmap(photo, { resizeWidth: Math.round(photo.width * scale), resizeHeight: Math.round(photo.height * scale), resizeQuality: "high" }) : photo;
  try {
    const boxes = new Map<string, number>();
    const labels = new Set<number>();
    for (const { rawValue } of await detector.detect(image)) {
      const code = readCode(rawValue);
      const label = spotNumber(code);
      if (label !== null) labels.add(label);
      else if (isProductBarcode(code)) boxes.set(code, (boxes.get(code) ?? 0) + 1);
    }
    return { boxes, labels: [...labels] };
  } finally {
    image.close();
    photo.close();
  }
}

async function post<T>(to: string, body: FormData): Promise<T> {
  const response = await fetch(to, { method: "POST", body }).catch(() => null);
  const data: (T & { message?: string }) | null = (await response?.json().catch(() => null)) ?? null;
  if (!response?.ok || !data) throw new Error(data?.message ?? "La photo n'est pas partie. Vérifiez la connexion, puis reprenez-la.");
  return data;
}

/** Garde la photo sur l'étagère et rend son identifiant. */
export async function saveShelfPhoto(spotId: string, file: File) {
  const body = new FormData();
  body.set("photo", await shrink(file), "etagere.jpg");
  return (await post<{ id: string }>(`/admin/etageres/${spotId}`, body)).id;
}

/** Les articles que l'IA lit sur la photo. */
export async function askShelf(file: File): Promise<SeenPart[]> {
  const body = new FormData();
  body.set("etagere", "1");
  body.set("photo", await shrink(file, AI_SIDE), "etagere.jpg");
  const answer = await post<ShelfAnswer>("/api/piece", body);
  return "seen" in answer ? answer.seen : [];
}
