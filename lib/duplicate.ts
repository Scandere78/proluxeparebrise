import "server-only";
import { Prisma } from "@/lib/generated/prisma/client";

export const isUniqueError = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";

/** Deux premières demandes du même numéro au même instant : la seconde recommence et retrouve la fiche client. */
export async function retryOnDuplicate<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (!isUniqueError(error)) throw error;
    return run();
  }
}
