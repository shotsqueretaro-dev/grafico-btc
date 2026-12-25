// Revisa si BTC tocó alguna zona desde la revisión anterior y manda la notificación.
// Los registros de este repositorio son públicos: aquí no se imprime ningún dato de las zonas ni de los dispositivos.
import crypto from 'node:crypto';
import {pathToFileURL} from 'node:url';

const GH = process.env.GH_API || 'https://api.github.com', BN = process.env.BN_API || 'https://data-api.binance.vision';
const REPO = process.env.GITHUB_REPOSITORY || '', DATA = REPO.split('/')[0]+'/grafico-btc-datos';
const b64u = b => Buffer.from(b).toString('base64url');

async function req(url, o = {}, tries = 3){
  for (let i = 1;; i++){
    try { const r = await fetch(url, {...o, signal:AbortSignal.timeout(15000)}); if (r.status < 500 || i === tries) return r } catch (e) { if (i === tries) throw Error('Sin conexión') }
    await new Promise(r => setTimeout(r, 1500*i));
  }
}
const gh = (path, token, o = {}) => req(GH+'/'+path, {...o, headers:{Authorization:'Bearer '+token, Accept:'application/vnd.github+json', 'User-Agent':'avisos'}});
async function read(name, token){
  const r = await gh(`repos/${DATA}/contents/${name}`, token);
  if (r.status === 404) return {v:null}; if (!r.ok) throw Object.assign(Error('GitHub '+r.status), {status:r.status});
  const j = await r.json(); return {v:JSON.parse(Buffer.from(j.content, 'base64').toString()), sha:j.sha};
}
async function save(name, v, sha, token){
  const r = await gh(`repos/${DATA}/contents/${name}`, token, {method:'PUT', body:JSON.stringify({message:'Avisos', content:Buffer.from(JSON.stringify(v)).toString('base64'), ...(sha ? {sha} : {})})});
  if (!r.ok && r.status !== 409) throw Error('GitHub '+r.status);
}

// marks: dibujos guardados por la app; off: los que ya avisaron y siguen cerca; bars: velas de 1 min ya cerradas
export function check(marks, off, bars){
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

export function encrypt(text, sub){ // RFC 8291, aes128gcm
  const pub = Buffer.from(sub.keys.p256dh, 'base64url'), auth = Buffer.from(sub.keys.auth, 'base64url'), e = crypto.createECDH('prime256v1'), me = e.generateKeys(), salt = crypto.randomBytes(16);
  const hk = (ikm, s, info, n) => Buffer.from(crypto.hkdfSync('sha256', ikm, s, info, n));
  const ikm = hk(e.computeSecret(pub), auth, Buffer.concat([Buffer.from('WebPush: info\0'), pub, me]), 32);
  const c = crypto.createCipheriv('aes-128-gcm', hk(ikm, salt, 'Content-Encoding: aes128gcm\0', 16), hk(ikm, salt, 'Content-Encoding: nonce\0', 12));
  const body = Buffer.concat([c.update(Buffer.concat([Buffer.from(text), Buffer.from([2])])), c.final(), c.getAuthTag()]);
  const head = Buffer.alloc(5); head.writeUInt32BE(4096); head[4] = me.length; return Buffer.concat([salt, head, me, body]);
}
export function vapid(endpoint, keys, site){
  const h = b64u('{"typ":"JWT","alg":"ES256"}')+'.'+b64u(JSON.stringify({aud:new URL(endpoint).origin, exp:Math.floor(Date.now()/1000)+43200, sub:site}));
  return `vapid t=${h}.${b64u(crypto.sign('sha256', Buffer.from(h), {key:crypto.createPrivateKey({key:keys.priv, format:'jwk'}), dsaEncoding:'ieee-p1363'}))}, k=${keys.pub}`;
}
async function push(sub, keys, msg){
  const site = `https://${REPO.split('/')[0]}.github.io/${REPO.split('/')[1]}/`;
  const r = await req(sub.endpoint, {method:'POST', body:encrypt(JSON.stringify(msg), sub), headers:{Authorization:vapid(sub.endpoint, keys, site), 'Content-Encoding':'aes128gcm', 'Content-Type':'application/octet-stream', TTL:'3600', Urgency:'high'}});
  return r.status;
}

async function main(){
  const token = process.env.DATOS_TOKEN, own = process.env.GITHUB_TOKEN;
  if (!token) return console.log('::warning::Falta el secreto DATOS_TOKEN');
  let av, st, dr;
  try { [av, st, dr] = await Promise.all(['avisos.json','estado.json','dibujos.json'].map(n => read(n, token))) }
  catch (e) { if ([401,403].includes(e.status)) return console.log('::warning::La clave DATOS_TOKEN no es válida o venció'); throw e }
  const old = st.v || {off:{}, hi:[]}, subs = av.v?.subs || {}, ids = Object.keys(subs);

  // cada revisión cubre desde el inicio de la anterior que terminó bien, sin huecos ni repeticiones
  const run = await (await gh(`repos/${REPO}/actions/runs/${process.env.GITHUB_RUN_ID}`, own)).json(), min = t => Math.floor(t/60000)*60000, now = min(Date.parse(run.created_at));
  const prev = ((await (await gh(`repos/${REPO}/actions/workflows/avisos.yml/runs?status=success&per_page=10`, own)).json()).workflow_runs || []).map(r => Date.parse(r.created_at)).filter(t => t < Date.parse(run.created_at)).sort((a,b) => b-a)[0];
  const from = Math.max(prev ? min(prev) : now-600000, now-1000*60000); if (!Number.isFinite(now)) throw Error('Sin hora de inicio');

  let hits = [], off = old.off || {};
  if (ids.length && dr.v?.d && from < now){
    const r = await req(`${BN}/api/v3/klines?symbol=BTCUSDT&interval=1m&startTime=${from}&endTime=${now-1}&limit=1000`); if (!r.ok) throw Error('Binance '+r.status);
    ({hits, off} = check(dr.v.d, off, (await r.json()).map(k => ({t:k[0], o:+k[1], h:+k[2], l:+k[3], c:+k[4]}))));
  }
  const key = id => id+':'+crypto.createHash('sha256').update(subs[id].endpoint).digest('hex').slice(0,12), hi = [], dead = []; let sent = 0;
  for (const id of ids){
    const msgs = [...((old.hi || []).includes(key(id)) ? [] : [{t:'hola'}]), ...(process.env.PRUEBA === 'si' ? [{t:'google'}] : []), ...hits.map(h => ({t:'zona', ...h}))]; let ok = true;
    for (const m of msgs){ let s = 0; try { s = await push(subs[id], av.v.vapid, m) } catch {} if (s === 404 || s === 410){ dead.push(id); ok = false; break } if (m.t === 'hola' && !(s >= 200 && s < 300)) ok = false; if (!(s >= 200 && s < 300)) console.log('::warning::Un aviso no se pudo entregar, código '+s); else sent++ }
    if (ok) hi.push(key(id));
  }
  if (dead.length){ const v = {...av.v, subs:Object.fromEntries(Object.entries(subs).filter(([id]) => !dead.includes(id)))}; await save('avisos.json', v, av.sha, token) }
  const next = {v:1, off, hi}; if (!st.v || JSON.stringify(next) !== JSON.stringify(st.v)) await save('estado.json', next, st.sha, token);
  // GitHub apaga las tareas programadas tras 60 días sin cambios en el repositorio; esto las mantiene activas
  if (new Date(now).getUTCHours() === 0) await gh(`repos/${REPO}/actions/workflows/avisos.yml/enable`, own, {method:'PUT'});
  console.log(`::notice::Dispositivos registrados: ${ids.length}. Dados de baja: ${dead.length}. Notificaciones enviadas: ${sent}`);
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main().catch(e => { console.log('::error::'+(/^(GitHub|Binance|Sin)/.test(e.message) ? e.message : 'Error inesperado')); process.exitCode = 1 });
