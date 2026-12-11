import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { BuyMeACoffeeWidget } from "@/components/support/BuyMeACoffee";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const appName = process.env.NEXT_PUBLIC_APP_NAME || "CreatorBench";

export const metadata: Metadata = {
  title: `${appName} — Local-First Creator Studio`,
  description:
    "Zero-upload, watermark-free browser tools for creators: screenshot beautifier, social crop & resize, image optimizer, palette contrast lab, thread splitter, and EXIF guard.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-theme="dark"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full bg-canvas text-ink selection:bg-butter selection:text-butter-ink">
        {children}
        <BuyMeACoffeeWidget />
      </body>
    </html>
  );
}
