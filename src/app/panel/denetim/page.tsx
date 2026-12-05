import type { Metadata } from "next";
import Link from "next/link";
import { MonoLabel, PageHeader, Panel, StatusBadge } from "@/components/app/page-header";
import { AUDIT_LABEL, MONEY_ACTIONS, describeAudit } from "@/lib/audit-format";
import { AUDIT_ACTIONS, auditFilterSchema } from "@/lib/schemas";
import { addDaysIso, istanbulIsoDate } from "@/lib/time";
import { requireRestaurantAdmin } from "@/server/auth/session";
import { orNotFound } from "@/server/page";
import { listBranches } from "@/server/services/branch";
import { listAuditLog } from "@/server/services/reports";

export const metadata: Metadata = { title: "Denetim kaydı" };

const dateTime = new Intl.DateTimeFormat("tr-TR", { dateStyle: "short", timeStyle: "medium", timeZone: "Europe/Istanbul" });

const inputClass = "h-9 rounded-[7px] border border-input bg-card px-2.5 text-[13px] font-normal";

export default async function AuditPage({ searchParams }: PageProps<"/panel/denetim">) {
  const ctx = await requireRestaurantAdmin();
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const today = istanbulIsoDate();
  const defaults = { from: addDaysIso(today, -29), to: today, branchId: null, action: null, cursor: null };

  const parsed = auditFilterSchema.safeParse({
    from: one(sp.bas) ?? defaults.from,
    to: one(sp.bit) ?? defaults.to,
    branchId: one(sp.sube),
    action: one(sp.islem),
    cursor: one(sp.imlec),
  });
  const filterError = parsed.success ? null : (parsed.error.issues[0]?.message ?? "Geçersiz filtre");
  const filter = parsed.success ? parsed.data : defaults;

  const branches = await listBranches(ctx);
  const { rows, nextCursor } = await orNotFound(listAuditLog(ctx, filter));

  const base = {
    bas: filter.from,
    bit: filter.to,
    ...(filter.branchId ? { sube: filter.branchId } : {}),
    ...(filter.action ? { islem: filter.action } : {}),
  };

  return (
    <>
      <PageHeader
        title="Denetim kaydı"
        description="İptal, indirim, iade, fiyat ve personel değişiklikleri; kim, ne zaman, neden. Kayıtlar değiştirilemez."
      />

      <form method="get" className="mb-5 flex flex-wrap items-end gap-3 rounded-[10px] border bg-card p-3">
        <label className="grid gap-1 text-[11px] font-semibold text-[#59606b]">
          Başlangıç
          <input type="date" name="bas" defaultValue={filter.from} max={today} className={inputClass} />
        </label>
        <label className="grid gap-1 text-[11px] font-semibold text-[#59606b]">
          Bitiş
          <input type="date" name="bit" defaultValue={filter.to} max={today} className={inputClass} />
        </label>
        <label className="grid gap-1 text-[11px] font-semibold text-[#59606b]">
          İşlem
          <select name="islem" defaultValue={filter.action ?? ""} className={inputClass}>
            <option value="">Tüm işlemler</option>
            {AUDIT_ACTIONS.filter((a) => a !== "RESTAURANT_CREATE").map((a) => (
              <option key={a} value={a}>
                {AUDIT_LABEL[a]}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-[11px] font-semibold text-[#59606b]">
          Şube
          <select name="sube" defaultValue={filter.branchId ?? ""} className={inputClass}>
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
        {filterError && <p className="w-full text-xs text-destructive">{filterError}. Son 30 gün gösteriliyor.</p>}
      </form>

      <Panel>
        {rows.length === 0 ? (
          <p className="px-[18px] py-12 text-center text-xs text-muted-foreground">Bu filtreyle kayıt yok.</p>
        ) : (
          <ul className="divide-y divide-[#f1f2f5]">
            {rows.map((r) => {
              const action = r.action as keyof typeof AUDIT_LABEL;
              return (
                <li key={r.id} className="grid gap-x-4 gap-y-1 px-[18px] py-3 text-xs sm:grid-cols-[150px_minmax(0,1fr)]">
                  <div className="flex flex-wrap items-center gap-2 sm:block">
                    <time dateTime={r.at.toISOString()} className="block font-mono text-[11px] text-[#8a919c]">
                      {dateTime.format(r.at)}
                    </time>
                    <span className="sm:mt-1.5 sm:block">
                      <StatusBadge tone={MONEY_ACTIONS.has(action) ? "warn" : "info"}>{AUDIT_LABEL[action] ?? r.action}</StatusBadge>
                    </span>
                  </div>
                  <div className="min-w-0">
                    <p className="font-semibold text-foreground">{describeAudit(action, r.before, r.after)}</p>
                    <p className="mt-0.5 text-muted-foreground">
                      {r.actorName}
                      {r.branchName && ` · ${r.branchName}`}
                      {r.reason && (
                        <>
                          {" · "}
                          <span className="text-foreground">&quot;{r.reason}&quot;</span>
                        </>
                      )}
                    </p>
                    <details className="mt-1.5">
                      <summary className="w-fit cursor-pointer text-[11px] text-[#8a919c] hover:text-foreground">Ham kayıt</summary>
                      <div className="mt-2 grid gap-2 sm:grid-cols-2">
                        {(["before", "after"] as const).map((k) => (
                          <div key={k} className="min-w-0 rounded-[7px] bg-[#fafbfc] p-2.5">
                            <MonoLabel>{k === "before" ? "ÖNCE" : "SONRA"}</MonoLabel>
                            <pre className="mt-1 overflow-x-auto font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-[#59606b]">
                              {r[k] === null || r[k] === undefined ? "—" : JSON.stringify(r[k], null, 2)}
                            </pre>
                          </div>
                        ))}
                      </div>
                      <p className="mt-1.5 font-mono text-[10px] text-[#9aa1ab]">
                        {r.entityType} · {r.entityId}
                      </p>
                    </details>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {(nextCursor || filter.cursor) && (
          <div className="flex items-center justify-between gap-3 border-t border-[#eef0f3] px-[18px] py-3 text-xs">
            {filter.cursor ? (
              <Link href={`/panel/denetim?${new URLSearchParams(base)}`} className="font-semibold text-iris-foreground hover:underline">
                ← En yeniye dön
              </Link>
            ) : (
              <span />
            )}
            {nextCursor && (
              <Link
                href={`/panel/denetim?${new URLSearchParams({ ...base, imlec: nextCursor })}`}
                className="font-semibold text-iris-foreground hover:underline"
              >
                Daha eski kayıtlar →
              </Link>
            )}
          </div>
        )}
      </Panel>
    </>
  );
}
