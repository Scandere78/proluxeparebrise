import { shrink } from "@/lib/shrink-photo";

/** Allège une photo et l'ajoute à la fiche. L'erreur porte un message prêt à montrer. */
export async function sendPhoto(productId: string, file: File) {
  const body = new FormData();
  body.set("productId", productId);
  body.set(
    "photo",
    await shrink(file).catch(() => {
      throw new Error(`« ${file.name} » n'est pas une image lisible.`);
    }),
    "photo.jpg",
  );
  const response = await fetch("/api/images", { method: "POST", body }).catch(() => {
    throw new Error("L'envoi a échoué. Vérifiez la connexion, puis recommencez.");
  });
  if (response.ok) return;
  const data: { message?: string } = await response.json().catch(() => ({}));
  throw new Error(data.message ?? "L'envoi a échoué, réessayez.");
}
