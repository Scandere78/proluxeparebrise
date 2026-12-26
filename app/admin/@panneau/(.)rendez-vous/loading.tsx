/**
 * Sans cette limite, l'ouverture d'une fiche attend tout son contenu avant de s'afficher,
 * et en production le navigateur abandonne parfois l'ouverture en silence.
 */
export default function PanelLoading() {
  return null;
}
