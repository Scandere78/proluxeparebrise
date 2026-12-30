-- La Centrale des Pièces : un troisième site. Seul dans sa migration, PostgreSQL ne sert pas une valeur dans la transaction qui l'ajoute.
ALTER TYPE "Site" ADD VALUE 'PIECES';
