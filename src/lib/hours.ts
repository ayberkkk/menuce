/**
 * Şube çalışma saatleri serbest metin olarak girilir ("Hafta içi 08:00–23:00\nHafta sonu 09:00–00:00").
 * Bu modül metni güvenle anlayabildiğinde "şu an açık / kapalı" durumunu hesaplar.
 * Anlayamadığı bir satır varsa hiç tahmin yapmaz (null): menü yalnızca yazılan metni gösterir.
 *
 * Anlaşılan biçimler (satır başına bir kural, sonraki satır öncekini ezer):
 *   "08:00–23:00"                    → her gün
 *   "Her gün 10.00 - 22.00"
 *   "Hafta içi 08:00–23:00", "Hafta sonu 09:00–00:00"
 *   "Pzt–Cuma 09:00–18:00", "Cumartesi, Pazar 10:00–02:00" (gece yarısını geçebilir)
 *   "Pazartesi kapalı"
 */

/** 0 = Pazar … 6 = Cumartesi (Date.getDay ile aynı) */
type Day = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export interface HoursRule {
  days: Day[];
  /** Gece yarısından dakika; kapalı günlerde null */
  open: number | null;
  /** open'dan büyük; gece yarısını geçen saatlerde 1440'tan büyük olabilir */
  close: number | null;
}

const ALL: Day[] = [0, 1, 2, 3, 4, 5, 6];
const DAY_NAMES: [string, Day][] = [
  ["cumartesi", 6],
  ["pazartesi", 1],
  ["persembe", 4],
  ["carsamba", 3],
  ["pazar", 0],
  ["sali", 2],
  ["cuma", 5],
  ["cmt", 6],
  ["cts", 6],
  ["pzt", 1],
  ["prs", 4],
  ["per", 4],
  ["crs", 3],
  ["car", 3],
  ["paz", 0],
  ["sal", 2],
  ["cum", 5],
];
const DAY_LABEL = ["Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi"];

const norm = (s: string) =>
  s
    .toLocaleLowerCase("tr")
    .replace(/ı/g, "i")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .trim();

const TIME_RANGE = /(\d{1,2})[:.](\d{2})\s*(?:-|–|—|ile)\s*(\d{1,2})[:.](\d{2})/;

function parseDays(label: string): Day[] | null {
  const l = norm(label).replace(/[:,;]+$/g, "").trim();
  if (l === "" || l === "her gun" || l === "hergun" || l === "her gun acigiz" || l === "7/24") return ALL;
  if (l === "hafta ici") return [1, 2, 3, 4, 5];
  if (l === "hafta sonu") return [6, 0];
  // Gün adları: aralık (Pzt–Cuma) ya da liste (Cmt, Paz)
  const tokens = l.split(/\s*(?:,|ve|&|\/)\s*/).filter(Boolean);
  const days: Day[] = [];
  for (const token of tokens) {
    const range = token.split(/\s*(?:-|–|—)\s*/);
    if (range.length > 2) return null;
    const ids = range.map(dayOf);
    if (ids.some((d) => d === null)) return null;
    if (ids.length === 1) days.push(ids[0]!);
    else {
      // Pazartesi'den başlayan hafta: Pzt–Paz geçerli
      const order = (d: Day) => (d + 6) % 7;
      const [a, b] = [order(ids[0]!), order(ids[1]!)];
      if (b < a) return null;
      for (let i = a; i <= b; i++) days.push(((i + 1) % 7) as Day);
    }
  }
  return days.length ? days : null;
}

function dayOf(token: string): Day | null {
  const t = token.replace(/\.$/, "").trim();
  // "cumartesi" "cuma"dan önce denenmeli; listede uzunlar önde
  for (const [name, d] of DAY_NAMES) if (t === name) return d;
  for (const [name, d] of DAY_NAMES) if (name.length >= 4 && t.startsWith(name)) return d;
  return null;
}

/** Metni kurallara çevirir. Anlaşılmayan tek bir satır bile varsa null. */
export function parseHours(text: string | null | undefined): HoursRule[] | null {
  if (!text?.trim()) return null;
  const rules: HoursRule[] = [];
  for (const raw of text.split(/\n+/)) {
    const line = raw.trim();
    if (!line) continue;
    const n = norm(line);
    const m = TIME_RANGE.exec(line);
    if (m) {
      const [oh, om, ch, cm] = [m[1], m[2], m[3], m[4]].map(Number);
      if (oh > 24 || ch > 24 || om > 59 || cm > 59) return null;
      // Saatten sonra açıklama kalmamalı ("08:00–23:00 (mutfak 22:00)" gibi satırları tahmin etmiyoruz)
      if (line.slice(m.index + m[0].length).trim()) return null;
      const days = parseDays(line.slice(0, m.index));
      if (!days) return null;
      const open = oh * 60 + om;
      let close = ch * 60 + cm;
      if (close <= open) close += 24 * 60;
      rules.push({ days, open, close });
    } else if (/\bkapali\b/.test(n)) {
      const days = parseDays(n.replace(/\bkapali\b/, ""));
      if (!days) return null;
      rules.push({ days, open: null, close: null });
    } else {
      return null;
    }
  }
  return rules.length ? rules : null;
}

/** Günün geçerli kuralı (sonraki satır öncekini ezer). */
function ruleFor(rules: HoursRule[], day: Day): HoursRule | undefined {
  let found: HoursRule | undefined;
  for (const r of rules) if (r.days.includes(day)) found = r;
  return found;
}

const hhmm = (min: number) => {
  const m = ((min % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

/**
 * `title`: "Şu an açık" / "Şu an kapalı"; `detail`: "Kapanış 23:00", "Açılış 09:00", "Yarın açılış 09:00".
 * Saate göre değişen ekler ("23:00'e", "09:00'da") kullanılmaz; yanlış ek göze batar.
 */
export interface OpenStatus {
  open: boolean;
  title: string;
  detail: string | null;
}

/** İstanbul saatine göre gün ve dakika. */
export function istanbulNow(date: Date = new Date()): { day: Day; minute: number } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Istanbul",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday")) as Day;
  return { day, minute: Number(get("hour")) * 60 + Number(get("minute")) };
}

export function openStatus(rules: HoursRule[], now: { day: Day; minute: number }): OpenStatus {
  const { day, minute } = now;
  const today = ruleFor(rules, day);
  const prev = ruleFor(rules, ((day + 6) % 7) as Day);
  const open = (detail: string | null): OpenStatus => ({ open: true, title: "Şu an açık", detail });
  const closed = (detail: string | null): OpenStatus => ({ open: false, title: "Şu an kapalı", detail });

  // Dünden taşan saatler (ör. Cumartesi 10:00–02:00, Pazar 01:00)
  if (prev?.open != null && prev.close! > 1440 && minute < prev.close! - 1440) {
    return open(`Kapanış ${hhmm(prev.close!)}`);
  }
  if (today?.open != null && minute >= today.open && minute < today.close!) {
    return open(today.close! - today.open >= 1440 ? "24 saat açık" : `Kapanış ${hhmm(today.close!)}`);
  }
  if (today?.open != null && minute < today.open) return closed(`Açılış ${hhmm(today.open)}`);
  for (let i = 1; i <= 7; i++) {
    const d = ((day + i) % 7) as Day;
    const r = ruleFor(rules, d);
    if (r?.open != null) return closed(`${i === 1 ? "Yarın" : DAY_LABEL[d]} açılış ${hhmm(r.open)}`);
  }
  return closed(null);
}
