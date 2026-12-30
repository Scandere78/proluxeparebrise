"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { readInvoiceSentence } from "@/app/actions/admin-invoices";
import { useAssistant } from "@/components/admin/assistant";
import { attempt } from "@/components/admin/attempt";
import { Field } from "@/components/site/form-parts";
import type { Site } from "@/lib/generated/prisma/enums";
import type { InvoiceDraft } from "@/lib/invoice-draft";

/** `buyer` : le client dont la fiche est déjà ouverte, sinon vide. `onRead` rend faux si le garage garde sa saisie. */
type Props = { site: Site; buyer: string; onRead: (draft: InvoiceDraft) => boolean };

/** Une phrase tapée, ou dictée avec le micro du clavier, remplit le formulaire. Rien n'est créé ici. */
export function InvoiceSentence({ site, buyer, onRead }: Props) {
  const [text, setText] = useState("");
  const [status, setStatus] = useState({ failed: false, message: "" });
  const [pending, startTransition] = useTransition();

  const read = (sentence: string) =>
    startTransition(async () => {
      setText(sentence);
      setStatus({ failed: false, message: "" });
      const result = await attempt(() => readInvoiceSentence({ site, text: sentence, buyer }));
      if (!("draft" in result)) return setStatus({ failed: true, message: result.message });
      if (!onRead(result.draft)) return setStatus({ failed: false, message: "Rien n'a changé." });
      const { missing, unread, toCheck, recap } = result.draft;
      const message = [
        recap.length ? `Rempli : ${recap.join(", ")}.` : "Rempli.",
        missing.length && `Il manque ${missing.join(", ")}.`,
        unread.length && `Pas compris : ${unread.join(", ")}.`,
        toCheck.length && `Vérifiez ${toCheck.join(" et ")}.`,
        !missing.length && !unread.length && !toCheck.length && "Relisez avant de créer la facture.",
      ];
      setStatus({ failed: false, message: message.filter(Boolean).join(" ") });
    });

  // Demandée à l'assistant : la phrase arrive avec la page et se lit sans être retapée.
  const assistant = useAssistant();
  const given = assistant?.sentence;
  const latestRead = useRef(read);
  useEffect(() => {
    latestRead.current = read;
  });
  useEffect(() => {
    if (!assistant || !given || (given.site && given.site !== site)) return;
    assistant.takeSentence();
    latestRead.current(given.text);
  }, [assistant, given, site]);

  return (
    <>
      <Field label="Une phrase suffit" hint="Lue par une IA, qui remplit le formulaire. C'est vous qui créez la facture.">
        {(field) => (
          <textarea
            {...field}
            rows={3}
            maxLength={1000}
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Clio de M. Martin, pare-brise posé 450 €, payé par carte"
            className="field"
          />
        )}
      </Field>
      <button type="button" disabled={pending || text.trim().length < 5} onClick={() => read(text)} className="btn btn-line mt-3">
        {pending ? "Lecture" : "Remplir le formulaire"}
      </button>
      <p role="status" className={`mt-2 min-h-6 font-bold ${status.failed ? "text-action" : "text-dim"}`}>
        {status.message}
      </p>
    </>
  );
}
