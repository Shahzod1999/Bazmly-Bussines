export const THEME_KEY = "bazmly-theme";

/** Birinchi kadrdan oldin (layout <head>): saqlangan mavzu, bo'lmasa yorug'. Qorong'ida oq chaqnash bo'lmaydi. */
export const themeInitScript = `(function(){var t="light";try{if(localStorage.getItem("${THEME_KEY}")==="dark")t="dark"}catch(e){}var r=document.documentElement;r.classList.add(t);r.style.colorScheme=t})()`;
