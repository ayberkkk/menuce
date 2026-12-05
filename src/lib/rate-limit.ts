/**
 * Basit bellek içi hız sınırlayıcı (tek sunucu için yeterli).
 * Birden fazla app replikası çalıştırılırsa Postgres tabanlı bir sayaçla değiştirilmeli.
 */
const buckets = new Map<string, number[]>();

export function isRateLimited(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const hits = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
  buckets.set(key, hits);
  return hits.length >= limit;
}

export function recordHit(key: string): void {
  const hits = buckets.get(key) ?? [];
  hits.push(Date.now());
  buckets.set(key, hits);
}

export function resetHits(key: string): void {
  buckets.delete(key);
}
