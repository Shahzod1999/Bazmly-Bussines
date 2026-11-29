import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { Plus_Jakarta_Sans, Geist_Mono } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { AuthProvider } from "@/contexts/AuthContext";
import SplashScreen from "@/components/splash-screen";
import { TelegramProvider } from "@/components/telegram-provider";

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta-sans",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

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
      className={`${plusJakartaSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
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
