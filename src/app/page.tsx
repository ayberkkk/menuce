import { redirect } from "next/navigation";
import { requireAuth } from "@/server/auth/session";
import { homePathFor } from "@/server/auth/permissions";

// Girişten sonra herkes buraya gelir ve rolüne göre yönlendirilir.
export default async function HomePage() {
  const ctx = await requireAuth();
  redirect(homePathFor(ctx));
}
