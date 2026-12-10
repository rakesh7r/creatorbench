import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const appName = process.env.NEXT_PUBLIC_APP_NAME || "LocalKit";

export const metadata: Metadata = {
  title: `${appName} — Local-First Browser Utility Workbench`,
  description:
    "Fast, zero-upload browser utilities for images, JSON, JWTs, passwords, and text diffs. Everything runs locally on your device.",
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
      </body>
    </html>
  );
}
