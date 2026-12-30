import Link from "next/link";

export default function NotFound() {
  return (
    <main data-site="PROLUXE" className="grid min-h-dvh place-items-center px-5 text-center">
      <div>
        <h1 className="title title-lg">Cette page n&apos;existe plus</h1>
        <p className="mt-3 text-lg text-dim">L&apos;article a pu être vendu, ou l&apos;adresse a changé.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/" className="btn btn-action">
            Proluxe Pare-Brise
          </Link>
          <Link href="/centrale-des-pneus" className="btn btn-line">
            La Centrale des Pneus
          </Link>
          <Link href="/centrale-des-pieces" className="btn btn-line">
            La Centrale des Pièces
          </Link>
        </div>
      </div>
    </main>
  );
}
