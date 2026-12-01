export const THEME_KEY = "bazmly-theme";
/** sessionStorage: shu ochilishda kirish animatsiyasi ko'rsatilgan */
export const SPLASH_KEY = "bazmly-splash-shown";

/**
 * Birinchi kadrdan oldin (layout <head>): saqlangan mavzu, bo'lmasa yorug' (qorong'ida oq chaqnash bo'lmaydi).
 * Kirish animatsiyasi ilova ochilganda bir marta: sahifa qayta yuklansa (til almashishi, akkaunt ochilgach o'tish) takrorlanmaydi.
 */
export const themeInitScript = `(function(){var t="light",r=document.documentElement;try{if(localStorage.getItem("${THEME_KEY}")==="dark")t="dark"}catch(e){}r.classList.add(t);r.style.colorScheme=t;try{if(sessionStorage.getItem("${SPLASH_KEY}"))r.dataset.splash="off"}catch(e){}})()`;
