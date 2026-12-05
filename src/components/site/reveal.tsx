"use client";

import { useEffect } from "react";

/**
 * [data-reveal] öğelerini kaydırınca belirtir. JS yoksa veya hareket azaltılmışsa her şey baştan görünür
 * (gizleme sınıfı .fx yalnızca burada eklenir).
 */
export function Reveal() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const root = document.querySelector(".lp");
    if (!root) return;
    root.classList.add("fx");
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.classList.add("in");
            io.unobserve(e.target);
          }
        }
      },
      { rootMargin: "0px 0px -8% 0px" },
    );
    root.querySelectorAll("[data-reveal]").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
  return null;
}
