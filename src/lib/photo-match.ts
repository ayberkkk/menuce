/**
 * Toplu fotoğraf yüklemede dosya adını ürün adıyla eşleştirir.
 * "adana-kebap.jpg", "Adana_Kebap (2).JPG", "01 adana kebap.webp" → "Adana Kebap"
 */
export function normalizeName(s: string): string {
  return s
    .replace(/\.[a-z0-9]{2,5}$/i, "") // uzantı
    .toLocaleLowerCase("tr")
    .replace(/ı/g, "i")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/\(\d+\)/g, " ") // "(2)" kopya eki
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/^\d+\s+/, "") // baştaki sıra numarası
    .trim();
}

export interface NamedItem {
  id: string;
  name: string;
}

/**
 * Önce birebir eşleşme, sonra adı dosya adının içinde geçen en uzun ürün (veya tersi).
 * Aynı ürüne iki dosya düşerse yalnızca ilki eşleşir; diğeri boş kalır (kullanıcı seçer).
 */
export function matchFiles<T extends NamedItem>(fileNames: string[], items: T[]): (T | null)[] {
  const normItems = items.map((i) => ({ item: i, n: normalizeName(i.name) })).filter((x) => x.n.length > 0);
  const used = new Set<string>();
  return fileNames.map((file) => {
    const f = normalizeName(file);
    if (!f) return null;
    const free = normItems.filter((x) => !used.has(x.item.id));
    const exact = free.find((x) => x.n === f);
    const pick =
      exact ??
      free
        .filter((x) => (x.n.length >= 3 && ` ${f} `.includes(` ${x.n} `)) || (f.length >= 3 && ` ${x.n} `.includes(` ${f} `)))
        .sort((a, b) => b.n.length - a.n.length)[0];
    if (!pick) return null;
    used.add(pick.item.id);
    return pick.item;
  });
}
