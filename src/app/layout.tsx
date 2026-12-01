import type { Metadata, Viewport } from "next";
import Script from "next/script";
import "./globals.css";
import { fontVariables } from "./fonts";
import { ThemeProvider } from "@/components/theme-provider";
import { AuthProvider } from "@/contexts/AuthContext";
import SplashScreen from "@/components/splash-screen";
import { TelegramProvider } from "@/components/telegram-provider";

export const metadata: Metadata = {
  title: "Bazmly Business — hamkor paneli",
  description: "Restoran va to'yxonalar uchun Bazmly hamkor paneli.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="uz"
      className={`${fontVariables} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        {/* Saqlangan mavzu birinchi chizishdan oldin: yuklanish ekrani qorong'i rejimda oq bo'lib miltillamaydi */}
        <Script
          id="bazmly-theme-init"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{
            __html: `try{if(localStorage.getItem("bazmly-theme")==="dark"){var r=document.documentElement;r.classList.add("dark");r.style.colorScheme="dark"}}catch(e){}`,
          }}
        />
        <Script src="https://telegram.org/js/telegram-web-app.js" strategy="beforeInteractive" />
      </head>
      <body className="min-h-full bg-[var(--background)] text-foreground transition-colors duration-300 flex justify-center items-stretch">
        <ThemeProvider>
          <TelegramProvider />
          <AuthProvider>
            {/* Global App Load Splash Screen */}
            <SplashScreen />
            
            {/* Centered Mobile-only Device Mock Frame */}
            <div className="w-full max-w-md min-h-[var(--tg-viewport-height)] bg-[var(--background)] flex flex-col shadow-2xl relative pt-[var(--tg-safe-top)] border-x border-brand-light-border dark:border-brand-dark-border">
              {/* Telegram to'liq ekran: status bar va "Yopish"/"..." tugmalari ostidagi zona — kontent shu yerga chiqmaydi */}
              <div aria-hidden="true" className="fixed top-0 inset-x-0 z-40 max-w-md mx-auto h-[var(--tg-safe-top)] bg-[var(--background)] pointer-events-none" />
              {children}
            </div>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
