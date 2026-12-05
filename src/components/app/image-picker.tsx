"use client";

import { useRef } from "react";
import { ImagePlus, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Görsel yükle / değiştir / kaldır. Dosya seçilince `onFile(file)`, kaldırınca `onFile(null)` çağrılır;
 * sunucuya gönderme işini çağıran yapar (FormData "file").
 */
export function ImagePicker({
  src,
  onFile,
  pending,
  aspect = "square",
  fit = "cover",
  label,
  size = "md",
}: {
  src: string | null;
  onFile: (file: File | null) => void;
  pending?: boolean;
  aspect?: "square" | "wide";
  fit?: "cover" | "contain";
  label: string;
  size?: "sm" | "md";
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className={cn("flex items-center gap-3", aspect === "wide" && size === "md" && "flex-col items-stretch")}>
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={pending}
        aria-label={src ? `${label}: değiştir` : `${label}: yükle`}
        className={cn(
          "relative grid shrink-0 place-items-center overflow-hidden rounded-[10px] border border-dashed border-[#d5d9e0] bg-[#f6f7f9] text-muted-foreground transition-colors hover:border-iris hover:text-iris-foreground",
          src && "border-solid",
          aspect === "wide" ? (size === "md" ? "aspect-[5/2] w-full" : "h-12 w-[120px]") : size === "md" ? "size-20" : "size-12",
        )}
      >
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="" className={cn("size-full", fit === "contain" ? "bg-white object-contain p-1" : "object-cover")} />
        ) : (
          <span className="flex flex-col items-center gap-1 text-xs font-medium">
            <ImagePlus className="size-5" aria-hidden />
            {size === "md" && aspect === "wide" && "Görsel seçin"}
          </span>
        )}
        {pending && (
          <span className="absolute inset-0 grid place-items-center bg-white/70">
            <Loader2 className="size-5 animate-spin text-iris-foreground" aria-hidden />
          </span>
        )}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFile(f);
          e.target.value = "";
        }}
      />
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size={size === "sm" ? "sm" : "default"} disabled={pending} onClick={() => input.current?.click()}>
          {src ? "Değiştir" : "Yükle"}
        </Button>
        {src && (
          <Button type="button" variant="ghost" size={size === "sm" ? "sm" : "default"} disabled={pending} onClick={() => onFile(null)}>
            Kaldır
          </Button>
        )}
      </div>
    </div>
  );
}

export function fileForm(file: File | null): FormData {
  const fd = new FormData();
  if (file) fd.set("file", file);
  return fd;
}
