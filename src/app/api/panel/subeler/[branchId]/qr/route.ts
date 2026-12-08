import { NextResponse, type NextRequest } from "next/server";
import { isRestaurantAdmin, isTenantContext } from "@/server/auth/permissions";
import { getAuthContext } from "@/server/auth/session";
import { NotFoundError } from "@/server/errors";
import { publicBaseUrl, publicMenuPath, publicTablePath } from "@/server/public/url";
import { renderQrPng, renderTableCardsPdf } from "@/server/qr/render";
import { getBranchQrInfo } from "@/server/services/qr";

/**
 * Şube QR kodu. Yalnızca restoran yöneticisi.
 *   ?bicim=png  → QR görseli (varsayılan)
 *   ?bicim=pdf  → A4'e 4'lü masa kartları (her aktif masa için bir kart)
 *   ?masa=<id>  → PNG, o masanın kendi adresiyle (masadan sipariş)
 *   ?indir=0    → dosya olarak indirmek yerine tarayıcıda göster (panel önizlemesi)
 */
export async function GET(request: NextRequest, { params }: RouteContext<"/api/panel/subeler/[branchId]/qr">) {
  const ctx = await getAuthContext();
  if (!ctx) return NextResponse.json({ error: "Oturum açın" }, { status: 401 });
  if (!isTenantContext(ctx) || !isRestaurantAdmin(ctx)) {
    return NextResponse.json({ error: "Yetkiniz yok" }, { status: 403 });
  }

  const { branchId } = await params;
  let info;
  try {
    info = await getBranchQrInfo(ctx, branchId);
  } catch (error) {
    if (error instanceof NotFoundError) return NextResponse.json({ error: error.message }, { status: 404 });
    throw error;
  }

  const base = publicBaseUrl(request.nextUrl.origin);
  const tableId = request.nextUrl.searchParams.get("masa");
  const table = tableId ? info.tables.find((t) => t.id === tableId) : null;
  if (tableId && !table) return NextResponse.json({ error: "Masa bulunamadı" }, { status: 404 });
  const url = table
    ? base + publicTablePath(info.restaurantSlug, info.branchSlug, table.token)
    : // ?k=qr: menü ziyaret istatistiğinde "QR kod" kaynağı olarak sayılır
      base + publicMenuPath(info.restaurantSlug, info.branchSlug) + "?k=qr";
  const format = request.nextUrl.searchParams.get("bicim") === "pdf" ? "pdf" : "png";
  const download = request.nextUrl.searchParams.get("indir") !== "0";
  const baseName = `menuce-qr-${info.restaurantSlug}-${info.branchSlug}${table ? `-masa-${table.name.replace(/[^A-Za-z0-9-]+/g, "")}` : ""}`;

  const body =
    format === "pdf"
      ? await renderTableCardsPdf({
          url,
          displayUrl: url.replace(/^https?:\/\//, ""),
          restaurantName: info.restaurantName,
          branchName: info.branchName,
          primaryColor: info.primaryColor,
          // Her kart masanın kendi adresini taşır: müşteri siparişinde masa buradan tanınır
          tables: info.tables.map((t) => ({ name: t.name, url: base + publicTablePath(info.restaurantSlug, info.branchSlug, t.token) })),
          ordering: info.qrOrdering,
        })
      : await renderQrPng(url);

  return new NextResponse(new Uint8Array(body), {
    headers: {
      "Content-Type": format === "pdf" ? "application/pdf" : "image/png",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${baseName}${format === "pdf" ? "-masa-kartlari.pdf" : ".png"}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
