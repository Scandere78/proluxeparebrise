"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteImage, makeCover } from "@/app/actions/admin";
import { attempt } from "@/components/admin/attempt";
import { sendPhoto } from "@/components/admin/send-photo";

export function PhotoManager({ productId, images }: { productId: string; images: { id: string }[] }) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [pending, startTransition] = useTransition();

  function change(action: () => Promise<void>) {
    startTransition(async () => {
      const failed = await attempt(action);
      setMessage(failed ? failed.message : "");
    });
  }

  async function upload(files: File[]) {
    setSending(true);
    setMessage("");
    try {
      for (const [index, file] of files.entries()) {
        setMessage(`Photo ${index + 1} sur ${files.length}`);
        await sendPhoto(productId, file);
      }
      setMessage("Photos ajoutées");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "L'envoi a échoué, réessayez.");
    } finally {
      setSending(false);
      router.refresh();
    }
  }

  return (
    <section>
      <h2 className="title title-md">Photos</h2>
      <p className="mt-1 text-dim">La première est celle de la boutique. Huit au maximum.</p>
      {images.length > 0 && (
        <ul className={`mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4 ${pending ? "opacity-60" : ""}`}>
          {images.map(({ id }, index) => (
            <li key={id}>
              <div className="relative aspect-square overflow-hidden rounded bg-mist">
                <Image src={`/media/${id}`} alt={`Photo ${index + 1}`} fill sizes="240px" className="object-cover" />
              </div>
              <div className="flex justify-between text-sm font-bold">
                {index > 0 ? (
                  <button
                    type="button"
                    disabled={pending}
                    className="min-h-11 underline"
                    onClick={() => change(() => makeCover(id))}
                  >
                    Mettre en premier
                  </button>
                ) : (
                  <span className="flex min-h-11 items-center text-dim">Principale</span>
                )}
                <button
                  type="button"
                  disabled={pending}
                  className="min-h-11 text-action underline"
                  onClick={() => change(() => deleteImage(id))}
                >
                  Retirer
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-4">
        <label
          className={`btn btn-line cursor-pointer focus-within:outline focus-within:outline-[3px] focus-within:outline-offset-[3px] focus-within:outline-brand ${
            sending || images.length >= 8 ? "pointer-events-none opacity-60" : ""
          }`}
        >
          Ajouter des photos
          <input
            type="file"
            accept="image/*"
            multiple
            disabled={sending || images.length >= 8}
            className="sr-only"
            onChange={(event) => {
              const files = [...(event.target.files ?? [])];
              event.target.value = "";
              if (files.length) void upload(files);
            }}
          />
        </label>
        <p role="status" className="font-bold text-dim">
          {message}
        </p>
      </div>
    </section>
  );
}
