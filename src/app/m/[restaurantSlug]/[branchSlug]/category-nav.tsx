"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/** Yapışkan kategori sekmeleri: kaydırdıkça etkin kategori vurgulanır, dokununca o bölüme gider. */
export function CategoryNav({ categories }: { categories: { id: string; name: string }[] }) {
  const [active, setActive] = useState(categories[0]?.id);
  const navRef = useRef<HTMLDivElement>(null);
  const clickedAt = useRef(0);

  useEffect(() => {
    const sections = categories
      .map((c) => document.getElementById(`k-${c.id}`))
      .filter((el): el is HTMLElement => el !== null);
    // Okuma bandındaki (üstteki sekme çubuğunun altı ile ekranın üst %40'ı) bölümleri takip et;
    // bant içinde sıralamada ilk olan bölüm etkin sayılır.
    const visible = new Set<string>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const id = e.target.id.slice(2);
          if (e.isIntersecting) visible.add(id);
          else visible.delete(id);
        }
        // Kullanıcının dokunduğu sekmeye yumuşak kaydırma sürerken vurgu zıplamasın
        if (Date.now() - clickedAt.current < 800) return;
        const first = categories.find((c) => visible.has(c.id));
        if (first) setActive(first.id);
      },
      { rootMargin: "-64px 0px -60% 0px" },
    );
    sections.forEach((s) => observer.observe(s));
    return () => observer.disconnect();
  }, [categories]);

  useEffect(() => {
    const nav = navRef.current;
    const button = nav?.querySelector<HTMLElement>(`[data-id="${active}"]`);
    if (nav && button) {
      nav.scrollTo({ left: button.offsetLeft - nav.clientWidth / 2 + button.clientWidth / 2, behavior: "smooth" });
    }
  }, [active]);

  if (categories.length < 2) return null;
  return (
    <nav aria-label="Kategoriler" className="sticky top-0 z-10 border-b bg-background/95 backdrop-blur">
      <div ref={navRef} className="mx-auto flex max-w-2xl gap-2 overflow-x-auto px-4 py-3 [scrollbar-width:none]">
        {categories.map((c) => (
          <a
            key={c.id}
            href={`#k-${c.id}`}
            data-id={c.id}
            aria-current={active === c.id ? "true" : undefined}
            onClick={() => {
              clickedAt.current = Date.now();
              setActive(c.id);
            }}
            className={cn(
              "shrink-0 rounded-full border px-4 py-2 text-sm font-medium whitespace-nowrap transition-colors",
              active === c.id
                ? "border-transparent bg-[var(--brand)] text-[var(--brand-fg)]"
                : "bg-background text-foreground hover:bg-muted",
            )}
          >
            {c.name}
          </a>
        ))}
      </div>
    </nav>
  );
}
