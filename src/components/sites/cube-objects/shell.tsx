import { Red_Hat_Mono } from "next/font/google";
import type { ReactNode } from "react";
import type { Lang } from "./i18n";
import "@/app/globals.css";
import "./cube.css";

/** The one typeface of the site, served from our own address. latin-ext carries ğ, ı, İ and ş. */
const redHatMono = Red_Hat_Mono({
  variable: "--font-red-hat-mono",
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500"],
});

/** The document around every page. Each language has its own root layout, so <html lang> is right. */
export function Shell({ lang, children }: { lang: Lang; children: ReactNode }) {
  return (
    <html lang={lang} className={`${redHatMono.variable} dark h-full antialiased`}>
      <body className="co-body min-h-full">{children}</body>
    </html>
  );
}
