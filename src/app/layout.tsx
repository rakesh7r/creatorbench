import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { BuyMeACoffeeWidget } from "@/components/support/BuyMeACoffee";
import { WorkbenchShell } from "@/components/layout/WorkbenchShell";
import {
  APP_DEFAULT_TITLE,
  APP_DESCRIPTION,
  APP_NAME,
  APP_THEME_DARK,
  APP_THEME_LIGHT,
  getMetadataBase,
} from "@/lib/brand";
import { X_HANDLE } from "@/lib/contact";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: APP_THEME_DARK },
    { media: "(prefers-color-scheme: light)", color: APP_THEME_LIGHT },
  ],
};

export const metadata: Metadata = {
  metadataBase: getMetadataBase(),
  applicationName: APP_NAME,
  title: {
    default: APP_DEFAULT_TITLE,
    template: `%s — ${APP_NAME}`,
  },
  description: APP_DESCRIPTION,
  appleWebApp: {
    capable: true,
    title: APP_NAME,
    statusBarStyle: "black-translucent",
  },
  openGraph: {
    type: "website",
    siteName: APP_NAME,
    title: APP_DEFAULT_TITLE,
    description: APP_DESCRIPTION,
    images: [{ url: "/icon-512.png", width: 512, height: 512, alt: APP_NAME }],
  },
  twitter: {
    card: "summary",
    creator: `@${X_HANDLE}`,
    title: APP_DEFAULT_TITLE,
    description: APP_DESCRIPTION,
    images: ["/icon-512.png"],
  },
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
        <Suspense
          fallback={
            <div className="min-h-screen w-full bg-canvas text-ink" />
          }
        >
          <WorkbenchShell>{children}</WorkbenchShell>
        </Suspense>
        <BuyMeACoffeeWidget />
      </body>
    </html>
  );
}
