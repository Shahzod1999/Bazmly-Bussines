import localFont from "next/font/local";

/**
 * Plus Jakarta Sans (SIL Open Font License 1.1, github.com/tokotype/PlusJakartaSans).
 * Fayllar loyihaning ichida: build Google Fonts'ga bog'liq emas.
 * Har fayl variable shrift (300–800) va faqat o'z belgilar oralig'ini beradi.
 * Asosiy (latin) fayl oldindan yuklanadi, qolganlari faqat kerak bo'lganda.
 */
const latin = localFont({
  src: "./plus-jakarta-sans-latin.woff2",
  weight: "300 800",
  style: "normal",
  display: "swap",
  adjustFontFallback: false, // zaxira globals.css'da: Google'dagi o'lchamlar bilan
  variable: "--font-jakarta-latin",
  declarations: [
    {
      prop: "unicode-range",
      value:
        "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD",
    },
  ],
});

const latinExt = localFont({
  src: "./plus-jakarta-sans-latin-ext.woff2",
  weight: "300 800",
  style: "normal",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  variable: "--font-jakarta-latin-ext",
  declarations: [
    {
      prop: "unicode-range",
      // latin faylidagi belgilar (U+0131, U+0152-0153, U+02BB-02BC, ...) bu yerda takrorlanmaydi
      value:
        "U+0100-0130, U+0132-0151, U+0154-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF",
    },
  ],
});

const vietnamese = localFont({
  src: "./plus-jakarta-sans-vietnamese.woff2",
  weight: "300 800",
  style: "normal",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  variable: "--font-jakarta-vietnamese",
  declarations: [
    { prop: "unicode-range", value: "U+0300-0301, U+0303, U+0309, U+0323, U+1EA0-1EF1" },
  ],
});

const cyrillicExt = localFont({
  src: "./plus-jakarta-sans-cyrillic-ext.woff2",
  weight: "300 800",
  style: "normal",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
  variable: "--font-jakarta-cyrillic-ext",
  declarations: [
    {
      prop: "unicode-range",
      value: "U+0460-052F, U+1C80-1C8A, U+20B4, U+2DE0-2DFF, U+A640-A69F, U+FE2E-FE2F",
    },
  ],
});

/** <html> uchun klasslar; font-family ro'yxati globals.css'da. */
export const fontVariables = [latin, latinExt, vietnamese, cyrillicExt]
  .map((font) => font.variable)
  .join(" ");
