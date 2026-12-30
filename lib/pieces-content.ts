/** Ce qu'on montre sur l'étagère de l'accueil. Chaque pièce ouvre la recherche dans le stock. */
export const SHELF = [
  { label: "Disques", q: "disque", image: { src: "/pieces/disque.webp", width: 609, height: 759 }, size: 0.92 },
  { label: "Plaquettes", q: "plaquette", image: { src: "/pieces/plaquette.webp", width: 501, height: 217 }, size: 0.8 },
  { label: "Batteries", q: "batterie", image: { src: "/pieces/batterie.webp", width: 635, height: 700 }, size: 0.8 },
  { label: "Phares", q: "phare", image: { src: "/pieces/phare.webp", width: 457, height: 192 }, size: 0.98 },
  { label: "Alternateurs", q: "alternateur", image: { src: "/pieces/alterno.webp", width: 457, height: 432 }, size: 0.78 },
  { label: "Turbos", q: "turbo", image: { src: "/pieces/turbo.webp", width: 899, height: 372 }, size: 1 },
] as const;

/** Le formulaire s'ouvre avec la pièce déjà écrite. */
export const askFor = (service: string, piece = "") =>
  `/centrale-des-pieces/demande?${new URLSearchParams({ prestation: service, ...(piece && { piece }) })}`;
