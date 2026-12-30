import type { BarcodeFormat } from "barcode-detector/ponyfill";

/** Même lecteur sur tous les téléphones : celui des navigateurs n'existe pas sur iPhone. */
export async function loadDetector(formats: BarcodeFormat[]) {
  const { BarcodeDetector, prepareZXingModule } = await import("barcode-detector/ponyfill");
  prepareZXingModule({ overrides: { locateFile: (path, prefix) => (path.endsWith(".wasm") ? `/lecteur/${path}` : prefix + path) } });
  return new BarcodeDetector({ formats });
}
