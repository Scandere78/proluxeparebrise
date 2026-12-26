import { unstable_rethrow } from "next/navigation";
import type { AdminResult } from "@/app/actions/admin";

/** Appelle le serveur : un réseau coupé donne un message, au lieu de remplacer tout l'écran par la page d'erreur. */
export async function attempt<T>(call: () => Promise<T>): Promise<T | AdminResult> {
  try {
    return await call();
  } catch (error) {
    unstable_rethrow(error); // Une redirection passe aussi par ici.
    return { ok: false, message: "La réponse n'est pas arrivée. Vérifiez la connexion, puis recommencez." };
  }
}
