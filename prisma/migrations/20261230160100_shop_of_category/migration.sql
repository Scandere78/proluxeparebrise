-- Chaque rayon appartient à une boutique. Les pneus et les jantes restent à La Centrale des Pneus.
ALTER TABLE "Category" ADD COLUMN "site" "Site" NOT NULL DEFAULT 'CENTRALE';

UPDATE "Category" SET "site" = 'PIECES' WHERE "slug" !~ '(pneu|jante|roue)';

INSERT INTO "Category" ("id", "name", "slug", "site", "position") VALUES
  ('rayon-freinage', 'Freinage', 'freinage', 'PIECES', 10),
  ('rayon-filtres', 'Filtres', 'filtres', 'PIECES', 11),
  ('rayon-moteur', 'Moteur', 'moteur', 'PIECES', 12),
  ('rayon-batteries', 'Batteries', 'batteries', 'PIECES', 13),
  ('rayon-eclairage', 'Éclairage', 'eclairage', 'PIECES', 14)
ON CONFLICT DO NOTHING;
