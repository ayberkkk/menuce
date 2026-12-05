import "server-only";
import { notFound } from "next/navigation";
import { NotFoundError } from "./errors";

/** Sayfalarda: servis NotFoundError fırlatırsa 404 sayfasını göster. */
export async function orNotFound<T>(promise: Promise<T>): Promise<T> {
  try {
    return await promise;
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
}
