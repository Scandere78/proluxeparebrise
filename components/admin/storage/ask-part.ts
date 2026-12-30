import type { PartAnswer } from "@/app/api/piece/route";
import { shrink } from "@/lib/shrink-photo";

/** Demande le nom et les prix d'une boîte. Ne lève jamais : la saisie à la main reste possible. */
export async function askPart(from: { code: string } | { photo: File }): Promise<PartAnswer> {
  try {
    const body = new FormData();
    if ("code" in from) body.set("code", from.code);
    else body.set("photo", await shrink(from.photo), "etiquette.jpg");
    const response = await fetch("/api/piece", { method: "POST", body });
    return (await response.json()) as PartAnswer;
  } catch {
    return { message: "La recherche n'a pas abouti. Remplissez à la main.", retry: true };
  }
}
