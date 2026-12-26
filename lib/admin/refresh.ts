import "server-only";
import { revalidatePath } from "next/cache";

/** Rafraîchit tous les écrans du back-office, compteurs du menu compris. */
export const refresh = () => revalidatePath("/admin", "layout");
