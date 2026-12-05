import { readImage } from "@/server/storage/images";

// Menü görselleri herkese açıktır (QR menüde gösterilir). Dosya adları rastgele UUID'dir.
export async function GET(_req: Request, ctx: RouteContext<"/api/uploads/[...path]">) {
  const { path } = await ctx.params;
  const data = await readImage(path.join("/"));
  if (!data) return new Response("Bulunamadı", { status: 404 });
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
