"use client";

import { Camera } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type ChangeEvent } from "react";
import { shrink } from "@/lib/shrink-photo";

/** Envoie des photos une par une. `to` est l'adresse qui les reçoit. */
export function PhotoUpload({ to, label }: { to: string; label: string }) {
  const router = useRouter();
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState("");

  async function send(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const files = [...(input.files ?? [])];
    if (!files.length) return;
    setSending(true);
    setMessage("");
    try {
      for (const file of files) {
        const body = new FormData();
        const photo = await shrink(file).catch(() => {
          throw new Error(`« ${file.name} » n'est pas une image lisible.`);
        });
        body.set("photo", photo, "photo.jpg");
        const response = await fetch(to, { method: "POST", body }).catch(() => {
          throw new Error("L'envoi a échoué. Vérifiez la connexion, puis recommencez.");
        });
        if (!response.ok) {
          const { message: reason } = (await response.json().catch(() => ({}))) as { message?: string };
          throw new Error(reason ?? "L'envoi a échoué, réessayez.");
        }
      }
      setMessage(files.length > 1 ? "Photos envoyées" : "Photo envoyée");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "L'envoi a échoué, réessayez.");
    } finally {
      input.value = "";
      setSending(false);
      router.refresh();
    }
  }

  return (
    <div>
      <label className="btn btn-line cursor-pointer has-[:focus-visible]:outline has-[:focus-visible]:outline-2">
        <Camera aria-hidden className="size-5" />
        {sending ? "Envoi en cours" : label}
        <input type="file" accept="image/*" multiple disabled={sending} onChange={send} className="sr-only" />
      </label>
      <p role="status" className="mt-2 text-sm font-bold">
        {message}
      </p>
    </div>
  );
}
