import { unstable_rethrow } from "next/navigation";
import type { AdminResult } from "@/app/actions/admin";

/** Appelle le serveur : un réseau coupé donne un message, au lieu de remplacer tout l'écran par la page d'erreur. */
export async function attempt<T>(call: () => Promise<T>): Promise<T | AdminResult> {
  try {
    const result = await call();
    if (result && typeof result === "object" && "goTo" in result && typeof result.goTo === "string") {
      // « replace » : le bouton Retour ne ramène pas sur un formulaire déjà envoyé.
      window.location.replace(result.goTo);
      // Le bouton reste en attente jusqu'à l'ouverture de la page.
      return await new Promise<never>(() => {});
    }
    return result;
  } catch (error) {
    unstable_rethrow(error); // Une session expirée renvoie à la connexion par ici.
    return { ok: false, message: "La réponse n'est pas arrivée. Vérifiez la connexion, puis recommencez." };
  }
}
