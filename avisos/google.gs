// Revisor de cada minuto para Mi gráfico BTC (Google Apps Script).
// La clave NO va aquí: se guarda en Configuración del proyecto > Propiedades de la secuencia de comandos, con el nombre CLAVE.
// Para ponerlo en marcha, elige "instalar" arriba y pulsa Ejecutar. Para apagarlo, ejecuta "apagar".
const CUENTA = 'shotsqueretaro-dev';
const GITHUB = 'https://api.github.com/repos/' + CUENTA;
const PRECIO = 'https://data-api.binance.vision/api/v3/klines?symbol=BTCUSDT&interval=1m&limit=1000';

function instalar() {
  const datos = UrlFetchApp.fetch(GITHUB + '/grafico-btc-datos/contents/dibujos.json', pedido_()).getResponseCode();
  if (datos === 401) throw new Error('La clave no es válida. Revisa que la copiaste completa.');
  if (datos !== 200) throw new Error('La clave no puede leer grafico-btc-datos. Revisa los repositorios elegidos y el permiso Contents.');
  const envio = avisar_(true);
  if (envio !== 204 && envio !== 200) throw new Error('La clave no puede avisar a grafico-btc. Revisa los repositorios elegidos y el permiso Actions.');
  apagar();
  PropertiesService.getScriptProperties().deleteProperty('ESTADO');
  ScriptApp.newTrigger('revisar').timeBased().everyMinutes(1).create();
  console.log('LISTO. En un minuto debe llegarte la notificación de prueba.');
}

function apagar() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
}

function revisar() {
  const turno = LockService.getScriptLock();
  if (!turno.tryLock(1000)) return;
  try {
    const props = PropertiesService.getScriptProperties(), ahora = Math.floor(Date.now() / 60000) * 60000;
    const antes = JSON.parse(props.getProperty('ESTADO') || 'null') || {hasta: ahora - 60000, off: {}};
    const desde = Math.max(antes.hasta, ahora - 1000 * 60000);
    if (desde >= ahora) return;
    let r;
    try {
      r = UrlFetchApp.fetchAll([
        {url: PRECIO + '&startTime=' + desde + '&endTime=' + (ahora - 1), muteHttpExceptions: true},
        Object.assign({url: GITHUB + '/grafico-btc-datos/contents/dibujos.json'}, pedido_())]);
    } catch (e) { return; } // sin conexión: el minuto siguiente cubre también este
    if (r[1].getResponseCode() === 401) throw new Error('La clave de GitHub venció o fue borrada. Crea otra y cámbiala en CLAVE.');
    if (r[0].getResponseCode() !== 200 || r[1].getResponseCode() !== 200) return;
    const velas = JSON.parse(r[0].getContentText()).map(k => ({t: k[0], o: +k[1], h: +k[2], l: +k[3], c: +k[4]}));
    if (!velas.length) return;
    const res = check(JSON.parse(r[1].getContentText()).d || {}, antes.off, velas);
    if (res.hits.length) {
      let envio = 0;
      try { envio = avisar_(false); } catch (e) {}
      if (envio !== 204 && envio !== 200) return; // no se da por avisado: se reintenta en un minuto
    }
    props.setProperty('ESTADO', JSON.stringify({hasta: velas[velas.length - 1].t + 60000, off: res.off}));
  } finally { turno.releaseLock(); }
}

function pedido_() {
  const clave = (PropertiesService.getScriptProperties().getProperty('CLAVE') || '').trim();
  if (!clave) throw new Error('Falta la propiedad CLAVE con la clave de GitHub.');
  return {muteHttpExceptions: true, headers: {Authorization: 'Bearer ' + clave, Accept: 'application/vnd.github.raw+json'}};
}

function avisar_(prueba) {
  const p = pedido_();
  p.method = 'post'; p.contentType = 'application/json'; p.headers.Accept = 'application/vnd.github+json';
  p.payload = JSON.stringify({ref: 'main', inputs: {prueba: prueba ? 'si' : 'no'}});
  return UrlFetchApp.fetch(GITHUB + '/grafico-btc/actions/workflows/avisos.yml/dispatches', p).getResponseCode();
}

// Igual que check() en avisos/revisar.mjs
function check(marks, off, bars){
  const hits = [], next = {};
  for (const [id, m] of Object.entries(marks)){
    if (!m?.j || id.startsWith('t_')) continue; let d; try { d = JSON.parse(m.j) } catch { continue }
    if (d.mute || d.type !== 'zone' && d.type !== 'hline') continue;
    const a = d.type === 'zone' ? Math.min(d.a.p, d.b.p) : d.a.p, b = d.type === 'zone' ? Math.max(d.a.p, d.b.p) : d.a.p, k = a+'_'+b;
    let on = off[id] !== k, first = true, hit = null;
    for (const c of bars){
      if (c.t < m.mod) continue; // solo cuenta lo ocurrido después de dibujar o mover
      if (first){ first = false; if (on && c.t-m.mod < 60000 && c.o >= a && c.o <= b) on = false }
      if (on && c.h >= a && c.l <= b){ on = false; hit ??= {id, name:d.name || (d.type === 'zone' ? 'Zona' : 'Horizontal'), a, b, at:c.t} }
      else if (!on && (c.c < a*.999 || c.c > b*1.001)) on = true;
    }
    if (!on) next[id] = k; if (hit) hits.push(hit);
  }
  return {hits, off:next};
}
