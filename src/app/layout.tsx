import type { Metadata, Viewport } from "next";
import { DM_Mono, DM_Sans, Manrope } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { SITE, siteUrl } from "@/lib/site";
import "./globals.css";

// Gövde: DM Sans · Başlık: Manrope · Etiket/rakam: DM Mono (hepsi Türkçe karakterli latin-ext)
const sans = DM_Sans({ variable: "--font-dm-sans", subsets: ["latin", "latin-ext"] });
const heading = Manrope({ variable: "--font-manrope", subsets: ["latin", "latin-ext"] });
const mono = DM_Mono({ variable: "--font-dm-mono", weight: ["400", "500"], subsets: ["latin", "latin-ext"] });

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: SITE.name, template: `%s · ${SITE.name}` },
  description: SITE.description,
  applicationName: SITE.name,
  authors: [{ name: SITE.name }],
  creator: SITE.name,
  publisher: SITE.name,
  formatDetection: { telephone: false, email: false, address: false },
  openGraph: { type: "website", siteName: SITE.name, locale: SITE.locale },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#14161b",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="tr" className={`${sans.variable} ${heading.variable} ${mono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col bg-background text-foreground">
        {children}
        <Toaster richColors position="top-center" />
      </body>
    </html>
  );
}
