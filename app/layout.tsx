import type { Metadata, Viewport } from "next";
import { Press_Start_2P, VT323 } from "next/font/google";
import { Suspense } from "react";
import { Nav, NavFallback } from "@/components/nav";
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
  description: "8-week interview prep: today's DSA, system design and WebDev list, decided for you.",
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
        {/* usePathname() needs a Suspense boundary on routes with params unknown at build time (/tracks/[track]) */}
        <Suspense fallback={<NavFallback />}>
          <Nav />
        </Suspense>
        <div className="flex-1 pb-28 md:pb-0">{children}</div>
        <Toaster
          theme="dark"
          position="top-center"
          toastOptions={{
            classNames: {
              toast: "!rounded-none !border-2 !border-black !bg-panel !text-lg ![box-shadow:4px_4px_0_0_#000]",
              actionButton: "!rounded-none !border-2 !border-black !bg-coin !px-2 !font-pixel !text-[9px] !uppercase !text-ink",
            },
          }}
        />
        <SwRegister />
        <Suspense fallback={null}>
          <OutboxSync />
        </Suspense>
      </body>
    </html>
  );
}
