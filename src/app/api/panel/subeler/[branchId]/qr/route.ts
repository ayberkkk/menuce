import { NextResponse, type NextRequest } from "next/server";
import { isRestaurantAdmin, isTenantContext } from "@/server/auth/permissions";
import { getAuthContext } from "@/server/auth/session";
import { NotFoundError } from "@/server/errors";
import { publicBaseUrl, publicMenuPath } from "@/server/public/url";
import { renderQrPng, renderTableCardsPdf } from "@/server/qr/render";
import { getBranchQrInfo } from "@/server/services/qr";

/**
 * Şube QR kodu. Yalnızca restoran yöneticisi.
 *   ?bicim=png  → QR görseli (varsayılan)
 *   ?bicim=pdf  → A4'e 4'lü masa kartları (her aktif masa için bir kart)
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

  const url = publicBaseUrl(request.nextUrl.origin) + publicMenuPath(info.restaurantSlug, info.branchSlug);
  const format = request.nextUrl.searchParams.get("bicim") === "pdf" ? "pdf" : "png";
  const download = request.nextUrl.searchParams.get("indir") !== "0";
  const baseName = `menuce-qr-${info.restaurantSlug}-${info.branchSlug}`;

  const body =
    format === "pdf"
      ? await renderTableCardsPdf({
          url,
          displayUrl: url.replace(/^https?:\/\//, ""),
          restaurantName: info.restaurantName,
          branchName: info.branchName,
          primaryColor: info.primaryColor,
          tables: info.tables,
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
