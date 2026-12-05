"use client";

import { useTransition } from "react";
import { toast } from "sonner";

type Result<T> = { ok: true; data: T } | { ok: false; error: string; fieldErrors?: Record<string, string> };

/**
 * Server action çağrısını transition içinde çalıştırır; hata olursa toast gösterir.
 * Başarılı olursa data döner, başarısızsa undefined.
 */
export function useServerAction() {
  const [pending, startTransition] = useTransition();

  function run<T>(
    action: () => Promise<Result<T>>,
    opts: { success?: string; onSuccess?: (data: T) => void; onError?: (r: Extract<Result<T>, { ok: false }>) => void } = {},
  ) {
    startTransition(async () => {
      try {
        const res = await action();
        if (res.ok) {
          if (opts.success) toast.success(opts.success);
          opts.onSuccess?.(res.data);
        } else {
          toast.error(res.error);
          opts.onError?.(res);
        }
      } catch {
        toast.error("Sunucuya ulaşılamadı. Bağlantınızı kontrol edip tekrar deneyin.");
      }
    });
  }

  return { pending, run };
}
