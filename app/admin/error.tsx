"use client";

export default function AdminError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="py-20">
      <div>
        <h1 className="title title-lg">Un souci de notre côté</h1>
        <p className="mt-3 text-lg text-dim">Réessayez dans un instant.</p>
        <button type="button" onClick={reset} className="btn btn-action mt-8">
          Réessayer
        </button>
      </div>
    </div>
  );
}
