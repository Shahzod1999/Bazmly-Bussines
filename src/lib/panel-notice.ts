const KEY = "bazmly-panel-notice";

/** Panel ochilganda bir marta ko'rsatiladigan xabar (masalan, akkaunt ochildi, lekin rasmlar yuklanmadi) */
export function setPanelNotice(text: string) {
  try {
    sessionStorage.setItem(KEY, text);
  } catch {
    // sessionStorage yo'q — xabar ko'rsatilmaydi
  }
}

export function takePanelNotice(): string | null {
  try {
    const text = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    return text;
  } catch {
    return null;
  }
}
