import { cn } from "@/lib/utils";

/**
 * Basit, bağımlılıksız grafikler (sunucuda çizilir).
 *  - Tek seri, tek ton (iris): açıklama kutusu gerekmez, başlık seriyi adlandırır.
 *  - İnce çubuklar, veri ucu 4px yuvarlak, çubuklar arası 2px boşluk; ızgara ve eksen silik.
 *  - Her çubukta, çubuktan geniş bir üzerine gelme alanı ve ipucu; değerler metin renginde.
 *  - Aynı veri sayfada tablo olarak da bulunur (renk tek başına bilgi taşımaz).
 */
export interface BarDatum {
  key: string;
  /** X ekseni etiketi (seyreltilerek gösterilir). */
  label: string;
  value: number;
  /** İpucunda gösterilecek değer metni. */
  display: string;
  /** İpucunda etiketin uzun hâli. */
  title?: string;
}

function niceMax(max: number): number {
  if (max <= 0) return 1;
  const pow = 10 ** Math.floor(Math.log10(max));
  const steps = [1, 2, 2.5, 5, 10];
  const step = steps.find((s) => s * pow >= max) ?? 10;
  return step * pow;
}

export function BarChart({
  data,
  ariaLabel,
  formatAxis,
  height = 180,
  labelEvery,
}: {
  data: BarDatum[];
  ariaLabel: string;
  formatAxis: (v: number) => string;
  height?: number;
  /** Kaç çubukta bir x etiketi gösterilsin (varsayılan: ~8 etiket). */
  labelEvery?: number;
}) {
  const max = niceMax(Math.max(0, ...data.map((d) => d.value)));
  const every = labelEvery ?? Math.max(1, Math.ceil(data.length / 8));
  const empty = data.every((d) => d.value === 0);

  return (
    <figure role="img" aria-label={ariaLabel} className="m-0">
      <div className="flex gap-2">
        {/* Y ekseni: 0, yarı, tepe */}
        <div className="flex w-14 shrink-0 flex-col justify-between text-right font-mono text-[10px] text-[#9aa1ab]" style={{ height }}>
          <span className="-translate-y-1/2">{formatAxis(max)}</span>
          <span>{formatAxis(max / 2)}</span>
          <span className="translate-y-1/2">{formatAxis(0)}</span>
        </div>
        <div className="relative min-w-0 flex-1" style={{ height }}>
          {/* Silik ızgara */}
          <div className="pointer-events-none absolute inset-0 flex flex-col justify-between" aria-hidden>
            <div className="border-t border-dashed border-[#eceef1]" />
            <div className="border-t border-dashed border-[#eceef1]" />
            <div className="border-t border-[#dfe2e7]" />
          </div>
          {empty && (
            <div className="absolute inset-0 grid place-items-center text-xs text-muted-foreground">Bu aralıkta veri yok</div>
          )}
          <div className="absolute inset-0 flex items-end gap-[2px]">
            {data.map((d) => {
              const pct = (d.value / max) * 100;
              return (
                <div key={d.key} className="group relative flex h-full min-w-0 flex-1 items-end justify-center">
                  <div
                    className="w-full max-w-7 rounded-t-[4px] bg-iris transition-opacity group-hover:opacity-80"
                    style={{ height: d.value > 0 ? `max(2px, ${pct}%)` : 0 }}
                  />
                  <div
                    role="tooltip"
                    className={cn(
                      "pointer-events-none absolute left-1/2 z-10 hidden -translate-x-1/2 rounded-md bg-foreground px-2 py-1.5 text-[11px] whitespace-nowrap text-white shadow-lg group-hover:block",
                    )}
                    style={{ bottom: `calc(${Math.min(pct, 100)}% + 4px)` }}
                  >
                    <span className="block text-[#b9bec7]">{d.title ?? d.label}</span>
                    <strong className="font-semibold tabular-nums">{d.display}</strong>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      {/* X ekseni */}
      <div className="mt-1.5 flex gap-[2px] pl-16" aria-hidden>
        {data.map((d, i) => (
          <span key={d.key} className="min-w-0 flex-1 overflow-visible text-center font-mono text-[10px] whitespace-nowrap text-[#9aa1ab]">
            {i % every === 0 ? d.label : ""}
          </span>
        ))}
      </div>
    </figure>
  );
}

/** Yatay oran çubukları: etiket solda, değer sağda, çubuk altta (doğrudan etiketli). */
export function ShareBars({ rows }: { rows: { key: string; label: string; display: string; share: number; note?: string }[] }) {
  return (
    <ul className="flex flex-col gap-4">
      {rows.map((r) => (
        <li key={r.key}>
          <div className="mb-1.5 flex items-baseline justify-between gap-3 text-xs">
            <span className="font-semibold">{r.label}</span>
            <span className="tabular-nums">
              <strong className="font-semibold">{r.display}</strong>
              <span className="ml-2 text-muted-foreground">%{Math.round(r.share * 100)}</span>
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-[#f1f2f5]">
            <div className="h-full rounded-full bg-iris" style={{ width: `${Math.max(0, Math.min(1, r.share)) * 100}%` }} />
          </div>
          {r.note && <p className="mt-1 text-[11px] text-muted-foreground">{r.note}</p>}
        </li>
      ))}
    </ul>
  );
}
