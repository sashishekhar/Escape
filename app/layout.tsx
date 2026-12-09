import type { Metadata, Viewport } from "next";
import { Press_Start_2P, VT323 } from "next/font/google";
import { Suspense } from "react";
import { DemoBanner } from "@/components/demo/demo-banner";
import { NavFallback } from "@/components/nav";
import { NavServer } from "@/components/nav-server";
import { SwRegister } from "@/components/sw-register";
import { OutboxSync } from "@/components/sync/outbox-sync";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const vt323 = VT323({
  variable: "--font-vt323",
  weight: "400",
  subsets: ["latin"],
});

const pressStart = Press_Start_2P({
  variable: "--font-press-start",
  weight: "400",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Escape",
  description: "Interview prep: today's DSA, system design, WebDev and AI engineering list, decided for you.",
  appleWebApp: { capable: true, title: "Escape", statusBarStyle: "black-translucent" },
  icons: { apple: "/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#0b0b16",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`dark ${vt323.variable} ${pressStart.variable} h-full`}>
      <body className="flex min-h-full flex-col bg-ink text-foreground">
        {/* Reads the session cookie, so it streams in on its own */}
        <Suspense fallback={null}>
          <DemoBanner />
        </Suspense>
        {/* Reads the session (and usePathname() needs a boundary on /tracks/[track]), so it streams in */}
        <Suspense fallback={<NavFallback />}>
          <NavServer />
        </Suspense>
        <div className="flex-1 pb-28 md:pb-0">{children}</div>
        <Toaster />
        <SwRegister />
        <Suspense fallback={null}>
          <OutboxSync />
        </Suspense>
      </body>
    </html>
  );
}
