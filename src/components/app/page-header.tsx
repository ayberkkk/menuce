import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { cn } from "@/lib/utils";

/** Sayfa başlığı: Manrope başlık, gri açıklama, sağda işlemler (cross-brow `adm-page-head`). */
export function PageHeader({
  title,
  description,
  back,
  actions,
}: {
  title: string;
  description?: React.ReactNode;
  back?: { href: string; label: string };
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 pb-6">
      {back && (
        <Link
          href={back.href}
          className="flex w-fit items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <ChevronLeft className="size-3.5" />
          {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-heading text-[26px] leading-tight font-bold tracking-[-0.03em]">{title}</h1>
          {description && <div className="mt-1.5 text-[13px] text-muted-foreground">{description}</div>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export function EmptyState({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-[10px] border border-dashed bg-card px-4 py-10 text-center text-[13px] text-muted-foreground">
      {children}
    </div>
  );
}

/** İstatistik kutusu: üstte küçük etiket, altta büyük Manrope rakam. */
export function StatTile({
  label,
  value,
  hint,
  href,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  href?: string;
}) {
  const body = (
    <>
      <span className="block text-[11px] text-muted-foreground">{label}</span>
      <strong className="mt-2 mb-1 block font-heading text-[26px] leading-none font-bold tracking-[-0.03em] tabular-nums">
        {value}
      </strong>
      {hint && <small className="text-[10px] text-[#9aa1ab]">{hint}</small>}
    </>
  );
  const className = "block rounded-[10px] border bg-card p-4";
  return href ? (
    <Link href={href} className={cn(className, "transition-colors hover:border-[#c9c5f6]")}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}

/** Başlıklı panel kartı (cross-brow `adm-card`). */
export function Panel({
  title,
  description,
  actions,
  children,
  className,
  bodyClassName,
}: {
  title?: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={cn("overflow-hidden rounded-[10px] border bg-card", className)}>
      {(title || actions) && (
        <header className="flex items-center justify-between gap-3 border-b border-[#eef0f3] px-[18px] py-[15px]">
          <div className="min-w-0">
            {title && <h2 className="font-heading text-sm font-bold">{title}</h2>}
            {description && <p className="mt-0.5 text-[11px] text-muted-foreground">{description}</p>}
          </div>
          {actions && <div className="flex flex-none items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}

/** Mono, küçük harf aralıklı etiket (tablo başlığı, rozet, üst başlık). */
export function MonoLabel({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("font-mono text-[9px] font-medium tracking-[0.08em] text-[#959ca6] uppercase", className)}>
      {children}
    </span>
  );
}

/** Noktalı durum rozeti (cross-brow `adm-badge`). */
export function StatusBadge({
  tone = "neutral",
  children,
}: {
  tone?: "ok" | "warn" | "bad" | "info" | "neutral";
  children: React.ReactNode;
}) {
  const tones = {
    ok: "bg-[#e9f7f0] text-[#28835e]",
    warn: "bg-[#fff4df] text-[#b4771c]",
    bad: "bg-[#fff0ef] text-[#bd5149]",
    info: "bg-iris-soft text-iris-foreground",
    neutral: "bg-[#f1f2f4] text-[#7a828d]",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-[5px] px-2 py-1 font-mono text-[10px] font-medium whitespace-nowrap",
        tones[tone],
      )}
    >
      <i className="size-1.5 rounded-full bg-current" aria-hidden />
      {children}
    </span>
  );
}
