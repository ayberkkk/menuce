import type { Metadata } from "next";
import Link from "next/link";
import { BarChart, ShareBars } from "@/components/app/charts";
import { PageHeader, Panel, StatTile } from "@/components/app/page-header";
import { cn } from "@/lib/utils";
import { requireRestaurantAdmin } from "@/server/auth/session";
import { getVisitStats } from "@/server/services/visits";

export const metadata: Metadata = { title: "Menü ziyaretleri" };

const dayLabel = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", timeZone: "UTC" });
const dayTitle = new Intl.DateTimeFormat("tr-TR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const num = new Intl.NumberFormat("tr-TR");
const compact = new Intl.NumberFormat("tr-TR", { notation: "compact", maximumFractionDigits: 1 });

const RANGES = [7, 30, 90] as const;

const SOURCE_LABEL = {
  QR: { label: "Şube QR kodu", note: "masaya/kapıya konan menü QR'ı" },
  TABLE: { label: "Masa QR'ı", note: "masaya özel sipariş QR'ı" },
  GOOGLE: { label: "Google", note: "arama ve Haritalar" },
  LINK: { label: "Bağlantı", note: "Instagram, WhatsApp, doğrudan" },
} as const;

export default async function VisitsPage({ searchParams }: PageProps<"/panel/ziyaretler">) {
  const ctx = await requireRestaurantAdmin();
  const sp = await searchParams;
  const requested = Number(Array.isArray(sp.gun) ? sp.gun[0] : sp.gun);
  const days = (RANGES as readonly number[]).includes(requested) ? requested : 30;
  const stats = await getVisitStats(ctx, { days });

  const utc = (d: string) => new Date(`${d}T00:00:00Z`);
  const peakHour = stats.hourly.indexOf(Math.max(...stats.hourly));
  const avg = stats.total / stats.days;
  const sourceTotal = Object.values(stats.bySource).reduce((a, b) => a + b, 0);

  return (
    <>
      <PageHeader
        title="Menü ziyaretleri"
        description="QR menünüzün kaç kez, ne zaman ve nereden açıldığı. Misafir hakkında kişisel bilgi tutulmaz; aynı kişinin sayfayı yenilemesi bir kez sayılır."
      />
      <div className="mb-5 flex w-fit gap-0.5 rounded-[8px] bg-[#eef0f3] p-0.5">
        {RANGES.map((r) => (
          <Link
            key={r}
            href={`/panel/ziyaretler?gun=${r}`}
            className={cn(
              "rounded-[6px] px-3 py-1.5 text-[12px] font-medium",
              r === days ? "bg-card text-foreground shadow-[0_1px_2px_rgba(20,22,27,.08)]" : "text-[#6f7782] hover:text-foreground",
            )}
          >
            Son {r} gün
          </Link>
        ))}
      </div>

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Toplam açılış" value={num.format(stats.total)} hint={`son ${stats.days} gün`} />
        <StatTile label="Günlük ortalama" value={avg >= 10 ? num.format(Math.round(avg)) : avg.toFixed(1).replace(".", ",")} />
        <StatTile label="En yoğun saat" value={stats.total ? `${String(peakHour).padStart(2, "0")}:00` : "—"} />
        <StatTile label="QR'dan gelen" value={sourceTotal ? `%${Math.round(((stats.bySource.QR + stats.bySource.TABLE) / sourceTotal) * 100)}` : "—"} />
      </div>

      {stats.total === 0 ? (
        <Panel title="Henüz ziyaret yok" bodyClassName="p-[18px] text-sm text-muted-foreground">
          QR menünüz açıldıkça burada görünür. Not: Şube QR kodunu bu güncellemeden önce bastırdıysanız o kodla gelen
          ziyaretler &quot;Bağlantı&quot; olarak sayılır; yeni indirdiğiniz QR kodlar &quot;Şube QR kodu&quot; olarak ayrılır.
        </Panel>
      ) : (
        <>
          <div className="mb-4 grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <Panel title="Günlük açılış" bodyClassName="p-[18px]">
              <BarChart
                ariaLabel="Günlük menü açılış grafiği"
                formatAxis={(v) => compact.format(v)}
                labelEvery={stats.days > 31 ? 14 : stats.days > 10 ? 5 : 1}
                data={stats.daily.map((d) => ({
                  key: d.day,
                  label: dayLabel.format(utc(d.day)),
                  title: dayTitle.format(utc(d.day)),
                  value: d.count,
                  display: `${num.format(d.count)} açılış`,
                }))}
              />
            </Panel>
            <Panel title="Nereden geldiler" bodyClassName="p-[18px]">
              <ShareBars
                rows={(Object.keys(SOURCE_LABEL) as (keyof typeof SOURCE_LABEL)[]).map((k) => ({
                  key: k,
                  label: SOURCE_LABEL[k].label,
                  display: num.format(stats.bySource[k]),
                  share: sourceTotal ? stats.bySource[k] / sourceTotal : 0,
                  note: SOURCE_LABEL[k].note,
                }))}
              />
            </Panel>
          </div>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <Panel title="Saatlere göre" description="Dönem toplamı, Türkiye saati" bodyClassName="p-[18px]">
              <BarChart
                ariaLabel="Saatlik menü açılış grafiği"
                formatAxis={(v) => compact.format(v)}
                height={140}
                labelEvery={3}
                data={stats.hourly.map((count, h) => ({
                  key: String(h),
                  label: String(h).padStart(2, "0"),
                  title: `${String(h).padStart(2, "0")}:00 – ${String(h).padStart(2, "0")}:59`,
                  value: count,
                  display: `${num.format(count)} açılış`,
                }))}
              />
            </Panel>
            {stats.byBranch.length > 1 && (
              <Panel title="Şubeler" bodyClassName="p-[18px]">
                <ShareBars
                  rows={stats.byBranch.map((b) => ({
                    key: b.branchId,
                    label: b.name,
                    display: num.format(b.count),
                    share: stats.total ? b.count / stats.total : 0,
                  }))}
                />
              </Panel>
            )}
          </div>
        </>
      )}
    </>
  );
}
