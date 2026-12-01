// Telegram Mini App'ni to'liq ekranda ochish (Bot API 8.0+).
// BotFather'dagi "Fullscreen" faqat Main App orqali ochilganda amal qiladi: menyu tugmasi, chatdagi tugma yoki
// havola orqali ochilsa ilova oddiy oynada qoladi. Shuning uchun to'liq ekran har ochilishda kodda so'raladi.

type FullscreenEvent = "fullscreenChanged" | "fullscreenFailed" | "activated";
type Handler = (event?: { error?: string }) => void;

interface FullscreenWebApp {
  platform?: string;
  isFullscreen?: boolean;
  isVersionAtLeast?: (version: string) => boolean;
  requestFullscreen?: () => void;
  onEvent?: (event: FullscreenEvent, handler: Handler) => void;
  offEvent?: (event: FullscreenEvent, handler: Handler) => void;
}

/** Faqat telefonda: kompyuterda to'liq ekran butun monitorni egallab oladi */
const MOBILE = new Set(["ios", "android", "android_x"]);
/** Telegram oynani ochish animatsiyasi paytidagi so'rovni e'tiborsiz qoldirishi mumkin — shu oraliqlarda qaytariladi (ms) */
const RETRY_DELAYS = [0, 250, 800, 2000];
/** Holat o'zgarmay qolsa ham Telegram'ga cheksiz so'rov yuborilmasin */
const MAX_REENTER = 5;

/** To'liq ekranni yoqadi va ilova qayta ochilganda (yig'ilgandan keyin) tiklaydi. Qaytgan funksiya — tozalash. */
export function keepFullscreen(app: object): () => void {
  const webApp = app as FullscreenWebApp;
  if (!webApp.requestFullscreen || !webApp.isVersionAtLeast?.("8.0") || !MOBILE.has(webApp.platform ?? "")) return () => {};

  let timers: ReturnType<typeof setTimeout>[] = [];
  /** Telegram shu ochilishda to'liq ekranni tasdiqladi (SDK'dagi isFullscreen sessiyadan eskirgan bo'lishi mumkin) */
  let confirmed = false;
  let unsupported = false;
  let reentered = 0;

  const stop = () => {
    timers.forEach(clearTimeout);
    timers = [];
  };
  const start = () => {
    stop();
    confirmed = false;
    if (unsupported) return;
    timers = RETRY_DELAYS.map((ms) =>
      setTimeout(() => {
        if (confirmed || unsupported) return;
        try {
          webApp.requestFullscreen?.();
        } catch {
          unsupported = true;
        }
      }, ms)
    );
  };
  const reenter = () => {
    if (reentered >= MAX_REENTER) return;
    reentered += 1;
    start();
  };

  const onChanged: Handler = () => {
    if (webApp.isFullscreen) {
      confirmed = true;
      stop();
    } else if (confirmed) {
      // To'liq ekrandan chiqib qoldi (masalan, ilova yig'ilib qayta ochilganda)
      reenter();
    }
  };
  const onFailed: Handler = (event) => {
    if (event?.error === "ALREADY_FULLSCREEN") {
      confirmed = true;
      stop();
    } else if (event?.error === "UNSUPPORTED") {
      unsupported = true;
      stop();
    }
  };
  const onActivated: Handler = () => {
    reentered = 0;
    start();
  };

  webApp.onEvent?.("fullscreenChanged", onChanged);
  webApp.onEvent?.("fullscreenFailed", onFailed);
  webApp.onEvent?.("activated", onActivated);
  start();

  return () => {
    stop();
    webApp.offEvent?.("fullscreenChanged", onChanged);
    webApp.offEvent?.("fullscreenFailed", onFailed);
    webApp.offEvent?.("activated", onActivated);
  };
}
