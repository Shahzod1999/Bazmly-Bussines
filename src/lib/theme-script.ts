/**
 * Foydalanuvchi "Mode" bilan qo'lda tanlagan mavzu: "dark@light" — qurilma yorug' paytida qorong'i tanlangan.
 * Qurilma mavzusi o'zgarsa tanlov bekor bo'ladi va panel qurilmaga ergashadi.
 * (Eski "bazmly-theme" kaliti ishlatilmaydi: unga mavzu foydalanuvchi tanlamasa ham yozilardi.)
 */
export const THEME_CHOICE_KEY = "bazmly-theme-choice";
/** sessionStorage: shu ochilishda kirish animatsiyasi ko'rsatilgan */
export const SPLASH_KEY = "bazmly-splash-shown";

/**
 * Birinchi kadrdan oldin (layout <head>): qurilma mavzusi, splash ham shu rangda ochiladi.
 * Telegram ichida — Telegram mavzusi (SDK hali yuklanmagan: URL'dagi yoki SDK sessiyada saqlagan bg_color,
 * SDK'ning isColorDark qoidasi bilan), tashqarida — tizim sozlamasi.
 * Kirish animatsiyasi ilova ochilganda bir marta: sahifa qayta yuklansa (til almashishi, akkaunt ochilgach o'tish) takrorlanmaydi.
 */
export const themeInitScript = `(function(){var r=document.documentElement,bg="",t;
try{var p=new URLSearchParams(location.hash.slice(1)).get("tgWebAppThemeParams")||sessionStorage.getItem("__telegram__themeParams");if(p)bg=String(JSON.parse(p).bg_color||"").replace(/[\\s#]/g,"")}catch(e){}
if(/^[0-9a-f]{6}$/i.test(bg)){var n=parseInt(bg,16),a=n>>16,b=n>>8&255,c=n&255;t=Math.sqrt(.299*a*a+.587*b*b+.114*c*c)<120?"dark":"light"}
else{t="light";try{if(matchMedia("(prefers-color-scheme: dark)").matches)t="dark"}catch(e){}}
try{var s=(localStorage.getItem("${THEME_CHOICE_KEY}")||"").split("@");if(s[1]===t&&(s[0]==="dark"||s[0]==="light"))t=s[0]}catch(e){}
r.classList.add(t);r.style.colorScheme=t;
try{if(sessionStorage.getItem("${SPLASH_KEY}"))r.dataset.splash="off"}catch(e){}})()`;
