import type { Metadata } from "next";
import Link from "next/link";
import { Download } from "lucide-react";
import { BarChart, ShareBars } from "@/components/app/charts";
import { MonoLabel, PageHeader, Panel, StatTile } from "@/components/app/page-header";
import { reportFilterSchema } from "@/lib/schemas";
import { formatKurus } from "@/lib/money";
import { addDaysIso, istanbulIsoDate } from "@/lib/time";
import { requireRestaurantAdmin } from "@/server/auth/session";
import { orNotFound } from "@/server/page";
import { EXCEPTION_LABEL, METHOD_LABEL, type ReportTable } from "@/server/reports/export";
import { listBranches } from "@/server/services/branch";
import { getReport } from "@/server/services/reports";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Raporlar" };

const dateTime = new Intl.DateTimeFormat("tr-TR", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Istanbul" });
const dayLabel = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", timeZone: "UTC" });
const dayTitle = new Intl.DateTimeFormat("tr-TR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const monthLabel = new Intl.DateTimeFormat("tr-TR", { month: "short", year: "2-digit", timeZone: "UTC" });
const monthTitle = new Intl.DateTimeFormat("tr-TR", { month: "long", year: "numeric", timeZone: "UTC" });
const compact = new Intl.NumberFormat("tr-TR", { notation: "compact", maximumFractionDigits: 1 });

const utcDate = (bucket: string) => {
  const [y, m, d = 1] = bucket.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};

function presets(today: string) {
  const [y, m] = today.split("-").map(Number);
  const monthStart = `${today.slice(0, 7)}-01`;
  const prevMonthEnd = addDaysIso(monthStart, -1);
  const prevMonthStart = `${prevMonthEnd.slice(0, 7)}-01`;
  return [
    { label: "Bugün", from: today, to: today },
    { label: "Dün", from: addDaysIso(today, -1), to: addDaysIso(today, -1) },
    { label: "Son 7 gün", from: addDaysIso(today, -6), to: today },
    { label: "Son 30 gün", from: addDaysIso(today, -29), to: today },
    { label: "Bu ay", from: monthStart, to: today },
    { label: "Geçen ay", from: prevMonthStart, to: prevMonthEnd },
    { label: "Bu yıl", from: `${y}-01-01`, to: today, hidden: m === 1 },
  ].filter((p) => !p.hidden);
}

export default async function ReportsPage({ searchParams }: PageProps<"/panel/raporlar">) {
  const ctx = await requireRestaurantAdmin();
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const today = istanbulIsoDate();

  const parsed = reportFilterSchema.safeParse({
    from: one(sp.bas) ?? addDaysIso(today, -6),
    to: one(sp.bit) ?? today,
    branchId: one(sp.sube) ?? null,
  });
  const filterError = parsed.success ? null : (parsed.error.issues[0]?.message ?? "Geçersiz filtre");
  const filter = parsed.success ? parsed.data : { from: addDaysIso(today, -6), to: today, branchId: null };

  const branches = await listBranches(ctx);
  const report = await orNotFound(getReport(ctx, filter));
  const { summary: s } = report;

  const query = (extra: Record<string, string>) =>
    new URLSearchParams({ bas: filter.from, bit: filter.to, ...(filter.branchId ? { sube: filter.branchId } : {}), ...extra }).toString();
  const csv = (table: ReportTable) => (
    <a
      href={`/api/panel/raporlar/csv?${query({ rapor: table })}`}
      className="inline-flex h-7 items-center gap-1 rounded-[6px] border border-input bg-card px-2.5 text-[11px] font-semibold text-[#454c57] hover:border-[#b9b5ec]"
      download
    >
      <Download className="size-3.5" aria-hidden />
      CSV
    </a>
  );

  const methodTotal = report.methods.reduce((t, m) => t + m.amountKurus, 0);
  const topQty = Math.max(1, ...report.products.map((p) => p.quantity));
  const rangeText =
    filter.from === filter.to
      ? dayTitle.format(utcDate(filter.from))
      : `${dayLabel.format(utcDate(filter.from))} – ${dayLabel.format(utcDate(filter.to))} ${filter.to.slice(0, 4)}`;

  return (
    <>
      <PageHeader
        title="Raporlar"
        description={`${rangeText} · ${report.branchName ?? "Tüm şubeler"} · kapanan hesaplara göre`}
        actions={csv("ozet")}
      />

      {/* Filtreler: tek satırda, grafiklerin üstünde */}
      <form method="get" className="mb-5 flex flex-wrap items-end gap-3 rounded-[10px] border bg-card p-3">
        <div className="flex flex-wrap gap-1 rounded-[7px] bg-[#f1f2f5] p-[3px]">
          {presets(today).map((p) => {
            const active = p.from === filter.from && p.to === filter.to;
            return (
              <Link
                key={p.label}
                href={`/panel/raporlar?${new URLSearchParams({ bas: p.from, bit: p.to, ...(filter.branchId ? { sube: filter.branchId } : {}) })}`}
                className={cn(
                  "rounded-[5px] px-2.5 py-1.5 text-[11px] font-medium",
                  active ? "bg-card text-foreground shadow-[0_1px_2px_rgba(20,22,27,.08)]" : "text-[#6f7782] hover:text-foreground",
                )}
              >
                {p.label}
              </Link>
            );
          })}
        </div>
        <label className="grid gap-1 text-[11px] font-semibold text-[#59606b]">
          Başlangıç
          <input type="date" name="bas" defaultValue={filter.from} max={today} className="h-9 rounded-[7px] border border-input bg-card px-2.5 text-[13px] font-normal" />
        </label>
        <label className="grid gap-1 text-[11px] font-semibold text-[#59606b]">
          Bitiş
          <input type="date" name="bit" defaultValue={filter.to} max={today} className="h-9 rounded-[7px] border border-input bg-card px-2.5 text-[13px] font-normal" />
        </label>
        <label className="grid gap-1 text-[11px] font-semibold text-[#59606b]">
          Şube
          <select name="sube" defaultValue={filter.branchId ?? ""} className="h-9 rounded-[7px] border border-input bg-card px-2.5 text-[13px] font-normal">
            <option value="">Tüm şubeler</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="h-9 rounded-[7px] bg-foreground px-4 text-[13px] font-semibold text-white hover:bg-black">
          Uygula
        </button>
        {filterError && <p className="w-full text-xs text-destructive">{filterError}. Son 7 gün gösteriliyor.</p>}
      </form>

      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <StatTile label="Ciro" value={formatKurus(s.revenueKurus)} hint={`brüt ${formatKurus(s.grossKurus)}`} />
        <StatTile label="Kapanan hesap" value={s.closedChecks} hint={s.voidedChecks ? `${s.voidedChecks} hesap iptal` : "iptal yok"} />
        <StatTile label="Ortalama hesap" value={formatKurus(s.averageCheckKurus)} />
        <StatTile label="İndirim" value={formatKurus(s.discountKurus)} hint={`iptal edilen kalem ${formatKurus(s.voidedItemsKurus)}`} />
        <StatTile label="İade" value={formatKurus(s.refundKurus)} hint={`${s.refundCount} ödeme`} />
      </div>

      <div className="mb-4 grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Panel
          title={report.granularity === "day" ? "Günlük ciro" : "Aylık ciro"}
          description="Kapanan hesapların iade edilmemiş ödemeleri"
          actions={csv("ciro")}
          bodyClassName="p-[18px]"
        >
          <BarChart
            ariaLabel={`${report.granularity === "day" ? "Günlük" : "Aylık"} ciro grafiği`}
            formatAxis={(v) => `₺${compact.format(v / 100)}`}
            data={report.series.map((p) => ({
              key: p.bucket,
              label: report.granularity === "day" ? dayLabel.format(utcDate(p.bucket)) : monthLabel.format(utcDate(p.bucket)),
              title: report.granularity === "day" ? dayTitle.format(utcDate(p.bucket)) : monthTitle.format(utcDate(p.bucket)),
              value: p.revenueKurus,
              display: `${formatKurus(p.revenueKurus)} · ${p.checks} hesap`,
            }))}
          />
        </Panel>
        <Panel title="Ödeme yöntemleri" description="Kapanan hesaplar, iadeler hariç" actions={csv("odeme")} bodyClassName="p-[18px]">
          <ShareBars
            rows={report.methods.map((m) => ({
              key: m.method,
              label: METHOD_LABEL[m.method],
              display: formatKurus(m.amountKurus),
              share: methodTotal ? m.amountKurus / methodTotal : 0,
              note: `${m.count} ödeme`,
            }))}
          />
        </Panel>
      </div>

      <Panel
        title="Saatlik yoğunluk"
        description="Siparişin verildiği saate göre sipariş sayısı (İstanbul saati)"
        actions={csv("saatlik")}
        className="mb-4"
        bodyClassName="p-[18px]"
      >
        <BarChart
          ariaLabel="Saatlik sipariş sayısı grafiği"
          formatAxis={(v) => compact.format(v)}
          height={140}
          labelEvery={3}
          data={report.hours.map((h) => ({
            key: String(h.hour),
            label: String(h.hour).padStart(2, "0"),
            title: `${String(h.hour).padStart(2, "0")}:00 – ${String(h.hour).padStart(2, "0")}:59`,
            value: h.orders,
            display: `${h.orders} sipariş · ${formatKurus(h.grossKurus)}`,
          }))}
        />
      </Panel>

      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        <Panel title="En çok satanlar" description="Adet, iptaller düşülmüş; tutar indirim öncesi" actions={csv("urunler")}>
          <DataTable
            empty="Bu aralıkta satış yok."
            head={["ÜRÜN", "ADET", "BRÜT"]}
            numeric={[1, 2]}
            rows={report.products.slice(0, 15).map((p, i) => [
              <div key="n" className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="w-5 font-mono text-[10px] text-[#9aa1ab]">{i + 1}</span>
                  <span className="truncate font-semibold">{p.name}</span>
                </div>
                <div className="mt-1 ml-7 h-1 rounded-full bg-[#f1f2f5]">
                  <div className="h-full rounded-full bg-iris/60" style={{ width: `${(p.quantity / topQty) * 100}%` }} />
                </div>
              </div>,
              p.quantity,
              formatKurus(p.grossKurus),
            ])}
            foot={report.products.length > 15 ? `İlk 15 gösteriliyor; CSV'de ilk ${report.products.length}.` : undefined}
          />
        </Panel>
        <Panel title="Personel bazında satış" description="Siparişi gönderen kişiye göre, indirim öncesi" actions={csv("garsonlar")}>
          <DataTable
            empty="Bu aralıkta satış yok."
            head={["PERSONEL", "SİPARİŞ", "HESAP", "BRÜT"]}
            numeric={[1, 2, 3]}
            rows={report.waiters.map((w) => [<span key="n" className="font-semibold">{w.name}</span>, w.orders, w.checks, formatKurus(w.grossKurus)])}
          />
        </Panel>
      </div>

      <Panel
        title="İptal, indirim ve iadeler"
        description="Gerekçeleriyle; kim, ne zaman"
        actions={
          <>
            <Link href={`/panel/denetim?${query({})}`} className="text-[11px] font-semibold text-iris-foreground hover:underline">
              Denetim kaydı
            </Link>
            {csv("istisnalar")}
          </>
        }
      >
        <DataTable
          empty="Bu aralıkta iptal, indirim veya iade yok."
          head={["TARİH", "İŞLEM", "ŞUBE", "PERSONEL", "KONU", "TUTAR", "GEREKÇE"]}
          numeric={[5]}
          rows={report.exceptions.slice(0, 100).map((e) => [
            <span key="t" className="whitespace-nowrap text-muted-foreground">{dateTime.format(e.at)}</span>,
            <span key="a" className="whitespace-nowrap font-semibold">{EXCEPTION_LABEL[e.action]}</span>,
            e.branchName ?? "—",
            e.actorName,
            e.subject ?? "—",
            e.amountKurus === null ? "—" : formatKurus(e.amountKurus),
            <span key="r" className="text-muted-foreground">{e.reason ?? "—"}</span>,
          ])}
          foot={report.exceptions.length > 100 ? `İlk 100 gösteriliyor; tamamı CSV'de (en fazla 500).` : undefined}
        />
      </Panel>
    </>
  );
}

function DataTable({
  head,
  rows,
  numeric = [],
  empty,
  foot,
}: {
  head: string[];
  rows: React.ReactNode[][];
  numeric?: number[];
  empty: string;
  foot?: string;
}) {
  if (rows.length === 0) return <p className="px-[18px] py-10 text-center text-xs text-muted-foreground">{empty}</p>;
  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#eef0f3] bg-[#fafbfc]">
              {head.map((h, i) => (
                <th key={h} className={cn("px-[18px] py-2.5 text-left", numeric.includes(i) && "text-right")}>
                  <MonoLabel>{h}</MonoLabel>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, ri) => (
              <tr key={ri} className="border-b border-[#f1f2f5] last:border-0">
                {r.map((c, ci) => (
                  <td key={ci} className={cn("px-[18px] py-2.5 align-middle", numeric.includes(ci) && "text-right tabular-nums")}>
                    {c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {foot && <p className="border-t border-[#eef0f3] px-[18px] py-2.5 text-[11px] text-[#9097a1]">{foot}</p>}
    </>
  );
}
