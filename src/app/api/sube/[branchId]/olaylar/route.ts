import { NextResponse, type NextRequest } from "next/server";
import { BRANCH_ROLES, hasBranchRole, isTenantContext } from "@/server/auth/permissions";
import { findActiveBranch, getAuthContext } from "@/server/auth/session";
import { subscribe } from "@/server/realtime/listener";

export const dynamic = "force-dynamic";

const KEEPALIVE_MS = 25_000;
/** Akış bu süre sonunda kapanır; tarayıcı yeniden bağlanırken oturum tekrar doğrulanır. */
const MAX_STREAM_MS = 10 * 60_000;

/**
 * Şubenin canlı olayları (Server-Sent Events). Garson, kasa, mutfak ve yönetici.
 * Olay yalnızca "ne değişti" bilgisidir ({t, c, m}); ekran güncel veriyi yetki kontrollü
 * sayfa/aksiyon yoluyla yeniden çeker.
 */
export async function GET(request: NextRequest, { params }: RouteContext<"/api/sube/[branchId]/olaylar">) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: "Oturum açın" }, { status: 401 });
  const { branchId } = await params;
  if (!isTenantContext(ctx) || !hasBranchRole(ctx, branchId, [...BRANCH_ROLES])) {
    return NextResponse.json({ error: "Yetkiniz yok" }, { status: 403 });
  }
  const branch = await findActiveBranch(ctx, branchId);
  if (!branch) return NextResponse.json({ error: "Şube bulunamadı" }, { status: 404 });

  const encoder = new TextEncoder();
  let cleanup = () => {};

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const send = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          stop();
        }
      };
      const unsubscribe = await subscribe(ctx.restaurantId, branch.id, (event) => {
        const { t, c, m, s } = event as { t: string; c?: string; m?: string; s?: string };
        send(`data: ${JSON.stringify({ t, c, m, s })}\n\n`);
      });
      const ping = setInterval(() => send(`: canlı\n\n`), KEEPALIVE_MS);
      const limit = setTimeout(() => stop(), MAX_STREAM_MS);
      function stop() {
        if (closed) return;
        closed = true;
        clearInterval(ping);
        clearTimeout(limit);
        unsubscribe();
        try {
          controller.close();
        } catch {}
      }
      cleanup = stop;
      request.signal.addEventListener("abort", stop);
      send(`retry: 3000\n\n`);
      send(`data: ${JSON.stringify({ t: "ready" })}\n\n`);
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
