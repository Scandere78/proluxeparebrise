"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { previewImport, runImport, type AdminResult } from "@/app/actions/admin";
import { attempt } from "@/components/admin/attempt";
import { formatEuros } from "@/lib/format";

type Preview = Awaited<ReturnType<typeof previewImport>>;

/** Excel français enregistre souvent en Windows-1252 : on le détecte pour garder les accents. */
async function readText(file: File) {
  const buffer = await file.arrayBuffer();
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder("windows-1252").decode(buffer);
  }
}

export function ImportForm() {
  const [source, setSource] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [result, setResult] = useState<AdminResult | null>(null);
  const [keepCounted, setKeepCounted] = useState(true);
  const [pending, startTransition] = useTransition();

  function choose(file?: File) {
    setPreview(null);
    setResult(null);
    if (!file) return;
    if (file.size > 800_000) return setResult({ ok: false, message: "Fichier trop lourd, coupez la liste en deux." });
    startTransition(async () => {
      const text = await readText(file);
      setSource(text);
      const read = await attempt(() => previewImport(text));
      if ("ok" in read) setResult(read);
      else setPreview(read);
    });
  }

  const counted = preview?.stockChanges.filter(({ shelved }) => shelved).length ?? 0;
  const stockChanges = preview?.stockChanges.filter(({ shelved }) => !keepCounted || !shelved) ?? [];

  return (
    <div className="space-y-8">
      <label className="block max-w-md font-bold">
        Fichier CSV
        <input
          type="file"
          accept=".csv,text/csv"
          disabled={pending}
          onChange={(event) => choose(event.target.files?.[0])}
          className="field mt-1.5 font-normal"
        />
      </label>

      {preview && !result?.ok && (
        <div className="space-y-5">
          <p className="text-lg">
            <strong>{preview.ready}</strong> produits prêts, dont {preview.existing} déjà en base qui seront mis à jour.
          </p>
          {preview.errors.length > 0 && (
            <div>
              <h2 className="font-bold text-action">Lignes laissées de côté</h2>
              <ul className="mt-1 list-disc pl-5">
                {preview.errors.map((error) => (
                  <li key={error}>{error}</li>
                ))}
              </ul>
            </div>
          )}
          {counted > 0 && (
            <label className="flex min-h-11 cursor-pointer items-center gap-3">
              <input type="checkbox" checked={keepCounted} onChange={(event) => setKeepCounted(event.target.checked)} className="size-5" />
              Garder la quantité comptée en rayon ({counted} {counted > 1 ? "pièces" : "pièce"})
            </label>
          )}
          {stockChanges.length > 0 && (
            <div>
              <h2 className="font-bold">Stocks remplacés par ceux du fichier</h2>
              <ul className="mt-1 max-h-72 divide-y divide-line overflow-y-auto border-y border-line">
                {stockChanges.map((change) => (
                  <li key={change.reference} className="flex justify-between gap-4 py-2">
                    <span>{change.name}</span>
                    <span className="whitespace-nowrap tabular-nums">
                      {change.from} devient {change.to}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {preview.sample.length > 0 && (
            <ul className="divide-y divide-line border-y border-line">
              {preview.sample.map((row) => (
                <li key={row.reference ?? row.barcode} className="flex justify-between gap-4 py-2">
                  <span>
                    {[row.brand, row.name].filter(Boolean).join(" ")}, <span className="text-dim">{row.category}</span>
                  </span>
                  <span className="whitespace-nowrap tabular-nums">
                    {formatEuros(row.priceCents)}, stock {row.stock}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <button
            type="button"
            className="btn btn-action"
            disabled={pending || preview.ready === 0}
            onClick={() => startTransition(async () => setResult(await attempt(() => runImport(source, preview.seen, keepCounted))))}
          >
            {pending ? "Import en cours" : "Mettre en ligne"}
          </button>
        </div>
      )}
      <p role="status" className={`text-lg font-bold ${result && !result.ok ? "text-action" : ""}`}>
        {pending && !preview ? "Lecture du fichier" : result?.message}
      </p>
      {result?.ok && (
        <Link href="/admin/produits" className="btn btn-line">
          Voir les produits
        </Link>
      )}
    </div>
  );
}
