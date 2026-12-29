"use client";

import { useEffect, useRef, useState } from "react";

type Props = { onCode: (code: string) => void; onClose: () => void };

const LOOK_EVERY_MS = 140;
/** Un code resté devant l'objectif ne compte qu'une fois : il faut l'écarter pour le relire. */
const GONE_AFTER_MS = 1500;

const explain = (error: unknown) => {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError") return "L'appareil photo est bloqué. Autorisez-le dans les réglages du navigateur, puis recommencez.";
  if (name === "NotFoundError") return "Aucun appareil photo sur cet appareil.";
  if (name === "NotReadableError") return "L'appareil photo sert déjà à une autre application.";
  return "Le lecteur n'a pas démarré. Tapez le code à la main.";
};

/** Même lecteur sur tous les téléphones : celui des navigateurs n'existe pas sur iPhone. */
async function loadDetector() {
  const { BarcodeDetector, prepareZXingModule } = await import("barcode-detector/ponyfill");
  prepareZXingModule({ overrides: { locateFile: (path, prefix) => (path.endsWith(".wasm") ? `/lecteur/${path}` : prefix + path) } });
  return new BarcodeDetector({ formats: ["ean_13", "ean_8", "upc_a", "code_128", "code_39"] });
}

export function CameraScanner({ onCode, onClose }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const report = useRef(onCode);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    report.current = onCode;
  }, [onCode]);

  useEffect(() => {
    let stopped = false;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setTimeout>;
    let candidate = "";
    let last = { code: "", at: 0 };

    async function start() {
      try {
        if (!navigator.mediaDevices) throw new DOMException("", "NotFoundError");
        const [detector, opened] = await Promise.all([
          loadDetector(),
          navigator.mediaDevices
            .getUserMedia({ audio: false, video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } } })
            .then((media) => {
              stream = media;
              // L'accord peut arriver après une panne du lecteur ou la fermeture.
              if (stopped) media.getTracks().forEach((track) => track.stop());
              return media;
            }),
        ]);
        const element = video.current;
        if (stopped || !element) return opened.getTracks().forEach((track) => track.stop());
        element.srcObject = opened;
        await element.play();
        setReady(true);

        const look = async () => {
          if (stopped) return;
          const [found] = element.readyState >= 2 ? await detector.detect(element) : [];
          if (stopped) return;
          const now = Date.now();
          const code = found?.rawValue ?? "";
          if (code && code === last.code && now - last.at < GONE_AFTER_MS) last.at = now;
          // Deux lectures identiques de suite : une image floue peut donner un faux code.
          else if (code && code === candidate) {
            last = { code, at: now };
            navigator.vibrate?.(60);
            report.current(code);
          }
          candidate = code;
          timer = setTimeout(() => look().catch(fail), LOOK_EVERY_MS);
        };
        await look();
      } catch (reason) {
        fail(reason);
      }
    }
    function fail(reason: unknown) {
      stream?.getTracks().forEach((track) => track.stop());
      if (!stopped) setError(explain(reason));
      stopped = true;
    }

    start();
    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  return (
    <div className="scan-camera">
      {error ? (
        <p role="alert" className="px-5 py-8 font-semibold">
          {error}
        </p>
      ) : (
        <>
          <video ref={video} muted playsInline aria-label="Image de l'appareil photo" />
          {ready ? <span aria-hidden className="scan-line" /> : <p className="absolute inset-0 grid place-items-center">Ouverture de l&apos;appareil photo</p>}
        </>
      )}
      <button type="button" onClick={onClose} className="absolute right-2 top-2 min-h-11 rounded bg-ink/80 px-4 font-semibold hover:bg-ink">
        Fermer
      </button>
    </div>
  );
}
