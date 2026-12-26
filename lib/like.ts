/** Prisma passe `%`, `_` et `\` tels quels à LIKE : sans ça, chercher « _ » ramène toute la table. */
export const literal = (text: string) => text.replace(/[\\%_]/g, String.raw`\$&`);
