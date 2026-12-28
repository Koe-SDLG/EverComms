/**
 * =====================================================================
 * HOJA DE GOOGLE · reseñas y portafolio con revisión
 * ---------------------------------------------------------------------
 * CÓMO LO PONGO (una sola vez, ~5 minutos):
 *  1. Entro a sheets.google.com y creo una hoja nueva (en blanco).
 *  2. Menú Extensiones > Apps Script. Borro lo que haya y pego TODO este archivo.
 *  3. Arriba elijo la función "preparar" y pulso Ejecutar. Me pide permisos
 *     (es mi propia cuenta; "Avanzado > Ir a proyecto") y crea las pestañas
 *     "Reseñas" y "Portafolio" con sus casillas "Aprobada".
 *  4. Implementar > Nueva implementación > tipo "Aplicación web":
 *        Ejecutar como: Yo      ·     Quién tiene acceso: Cualquier usuario
 *     Copio la URL que termina en /exec.
 *  5. Abro portafolio.html#editar y valoraciones.html#editar, pego esa URL
 *     en "Enlace de mi hoja de Google", descargo las páginas y las subo.
 *
 * CÓMO FUNCIONA:
 *  - El cliente envía una reseña -> cae en la pestaña "Reseñas" con la
 *    casilla "Aprobada" SIN marcar -> la web no la muestra.
 *  - Yo la leo, y si está bien marco la casilla -> aparece sola en la web
 *    (en menos de ~1 minuto). Si no, la dejo sin marcar o borro la fila.
 *  - Mis trabajos: los agrego como filas en "Portafolio" y marco "Aprobada".
 *    Imágenes: pego links directos o de Google Drive (compartidos como
 *    "Cualquier persona con el enlace"). Varias imágenes separadas por coma.
 *  - Si cambio el código: Implementar > Administrar implementaciones >
 *    editar > Nueva versión (si no, la URL sigue con el código viejo).
 *  - Si quiero un aviso por correo cuando llegue una reseña, pongo mi
 *    correo en AVISAR_A.
 * =====================================================================
 */

const AVISAR_A = "";            // ej: "yo@correo.com" (vacío = sin aviso)
const MAX_POR_HORA = 30;        // límite de reseñas por hora (anti-spam)
const CACHE_SEG = 60;           // cuánto tiempo guardo la respuesta pública

const HOJAS = {
  resenas:   {nombre: "Reseñas",
              cols: ["Fecha", "Nombre", "Estrellas", "Servicio", "Comentario", "Aprobada"]},
  portafolio:{nombre: "Portafolio",
              cols: ["Título", "Categoría", "Descripción", "Imágenes", "Video", "Link",
                     "Título EN", "Descripción EN", "Título FR", "Descripción FR", "Aprobada"]}
};

/** Se ejecuta UNA vez a mano: crea pestañas, encabezados y casillas. */
function preparar() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(HOJAS).forEach(k => {
    const h = HOJAS[k];
    const sh = ss.getSheetByName(h.nombre) || ss.insertSheet(h.nombre);
    sh.getRange(1, 1, 1, h.cols.length).setValues([h.cols]).setFontWeight("bold").setBackground("#ffd21f");
    sh.setFrozenRows(1);
    // casillas de la columna "Aprobada" (de la fila 2 a la 1000)
    sh.getRange(2, h.cols.length, 999, 1).insertCheckboxes();
    sh.setColumnWidth(h.cols.indexOf("Comentario") >= 0 ? h.cols.indexOf("Comentario") + 1 : 3, 360);
  });
  const vacia = ss.getSheetByName("Hoja 1") || ss.getSheetByName("Sheet1");
  if (vacia && ss.getSheets().length > 1) ss.deleteSheet(vacia);
}

/** La web PIDE datos: ?tipo=resenas  o  ?tipo=obras  -> solo filas aprobadas, las más nuevas primero. */
function doGet(e) {
  const tipo = (e && e.parameter && e.parameter.tipo) || "";
  if (tipo !== "resenas" && tipo !== "obras") return json_({error: "tipo"});
  const cache = CacheService.getScriptCache();
  const clave = "pub_" + tipo;
  const guardado = cache.get(clave);
  if (guardado) return ContentService.createTextOutput(guardado).setMimeType(ContentService.MimeType.JSON);

  const cfg = tipo === "resenas" ? HOJAS.resenas : HOJAS.portafolio;
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(cfg.nombre);
  if (!sh) return json_([]);
  const filas = sh.getDataRange().getValues().slice(1);
  const col = n => cfg.cols.indexOf(n);
  const ok = filas.filter(f => f[col("Aprobada")] === true).reverse();

  const salida = tipo === "resenas"
    ? ok.map(f => ({
        nombre: txt_(f[col("Nombre")], 40), estrellas: Math.min(5, Math.max(1, parseInt(f[col("Estrellas")]) || 5)),
        servicio: txt_(f[col("Servicio")], 60), comentario: txt_(f[col("Comentario")], 500), fecha: fecha_(f[col("Fecha")])
      })).filter(r => r.nombre && r.comentario)
    : ok.map(f => ({
        titulo: txt_(f[col("Título")], 80), cat: txt_(f[col("Categoría")], 40), desc: txt_(f[col("Descripción")], 400),
        imgs: String(f[col("Imágenes")] || "").split(/[,\n]/).map(s => s.trim()).filter(Boolean).slice(0, 12),
        video: txt_(f[col("Video")], 300), link: txt_(f[col("Link")], 300),
        titulo_en: txt_(f[col("Título EN")], 80), desc_en: txt_(f[col("Descripción EN")], 400),
        titulo_fr: txt_(f[col("Título FR")], 80), desc_fr: txt_(f[col("Descripción FR")], 400)
      })).filter(o => o.titulo);

  const cuerpo = JSON.stringify(salida);
  if (cuerpo.length < 90000) cache.put(clave, cuerpo, CACHE_SEG);
  return ContentService.createTextOutput(cuerpo).setMimeType(ContentService.MimeType.JSON);
}

/** La web ENVÍA una reseña (texto plano con JSON adentro). Siempre queda SIN aprobar. */
function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);
    if (d.trampa) return json_({ok: true});                       // bot: finjo que fue bien
    if (d.tipo !== "resena") return json_({ok: false});
    const nombre = txt_(d.nombre, 40), comentario = txt_(d.comentario, 500);
    const est = parseInt(d.estrellas);
    if (!nombre || comentario.length < 3 || !(est >= 1 && est <= 5)) return json_({ok: false});

    // límite por hora para que no me llenen la hoja
    const cache = CacheService.getScriptCache();
    const n = parseInt(cache.get("n_hora") || "0");
    if (n >= MAX_POR_HORA) return json_({ok: false});
    cache.put("n_hora", String(n + 1), 3600);

    const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(HOJAS.resenas.nombre);
    const fila = sh.getLastRow() + 1;
    sh.getRange(fila, 1, 1, 5).setValues([[new Date(), nombre, est, txt_(d.servicio, 60), comentario]]);
    sh.getRange(fila, 6).insertCheckboxes().setValue(false);

    if (AVISAR_A) MailApp.sendEmail(AVISAR_A, "Nueva reseña por revisar", nombre + " (" + est + "/5)\n\n" + comentario);
    return json_({ok: true});
  } catch (err) {
    return json_({ok: false});
  }
}

/** Cuando marco/desmarco una casilla, borro la copia guardada para que se vea el cambio enseguida. */
function onEdit() {
  CacheService.getScriptCache().removeAll(["pub_resenas", "pub_obras"]);
}

/* ---------- auxiliares ---------- */
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

// limpia el texto y evita que Sheets lo tome como fórmula (=, +, -, @ al inicio)
function txt_(v, max) {
  let s = String(v == null ? "" : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").trim().slice(0, max);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}
function fecha_(v) {
  return v instanceof Date ? Utilities.formatDate(v, Session.getScriptTimeZone(), "dd/MM/yyyy") : String(v || "");
}
