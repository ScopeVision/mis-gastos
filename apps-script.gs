/**
 * GASTOS PERSONALES — API de la hoja de cálculo
 * ------------------------------------------------
 * Este script convierte la hoja "Gastos personales" en la base de datos de la app.
 * Pégalo en: Extensiones → Apps Script, guarda, ejecuta "setup" una vez,
 * y luego Implementar → Nueva implementación → Aplicación web.
 *
 * El TOKEN es la contraseña que usa la app para poder leer/escribir.
 * No lo compartas.
 */

const TOKEN = 'CAMBIA_ESTO_POR_UNA_CONTRASEÑA_LARGA';

const HOJAS = {
  mov:    { nombre: 'Movimientos', cols: ['id', 'fecha', 'importe', 'categoria', 'tipo', 'nota', 'fijo_id', 'creado', 'metodo'] },
  fijos:  { nombre: 'Fijos',       cols: ['id', 'nombre', 'importe', 'cada_meses', 'dia', 'categoria', 'activo', 'metodo'] },
  config: { nombre: 'Config',      cols: ['clave', 'valor'] },
};

/* ---------- Ejecutar UNA vez a mano: crea pestañas y carga tus fijos ---------- */
function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.setSpreadsheetTimeZone('Europe/Madrid');
  Object.keys(HOJAS).forEach(k => {
    const def = HOJAS[k];
    let sh = ss.getSheetByName(def.nombre);
    if (!sh) sh = ss.insertSheet(def.nombre);
    sh.getRange(1, 1, 1, def.cols.length).setValues([def.cols]).setFontWeight('bold');
    sh.setFrozenRows(1);
    // Todo como texto plano para que Sheets no "invente" fechas; el importe como número
    sh.getRange('A:Z').setNumberFormat('@');
    const iImporte = def.cols.indexOf('importe');
    if (iImporte >= 0) sh.getRange(2, iImporte + 1, sh.getMaxRows() - 1, 1).setNumberFormat('0.00');
  });

  // Borra la pestaña inicial vacía si existe
  const nuestras = Object.keys(HOJAS).map(k => HOJAS[k].nombre);
  ss.getSheets().forEach(s => {
    if (nuestras.indexOf(s.getName()) < 0 && s.getLastRow() <= 1 && ss.getSheets().length > 1) ss.deleteSheet(s);
  });

  const fijos = ss.getSheetByName(HOJAS.fijos.nombre);
  if (fijos.getLastRow() <= 1) {
    fijos.getRange(2, 1, 6, 8).setValues([
      ['f_alquiler',   'Alquiler',              450,  1, 1, 'Vivienda',      'si', 'Tarjeta'],
      ['f_seguro',     'Seguro médico',          50,  1, 1, 'Salud',         'si', 'Tarjeta'],
      ['f_telefono',   'Teléfono',               20,  1, 1, 'Teléfono',      'si', 'Tarjeta'],
      ['f_gdrive',     'Google Drive',         1.99,  1, 1, 'Suscripciones', 'si', 'Tarjeta'],
      ['f_curso',      'Curso',               221.16, 1, 1, 'Formación',     'si', 'Tarjeta'],
      ['f_transporte', 'Abono transporte',       48,  3, 1, 'Transporte',    'si', 'Tarjeta'],
    ]);
  }

  const config = ss.getSheetByName(HOJAS.config.nombre);
  if (config.getLastRow() <= 1) {
    config.getRange(2, 1, 4, 2).setValues([
      ['ingreso_mensual', ''],
      ['metodos', 'Tarjeta,Efectivo,Bizum'],
      ['presupuesto_super', '250'],
      ['tope_fugas', ''],
    ]);
  }
}

/* ---------- API ---------- */
function doGet(e)  { return responder(e.parameter || {}); }
function doPost(e) { return responder(JSON.parse((e.postData && e.postData.contents) || '{}')); }

function responder(p) {
  let res;
  try {
    if (p.token !== TOKEN) throw new Error('Token incorrecto');
    const data = typeof p.data === 'string' ? JSON.parse(p.data || '{}') : (p.data || {});
    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      res = { ok: true, result: ejecutar(p.action, data) };
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    res = { ok: false, error: String(err.message || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(res)).setMimeType(ContentService.MimeType.JSON);
}

function ejecutar(action, d) {
  switch (action) {
    case 'all':
      return { movimientos: leer('mov'), fijos: leer('fijos'), config: leerConfig() };
    case 'batch': // varias operaciones seguidas (la cola offline de la app)
      return (d.ops || []).map(op => ejecutar(op.action, op.data));
    case 'upsert_mov':   return upsert('mov', d);
    case 'delete_mov':   return borrar('mov', d.id);
    case 'upsert_fijo':  return upsert('fijos', d);
    case 'delete_fijo':  return borrar('fijos', d.id);
    case 'set_config':   return setConfig(d.clave, d.valor);
    default: throw new Error('Acción desconocida: ' + action);
  }
}

/* ---------- helpers ---------- */
function tz() { return SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone(); }
function hoja(k) { return SpreadsheetApp.getActiveSpreadsheet().getSheetByName(HOJAS[k].nombre); }

function leer(k) {
  const sh = hoja(k), cols = HOJAS[k].cols;
  if (sh.getLastRow() <= 1) return [];
  const vals = sh.getRange(2, 1, sh.getLastRow() - 1, cols.length).getValues();
  return vals.filter(r => r[0] !== '').map(r => {
    const o = {};
    cols.forEach((c, i) => {
      const v = r[i];
      // Sheets convierte textos tipo "2026-11-28 19:25" en fechas: los devolvemos tal cual se escribieron
      o[c] = v instanceof Date ? Utilities.formatDate(v, tz(), 'yyyy-MM-dd HH:mm') : v;
    });
    ['id', 'fijo_id'].forEach(c => { if (c in o) o[c] = String(o[c]); });
    if ('importe' in o) o.importe = Number(String(o.importe).replace(',', '.')) || 0;
    return o;
  });
}

function upsert(k, obj) {
  if (!obj || !obj.id) throw new Error('Falta id');
  const sh = hoja(k), cols = HOJAS[k].cols;
  const fila = cols.map(c => obj[c] === undefined || obj[c] === null ? '' : obj[c]);
  const ids = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().map(r => String(r[0])) : [];
  const i = ids.indexOf(String(obj.id));
  if (i >= 0) sh.getRange(i + 2, 1, 1, cols.length).setValues([fila]);
  else sh.appendRow(fila);
  return obj.id;
}

function borrar(k, id) {
  const sh = hoja(k);
  if (sh.getLastRow() <= 1) return false;
  const ids = sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().map(r => String(r[0]));
  const i = ids.indexOf(String(id));
  if (i >= 0) { sh.deleteRow(i + 2); return true; }
  return false;
}

function leerConfig() {
  const o = {};
  leerFilas('config').forEach(r => o[r[0]] = r[1]);
  return o;
}
function leerFilas(k) {
  const sh = hoja(k);
  return sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, HOJAS[k].cols.length).getValues() : [];
}
function setConfig(clave, valor) {
  const sh = hoja('config');
  const filas = leerFilas('config');
  const i = filas.findIndex(r => r[0] === clave);
  if (i >= 0) sh.getRange(i + 2, 2).setValue(String(valor));
  else sh.appendRow([clave, String(valor)]);
  return true;
}
