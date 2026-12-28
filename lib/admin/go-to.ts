import type { AdminResult } from "@/app/actions/admin";

/**
 * Page à ouvrir après une action. Le redirect() de Next reste parfois sans effet dans le navigateur
 * (15.5.31, environ une fois sur trois ici) : l'écran restait sur « Enregistrement » alors que tout était fait.
 */
export const goTo = (path: string): AdminResult => ({ ok: true, message: "", goTo: path });
