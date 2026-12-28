/** Données pour les moteurs de recherche. « < » est échappé : un texte saisi ne peut pas refermer la balise. */
export const JsonLd = ({ data }: { data: object }) => (
  <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />
);
