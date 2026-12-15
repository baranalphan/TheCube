import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Red_Hat_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const redHatMono = Red_Hat_Mono({
  variable: "--font-red-hat-mono",
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600"],
});

const TITLE = "Objects in Steel \u2014 Furniture Collection";
const DESCRIPTION =
  "A table tennis table, an armchair, a coffee table and a wardrobe, folded from brushed stainless steel. Turn them in 3D, view them in your room and request a quote.";

export const metadata: Metadata = {
  // Absolute URLs for the social image; set NEXT_PUBLIC_SITE_URL to the deployed origin.
  metadataBase: process.env.NEXT_PUBLIC_SITE_URL ? new URL(process.env.NEXT_PUBLIC_SITE_URL) : undefined,
  title: TITLE,
  description: DESCRIPTION,
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    images: [
      {
        url: "/sites/mechacorp/social/og.jpg",
        width: 1200,
        height: 630,
        alt: "Brushed stainless steel table tennis table on a grey studio floor.",
      },
    ],
  },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
};

export const viewport: Viewport = {
  themeColor: "#000000",
  colorScheme: "dark",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${redHatMono.variable} dark h-full antialiased`}
      style={{ backgroundColor: "#000" }}
    >
      <head>
      </head>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
