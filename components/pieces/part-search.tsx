import { PARTS_PATH } from "@/lib/sites";

/** Un vrai formulaire : la recherche marche avant même que la page soit prête. */
export function PartSearch({ q = "", rayon }: { q?: string; rayon?: string }) {
  return (
    <form action={PARTS_PATH} role="search" className="part-finder part-search">
      {rayon && <input type="hidden" name="rayon" value={rayon} />}
      <label>
        Nom ou référence
        <input name="q" type="search" defaultValue={q} maxLength={60} placeholder="Disque avant, OC 90" autoComplete="off" enterKeyHint="search" />
      </label>
      <button type="submit">Chercher</button>
    </form>
  );
}
