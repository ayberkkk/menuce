/** "@kullanici", "https://www.instagram.com/kullanici/?hl=tr" veya "kullanici" → "kullanici" (doğrulama yapmaz). */
export function instagramHandle(input: string): string {
  return input
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/^(www\.)?instagram\.com\//i, "")
    .replace(/^@/, "")
    .replace(/[/?#].*$/, "");
}
