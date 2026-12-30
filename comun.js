/* =====================================================================
   COMUN.JS · lo que comparten index, portafolio y valoraciones
   ---------------------------------------------------------------------
   MIS NOTAS (para no olvidarme):
   - Va en la misma carpeta que los HTML y se carga con
     <script src="comun.js"> ANTES del script de cada página.
   - Aquí NO se toca el DOM al cargar: solo defino funciones. Cada
     página llama a iniciarIdioma() cuando ya guardó su copia ORIGINAL
     (si no, el exportador de #editar guardaría la página traducida).
   - Textos fijos de la interfaz -> diccionario UI (es / en / fr).
     En el HTML llevan data-i18n="clave" (o data-i18n-ph, -aria, -html).
   - Textos míos (servicios, condiciones, títulos) -> D.i18n de cada
     página, con la clave en ESPAÑOL: T("texto") busca su traducción y
     si no existe muestra el original.
   - Otros idiomas: widget de Google, se carga SOLO si el cliente lo pide.
   ---------------------------------------------------------------------
   ÍNDICE
     1 utilidades · 2 diccionario de la interfaz · 3 idioma · 4 Google
     5 moneda · 6 datos remotos (hoja de Google) · 7 editor (importar y
     panel de traducciones)
   ===================================================================== */
"use strict";

/* =====================================================================
   1. UTILIDADES
   ===================================================================== */
const $ = id => document.getElementById(id);

// escapo todo lo que meto en innerHTML (lo del cliente sobre todo)
const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));

// solo dejo pasar http(s), rutas relativas a imágenes (img/foto.jpg) y las
// subidas desde #editar (data:image). Nada de javascript: ni cosas raras.
const urlSegura = (u, soloWeb) => {
  u = String(u ?? "").trim();
  if (soloWeb) return /^https?:\/\//i.test(u) ? u : "";
  return /^(https?:\/\/|data:image\/)/i.test(u) || /^(?![\w+.-]+:|\/\/)[\w ./%()-]+\.(png|jpe?g|webp|gif|avif)$/i.test(u) ? u : "";
};

// link de "compartir" de Google Drive -> link directo de imagen
const imgUrl = u => {
  u = String(u ?? "").trim();
  const m = /drive\.google\.com\/file\/d\/([\w-]+)/.exec(u) || /drive\.google\.com\/(?:open|uc)\?(?:[^#]*&)?id=([\w-]+)/.exec(u);
  return m ? `https://lh3.googleusercontent.com/d/${m[1]}` : u;
};

const hoy = l => new Date().toLocaleDateString(l || "es");
const leer = k => { try { return localStorage.getItem(k); } catch { return null; } };
const guardar = (k, v) => { try { localStorage.setItem(k, v); } catch {} };

// pongo el mensaje en un <p> con color (verde bien / rojo mal)
function avisar(id, msg, mal){
  const el = $(id);
  el.textContent = msg;
  el.style.color = mal ? "var(--rojo)" : "var(--verde)";
}

// JSON ordenado para el HTML exportado: una línea por servicio / reseña / trabajo (no todo en una sola línea larga)
function jsonBonito(v, nivel = 0){
  const pad = "  ".repeat(nivel + 1), cierre = "  ".repeat(nivel);
  const prim = x => x === null || typeof x !== "object";
  if (prim(v)) return JSON.stringify(v);
  const hijos = Array.isArray(v) ? v : Object.values(v);
  if (!hijos.length) return Array.isArray(v) ? "[]" : "{}";
  const plano = hijos.every(prim);
  const corto = plano && hijos.length <= 6 && JSON.stringify(v).length < 160;
  if (corto) return JSON.stringify(v);
  const filas = Array.isArray(v) ? v.map(x => pad + jsonBonito(x, nivel + 1)) : Object.entries(v).map(([k, x]) => pad + JSON.stringify(k) + ": " + jsonBonito(x, nivel + 1));
  return (Array.isArray(v) ? "[" : "{") + "\n" + filas.join(",\n") + "\n" + cierre + (Array.isArray(v) ? "]" : "}");
}

// copiar al portapapeles; si el navegador no deja, muestro el texto para copiar a mano
async function copiarTexto(txt, areaId){
  const area = $(areaId);
  area.hidden = true;
  try { await navigator.clipboard.writeText(txt); return true; }
  catch { area.hidden = false; area.value = txt; area.select(); return false; }
}

/* =====================================================================
   2. DICCIONARIO DE LA INTERFAZ   clave: [español, English, Français]
   ===================================================================== */
const LANGS = ["es", "en", "fr"];
const NOMBRES = {es:"Español", en:"English", fr:"Français"};

const UI = {
  /* ---- común ---- */
  "tema.aria":    ["Modo oscuro", "Dark mode", "Mode sombre"],
  "idioma.aria":   ["Idioma", "Language", "Langue"],
  "idioma.otro":   ["🌐 Otro idioma…", "🌐 Other language…", "🌐 Autre langue…"],
  "idioma.gaviso": ["Traducción automática de Google (puede tener errores). Google puede guardar cookies.", "Automatic translation by Google (may contain errors). Google may set cookies.", "Traduction automatique par Google (peut contenir des erreurs). Google peut déposer des cookies."],
  "idioma.gfalla": ["No se pudo cargar el traductor de Google. Usa el traductor de tu navegador (clic derecho → Traducir).", "Google Translate could not be loaded. Use your browser's translator (right-click → Translate).", "Impossible de charger Google Traduction. Utilisez le traducteur de votre navigateur (clic droit → Traduire)."],
  "moneda.aria":   ["Moneda", "Currency", "Devise"],
  "moneda.nota":   ["Conversión aproximada. Todo se cotiza y se cobra en USD.", "Approximate conversion. Everything is quoted and charged in USD.", "Conversion approximative. Tout est facturé en USD."],
  "doc.index":     ["Comisiones de Mods | My Hero Ultra Rumble", "Mod Commissions | My Hero Ultra Rumble", "Commandes de mods | My Hero Ultra Rumble"],
  "doc.port":      ["Portafolio | Comisiones de Mods", "Portfolio | Mod Commissions", "Portfolio | Commandes de mods"],
  "doc.val":       ["Valoraciones | Comisiones de Mods", "Reviews | Mod Commissions", "Avis | Commandes de mods"],
  "sello.index":   ["¡PLUS ULTRA!", "PLUS ULTRA!", "PLUS ULTRA !"],
  "sello.port":    ["¡MIS TRABAJOS!", "MY WORK!", "MES CRÉATIONS !"],
  "sello.val":     ["¡LO QUE DICEN!", "WHAT THEY SAY!", "CE QU'ILS EN DISENT !"],
  "btn.port":      ["Ver portafolio →", "View portfolio →", "Voir le portfolio →"],
  "btn.val":       ["Ver valoraciones →", "View reviews →", "Voir les avis →"],
  "btn.serv":      ["Ver servicios y precios →", "View services & prices →", "Voir les services et tarifs →"],
  "nav.port":      ["Portafolio", "Portfolio", "Portfolio"],
  "nav.val":       ["Valoraciones", "Reviews", "Avis"],
  "nav.portx":     ["Portafolio ↗", "Portfolio ↗", "Portfolio ↗"],
  "nav.valx":      ["Valoraciones ↗", "Reviews ↗", "Avis ↗"],
  "nav.serv":      ["← Servicios y precios", "← Services & prices", "← Services et tarifs"],
  "nav.cond":      ["Condiciones", "Terms", "Conditions"],
  "pie.index":     ["Mods hechos con dedicación · Precios en USD", "Mods made with dedication · Prices in USD", "Des mods faits avec passion · Prix en USD"],
  "pie.otros":     ["Mods hechos con dedicación", "Mods made with dedication", "Des mods faits avec passion"],
  "pie.aviso":     ["Página de un creador fan, sin afiliación con My Hero Academia, My Hero Ultra Rumble ni sus propietarios.", "A fan creator's page, not affiliated with My Hero Academia, My Hero Ultra Rumble or their owners.", "Page d'un créateur fan, sans affiliation avec My Hero Academia, My Hero Ultra Rumble ni leurs propriétaires."],
  "cta.titulo":    ["¿Listo para tu mod?", "Ready for your mod?", "Prêt pour votre mod ?"],
  "cta.texto":     ["Elige tus servicios, cuéntame qué quieres y armamos tu pedido.", "Pick your services, tell me what you want and we'll put your order together.", "Choisissez vos services, dites-moi ce que vous voulez et préparons votre commande."],
  "cta.clientes":  ["Lo que dicen mis clientes →", "What my clients say →", "Ce que disent mes clients →"],
  "cta.port":      ["Ver mi portafolio →", "View my portfolio →", "Voir mon portfolio →"],

  /* ---- index: servicios y pedido ---- */
  "precio.cotizar": ["A cotizar", "To be quoted", "Sur devis"],
  "dif.fácil":     ["Fácil", "Easy", "Facile"],
  "dif.media":     ["Media", "Medium", "Moyenne"],
  "dif.alta":      ["Alta", "High", "Élevée"],
  "dif.muy alta":  ["Muy alta", "Very high", "Très élevée"],
  "dif.variable":  ["Variable", "Variable", "Variable"],
  "ped.titulo":    ["Tu pedido", "Your order", "Votre commande"],
  "ped.vacio":     ["Marca los servicios que quieras.", "Tick the services you want.", "Cochez les services souhaités."],
  "ped.total":     ["Total estimado", "Estimated total", "Total estimé"],
  "ped.pend":      ["+ {n} servicio(s) por cotizar", "+ {n} service(s) to be quoted", "+ {n} service(s) sur devis"],
  "ped.nombre":    ["Tu nombre o usuario *", "Your name or username *", "Votre nom ou pseudo *"],
  "ped.contacto":  ["Discord o contacto *", "Discord or contact *", "Discord ou contact *"],
  "ped.personaje": ["Personaje / elemento a modificar", "Character / item to modify", "Personnage / élément à modifier"],
  "ped.desc":      ["Descripción de lo que quieres", "Describe what you want", "Décrivez ce que vous voulez"],
  "ped.refs":      ["Links de referencias", "Reference links", "Liens de référence"],
  "ped.refs.ph":   ["Imágenes, audios, videos...", "Images, audio, videos...", "Images, audios, vidéos..."],
  "ped.entrega":   ["Entrega", "Delivery", "Livraison"],
  "ped.normal":    ["Normal", "Standard", "Standard"],
  "ped.rush":      ["Prioritaria (Rush, con costo extra)", "Priority (Rush, extra cost)", "Prioritaire (Rush, coût supplémentaire)"],
  "ped.copiar":    ["Copiar pedido", "Copy order", "Copier la commande"],
  "ped.pdf":       ["Guardar como PDF / Imprimir", "Save as PDF / Print", "Enregistrer en PDF / Imprimer"],
  "ped.envia":     ["Envíame el pedido copiado o el PDF a:", "Send me the copied order or the PDF at:", "Envoyez-moi la commande copiée ou le PDF à :"],
  "ped.estim":     ["El total es una estimación; confirmo el precio final antes de empezar.", "The total is an estimate; I confirm the final price before starting.", "Le total est une estimation ; je confirme le prix final avant de commencer."],
  "ped.ver":       ["Ver mi pedido ({n})", "View my order ({n})", "Voir ma commande ({n})"],
  "ped.falta1":    ["Marca al menos un servicio.", "Tick at least one service.", "Cochez au moins un service."],
  "ped.falta2":    ["Escribe tu nombre y tu contacto.", "Enter your name and your contact.", "Indiquez votre nom et votre contact."],
  "ped.ok":        ["¡Pedido copiado! Pégalo en Discord y envíamelo.", "Order copied! Paste it on Discord and send it to me.", "Commande copiée ! Collez-la sur Discord et envoyez-la-moi."],
  "ped.manual":    ["Copia el texto de abajo y envíamelo.", "Copy the text below and send it to me.", "Copiez le texte ci-dessous et envoyez-le-moi."],
  "ped.cant":      ["Cantidad", "Quantity", "Quantité"],
  "ped.esp":       ["Especificaciones de este servicio", "Details for this service", "Précisions pour ce service"],
  "cli.nombre":    ["Cliente", "Client", "Client"],
  "cli.contacto":  ["Contacto", "Contact", "Contact"],
  "cli.personaje": ["Personaje / elemento", "Character / item", "Personnage / élément"],
  "cli.desc":      ["Descripción", "Description", "Description"],
  "cli.refs":      ["Referencias", "References", "Références"],
  "fac.pedido":    ["Pedido", "Order", "Commande"],
  "fac.fecha":     ["Fecha", "Date", "Date"],
  "fac.creador":   ["Contacto del creador", "Creator's contact", "Contact du créateur"],
  "fac.cant":      ["Cant.", "Qty", "Qté"],
  "fac.serv":      ["Servicio", "Service", "Service"],
  "fac.esp":       ["Especificaciones", "Details", "Précisions"],
  "fac.imp":       ["Importe", "Amount", "Montant"],
  "fac.nota":      ["Estimación sujeta a confirmación. No es un comprobante de pago.", "Estimate subject to confirmation. This is not a payment receipt.", "Estimation sous réserve de confirmation. Ceci n'est pas un reçu de paiement."],

  /* ---- portafolio ---- */
  "port.vacio":    ["Pronto subiré mis trabajos aquí. ¡Vuelve a visitarme!", "I'll be adding my work here soon. Come back and visit!", "Mes créations arrivent bientôt ici. Revenez me voir !"],
  "port.todas":    ["Todas", "All", "Toutes"],
  "port.stat.trab": ["Trabajos", "Works", "Créations"],
  "port.stat.cat": ["Categorías", "Categories", "Catégories"],
  "port.stat.vid": ["Con video", "With video", "Avec vidéo"],
  "port.video":    ["▶ Video", "▶ Video", "▶ Vidéo"],
  "port.verVideo": ["▶ Ver video", "▶ Watch video", "▶ Voir la vidéo"],
  "port.verMas":   ["Ver más ↗", "See more ↗", "En savoir plus ↗"],
  "port.ant":      ["← Anterior", "← Previous", "← Précédent"],
  "port.sig":      ["Siguiente →", "Next →", "Suivant →"],
  "port.cerrar":   ["Cerrar", "Close", "Fermer"],
  "port.imgPrev":  ["Imagen anterior", "Previous image", "Image précédente"],
  "port.imgSig":   ["Imagen siguiente", "Next image", "Image suivante"],
  "port.img":      ["Imagen {n}", "Image {n}", "Image {n}"],
  "port.ver":      ["Ver {t}", "View {t}", "Voir {t}"],

  /* ---- valoraciones ---- */
  "val.stat.val":  ["Valoraciones", "Reviews", "Avis"],
  "val.stat.prom": ["Promedio", "Average", "Moyenne"],
  "val.stat.bien": ["De 4 y 5 ★", "4 & 5 ★", "4 et 5 ★"],
  "val.n1":        ["{n} valoración", "{n} review", "{n} avis"],
  "val.n2":        ["{n} valoraciones", "{n} reviews", "{n} avis"],
  "val.barra":     ["{c} reseñas de {n} estrellas", "{c} reviews with {n} stars", "{c} avis à {n} étoiles"],
  "val.solo":      ["Solo {n} ★ ·", "Only {n} ★ ·", "Seulement {n} ★ ·"],
  "val.quitar":    ["quitar filtro", "clear filter", "effacer le filtre"],
  "val.orden":     ["Ordenar:", "Sort:", "Trier :"],
  "val.ord.aria":  ["Ordenar reseñas", "Sort reviews", "Trier les avis"],
  "val.ord.rec":   ["Más recientes", "Most recent", "Plus récents"],
  "val.ord.mej":   ["Mejor valoradas", "Highest rated", "Mieux notés"],
  "val.ord.peor":  ["Menos valoradas", "Lowest rated", "Moins bien notés"],
  "val.mas":       ["Ver más reseñas ({n})", "Show more reviews ({n})", "Voir plus d'avis ({n})"],
  "val.vacio":     ["Todavía no hay valoraciones. ¡Sé el primero en dejar la tuya!", "No reviews yet. Be the first to leave yours!", "Pas encore d'avis. Soyez le premier à laisser le vôtre !"],
  "val.de5":       ["{n} de 5", "{n} out of 5", "{n} sur 5"],
  "val.form":      ["¿Ya trabajamos juntos? ¡Deja tu reseña!", "Have we worked together? Leave a review!", "On a déjà travaillé ensemble ? Laissez un avis !"],
  "val.nombre":    ["Tu nombre o usuario *", "Your name or username *", "Votre nom ou pseudo *"],
  "val.serv":      ["Servicio contratado", "Service ordered", "Service commandé"],
  "val.serv.ph":   ["Ej: Skins, Animaciones...", "E.g. Skins, Animations...", "Ex. : Skins, Animations..."],
  "val.estrellas": ["Tu valoración *", "Your rating *", "Votre note *"],
  "val.est.aria":  ["Valoración de 1 a 5", "Rating from 1 to 5", "Note de 1 à 5"],
  "val.coment":    ["Tu comentario *", "Your comment *", "Votre commentaire *"],
  "val.enviar":    ["Enviar reseña", "Submit review", "Envoyer l'avis"],
  "val.nota":      ["Reviso cada reseña antes de publicarla.", "I check every review before publishing it.", "Je relis chaque avis avant de le publier."],
  "val.e.nombre":  ["Escribe tu nombre o usuario.", "Enter your name or username.", "Indiquez votre nom ou pseudo."],
  "val.e.est":     ["Elige las estrellas (haz click en una de las 5).", "Choose your rating (click one of the 5 stars).", "Choisissez votre note (cliquez sur l'une des 5 étoiles)."],
  "val.e.com":     ["Escribe tu comentario (mínimo 3 letras).", "Write your comment (at least 3 characters).", "Écrivez votre commentaire (au moins 3 caractères)."],
  "val.ok":        ["¡Gracias! Tu reseña llegó y la voy a revisar.", "Thank you! Your review arrived and I'll check it.", "Merci ! Votre avis est bien arrivé, je vais le relire."],
  "val.copiada":   ["Reseña copiada. Pégala en mi Discord ({c}) y la reviso. ¡Gracias!", "Review copied. Paste it on my Discord ({c}) and I'll check it. Thanks!", "Avis copié. Collez-le sur mon Discord ({c}) et je le relirai. Merci !"],
  "val.manual":    ["Copia el texto de abajo y mándamelo por Discord. ¡Gracias!", "Copy the text below and send it to me on Discord. Thanks!", "Copiez le texte ci-dessous et envoyez-le-moi sur Discord. Merci !"]
};

/* =====================================================================
   3. IDIOMA  (es / en / fr hechos a mano; el resto con Google)
   ===================================================================== */
let LANG = "es";
let TR = {en:{}, fr:{}};   // traducciones de mi contenido: {en:{"texto en español":"..."}, fr:{...}}

// t("clave", {n:3})  -> texto de la interfaz (l = forzar idioma, lo uso para lo que me llega a mí)
function t(k, v, l){
  const fila = UI[k];
  let s = fila ? (fila[LANGS.indexOf(l || LANG)] ?? fila[0]) : k;
  return v ? s.replace(/\{(\w+)\}/g, (m, x) => v[x] ?? m) : s;
}
// T("texto en español") -> su traducción si la tengo, si no el original
const T = s => {
  if (LANG === "es" || !s) return s;
  const d = TR[LANG] || {};
  return d[s] || d[String(s).trim()] || s;
};
// dificultad: "Media/Alta" -> "Medium/High"
const difT = d => String(d ?? "").split("/").map(x => UI["dif." + x.trim().toLowerCase()] ? t("dif." + x.trim().toLowerCase()) : x.trim()).join("/");

const detectar = () => { const n = String(navigator.language || "en").slice(0, 2).toLowerCase(); return LANGS.includes(n) ? n : "en"; };

// cada página lo llama UNA vez, después de guardar su copia ORIGINAL
function iniciarIdioma(tr){
  TR = tr;
  const editando = location.hash === "#editar";
  const guardado = leer("cm_lang");
  LANG = editando ? "es" : (LANGS.includes(guardado) ? guardado : detectar());   // editando siempre en español
  MONEDA = leer("cm_cur") || "USD";
  aplicarIdioma();
  if (!editando && leer("cm_goog")) cargarGoogle();
}

// reescribe todo lo que lleve data-i18n*
function aplicarIdioma(){
  document.documentElement.lang = LANG;
  if (document.body.dataset.doc) document.title = t(document.body.dataset.doc);
  document.querySelectorAll("[data-i18n]").forEach(el => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll("[data-i18n-html]").forEach(el => { el.innerHTML = t(el.dataset.i18nHtml); });
  document.querySelectorAll("[data-i18n-ph]").forEach(el => { el.placeholder = t(el.dataset.i18nPh); });
  document.querySelectorAll("[data-i18n-aria]").forEach(el => { el.setAttribute("aria-label", t(el.dataset.i18nAria)); });
  document.querySelectorAll("[data-lang]").forEach(b => b.classList.toggle("on", b.dataset.lang === LANG && !leer("cm_goog")));
  const grupo = document.querySelector(".grupo-idioma"); if (grupo) grupo.setAttribute("aria-label", t("idioma.aria"));
  const otro = $("otroIdioma");
  if (otro){ otro.options[0].textContent = t("idioma.otro"); otro.value = leer("cm_goog") || ""; otro.setAttribute("aria-label", t("idioma.aria")); }
  pintarMonedas();
  pintarTema();
}

// modo oscuro (se guarda en este navegador; el HTML ya viene sin él)
function fijarTema(m){
  if (m === "dark") document.documentElement.dataset.tema = "dark"; else delete document.documentElement.dataset.tema;
  guardar("cm_tema", m);
  pintarTema();
}
function pintarTema(){
  const b = $("btnTema"); if (!b) return;
  const oscuro = document.documentElement.dataset.tema === "dark";
  b.setAttribute("aria-checked", oscuro); b.setAttribute("aria-label", t("tema.aria")); b.title = t("tema.aria");
  b.classList.toggle("oscuro", oscuro);
}

// barra de idioma (y de moneda en index) dentro de la cabecera
function pintarBarra(host, conMoneda){
  host.innerHTML =
    `<button type="button" id="btnTema" class="chip-h tema" role="switch" translate="no"><span class="sol">☀️</span><span class="luna">🌙</span></button>` +
    `<span class="grupo-idioma" role="group">` +
      LANGS.map(l => `<button type="button" class="chip-h" data-lang="${l}" title="${NOMBRES[l]}" translate="no">${l.toUpperCase()}</button>`).join("") +
      `<select id="otroIdioma" class="chip-h" translate="no"><option value=""></option>${OTROS.map(([c, n]) => `<option value="${c}">${esc(n)}</option>`).join("")}</select>` +
    `</span>` +
    (conMoneda ? `<select id="selMoneda" class="chip-h" translate="no" hidden></select>` : "") +
    `<small class="nota-idioma" id="avisoGoogle" hidden></small><small class="nota-idioma" id="notaMoneda" hidden></small>`;
  host.addEventListener("click", e => { const b = e.target.closest("[data-lang]"); if (b) fijarIdioma(b.dataset.lang); });
  host.addEventListener("click", e => { if (e.target.closest("#btnTema")) fijarTema(document.documentElement.dataset.tema === "dark" ? "light" : "dark"); });
  host.addEventListener("change", e => {
    if (e.target.id === "otroIdioma") e.target.value ? irGoogle(e.target.value) : fijarIdioma(LANG);
    if (e.target.id === "selMoneda"){ MONEDA = e.target.value; guardar("cm_cur", MONEDA); pintarMonedas(); document.dispatchEvent(new Event("moneda")); }
  });
  aplicarIdioma();
  if (leer("cm_goog")){ const a = $("avisoGoogle"); a.hidden = false; a.textContent = t("idioma.gaviso"); }
}

function fijarIdioma(l){
  guardar("cm_lang", l);
  if (leer("cm_goog")){ quitarGoogle(); location.reload(); return; }   // volver del traductor de Google = recargar
  LANG = l;
  aplicarIdioma();
  document.dispatchEvent(new Event("idioma"));
}

/* =====================================================================
   4. GOOGLE TRADUCTOR  (otros idiomas; se carga solo si el cliente lo pide)
   ===================================================================== */
const OTROS = [["de","Deutsch"],["it","Italiano"],["pt","Português"],["nl","Nederlands"],["pl","Polski"],["sv","Svenska"],["ru","Русский"],["uk","Українська"],["tr","Türkçe"],["el","Ελληνικά"],["ar","العربية"],["hi","हिन्दी"],["id","Bahasa Indonesia"],["vi","Tiếng Việt"],["th","ไทย"],["ja","日本語"],["ko","한국어"],["zh-CN","中文 (简体)"],["zh-TW","中文 (繁體)"]];

function irGoogle(code){
  guardar("cm_goog", code);
  document.cookie = `googtrans=/${LANG}/${code};path=/`;
  const combo = document.querySelector("select.goog-te-combo");
  if (combo){ combo.value = code; combo.dispatchEvent(new Event("change")); }   // el widget ya estaba cargado
  else cargarGoogle();
  const a = $("avisoGoogle"); if (a){ a.hidden = false; a.textContent = t("idioma.gaviso"); }
  document.querySelectorAll("[data-lang]").forEach(b => b.classList.remove("on"));
}

function cargarGoogle(){
  if ($("gtScript")) return;
  const code = leer("cm_goog");
  if (code) document.cookie = `googtrans=/${LANG}/${code};path=/`;
  const host = document.createElement("div");
  host.id = "google_translate_element"; host.style.display = "none";
  document.body.appendChild(host);
  window.googleTranslateElementInit = () => new google.translate.TranslateElement({pageLanguage: LANG, autoDisplay: false}, "google_translate_element");
  const s = document.createElement("script");
  s.id = "gtScript"; s.async = true;
  s.src = "https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit";
  s.onerror = () => {   // bloqueado o sin internet: aviso y vuelvo a mi idioma
    guardar("cm_goog", ""); quitarCookieGoogle();
    const a = $("avisoGoogle"); if (a){ a.hidden = false; a.textContent = t("idioma.gfalla"); }
    const o = $("otroIdioma"); if (o) o.value = "";
    aplicarIdioma();
  };
  document.head.appendChild(s);
}

function quitarCookieGoogle(){
  const k = "googtrans=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/";
  document.cookie = k;
  document.cookie = k + ";domain=" + location.hostname;
  document.cookie = k + ";domain=." + location.hostname;
}
function quitarGoogle(){ guardar("cm_goog", ""); quitarCookieGoogle(); }

/* =====================================================================
   5. MONEDA  (solo mostrar un aproximado; siempre cobro en USD)
   ===================================================================== */
const MONEDAS = ["USD","EUR","GBP","CAD","AUD","NZD","CHF","SEK","NOK","DKK","PLN","CZK","MXN","BRL","ARS","COP","CLP","PEN","JPY","KRW","CNY","INR","TRY","ZAR","PHP","IDR"];
let MONEDA = "USD";
let TASAS = null;

// tasas de open.er-api.com (sin clave; piden un link de atribución visible). Las guardo 12 h.
async function cargarTasas(){
  let cache = null;
  try { cache = JSON.parse(leer("cm_tasas") || "null"); } catch {}
  if (cache && cache.r && Date.now() - cache.t < 12 * 3600e3){ TASAS = cache.r; return true; }
  const ctrl = new AbortController(), to = setTimeout(() => ctrl.abort(), 8000);
  try {
    const j = await (await fetch("https://open.er-api.com/v6/latest/USD", {signal: ctrl.signal})).json();
    if (j.result === "success" && j.rates){
      TASAS = Object.fromEntries(MONEDAS.filter(m => j.rates[m]).map(m => [m, j.rates[m]]));
      guardar("cm_tasas", JSON.stringify({t: Date.now(), r: TASAS}));
      return true;
    }
  } catch {} finally { clearTimeout(to); }
  if (cache && cache.r){ TASAS = cache.r; return true; }   // mejor tasas viejas que nada
  return false;
}

// "≈ €4,60" (o "" si no hay conversión que mostrar)
function aMoneda(usd){
  if (!TASAS || MONEDA === "USD" || !TASAS[MONEDA]) return "";
  try { return new Intl.NumberFormat(LANG, {style:"currency", currency:MONEDA}).format(usd * TASAS[MONEDA]); } catch { return ""; }
}

function pintarMonedas(){
  const s = $("selMoneda"); if (!s) return;
  const ok = TASAS ? MONEDAS.filter(m => m === "USD" || TASAS[m]) : [];
  s.hidden = ok.length < 2;
  let dn = null; try { dn = new Intl.DisplayNames([LANG], {type:"currency"}); } catch {}
  s.innerHTML = ok.map(m => `<option value="${m}">${m}${dn ? " · " + esc(dn.of(m)) : ""}</option>`).join("");
  if (!ok.includes(MONEDA)) MONEDA = "USD";
  s.value = MONEDA;
  s.setAttribute("aria-label", t("moneda.aria"));
  const n = $("notaMoneda"); if (n){ n.hidden = s.hidden || MONEDA === "USD"; n.textContent = t("moneda.nota"); }
}

/* =====================================================================
   6. DATOS REMOTOS  (mi hoja de Google, ver google-apps-script.gs)
   ===================================================================== */
// pide la lista aprobada ("resenas" u "obras"); si algo falla devuelve null y la página sigue con lo que ya trae
async function cargarRemoto(api, tipo){
  const base = urlSegura(api, true); if (!base) return null;
  const ctrl = new AbortController(), to = setTimeout(() => ctrl.abort(), 10000);
  try {
    const r = await fetch(base + (base.includes("?") ? "&" : "?") + "tipo=" + tipo, {signal: ctrl.signal});
    if (!r.ok) return null;
    const j = await r.json();
    return Array.isArray(j) ? j : null;
  } catch { return null; } finally { clearTimeout(to); }
}

// manda algo a mi hoja. Sin Content-Type a propósito: así es "petición simple" y el navegador no hace preflight
async function enviarRemoto(api, datos){
  const base = urlSegura(api, true); if (!base) return false;
  try {
    const r = await fetch(base, {method:"POST", body: JSON.stringify(datos)});
    const j = await r.json();
    return !!(j && j.ok);
  } catch { return false; }
}

/* =====================================================================
   7. EDITOR  (importar archivo anterior y panel de traducciones)
   ===================================================================== */
// lee el JSON de <script id="datos"> de un HTML mío anterior y se lo paso a aplicar()
function importarArchivo(input, aplicar){
  const f = input.files[0]; if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      const m = /<script type="application\/json" id="datos">([\s\S]*?)<\/script>/.exec(r.result);
      aplicar(JSON.parse(m[1]));
      alert("Datos cargados. Revisa y pulsa «Descargar página actualizada» para guardarlos.");
    } catch { alert("No pude leer ese archivo. ¿Es una versión anterior de esta misma página?"); }
    input.value = "";
  };
  r.readAsText(f);
}

// tabla con cada texto en español y sus campos EN / FR. Devuelve una función para refrescar el contador.
function panelTraducciones(host, resumen, D, textos){
  D.i18n ??= {}; D.i18n.en ??= {}; D.i18n.fr ??= {};
  let solo = true, lista = [];
  const unicos = () => [...new Set(textos().map(s => String(s ?? "").trim()).filter(Boolean))];
  const falta = s => !D.i18n.en[s] || !D.i18n.fr[s];
  function contar(){
    const n = unicos().filter(falta).length;
    resumen.textContent = "Traducciones EN / FR — " + (n ? n + " por traducir" : "todo traducido ✔");
  }
  function pintar(){
    lista = unicos().filter(s => !solo || falta(s));
    host.innerHTML = `<label class="campo"><input type="checkbox" id="soloFalta" ${solo ? "checked" : ""} style="width:auto"> Mostrar solo las que faltan</label>` +
      (lista.length ? lista.map((s, i) => `<div class="trad-fila"><div class="trad-es">${esc(s)}</div>` +
        ["en", "fr"].map(l => `<input data-l="${l}" data-i="${i}" value="${esc(D.i18n[l][s] || "")}" placeholder="${l === "en" ? "English" : "Français"}" class="${D.i18n[l][s] ? "" : "falta"}">`).join("") + `</div>`).join("")
        : `<p class="nota">No hay textos por traducir.</p>`);
  }
  host.addEventListener("input", e => {
    if (!e.target.dataset.l) return;
    const s = lista[e.target.dataset.i], v = e.target.value.trim();
    if (v) D.i18n[e.target.dataset.l][s] = v; else delete D.i18n[e.target.dataset.l][s];
    e.target.classList.toggle("falta", !v);
    contar();
  });
  host.addEventListener("change", e => { if (e.target.id === "soloFalta"){ solo = e.target.checked; pintar(); } });
  const det = host.closest("details");
  det.addEventListener("toggle", () => { if (det.open) pintar(); });
  contar();
  return contar;
}

/* =====================================================================
   8. ENLACES LIMPIOS  (solo cuando la página está en internet)
   ---------------------------------------------------------------------
   En mi PC los botones abren "portafolio.html" tal cual. Ya en Vercel
   (http/https) los mando a /precios, /portafolio y /valoraciones, sin
   el .html. Las rutas las define vercel.json.
   ===================================================================== */
const RUTAS = {"precios.html": "/precios", "portafolio.html": "/portafolio", "valoraciones.html": "/valoraciones"};
document.addEventListener("click", e => {
  if (!/^https?:$/.test(location.protocol) || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey) return;
  const a = e.target.closest("a[href]"); if (!a || a.target === "_blank") return;
  const destino = RUTAS[a.getAttribute("href")];
  if (destino){ e.preventDefault(); location.href = destino; }
});
