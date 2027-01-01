{
const $ = id => document.getElementById(id);
// id de Binance, etiqueta, segundos por vela
const TFS = [['1M','1 mes',2592000],['1w','1 semana',604800],['1d','1 día',86400],['4h','4 h',14400],['1h','1 h',3600],
  ['30m','30 min',1800],['15m','15 min',900],['5m','5 min',300],['1m','1 min',60]];
const SOURCES = [
  {rest:'https://data-api.binance.vision/api/v3/', ws:'wss://data-stream.binance.vision/ws/'},
  {rest:'https://api.binance.com/api/v3/', ws:'wss://stream.binance.com:9443/ws/'}];
const SHORT = ['Mes','Sem','Día','4h','1h','30m','15m','5m','1m'];
const COLORS = ['#2fb59a','#f0574b','#5aa9f5','#e8c84a','#c98af0','#eef1f3'];
const PAGE = 1000;
const store = {
  get(k, d){ try { const v = localStorage.getItem('btc.'+k); return v ? JSON.parse(v) : d } catch { return d } },
  set(k, v){ try { localStorage.setItem('btc.'+k, JSON.stringify(v)) } catch { say('No se pudo guardar en este navegador') } }};
const money = n => n.toLocaleString('es-MX', {minimumFractionDigits:2, maximumFractionDigits:2});
let msgT;
function say(t){ $('msg').textContent = t; $('msg').hidden = false; clearTimeout(msgT); msgT = setTimeout(() => $('msg').hidden = true, 3500) }

/* ---------- Gráfico ---------- */
let focus = [];
const chart = LightweightCharts.createChart($('chart'), {
  autoSize:true,
  layout:{background:{color:'#16191c'}, textColor:'#a3adb6', fontSize:12},
  grid:{vertLines:{color:'#20252a'}, horzLines:{color:'#20252a'}},
  crosshair:{mode:0},
  rightPriceScale:{borderColor:'#343b42'},
  timeScale:{borderColor:'#343b42', rightOffset:12, timeVisible:true, secondsVisible:false},
  localization:{locale:'es-MX', priceFormatter:money}});
const series = chart.addCandlestickSeries({upColor:'#2fb59a', downColor:'#f0574b', borderVisible:false, wickUpColor:'#2fb59a', wickDownColor:'#f0574b',
  // al elegir un dibujo de la lista, la escala de precio se abre hasta incluirlo
  autoscaleInfoProvider:orig => { const o = orig(); if (!focus.length) return o; const v = o?.priceRange ? [o.priceRange.minValue,o.priceRange.maxValue] : [];
    return {...o, priceRange:{minValue:Math.min(...focus,...v), maxValue:Math.max(...focus,...v)}} }});
const ts = chart.timeScale();

/* ---------- Colores ---------- */
const LOOKS = [['Clásico','#2fb59a','#f0574b','#16191c'],['Fondo blanco','#16917a','#d93a30','#ffffff'],['Azul y naranja','#4c9df0','#f08a3c','#101316'],['Blanco y gris','#f2f4f5','#737d86','#000000']]
  .map(([name,up,down,bg]) => ({name,up,down,bg}));
const hex = /^#[0-9a-f]{6}$/i;
let look = store.get('look', null); if (!look || ![look.up,look.down,look.bg].every(c => hex.test(c))) look = {...LOOKS[0]}; if (!hex.test(look.ny)) delete look.ny;
const rgb = c => [1,3,5].map(i => parseInt(c.slice(i,i+2),16));
// textos y cuadrícula se calculan a partir del fondo para que siempre se lean
const isLight = () => { const [a,b,c] = rgb(look.bg).map(v => (v/255)**2.2); return .2126*a+.7152*b+.0722*c > .2 };
const ink = () => isLight() ? '#14181b' : '#eef1f3';
const mix = k => { const a = rgb(look.bg), b = rgb(ink()); return '#'+a.map((v,i) => Math.round(v+(b[i]-v)*k).toString(16).padStart(2,'0')).join('') };
const nyColor = () => look.ny || (isLight() ? '#a35c00' : '#f2b04a');
function applyLook(){
  const {up,down,bg} = look, grid = {color:mix(.07)}, edge = mix(.2);
  chart.applyOptions({layout:{background:{color:bg}, textColor:mix(.72)}, grid:{vertLines:grid, horzLines:grid}, rightPriceScale:{borderColor:edge}, timeScale:{borderColor:edge}});
  series.applyOptions({upColor:up, downColor:down, wickUpColor:up, wickDownColor:down});
  // toda la app toma los colores del gráfico
  const root = document.documentElement.style; root.colorScheme = isLight() ? 'light' : 'dark';
  for (const [k,v] of Object.entries({bg, up, down, ink:ink(), pan:mix(.055), sel:mix(.14), line:mix(.16), dim:mix(.68)})) root.setProperty('--'+k, v);
  document.querySelector('meta[name=theme-color]').content = bg;
  for (const k of ['up','down','bg']) $('c-'+k).value = look[k]; $('c-ny').value = nyColor();
  for (const b of $('pre').children){ const l = LOOKS[b.dataset.i]; b.setAttribute('aria-pressed', l.up === up && l.down === down && l.bg === bg) }
  dirty = true;
}
let dirty = true;
function setLook(l, ny = look.ny){ look = {up:l.up, down:l.down, bg:l.bg, ...(ny ? {ny} : {})}; store.set('look', look); applyLook() }
$('pre').innerHTML = LOOKS.map((l,i) => `<button data-i="${i}" aria-label="${l.name}" title="${l.name}" style="--u:${l.up};--d:${l.down};--b:${l.bg}"><i></i><i></i></button>`).join('');
$('pre').onclick = e => { const b = e.target.closest('button'); if (b) setLook(LOOKS[b.dataset.i]) };
for (const k of ['up','down','bg']) $('c-'+k).oninput = e => setLook({...look, [k]:e.target.value});
$('c-ny').oninput = e => setLook(look, e.target.value);
$('lr').onclick = () => setLook(LOOKS[0], '');
function lookPanel(on){ $('look').hidden = !on; $('lookb').setAttribute('aria-expanded', on); $('lookb').setAttribute('aria-pressed', on) }
$('lookb').onclick = () => { const on = $('look').hidden; setTool(''); panel(false); sel = null; ui(); lookPanel(on) };
$('lc').onclick = () => lookPanel(false);
applyLook();

let tf = TFS.find(x => x[0] === store.get('tf','1h')) || TFS[4];
let bars = [], run = 0, src = 0, ws = null, lastMsg = 0, loadingOld = false, noOlder = false, syncing = false;
// Las velas intradía se muestran en hora local; las de 1 día o más, en su fecha UTC.
const shift = () => tf[2] < 86400 ? -new Date().getTimezoneOffset()*60 : 0;
let off = 0;
const toBar = k => ({t:k[0]/1000, open:+k[1], high:+k[2], low:+k[3], close:+k[4]});
const view = b => ({time:b.t+off, open:b.open, high:b.high, low:b.low, close:b.close});

async function api(path){
  let err;
  for (let i = 0; i < SOURCES.length; i++){
    const s = (src+i) % SOURCES.length, c = new AbortController(), t = setTimeout(() => c.abort(), 10000);
    try { const r = await fetch(SOURCES[s].rest+path, {signal:c.signal}); if (!r.ok) throw Error('HTTP '+r.status);
      const j = await r.json(); src = s; return j }
    catch (e) { err = e } finally { clearTimeout(t) }
  }
  throw err;
}
const klines = (limit, end) => api(`klines?symbol=BTCUSDT&interval=${tf[0]}&limit=${limit}${end ? '&endTime='+end : ''}`).then(a => a.map(toBar));
function status(cls, t){ $('st').className = cls; $('st').textContent = t }

async function open(next){
  tf = next; store.set('tf', tf[0]); const me = ++run;
  closeWs(); focus = []; bars = []; noOlder = loadingOld = syncing = false; off = shift(); series.setData([]); header(); paintTfs();
  status('mid','Cargando');
  try {
    const a = await klines(PAGE); if (me !== run) return;
    bars = a; series.setData(bars.map(view)); tickLeft(); series.priceScale().applyOptions({autoScale:true});
    ts.setVisibleLogicalRange({from:bars.length-Math.min(130, Math.max(50, $('wrap').clientWidth/8)), to:bars.length+10});
    header(); connect(me);
  } catch { if (me === run){ status('','Sin conexión, reintentando'); setTimeout(() => me === run && open(tf), 5000) } }
}
function closeWs(){ if (ws){ ws.onmessage = ws.onclose = null; ws.close(); ws = null } }
function connect(me){
  if (me !== run) return;
  closeWs(); lastMsg = Date.now();
  const w = ws = new WebSocket(SOURCES[src].ws+'btcusdt@kline_'+tf[0]);
  w.onmessage = e => { if (me !== run) return; const k = JSON.parse(e.data).k; if (!k) return;
    lastMsg = Date.now(); status('ok','En vivo'); push({t:k.t/1000, open:+k.o, high:+k.h, low:+k.l, close:+k.c}, me) };
  w.onclose = () => { if (me !== run || ws !== w) return; ws = null; status('mid','Reconectando') };
}
function put(b){
  const l = bars[bars.length-1];
  if (!l || b.t < l.t) return;
  if (b.t === l.t) bars[bars.length-1] = b; else bars.push(b);
  series.update(view(b));
}
function push(b, me){
  const l = bars[bars.length-1];
  if (l && b.t - l.t > tf[2]*1.1) return sync(me); // faltan velas: se piden antes de seguir
  put(b); header();
}
async function sync(me){
  if (syncing) return; syncing = true;
  try { const a = await klines(PAGE); if (me !== run) return;
    if (bars.length && a[0].t > bars[bars.length-1].t + tf[2]*1.1){ syncing = false; return open(tf) }
    a.forEach(put); header(); return true }
  catch { return false } finally { if (me === run) syncing = false }
}
// Vigila la conexión: si el flujo calla, consulta por HTTP y vuelve a conectar.
setInterval(async () => {
  if (!bars.length || Date.now()-lastMsg < 12000) return;
  const me = run, ok = await sync(me); if (me !== run) return;
  status(ok ? 'mid' : '', ok ? 'Actualizando cada pocos segundos' : 'Sin conexión, reintentando');
  if (!ws || Date.now()-lastMsg > 30000) connect(me), lastMsg = Date.now()-8000;
}, 4000);

ts.subscribeVisibleLogicalRangeChange(async r => {
  if (!r || r.from > 80 || loadingOld || noOlder || !bars.length) return;
  loadingOld = true; const me = run;
  try { const a = await klines(PAGE, bars[0].t*1000-1); if (me !== run) return;
    if (a.length < PAGE) noOlder = true;
    if (a.length){ const v = ts.getVisibleLogicalRange(); bars = a.concat(bars); series.setData(bars.map(view));
      ts.setVisibleLogicalRange({from:v.from+a.length, to:v.to+a.length}) } }
  catch { await new Promise(r => setTimeout(r, 3000)) }
  finally { if (me === run) loadingOld = false }
});

let open24 = 0;
async function day(){ try { open24 = +(await api('ticker/24hr?symbol=BTCUSDT')).openPrice; header() } catch {} }
setInterval(day, 60000);
function header(){
  const l = bars[bars.length-1]; if (!l) return; watch(l.close); demoTick(l.close);
  $('price').textContent = money(l.close); document.title = money(l.close)+' BTC';
  if (open24){ const p = (l.close/open24-1)*100; $('chg').textContent = (p >= 0 ? '+' : '')+p.toFixed(2)+'%'; $('chg').append(el('span', {textContent:' en 24 h'})); $('chg').style.color = p >= 0 ? 'var(--up)' : 'var(--down)' }
}
let leftNow = ''; // lo que falta para la vela siguiente, corto, para la etiqueta del precio
function closeAt(){ const t = bars[bars.length-1].t; if (tf[0] !== '1M') return t+tf[2]; const d = new Date(t*1000); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth()+1, 1)/1000 }
function tickLeft(){
  if (!bars.length) return void ($('left').textContent = leftNow = '');
  let s = Math.max(0, Math.round(closeAt()-Date.now()/1000)); const d = Math.floor(s/86400), p = n => String(n).padStart(2,'0'); s %= 86400;
  $('left').textContent = leftNow = d ? d+'d '+p(Math.floor(s/3600))+'h' : (s >= 3600 ? p(Math.floor(s/3600))+':' : '')+p(Math.floor(s/60)%60)+':'+p(s%60);
}
setInterval(tickLeft, 1000);

/* ---------- Bolsa de Nueva York: 9:30 a 16:00 hora de Nueva York ---------- */
//NY>
const nyFmt = new Intl.DateTimeFormat('en-US', {timeZone:'America/New_York', hourCycle:'h23', year:'numeric', month:'numeric', day:'numeric', hour:'numeric', minute:'numeric'});
function nyTime(y, m, d, h, mi){ // segundos UTC de una hora de Nueva York, con su horario de verano
  const want = Date.UTC(y,m,d,h,mi), f = Object.fromEntries(nyFmt.formatToParts(want).map(x => [x.type, +x.value]));
  return (2*want-Date.UTC(f.year,f.month-1,f.day,f.hour,f.minute))/1000;
}
function easter(y){ const a = y%19, b = Math.floor(y/100), c = y%100, d = b>>2, e = b%4, g = Math.floor((8*b+13)/25), h = (19*a+b-d-g+15)%30, i = c>>2, k = c%4, l = (32+2*e+2*i-h-k)%7, m = Math.floor((a+11*h+22*l)/451), n = h+l-7*m+114; return Date.UTC(y, Math.floor(n/31)-1, n%31+1) }
const DAY = 864e5, wd = t => new Date(t).getUTCDay();
const nth = (y, m, w, n) => { const f = Date.UTC(y,m,1); return f+((w-wd(f)+7)%7+7*(n-1))*DAY };
const nyYears = {};
function nyYear(y){
  if (nyYears[y]) return nyYears[y];
  const off = new Set([Date.UTC(2025,0,9)]), half = new Set(), obs = (m, d) => { const t = Date.UTC(y,m,d), w = wd(t); off.add(w === 6 ? t-DAY : w === 0 ? t+DAY : t) };
  const ny = Date.UTC(y,0,1); off.add(wd(ny) === 0 ? ny+DAY : ny); // si cae en sábado no se recorre
  off.add(nth(y,0,1,3)).add(nth(y,1,1,3)).add(easter(y)-2*DAY).add(nth(y,8,1,1)).add(nth(y,10,4,4));
  const may = Date.UTC(y,4,31); off.add(may-((wd(may)+6)%7)*DAY); if (y >= 2022) obs(5,19); obs(6,4); obs(11,25);
  half.add(nth(y,10,4,4)+DAY).add(Date.UTC(y,11,24)).add(Date.UTC(y,6,3));
  return nyYears[y] = {off, half};
}
const nyDays = new Map();
function nySession(t){ // t: medianoche UTC de la fecha
  if (!nyDays.has(t)){
    const d = new Date(t), y = d.getUTCFullYear(), c = nyYear(y), w = d.getUTCDay();
    nyDays.set(t, w === 0 || w === 6 || c.off.has(t) ? null : {o:nyTime(y,d.getUTCMonth(),d.getUTCDate(),9,30), c:nyTime(y,d.getUTCMonth(),d.getUTCDate(),c.half.has(t) ? 13 : 16,0)});
  }
  return nyDays.get(t);
}
function nySessions(from, to){ const a = []; for (let t = Math.floor(from/86400)*DAY-DAY; t <= to*1000; t += DAY){ const s = nySession(t); if (s && s.c > from && s.o <= to) a.push(s) } return a }
//<NY
let nyOn = store.get('ny', true);
const clock = t => { const d = new Date(t*1000), p = n => String(n).padStart(2,'0'); return p(d.getHours())+':'+p(d.getMinutes()) };
function paintNy(s, P){ // líneas verticales punteadas a la hora de apertura y de cierre
  if (!nyOn || tf[2] > 3600) return;
  const now = Date.now()/1000, X = t => s.x0+timeToIdx(t)*s.w, list = nySessions(idxToTime(-s.x0/s.w), Math.min(now, idxToTime((P.w-s.x0)/s.w)));
  g.save(); g.lineWidth = 1.75; g.font = '600 13px Inter,system-ui,sans-serif';
  const mark = (t, text, y, room, line) => {
    const x = Math.round(X(t)); if (x < 0 || x > P.w) return;
    if (line){ g.strokeStyle = nyColor(); g.setLineDash([2,5]); g.lineCap = 'round'; g.beginPath(); g.moveTo(x,0); g.lineTo(x,P.h); g.stroke(); return }
    const w = g.measureText(text).width; if (w+16 > room) return;
    const l = Math.max(56, x+w+12 > P.w ? x-w-8 : x+8); /* a la izquierda está la cámara */ if (l-x+w+8 > room) return; g.fillStyle = look.bg; g.globalAlpha = .88; g.fillRect(l-4,y-14,w+8,19); g.globalAlpha = 1; g.fillStyle = nyColor(); g.fillText(text,l,y);
  };
  // primero las líneas y encima los textos
  for (const line of [true, false]) list.forEach((i, k) => { const room = list[k+1] ? X(list[k+1].o)-X(i.o) : Infinity;
    mark(i.o, 'Abrió Nueva York '+clock(i.o), 20, room, line); mark(i.c, (now < i.c ? 'Cierra' : 'Cerró')+' Nueva York '+clock(i.c), 42, room, line) });
  g.restore();
}
function nyUi(){ $('nyb').setAttribute('aria-pressed', nyOn); dirty = true }
$('nyb').onclick = () => {
  nyOn = !nyOn; store.set('ny', nyOn); nyUi(); if (!nyOn) return;
  const now = Date.now()/1000, next = nySessions(now, now+10*86400)[0], day = next && new Date(next.o*1000).toLocaleDateString('es-MX', {weekday:'long', day:'numeric'});
  say((tf[2] > 3600 ? 'Las líneas se ven en 1 h o menos. ' : '')+(!next ? '' : next.o <= now ? 'Nueva York está abierta y cierra a las '+clock(next.c) : 'Nueva York está cerrada. Abre el '+day+' a las '+clock(next.o)));
};
nyUi();

/* ---------- Dibujos: se guardan por fecha real y precio, así valen en todas las temporalidades ---------- */
const KIND = {zone:'Zona', line:'Línea', hline:'Horizontal', arrow:'Flecha', circle:'Círculo', text:'Texto', trade:'Operación', pos:'Operación abierta', ord:'Orden pendiente'};
const isP = d => d?.type === 'pos' || d?.type === 'ord'; // operaciones y órdenes de la demo
const ONE = {hline:1, text:1}, MARKS = {arrow:1, circle:1, text:1}, RINGS = {zone:1, hline:1}; // de un solo punto, marcadores, y los que avisan
let items = store.get('items', []), past = [], future = [], tool = '', sel = null, draft = null, drag = null, hidden = false;
let color = store.get('color', COLORS[0]);
const copy = x => JSON.parse(JSON.stringify(x));
function commit(before){ past.push(before); if (past.length > 100) past.shift(); future = []; save() }
// marca cuándo cambió o se borró cada dibujo, para unir los de varios dispositivos
let marks = store.get('marks', {}), tpls = store.get('tpls', []);
function track(){
  const now = Date.now(), ids = new Set(); let ch = false;
  for (const d of [...items, ...tpls]){ ids.add(d.id); const j = JSON.stringify(d); if (marks[d.id]?.j !== j){ marks[d.id] = {j, mod:now}; ch = true } }
  for (const id in marks) if (!ids.has(id) && marks[id].j){ marks[id] = {j:null, mod:now}; ch = true }
  if (ch) store.set('marks', marks); return ch;
}
track();
function save(){ store.set('items', items); if (track()) later(); ui() }
function step(from, to){ if (!from.length) return; to.push(copy(items)); const now = items.filter(isP); items = [...from.pop().filter(d => !isP(d)), ...now]; /* deshacer no toca las operaciones de la demo */ sel = null; draft = drag = null; save() }

function timeToIdx(t){
  const n = bars.length; if (!n) return 0;
  if (t <= bars[0].t) return (t-bars[0].t)/tf[2];
  if (t >= bars[n-1].t) return n-1+(t-bars[n-1].t)/tf[2];
  let a = 0, b = n-1; while (b-a > 1){ const m = (a+b)>>1; bars[m].t <= t ? a = m : b = m }
  return a+(t-bars[a].t)/(bars[b].t-bars[a].t);
}
function idxToTime(i){
  const n = bars.length;
  if (i <= 0) return bars[0].t+i*tf[2];
  if (i >= n-1) return bars[n-1].t+(i-n+1)*tf[2];
  const a = Math.floor(i); return bars[a].t+(i-a)*(bars[a+1].t-bars[a].t);
}
function scale(){ const x0 = ts.logicalToCoordinate(0), x1 = ts.logicalToCoordinate(1000); return x0 === null || x1 === null ? null : {x0, w:(x1-x0)/1000} }
const px = p => { const s = scale(); return {x:s.x0+timeToIdx(p.t)*s.w, y:series.priceToCoordinate(p.p)} };
const pt = (x, y) => { const s = scale(); return {t:idxToTime((x-s.x0)/s.w), p:series.coordinateToPrice(y)} };
// Imán: busca el máximo, mínimo, apertura o cierre más cercano al dedo o al cursor
let mag = store.get('iman', true), snapped = null, tplNow = null;
const OHLC = [['high','Máximo'],['low','Mínimo'],['open','Apertura'],['close','Cierre']];
const LOOSE = {circle:1, text:1}; // estos se colocan libres, sin imán
function magnet(q, touch, type){
  snapped = null; const p = pt(q.x, q.y); if (!mag || LOOSE[type]) return p;
  const s = scale(), R = touch ? 38 : 24, from = Math.max(0, Math.ceil((q.x-R-s.x0)/s.w)), to = Math.min(bars.length-1, Math.floor((q.x+R-s.x0)/s.w));
  let best = R, out = p;
  for (let i = from; i <= to; i++) for (const [k, l] of OHLC){
    const x = s.x0+i*s.w, y = series.priceToCoordinate(bars[i][k]), d = Math.hypot(x-q.x, y-q.y);
    if (y !== null && d < best){ best = d; out = {t:bars[i].t, p:bars[i][k]}; snapped = {...out, l} }
  }
  return out;
}
const plot = () => ({w:ts.width(), h:$('wrap').clientHeight-ts.height()});

const cv = $('ov'), g = cv.getContext('2d');
let sig = '';
function frame(){ requestAnimationFrame(frame); render() }
function render(){
  const W = $('wrap').clientWidth, H = $('wrap').clientHeight, s = bars.length ? scale() : null, r = devicePixelRatio || 1;
  const k = [W,H,r,bars.length,tf[0],s?.x0,s?.w,s && series.coordinateToPrice(0),s && series.coordinateToPrice(H),leftNow,bars.at(-1)?.close].join();
  if (k === sig && !dirty) return; sig = k; dirty = false;
  if (cv.width !== Math.round(W*r) || cv.height !== Math.round(H*r)){ cv.width = Math.round(W*r); cv.height = Math.round(H*r); cv.style.width = W+'px'; cv.style.height = H+'px' }
  g.setTransform(r,0,0,r,0,0); g.clearRect(0,0,W,H);
  if (!s) return;
  const P = plot(); $('wrap').style.setProperty('--r', W-P.w+10+'px'); $('wrap').style.setProperty('--b', H-P.h+10+'px'); g.save(); g.beginPath(); g.rect(0,0,P.w,P.h); g.clip();
  { const v = ts.getVisibleLogicalRange(); $('now').hidden = !v || v.to > bars.length-1 && v.from < bars.length-1 && series.priceScale().options().autoScale }
  paintNy(s, P); pills.length = 0; axis.length = 0;
  if (!hidden) for (const d of draft ? [...items, draft] : items) if (d === draft || shown_(d)) paint(d, P); if (tk && !hidden) paintPos(tkItem(), P);
  if (snapped && (tool || drag)){
    const c = px(snapped), t = snapped.l+' '+money(snapped.p); g.font = '600 13px Inter,system-ui,sans-serif'; const w = g.measureText(t).width;
    g.strokeStyle = ink(); g.lineWidth = 2; g.beginPath(); g.arc(c.x,c.y,9,0,7); g.stroke();
    const x = Math.max(6, Math.min(c.x-w/2, P.w-w-6)), y = c.y < 60 ? c.y+34 : c.y-26; g.fillStyle = ink(); g.fillRect(x-6,y-14,w+12,20); g.fillStyle = look.bg; g.fillText(t,x,y);
  }
  g.restore();
  paintNow(W, P); if (axis.length) paintAxis(W, P);
}
// Etiqueta del precio actual con el tiempo que le queda a la vela. El tiempo va abajo; si ahí no cabe o lo tapa una orden, arriba
function paintNow(W, P){
  const l = bars.at(-1), y = l && leftNow ? series.priceToCoordinate(l.close) : null; if (y === null || y < 0 || y > P.h) return;
  const free = up => (up ? y-26 > 0 : y+26 < P.h) && !axis.some(a => a.y+10 > (up ? y-25 : y+9) && a.y-10 < (up ? y-9 : y+25)), up = !free(false) && free(true);
  const c = l.close >= l.open ? look.up : look.down, [r, n, b] = rgb(c), x = P.w+10, w = W-x-3; g.save(); g.fillStyle = c; g.beginPath(); g.roundRect(P.w, up ? y-26 : y-10, W-P.w-3, 36, 2); g.fill();
  g.fillStyle = .199*r+.687*n+.114*b > 160 ? '#000' : '#fff'; g.font = '500 12px Inter,system-ui,sans-serif'; g.fillText(money(l.close), x, y+4.5, w); g.fillText(leftNow, x, up ? y-11.5 : y+20.5, w); g.restore();
}
// Lados de una zona en pantalla. ext: 1 izquierda, 2 derecha, 3 los dos
// línea de un punto: sale de donde tocas y sigue pareja hacia un lado (ext 1 izquierda, 2 derecha). Sin ext es una línea normal de dos puntos
const isRay = d => d?.type === 'line' && !!d.ext, aim = d => { const c = px(d.a); d.b = {t:pt(c.x+(d.ext === 1 ? -90 : 90), c.y).t, p:d.a.p} };
const sides = (d, a, b) => [d.ext & 1 ? -1e4 : Math.min(a.x,b.x), d.ext & 2 ? 1e5 : Math.max(a.x,b.x)];
// Cuadro de texto: respeta los renglones escritos y corta los largos
const SIZES = [15,12,22], boxes = new Map();
function textLines(d, P){
  const f = SIZES[d.size || 0], max = Math.max(120, Math.min(f*17, P.w*.7)), out = []; g.font = `600 ${f}px Inter,system-ui,sans-serif`;
  for (const l of (d.name || 'Texto').split('\n')){ let s = '';
    for (let w of l.split(' ')){
      if (s && g.measureText(s+' '+w).width > max){ out.push(s); s = '' }
      while (g.measureText(w).width > max){ let n = w.length-1; while (n > 1 && g.measureText(w.slice(0,n)).width > max) n--; out.push(w.slice(0,n)); w = w.slice(n) }
      s = s ? s+' '+w : w }
    out.push(s) }
  return {f, out, w:Math.max(...out.map(l => g.measureText(l).width))+20, h:out.length*f*1.35+14};
}
const pills = []; // dónde quedó cada letrero, para poder tocarlo
const pillAt = q => hidden ? null : [...pills].reverse().find(p => q.x > p.x-6 && q.x < p.x+p.w+6 && Math.abs(q.y-p.y) < 18)?.id;
function pill(t, x, y, bg, fg, P, id){
  g.font = '600 13px Inter,system-ui,sans-serif'; const w = g.measureText(t).width+14, l = Math.max(4, Math.min(x-w/2, P.w-w-4)); if (id) pills.push({id, x:l, y, w});
  g.fillStyle = bg; g.beginPath(); g.roundRect(l, y-11, w, 22, 5); g.fill(); g.fillStyle = fg; g.fillText(t, l+7, y+4.5);
}
function paintTrade(d, a, b, on, P){
  const s = series.priceToCoordinate(d.s), x = Math.min(a.x,b.x), w = d.ext ? Math.max(P.w+4-x, 0) : Math.abs(a.x-b.x), m = d.ext ? (Math.max(x,0)+P.w)/2 : x+w/2, p = plan(d), up = b.y < a.y ? -1 : 1; if (s === null) return;
  for (const [y, c] of [[b.y,'#2fb59a'],[s,'#f0574b']]){ g.fillStyle = g.strokeStyle = c; g.globalAlpha = .2; g.fillRect(x, Math.min(a.y,y), w, Math.abs(a.y-y)); g.globalAlpha = 1; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x,y); g.lineTo(x+w,y); g.stroke() }
  g.strokeStyle = ink(); g.lineWidth = on ? 2 : 1.5; g.beginPath(); g.moveTo(x,a.y); g.lineTo(x+w,a.y); g.stroke(); if (d.lim) return;
  const f = d.fin?.r; if (f !== 'p') pill((f ? 'Ganaste ' : 'Ganas ')+usd(p.gain)+(f ? '' : ' en '+money(d.b.p)), m, b.y+up*20, '#2fb59a', '#06231d', P, d.id);
  if (f !== 'g') pill((f ? 'Perdiste ' : 'Pierdes ')+usd(p.risk)+(f ? '' : ' en '+money(d.s)), m, s-up*20, '#f0574b', '#2b0704', P, d.id);
  const F = d.fin ? d.fin.c === 'f' : isF(), t = [F ? d.fin ? 'Fondeo' : acc.nombre.slice(0,18) : (d.fin ? d.fin.c === 'd' : isD()) && 'Demo', p.over ? 'mínimo' : p.man ? '' : LEVELS[p.n].toLowerCase(), d.fin ? d.fin.q && lots(p.q, d.fin.l || 1, F) : acc.btc !== false && lots(p.q), '1:'+p.rr.toFixed(2)].filter(Boolean).join(', ');
  pill(F ? t : t.replace(/^./, c => c.toUpperCase()), m, a.y+up*20, ink(), look.bg, P, d.id); g.strokeStyle = ink();
}
function paintMark(d, a, b, on, P){ // flecha, círculo y texto
  if (d.type === 'text'){
    const t = textLines(d, P), c = g.fillStyle; boxes.set(d.id, {x:a.x, y:a.y, w:t.w, h:t.h});
    g.beginPath(); g.roundRect(a.x, a.y, t.w, t.h, 6); g.fillStyle = look.bg; g.globalAlpha = .9; g.fill(); g.fillStyle = c; g.globalAlpha = .14; g.fill(); g.globalAlpha = 1; g.lineWidth = on ? 2 : 1; g.stroke();
    t.out.forEach((l, i) => g.fillText(l, a.x+10, a.y+7+t.f*(1.02+i*1.35))); return;
  }
  let lx, ly;
  if (d.type === 'arrow'){
    const n = Math.hypot(b.x-a.x, b.y-a.y) || 1, ux = (b.x-a.x)/n, uy = (b.y-a.y)/n, L = Math.min(17, n*.7), W = L*.55, cx = b.x-ux*L, cy = b.y-uy*L;
    g.lineWidth = on ? 4 : 3; g.lineCap = 'round'; g.beginPath(); g.moveTo(a.x,a.y); g.lineTo(cx,cy); g.stroke(); g.lineCap = 'butt';
    g.beginPath(); g.moveTo(b.x,b.y); g.lineTo(cx-uy*W,cy+ux*W); g.lineTo(cx+uy*W,cy-ux*W); g.closePath(); g.fill();
    lx = a.x; ly = a.y+(uy < 0 ? 21 : -11);
  } else {
    const x = (a.x+b.x)/2, y = (a.y+b.y)/2, rx = Math.max(6, Math.abs(a.x-b.x)/2), ry = Math.max(6, Math.abs(a.y-b.y)/2), p = d.pos || 0;
    g.beginPath(); g.ellipse(x,y,rx,ry,0,0,7); g.globalAlpha = .15; g.fill(); g.globalAlpha = 1; g.lineWidth = on ? 3 : 2; g.stroke();
    lx = [x-rx,x,x+rx][p%3]; ly = [y-ry-8,y+5,y+ry+18][Math.floor(p/3)];
    if (d.name){ g.textAlign = ['left','center','right'][p%3]; g.fillText(d.name, lx, ly); g.textAlign = 'left' } return;
  }
  if (d.name){ g.textAlign = 'center'; g.fillText(d.name, lx, ly); g.textAlign = 'left' }
}
function paint(d, P){
  if (isP(d)) return paintPos(d, P);
  const a = px(d.a), b = d.b && px(d.b), on = d.id === sel; if (a.y === null || b && b.y === null) return;
  g.strokeStyle = g.fillStyle = d.color === '#eef1f3' ? ink() : d.color; g.lineWidth = on ? 2.5 : 1.75; g.font = '600 13px Inter,system-ui,sans-serif';
  const pos = d.pos || 0, col = pos%3, row = Math.floor(pos/3), mark = MARKS[d.type]; let lx, ly;
  if (d.type === 'trade') return void (b && (paintTrade(d, a, b, on, P), on && dots(d)));
  if (mark) paintMark(d, a, b, on, P);
  else if (d.type === 'zone'){
    const [x, x2] = sides(d, a, b), y = Math.min(a.y,b.y), w = x2-x, h = Math.abs(a.y-b.y);
    g.globalAlpha = .2; g.fillRect(x,y,w,h); g.globalAlpha = 1; g.lineWidth = on ? 2 : 1; g.strokeRect(x,y,w,h);
    const l = Math.max(x,0), e = Math.min(x+w,P.w); lx = [l+7,(l+e)/2,e-7][col]; ly = [y+17,y+h/2+(d.mid ? -7 : 5),y+h-7][row];
    if (d.mid && e > l){ const c = d.mid === true ? d.color : d.mid, m = (a.y+b.y)/2; g.save(); g.strokeStyle = c === '#eef1f3' ? ink() : c; g.lineWidth = on ? 2.5 : 2; g.lineCap = 'round'; g.setLineDash([.1,6]); g.beginPath(); g.moveTo(l,m); g.lineTo(e,m); g.stroke(); g.restore() } // mitad, de puntos
  } else if (d.type === 'line'){
    const z = isRay(d) ? {x:d.ext === 1 ? Math.min(0, a.x) : Math.max(P.w, a.x), y:a.y} : b; g.beginPath(); g.moveTo(a.x,a.y); g.lineTo(z.x,z.y); g.stroke();
    if (isRay(d) && !on){ g.beginPath(); g.arc(a.x,a.y,3,0,7); g.fill() }
    const [m,n] = a.x < z.x ? [a,z] : [z,a], l = Math.max(m.x,0), e = Math.min(n.x,P.w); lx = [l+7,(l+e)/2,e-7][col]; ly = m.y+(n.y-m.y)*(lx-m.x)/(n.x-m.x || 1)+(row === 2 ? 20 : -9);
  } else {
    g.beginPath(); g.moveTo(0,a.y); g.lineTo(P.w,a.y); g.stroke();
    const t = money(d.a.p); const w = g.measureText(t).width; g.fillText(t, P.w-w-8, a.y-6); lx = [8,P.w/2,row === 2 ? P.w-8 : P.w-w-20][col]; ly = row === 2 ? a.y+17 : a.y-6;
  }
  if (d.name && !mark){ g.textAlign = ['left','center','right'][col]; g.fillText(d.name, lx, ly); g.textAlign = 'left' }
  if (on) dots(d);
}
function dots(d){ for (const h of handles(d)){ g.beginPath(); g.arc(h.x,h.y,5.5,0,7); g.fillStyle = look.bg; g.fill(); g.lineWidth = 2; g.stroke() } }
function handles(d){
  if (isP(d)) return circles(d);
  if (ONE[d.type] || d.lock || d.fin) return [];
  if (d.type === 'trade'){ const a = px(d.a), b = px(d.b); return [{x:a.x,y:a.y,k:'e'},{x:a.x,y:series.priceToCoordinate(d.s),k:'s'},{x:a.x,y:b.y,k:'t'}, ...(d.ext ? [] : [{x:b.x,y:a.y,k:'w'}])] }
  const a = px(d.a), b = px(d.b), H = [{...a,tx:'a',py:'a'},...(isRay(d) ? [] : [{...b,tx:'b',py:'b'}])];
  if (d.type === 'zone' || d.type === 'circle') H.push({x:a.x,y:b.y,tx:'a',py:'b'},{x:b.x,y:a.y,tx:'b',py:'a'});
  return H;
}
function hit(x, y, touch){
  if (hidden || !bars.length) return null; const m = touch ? 16 : 7;
  const s = tk ? tkItem() : items.find(d => d.id === sel);
  if (s) for (const h of handles(s)) if (Math.hypot(h.x-x,h.y-y) < m+(isP(s) ? 12 : 4)) return {d:s, h};
  if (isP(s)) for (const h of circles(s)) if (Math.abs(h.y-y) < m) return {d:s, h};
  for (let i = items.length-1; i >= 0; i--){
    const d = items[i]; if (!shown_(d)) continue; if (isP(d)){ // de varias líneas juntas, la más cercana al dedo
      let best = null, far = m; for (const o of items) if (isP(o) && shown_(o)) for (const v of [o.a.p, o.s, o.g]) if (v){ const n = Math.abs(series.priceToCoordinate(v)-y)+(v === o.a.p ? 0 : 3); if (n < far){ far = n; best = o } } if (best) return {d:best}; continue } const a = px(d.a), b = d.b && px(d.b);
    if (d.type === 'hline'){ if (Math.abs(a.y-y) < m) return {d} }
    else if (d.type === 'text'){ const t = boxes.get(d.id); if (t && x > a.x-m/2 && x < a.x+t.w+m/2 && y > a.y-m/2 && y < a.y+t.h+m/2) return {d} }
    else if (d.type === 'line' || d.type === 'arrow'){
      const ray = isRay(d), dx = ray ? (d.ext === 1 ? -1e5 : 1e5) : b.x-a.x, dy = ray ? 0 : b.y-a.y, u = Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy || 1)));
      if (Math.hypot(a.x+u*dx-x, a.y+u*dy-y) < m) return {d};
    } else {
      const [l, r] = sides(d, a, b), ys = [a.y, b.y, ...(d.type === 'trade' ? [series.priceToCoordinate(d.s)] : [])], t = Math.min(...ys), e = Math.max(...ys);
      if (x > l-m && x < r+m && y > t-m && y < e+m){
        const edge = x < l+m || x > r-m || y < t+m || y > e-m;
        // dentro de una zona sin seleccionar se puede seguir moviendo el gráfico; un toque la selecciona
        return {d, soft:!edge && d.id !== sel};
      }
    }
  }
  return null;
}
function grab(x, y, touch){ const h = hit(x, y, touch); if (h?.d.lock || h?.d.fin || isP(h?.d) && !h.h) h.soft = true; return h } // lo bloqueado se selecciona, no se mueve
const freeze = f => chart.applyOptions({handleScroll:!f, handleScale:!f});
/* ---------- Avisos: el precio toca una zona o una línea horizontal ---------- */
let cloud = null; let alerts = store.get('avisos', false) && 'Notification' in self && Notification.permission === 'granted';
let lastP = null, lastAt = 0, filling = false; const armed = new Map(); // id -> {k: precios, on: listo para avisar}
const level = d => d.type === 'zone' ? [Math.min(d.a.p,d.b.p), Math.max(d.a.p,d.b.p)] : [d.a.p, d.a.p];
const worker = 'serviceWorker' in navigator && location.protocol !== 'file:' ? navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).catch(() => null) : Promise.resolve(null);
async function notify(title, body, tag){
  const o = {body, tag, renotify:true, icon:'btc-192.png', vibrate:[200,100,200]};
  try { const w = await worker; if (w) await w.showNotification(title, o); else new Notification(title, o) } catch {}
}
function touch(lo, hi, price, gap, told){ // lo..hi: recorrido del precio desde la última revisión
  const ids = new Set();
  for (const d of items){
    if (!RINGS[d.type] || d.mute) continue; ids.add(d.id);
    const [a, b] = level(d), k = a+'_'+b, s = armed.get(d.id);
    if (!s || s.k !== k){ armed.set(d.id, {k, on:price < a || price > b}); continue }
    if (s.on && hi >= a && lo <= b){
      s.on = false; if (told?.has(d.id)) continue; const n = d.name || KIND[d.type];
      notify('BTC tocó '+n, (gap ? 'Mientras la app estaba en pausa. Precio ahora ' : 'Precio ')+money(price)+(a === b ? ', línea en '+money(a) : ', zona de '+money(a)+' a '+money(b)), d.id); say('BTC tocó '+n+', precio '+money(price));
    } else if (!s.on && (price < a*.999 || price > b*1.001)) s.on = true; // vuelve a avisar cuando el precio se aleja 0.1 %
  }
  for (const id of armed.keys()) if (!ids.has(id)) armed.delete(id);
}
// Lo último revisado se guarda, así al abrir o volver a la app se revisa lo que pasó mientras tanto
let seenAt = 0; const seen = store.get('vigia', null);
if (alerts && seen && Number.isFinite(seen.p) && Number.isFinite(seen.at)){ lastP = seen.p; lastAt = seen.at; for (const [id, k, on] of seen.a || []) armed.set(id, {k, on}) }
function keepSeen(){ if (alerts && lastP !== null){ seenAt = Date.now(); store.set('vigia', {p:lastP, at:lastAt, a:[...armed].map(([id, s]) => [id, s.k, s.on])}) } }
addEventListener('visibilitychange', () => { if (document.hidden) keepSeen() }); addEventListener('pagehide', keepSeen);
async function watch(p){
  if (!alerts){ lastP = null; armed.clear(); return } if (filling) return;
  const now = Date.now(); let lo = p, hi = p, gap = false;
  if (lastP !== null){
    if (now-lastAt > 90000){
      // el revisor de GitHub cubre lo anterior a una hora; lo reciente se revisa aquí porque él llega tarde
      const from = cloud?.rev ? Math.max(lastAt, now-36e5) : lastAt; if (from === lastAt){ lo = Math.min(p, lastP); hi = Math.max(p, lastP) }
      filling = gap = true;
      try { for (const k of await api(`klines?symbol=BTCUSDT&interval=${now-from > 9e5*60 ? '1h' : '1m'}&startTime=${from}&limit=1000`)){ lo = Math.min(lo, +k[3]); hi = Math.max(hi, +k[2]) } } catch { return } finally { filling = false }
      if (!alerts) return;
    } else { lo = Math.min(p, lastP); hi = Math.max(p, lastP) }
  }
  const told = new Set(); // los que ya llegaron como notificación con la app cerrada
  if (gap) try { filling = true; const c = await caches.open('avisos'); for (const d of items){ const r = await c.match('./aviso/'+d.id); if (r && +(await r.text()) >= lastAt-60000) told.add(d.id) } } catch {} finally { filling = false }
  lastP = p; lastAt = now; touch(lo, hi, p, gap, told); if (gap || now-seenAt > 15000) keepSeen();
}
async function setAlerts(on){
  if (on){
    if (!('Notification' in self)) return say('Este navegador no permite notificaciones. Instala la app o usa Chrome');
    const q = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    if (q !== 'granted') return say('Las notificaciones están bloqueadas. Actívalas en los ajustes de la app o del sitio');
    notify('Avisos activados', 'Te avisaré cuando BTC toque tus zonas mientras la app esté abierta', 'inicio');
  }
  alerts = on; store.set('avisos', on); store.set('vigia', null); later(300); lastP = null; armed.clear(); ui(); pushUi(); say(on ? 'Avisos activados para tus zonas y líneas horizontales' : 'Avisos desactivados'); return true;
}

function setTool(t, tpl = null){ tplNow = tpl; snapped = null; if (t){ panel(false); lookPanel(false) } tool = t; draft = null; if (t){ sel = null; if (hidden) hidden = false } freeze(!!t); $('wrap').classList.toggle('draw', !!t); $('wrap').classList.remove('hit'); ui();
  if (t) say(t === 'trade' ? 'Toca el precio donde vas a entrar' : t === 'text' ? 'Toca dónde quieres el texto' : t === 'arrow' ? 'Arrastra de donde empieza a donde apunta' : t === 'circle' ? 'Arrastra para hacer el círculo del tamaño que quieras' : t === 'hline' ? 'Toca el precio donde quieres la línea' : t === 'zone' ? 'Arrastra de una esquina a la otra' : 'Toca un punto y elige hacia qué lado sigue. Si la quieres inclinada, arrastra') }
const pos = e => { const r = $('wrap').getBoundingClientRect(); return {x:e.clientX-r.left, y:e.clientY-r.top} };
const inPlot = q => { const P = plot(); return q.x >= 0 && q.y >= 0 && q.x < P.w && q.y < P.h };
function finish(){ const d = draft; if (d.type === 'text' && !d.name) d.name = 'Texto'; if (d.type === 'trade') newTrade(d); setTool(''); $('msg').hidden = true; commit(copy(items)); items.push(d); sel = d.id; save(); if (isRay(d)){ store.set('rayo', d.ext); if (sub !== 'x') setSub('x') }
  if (d.type === 'text' && d.name === 'Texto'){ if (sub !== 't') setSub('t'); setTimeout(() => { if (sel === d.id){ $('name').focus(); $('name').select() } }, 60) } }

let tap = null, active = null;
// un toque en el gráfico puede abrir un cuadro justo bajo el dedo: ese mismo toque no debe presionar sus botones
{ let onChart = false; addEventListener('pointerdown', e => onChart = !!e.target.closest?.('#wrap') && !e.target.closest('button,#edit,.pn,#hist,#capas'), true);
  for (const t of ['mousedown','click']) addEventListener(t, e => { if (onChart && e.detail && e.target.closest?.('#edit,#tk,#capas,#panel,#dock,#hist,#wrap button')){ e.preventDefault(); e.stopImmediatePropagation() } }, true) }
$('wrap').addEventListener('pointerdown', e => {
  if (e.button || !bars.length || e.target.closest('button,#edit,#tk,.pn,#hist,#capas') || active !== null && active !== e.pointerId) return;
  const q = pos(e); if (!inPlot(q)) return; if ($('edit').contains(document.activeElement) || $('tk').contains(document.activeElement)) document.activeElement.blur(); panel(false); lookPanel(false);
  if (tool){
    active = e.pointerId; const p = magnet(q, e.pointerType !== 'mouse', tool);
    if (draft){ draft.b = p; draft.second = true }
    else { draft = {id:Date.now().toString(36)+Math.random().toString(36).slice(2,6), type:tool, color:tplNow?.color || color, name:tplNow?.name || '', ...(tplNow?.pos ? {pos:tplNow.pos} : !tplNow && tool === 'circle' ? {pos:1} : {}), ...(tplNow?.size ? {size:tplNow.size} : {}), ...(tplNow?.ext ? {ext:tplNow.ext} : {}), ...(tplNow?.mid ? {mid:tplNow.mid} : {}), a:p}; if (!ONE[tool] && tool !== 'trade') draft.b = {...p} }
    tap = q; dirty = true; return;
  }
  const h = grab(q.x,q.y,e.pointerType !== 'mouse');
  tap = {...q, id:h ? h.d.id : null};
  if (h && !h.soft){ active = e.pointerId; freeze(true); sel = h.d.id === '_t' ? null : h.d.id; drag = {q, h:h.h, d0:copy(isP(h.d) ? eff(h.d) : h.d), before:copy(items), moved:false}; ui() }
}, true);
addEventListener('pointermove', e => {
  if (!bars.length) return; const q = pos(e);
  if (active === e.pointerId || draft && active === null){
    const touch = e.pointerType !== 'mouse';
    if (draft){ const p = magnet(q, touch, draft.type); if (draft.b) draft.b = p; else draft.a = p;
      if (draft.type === 'line' && tap){ const dx = q.x-tap.x, dy = Math.abs(q.y-tap.y); delete draft.ext; if (Math.hypot(dx, dy) > 6 && dy <= Math.max(10, Math.abs(dx)*.05)){ draft.ext = dx < 0 ? 1 : 2; aim(draft) } } // pareja hacia un lado; inclinada, es línea de dos puntos
      dirty = true; return }
    if (drag){
      if (!drag.moved && Math.hypot(q.x-drag.q.x,q.y-drag.q.y) < 4) return; drag.moved = true;
      if (isP(drag.d0)){ dragLevel(drag, pt(q.x, q.y).p); dirty = true; return }
      const d = items.find(i => i.id === drag.d0.id), o = drag.d0;
      if (drag.h?.k) moveTrade(d, o, drag.h.k, drag.h.k === 'w' ? pt(q.x, q.y) : magnet(q, touch, d.type));
      else if (drag.h){ const p = magnet(q, touch, d.type); d[drag.h.tx].t = p.t; d[drag.h.py].p = p.p; if (isRay(d)) aim(d) }
      else if (d.type === 'hline'){ const p = magnet(q, touch), c = px(o.a); d.a = snapped ? p : pt(c.x, c.y+q.y-drag.q.y) }
      else for (const k of ['a','b']) if (o[k]){ const c = px(o[k]); d[k] = pt(c.x+q.x-drag.q.x, c.y+q.y-drag.q.y); if (k === 'b' && isRay(d)) d.b.p = d.a.p; if (k === 'b' && o.s) d.s = series.coordinateToPrice(series.priceToCoordinate(o.s)+q.y-drag.q.y) }
      dirty = true; return;
    }
  }
  if (tool && e.pointerType === 'mouse' && inPlot(q)){ magnet(q, false, tool); dirty = true }
  if (!tool && e.pointerType === 'mouse' && !e.buttons){ const h = inPlot(q) && e.target.closest('#chart') && grab(q.x,q.y); $('wrap').classList.toggle('hit', !!h && !h.soft) }
});
function tapPill(q){ const id = pillAt(q), d = id && items.find(i => i.id === id); if (!d || isP(d) || d.fin || d.lock) return; if (sel !== id){ sel = id; ui() } if (sub !== 'p') setSub('p') } // tocar un letrero abre el tamaño
function up(e){
  const q = pos(e);
  if (active === e.pointerId){
    active = null; snapped = null; dirty = true;
    if (e.type === 'pointercancel'){ if (drag){ const m = drag; if (!isP(m.d0)) items = m.before; drag = null; if (isP(m.d0)) dropLevel(m, true); freeze(false) } draft = null; dirty = true; return }
    if (draft){
      const far = Math.hypot(q.x-tap.x,q.y-tap.y) > 6;
      if (draft.type === 'line'){ if (!far) draft.ext = tplNow?.ext || (store.get('rayo') === 1 ? 1 : 2); if (draft.ext) aim(draft) }
      if (ONE[draft.type] || draft.type === 'line' || draft.type === 'trade' || far || draft.second){ delete draft.second; finish() } else say('Ahora marca el segundo punto');
    } else if (drag){ freeze(false); const m = drag; drag = null; if (isP(m.d0)) dropLevel(m); else if (m.moved) commit(m.before); else { ui(); tapPill(q) } }
  } else if (tap && !tool && e.type === 'pointerup' && Math.hypot(q.x-tap.x,q.y-tap.y) < 6){ const w = pillAt(tap); sel = w && !(tap.id && isP(items.find(i => i.id === w))) ? w : tap.id; ui(); tapPill(q) }
  tap = null;
}
addEventListener('pointerup', up); addEventListener('pointercancel', up);

/* ---------- Controles ---------- */
function paintTfs(){ for (const b of $('tfs').children) b.setAttribute('aria-pressed', b.dataset.tf === tf[0]) }
$('tfs').innerHTML = TFS.map((t,i) => `<button data-tf="${t[0]}" aria-label="${t[1]}">${SHORT[i]}</button>`).join('');
$('tfs').onclick = e => { const b = e.target.closest('button'); if (b && b.dataset.tf !== tf[0]){ if (draft) setTool(''); open(TFS.find(t => t[0] === b.dataset.tf)) } };
/* Mover el cuadro de opciones: se arrastra de la barrita o de sus botones, y recuerda su lugar en vertical y en horizontal */
const boxAt = store.get('caja', {}) || {}, turn = () => $('wrap').clientWidth > $('wrap').clientHeight ? 'h' : 'v'; let boxMv = null, boxMoved = false;
function placeBox(){ // siempre completo dentro del gráfico, aunque crezca o gires el teléfono
  const e = $('edit'), W = $('wrap'), p = boxAt[turn()]; if (e.hidden) return; const x = Number.isFinite(p?.x) ? p.x : turn() === 'h' ? 56 : 10, y = Number.isFinite(p?.y) ? p.y : turn() === 'h' ? 10 : 54; // deja libre la cámara
  e.style.left = Math.max(4, Math.min(x, W.clientWidth-e.offsetWidth-4))+'px'; e.style.top = Math.max(4, Math.min(y, W.clientHeight-e.offsetHeight-4))+'px';
}
{ const seen = new ResizeObserver(placeBox); seen.observe($('edit')); seen.observe($('wrap')) }
$('edit').addEventListener('pointerdown', e => { boxMoved = false; if (e.button || boxMv || !e.target.closest('#mv,#eb')) return; const b = $('edit'); boxMv = {id:e.pointerId, x:e.clientX, y:e.clientY, l:b.offsetLeft, t:b.offsetTop} });
addEventListener('pointermove', e => {
  const m = boxMv; if (m?.id !== e.pointerId) return; const dx = e.clientX-m.x, dy = e.clientY-m.y;
  if (!boxMoved){ if (Math.hypot(dx,dy) < 7) return; boxMoved = true; $('edit').classList.add('mov') }
  boxAt[turn()] = {x:m.l+dx, y:m.t+dy}; placeBox();
});
for (const k of ['pointerup','pointercancel']) addEventListener(k, e => { if (boxMv?.id !== e.pointerId) return; boxMv = null; $('edit').classList.remove('mov'); if (boxMoved){ boxAt[turn()] = {x:$('edit').offsetLeft, y:$('edit').offsetTop}; store.set('caja', boxAt) } });
$('edit').addEventListener('click', e => { if (boxMoved && e.detail){ boxMoved = false; e.stopPropagation(); e.preventDefault() } }, true); // al soltar no se oprime el botón
$('edit').addEventListener('touchmove', e => { if (boxMv && e.cancelable) e.preventDefault() }, {passive:false}); // sin esto Chrome lo toma como desplazamiento y se come el siguiente toque
$('mv').onkeydown = e => { const d = {ArrowLeft:[-20,0], ArrowRight:[20,0], ArrowUp:[0,-20], ArrowDown:[0,20]}[e.key]; if (!d) return; e.preventDefault(); boxAt[turn()] = {x:$('edit').offsetLeft+d[0], y:$('edit').offsetTop+d[1]}; placeBox(); boxAt[turn()] = {x:$('edit').offsetLeft, y:$('edit').offsetTop}; store.set('caja', boxAt) };
let sub = '';
function setSub(v){ sub = sub === v ? '' : v; for (const [k, e, b] of [['c','e1','ec'],['t','e2','et'],['x','e3','ex'],['r','e4','er'],['p','e5','ep'],['m','e6','em']]){ $(e).hidden = sub !== k; $(b).setAttribute('aria-expanded', sub === k) } }
$('pos').innerHTML = Array.from({length:9}, (_, i) => `<button data-p="${i}" aria-label="${['Arriba','En medio','Abajo'][Math.floor(i/3)]} ${['izquierda','centro','derecha'][i%3]}"><i></i></button>`).join('');
$('mzc').insertAdjacentHTML('afterbegin', COLORS.map((c,i) => `<button class="sw" data-c="${c}" aria-label="Color ${i+1} de la mitad" style="--c:${c}"><i></i></button>`).join(''));
$('sws').innerHTML = COLORS.map((c,i) => `<button class="sw" data-c="${c}" aria-label="Color ${i+1}" style="--c:${c}"><i></i></button>`).join('');
const tools = [...document.querySelectorAll('[data-tool]')];
tools.forEach(b => b.onclick = () => setTool(b.dataset.tool));
function ui(){
  dirty = true; const d = items.find(i => i.id === sel); if (!d) sel = null; else if (off_.delete(groupOf(d))) saveOff(); // lo que se dibuja o se elige siempre se ve
  layersUi();
  tools.forEach(b => b.dataset.tool ? b.setAttribute('aria-pressed', b.dataset.tool === tool) : b.hidden = !tool);
  $('edit').inert = !$('panel').hidden; list();
  $('edit').hidden = !d || hidden || isP(d); if (d && tk) tk = null; placeBox(); posUi();
  if (d){ if (document.activeElement !== $('name') || $('name').dataset.id !== d.id) $('name').value = d.name; $('name').dataset.id = d.id;
    for (const s of $('sws').children) s.setAttribute('aria-pressed', s.dataset.c === d.color);
    $('ec').style.setProperty('--c', d.color); $('cx').value = d.color; $('del').disabled = !!d.lock;
    $('ex').hidden = d.type !== 'zone' && d.type !== 'line'; if ($('ex').hidden && sub === 'x') setSub('x');
    $('em').hidden = d.type !== 'zone'; if ($('em').hidden && sub === 'm') setSub('m'); $('edit').classList.toggle('wide', d.type === 'zone');
    const mc = d.mid === true ? d.color : d.mid || ''; $('mz').setAttribute('aria-pressed', !!d.mid); $('mzx').value = mc || d.color; for (const b of $('mzc').querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset.c === mc);
    for (const b of $('e3').children) b.setAttribute('aria-pressed', !!(d.ext & +b.dataset.x));
    const bell = alerts && !d.mute; $('eb2').hidden = !RINGS[d.type]; $('ebp').style.display = bell ? 'none' : ''; $('eb2').title = bell ? 'Quitar aviso' : 'Avisar cuando el precio llegue'; $('eb2').setAttribute('aria-label', $('eb2').title);
    $('ekp').setAttribute('d', d.lock ? 'M8 11V8a4 4 0 0 1 8 0v3' : 'M8 11V8a4 4 0 0 1 7.5-2'); $('ek').setAttribute('aria-pressed', !!d.lock); $('ek').title = d.lock ? 'Desbloquear' : 'Bloquear'; $('ek').setAttribute('aria-label', $('ek').title);
    for (const b of $('pos').children){ b.hidden = d.type === 'line' && Math.floor(b.dataset.p/3) === 1 || d.type === 'hline' && Math.floor(b.dataset.p/3) === 1; b.setAttribute('aria-pressed', +b.dataset.p === (d.pos || 0)) } }
  else if (sub) setSub(sub);
  if (d) tradeUi(d);
  if (d){ const t = d.type === 'text'; $('e2').classList.toggle('txt', t); $('name').maxLength = t ? 300 : 40; $('size').hidden = !t; $('pos').hidden = t || d.type === 'arrow'; for (const b of $('size').children) b.setAttribute('aria-pressed', +b.dataset.s === (d.size || 0)) }
  $('mag').setAttribute('aria-pressed', mag);
  $('alb').setAttribute('aria-pressed', alerts);
  $('undo2').disabled = !past.length; $('redo2').disabled = !future.length; $('clear').disabled = items.every(isP);
  $('hide').textContent = hidden ? 'Mostrar' : 'Ocultar'; $('hide').setAttribute('aria-pressed', hidden);
}
/* ---------- Apartado de dibujos ---------- */

/* Ojito de los dibujos: los junta por tipo, nombre y color, y cada grupo se apaga o se prende */
const off_ = new Set([].concat(store.get('ocultos', [])).filter(k => typeof k === 'string').slice(0, 500)), saveOff = () => { for (const k of off_) if (k.startsWith('op|') && !items.some(d => 'op|'+d.id === k)) off_.delete(k); store.set('ocultos', [...off_]) };
if (off_.delete('trade')){ for (const d of items) if (d.type === 'trade') off_.add('trade|'+d.id); saveOff() } // antes todas las operaciones iban juntas
const groupOf = d => isP(d) ? 'op|'+d.id : d.type === 'trade' ? 'trade|'+d.id : d.type === 'text' ? 'text' : d.type+'|'+d.color+'|'+(d.name || '').trim().toLowerCase(), shown_ = d => (!isP(d) || isD()) && !off_.has(groupOf(d)); // ocultar una orden solo quita su línea: sigue funcionando
function tint(c){ // cómo se llama el color y, si es verde o rojo, hacia dónde apunta la zona
  const [r, g, b] = [1,3,5].map(i => parseInt(c.slice(i, i+2), 16)), M = Math.max(r,g,b), m = M-Math.min(r,g,b); if (m < 28) return M > 128 ? 'Blanco' : 'Negro';
  const h = ((M === r ? (g-b)/m : M === g ? 2+(b-r)/m : 4+(r-g)/m)*60+360)%360;
  return h < 20 || h >= 335 ? 'Rojo' : h < 42 ? 'Naranja' : h < 72 ? 'Amarillo' : h < 178 ? 'Verde' : h < 258 ? 'Azul' : h < 300 ? 'Morado' : 'Rosa';
}
function groups(){
  const G = new Map(); for (const d of items){ if (isP(d) && !isD()) continue; const k = groupOf(d), q = G.get(k); if (q) q.n++; else G.set(k, {k, d, n:1}) }
  for (const q of G.values()){ const t = q.d.type, c = tint(q.d.color); if (isP(q.d)){ q.t = (t === 'ord' ? KO[q.d.k] : q.d.d > 0 ? 'Buy' : 'Sell')+' en '+money(q.d.a.p); q.c = (t === 'ord' ? 'Orden, ' : 'Abierta, ')+nl(q.d)+' lotes'; continue } const up = q.d.type === 'trade' && q.d.b.p > q.d.a.p; q.up = up; q.t = t === 'trade' ? (up ? 'Compra' : 'Venta')+' en '+money(q.d.a.p) : t === 'text' ? 'Textos' : (q.d.name || '').trim() || KIND[t]; q.c = t === 'trade' ? (up ? 'Alcista, ' : 'Bajista, ')+(q.d.fin ? q.d.fin.r === 'g' ? 'ganada' : 'perdida' : 'abierta') : t === 'text' ? '' : t === 'zone' && c === 'Verde' ? 'Verde, alcista' : t === 'zone' && c === 'Rojo' ? 'Rojo, bajista' : c }
  const last = q => isP(q.d) ? -1 : q.d.type === 'trade' ? 2 : q.d.type === 'text' ? 1 : 0; return [...G.values()].sort((a,b) => last(a)-last(b) || (last(a) === 2 ? b.d.a.t-a.d.a.t : 0) || a.t.localeCompare(b.t, 'es', {numeric:true, sensitivity:'base'}) || b.c.localeCompare(a.c) || b.d.a.t-a.d.a.t);
}
function layers(on){ if (on === !$('capas').hidden) return; $('capas').hidden = !on; if (on){ panel(false); lookPanel(false); sel = null; ui() } $('ojd').setAttribute('aria-expanded', on) }
function layersUi(){
  const G = groups(), some = hidden || G.some(q => off_.has(q.k)); $('ojd').hidden = !!tool || !G.length; if ($('ojd').hidden) $('capas').hidden = true;
  $('ojdp').style.display = some ? '' : 'none'; $('ojd').classList.toggle('some', some); $('ojd').title = 'Ver u ocultar dibujos y órdenes'; $('ojd').setAttribute('aria-label', some ? 'Ver u ocultar dibujos y órdenes. Hay ocultos' : 'Ver u ocultar dibujos y órdenes');
  if ($('capas').hidden) return; $('cap-t').textContent = some ? 'Mostrar todos' : 'Ocultar todos'; $('cap-t').dataset.on = some ? 1 : '';
  const y = $('cap-l').scrollTop; $('cap-l').replaceChildren(...G.map(q => { const b = document.createElement('button'), i = document.createElement('i'), t = document.createElement('div'), n = document.createElement('b'), s = document.createElement('span');
    b.className = 'sx'; b.dataset.k = q.k; b.setAttribute('aria-pressed', !hidden && !off_.has(q.k)); if (q.d.type === 'trade') i.className = 'trade '+(q.up ? 'up' : 'dn'); else if (q.c) i.style.setProperty('--c', isP(q.d) ? q.d.d > 0 ? BUY : SELL : q.d.color); else i.className = 'text'; n.textContent = q.t; s.textContent = [q.c, q.n > 1 && q.n+' dibujos'].filter(Boolean).join(', ') || '1 dibujo'; t.append(n, s); b.append(i, t); return b })); $('cap-l').scrollTop = y;
}
$('ojd').onclick = () => layers($('capas').hidden); $('cap-x').onclick = () => layers(false);
$('cap-l').onclick = e => { const k = e.target.closest('button')?.dataset.k; if (!k) return;
  if (hidden){ hidden = false; for (const q of groups()) if (q.k !== k) off_.add(q.k); off_.delete(k) } else if (!off_.delete(k)) off_.add(k); saveOff(); ui(); [...$('cap-l').children].find(b => b.dataset.k === k)?.focus({preventScroll:true}) };
$('cap-t').onclick = () => { hidden = false; if ($('cap-t').dataset.on) off_.clear(); else for (const q of groups()) off_.add(q.k); saveOff(); ui() };
addEventListener('pointerdown', e => { if (!$('capas').hidden && !e.target.closest('#capas,#ojd')) layers(false) }, true);
function panel(on){ if ($('panel').hidden === !on) return; $('panel').hidden = !on; $('open').setAttribute('aria-expanded', on); $('open').setAttribute('aria-pressed', on); ui() }
function list(){
  if ($('panel').hidden) return; $('tw').hidden = !tpls.length;
  $('tpl').replaceChildren(...tpls.map(t => {
    const li = document.createElement('li'), b = document.createElement('button'), x = document.createElement('button'), n = document.createElement('b'), v = document.createElement('span');
    b.className = 'pick'; b.style.setProperty('--c', t.color); n.textContent = t.name || KIND[t.type]; v.textContent = KIND[t.type]; b.append(document.createElement('i'), n, v); b.onclick = () => setTool(t.type, t);
    x.textContent = 'Quitar'; x.style.alignSelf = 'center'; x.onclick = () => { if (x.textContent === 'Quitar'){ x.textContent = '¿Seguro?'; return } tpls = tpls.filter(i => i !== t); saveTpls() };
    li.append(b, x); return li }));
  $('none').hidden = !items.every(isP);
  $('list').replaceChildren(...items.filter(d => !isP(d)).reverse().map(d => {
    const li = document.createElement('li'), b = document.createElement('button'), x = document.createElement('button'), n = document.createElement('b'), v = document.createElement('span'), t = d.name || KIND[d.type];
    b.className = 'pick'; b.dataset.id = d.id; b.style.setProperty('--c', d.color); b.setAttribute('aria-current', d.id === sel);
    n.textContent = t; v.textContent = (shown_(d) ? '' : 'Oculto, ')+(d.lock ? 'Bloqueado, ' : '')+(d.name ? KIND[d.type]+', ' : '')+(d.type === 'trade' ? (d.fin ? (d.fin.r === 'g' ? 'Ganada' : 'Perdida') : d.b.p > d.a.p ? 'Compra' : 'Venta')+' en '+money(d.a.p) : d.b ? money(Math.min(d.a.p,d.b.p))+' a '+money(Math.max(d.a.p,d.b.p)) : money(d.a.p));
    b.append(document.createElement('i'), n, v); b.onclick = () => goTo(d.id);
    x.textContent = 'Borrar'; x.setAttribute('aria-label', 'Borrar '+t); x.style.alignSelf = 'center'; x.onclick = () => { sel = d.id; del() };
    li.append(b, x); return li }));
}
function goTo(id){
  const d = items.find(i => i.id === id); setTool(''); hidden = false; sel = id; panel(false); ui(); if (!d || !bars.length) return;
  focus = d.b ? [d.a.p,d.b.p,...(d.s ? [d.s] : [])] : [d.a.p]; series.priceScale().applyOptions({autoScale:true});
  const v = ts.getVisibleLogicalRange();
  if (d.type !== 'hline' && v){
    const e = d.b || d.a, a = timeToIdx(Math.min(d.a.t,e.t)), b = timeToIdx(Math.max(d.a.t,e.t)), w = v.to-v.from;
    if (b < 0) say('Este dibujo es anterior a las velas cargadas. Prueba una temporalidad mayor');
    else if (a < v.from || b > v.to){ const h = Math.min(Math.max(w, (b-a)*1.3), 1500)/2, m = (a+b)/2; ts.setVisibleLogicalRange({from:m-h, to:m+h}) }
  }
  series.applyOptions({}); dirty = true;
}
$('pc').onclick = () => panel(false);
$('open').onclick = async () => { if (!$('diary').hidden) await tab(false); if (tool) setTool(''); lookPanel(false); panel($('panel').hidden) };

/* ---------- Ampliar ---------- */
let big = false;
function setBig(on){ big = on; document.body.classList.toggle('big', on); $('bigp').setAttribute('d', on ? 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5' : 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5');
  const t = on ? 'Salir de pantalla ampliada' : 'Ampliar gráfico'; $('big').title = t; $('big').setAttribute('aria-label', t); dirty = true }
$('big').onclick = async () => {
  const on = !big; setBig(on);
  if (!on){ try { screen.orientation.unlock() } catch {} if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); return }
  // Android gira solo; el iPhone no permite que una página gire la pantalla.
  try { await document.documentElement.requestFullscreen({navigationUI:'hide'}) } catch {}
  try { await screen.orientation.lock('landscape') } catch {}
  setTimeout(() => { if (big && innerHeight > innerWidth && matchMedia('(pointer:coarse)').matches) say('Gira el teléfono para verlo en horizontal') }, 500);
};
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && big) setBig(false) });
setBig(false);
function change(f){ const d = items.find(i => i.id === sel); if (!d) return; commit(copy(items)); f(d); save() }
const paintIt = c => { change(d => d.color = c); color = c; store.set('color', c) };
$('sws').onclick = e => { const b = e.target.closest('button'); if (b) paintIt(b.dataset.c) };
$('cx').onchange = e => paintIt(e.target.value);
$('ec').onclick = () => setSub('c'); $('et').onclick = () => setSub('t'); $('ex').onclick = () => setSub('x'); $('em').onclick = () => setSub('m');
$('mz').onclick = () => change(d => { if (d.mid) delete d.mid; else d.mid = true }); $('mzc').onclick = e => { const b = e.target.closest('button'); if (b) change(d => d.mid = b.dataset.c) }; $('mzx').onchange = e => { const v = e.target.value; change(d => d.mid = v) };
$('e3').onclick = e => { const b = e.target.closest('button'); if (b) change(d => { if (d.type === 'line'){ const x = +b.dataset.x; if (d.ext === x) delete d.ext; else { d.ext = x; store.set('rayo', x); aim(d) } return } const v = (d.ext || 0)^+b.dataset.x; if (v) d.ext = v; else delete d.ext }) };
$('pos').onclick = e => { const b = e.target.closest('button'); if (b) change(d => { if (+b.dataset.p) d.pos = +b.dataset.p; else delete d.pos }) };
$('size').onclick = e => { const b = e.target.closest('button'); if (b) change(d => { if (+b.dataset.s) d.size = +b.dataset.s; else delete d.size }) };
$('ek').onclick = () => { change(d => { if (d.lock) delete d.lock; else d.lock = true }); say(items.find(i => i.id === sel)?.lock ? 'Bloqueado: no se mueve ni se borra' : 'Desbloqueado') };
$('alb').onclick = () => setAlerts(!alerts);
$('eb2').onclick = async () => {
  if (!alerts){ const id = sel; if (await setAlerts(true)){ sel = id; if (items.find(i => i.id === id)?.mute) change(d => delete d.mute) } return }
  change(d => { if (d.mute) delete d.mute; else d.mute = true }); say(items.find(i => i.id === sel)?.mute ? 'Este dibujo ya no avisa' : 'Este dibujo avisará cuando el precio lo toque');
};
$('es').onclick = () => {
  const d = items.find(i => i.id === sel); if (!d) return; const name = d.name || '', old = tpls.find(t => t.type === d.type && t.name === name);
  const t = {id:old?.id || 't_'+Date.now().toString(36)+Math.random().toString(36).slice(2,6), type:d.type, color:d.color, name, ...(d.pos ? {pos:d.pos} : {}), ...(d.size ? {size:d.size} : {}), ...(d.ext ? {ext:d.ext} : {}), ...(d.mid ? {mid:d.mid} : {})};
  if (old) tpls[tpls.indexOf(old)] = t; else tpls.push(t); saveTpls(); say('Plantilla '+(old ? 'actualizada' : 'guardada')+'. Está en Dibujos, Mis plantillas');
};
function saveTpls(){ store.set('tpls', tpls); if (track()) later(); ui() }
// Ojito: esconde deshacer, rehacer e imán; queda en el mismo lugar, casi transparente
let bar = store.get('barra', true) !== false;
function barUi(){ const t = bar ? 'Ocultar estos botones' : 'Mostrar deshacer, rehacer e imán'; $('hist').classList.toggle('off', !bar); $('ojop').style.display = bar ? '' : 'none'; $('ojo').title = t; $('ojo').setAttribute('aria-label', t); $('ojo').setAttribute('aria-expanded', bar) }
$('ojo').onclick = () => { bar = !bar; store.set('barra', bar); barUi() }; barUi();
$('mag').onclick = () => { mag = !mag; store.set('iman', mag); snapped = null; ui(); say(mag ? 'Imán activado: se ajusta a mechas y cuerpos' : 'Imán desactivado') };
// el texto se ve en el gráfico mientras se escribe; al terminar cuenta como un solo cambio
let wasName = '';
$('name').onfocus = e => { wasName = items.find(i => i.id === e.target.dataset.id)?.name || '' };
$('name').oninput = e => { const d = items.find(i => i.id === e.target.dataset.id); if (d){ d.name = e.target.value; dirty = true } };
$('name').onblur = e => { const d = items.find(i => i.id === e.target.dataset.id); if (!d) return;
  const v = e.target.value.trim(), next = v || (d.type === 'text' ? wasName || 'Texto' : ''); d.name = wasName; e.target.value = next; if (next === wasName) return void (dirty = true); commit(copy(items)); d.name = wasName = next; save() };
$('name').onkeydown = e => { if (e.key === 'Escape' || e.key === 'Enter' && !$('e2').classList.contains('txt')){ e.preventDefault(); e.target.blur() } };
function del(){ if (!sel) return; if (items.find(i => i.id === sel) && isP(items.find(i => i.id === sel))) return say('Para quitarla, usa el botón de abajo'); if (items.find(i => i.id === sel)?.lock) return say('Está bloqueado. Desbloquéalo para borrarlo'); commit(copy(items)); items = items.filter(i => i.id !== sel); sel = null; save() }
$('del').onclick = del;
$('undo2').onclick = () => step(past, future); $('redo2').onclick = () => step(future, past);
$('hide').onclick = () => { hidden = !hidden; if (hidden) setTool(''); sel = null; ui() };
$('clear').onclick = () => { if (items.every(d => d.lock || isP(d))) return say('Todos los dibujos están bloqueados'); commit(copy(items)); items = items.filter(d => d.lock || isP(d)); sel = null; save(); say(items.some(d => d.lock) ? 'Dibujos borrados. Los bloqueados siguen ahí' : 'Dibujos borrados. Puedes recuperarlos con Deshacer'); focus = [] };
$('now').onclick = () => { focus = []; ts.scrollToRealTime(); series.priceScale().applyOptions({autoScale:true}) };
addEventListener('keydown', e => {
  if (e.target.matches('input,textarea') || document.querySelector('dialog[open]') || !$('diary').hidden) return; const k = e.key.toLowerCase();
  if (e.ctrlKey || e.metaKey){ if (k === 'z'){ e.preventDefault(); e.shiftKey ? step(future,past) : step(past,future) } else if (k === 'y'){ e.preventDefault(); step(future,past) } return }
  if (k === 'escape'){ tk = null; accs(false); layers(false); panel(false); lookPanel(false); sel = null; setTool('') } else if (k === 'delete' || k === 'backspace') del();
  else if (k === 'z') setTool('zone'); else if (k === 'l') setTool('line'); else if (k === 'h') setTool('hline'); else if (k === 'a') setTool('arrow'); else if (k === 'o') setTool('trade'); else if (k === 'c') setTool('circle'); else if (k === 't'){ e.preventDefault(); setTool('text') } else if (k === 'm') $('mag').click();
});
/* ---------- Pasar dibujos entre dispositivos ---------- */
$('pass').onclick = () => { setTool(''); panel(false); $('code').value = JSON.stringify(items); $('dm').textContent = items.length+' dibujos en este dispositivo'; $('dlg').showModal() };
$('cl').onclick = () => $('dlg').close();
$('empty').onclick = () => { $('code').value = ''; $('code').focus() };
$('cp').onclick = async () => { try { await navigator.clipboard.writeText($('code').value); $('dm').textContent = 'Copiado' } catch { $('code').focus(); $('code').select(); $('dm').textContent = 'Texto seleccionado: cópialo desde el menú' } };
const okPt = q => q && Number.isFinite(q.t) && Number.isFinite(q.p);
// tamaño puesto a mano: m dólares a perder, o l lotes fijos; c es la cuenta donde vale
const cleanMan = o => { const k = o && ['m','l'].find(k => +o[k] > 0 && +o[k] <= 1e9); return k && typeof o.c === 'string' && /^[a-z0-9]{1,16}$/.test(o.c) ? {man:{c:o.c, [k]:+o[k]}} : {} };
function cleanItem(d){
  if (!d || typeof d.id !== 'string' || !KIND[d.type] || !hex.test(d.color)) return null;
  if (isP(d)){ const n = v => Number.isFinite(+v) && +v > 0 ? +v : 0; if (!/^[a-z0-9]{1,30}$/.test(d.id) || !okPt(d.a) || !n(d.a.p) || !n(d.q) || !n(d.l) || !n(d.t)) return null;
    const o = d.type === 'ord'; if (o && !['bl','sl','bs','ss'].includes(d.k)) return null;
    return {id:d.id, type:d.type, ...(o ? {k:d.k, ...(n(d.exp) ? {exp:n(d.exp)} : {})} : {}), ...(typeof d.cm === 'string' && d.cm ? {cm:d.cm.slice(0,31)} : {}), color:d.color, name:'', a:{t:d.a.t,p:d.a.p}, d:d.d === -1 ? -1 : 1, q:n(d.q), l:n(d.l), t:n(d.t), v:n(d.v) || n(d.t), ...(n(d.s) ? {s:n(d.s)} : {}), ...(n(d.g) ? {g:n(d.g)} : {})} }
  const base = {id:d.id, type:d.type, color:d.color, name:String(d.name || '').slice(0, d.type === 'text' ? 300 : 40), ...(Number.isInteger(d.pos) && d.pos > 0 && d.pos < 9 ? {pos:d.pos} : {}), ...(d.type === 'text' && [1,2].includes(d.size) ? {size:d.size} : {}), ...(d.type === 'zone' && [1,2,3].includes(d.ext) || d.type === 'line' && [1,2].includes(d.ext) || d.type === 'trade' && d.ext === 2 ? {ext:d.ext} : {}), ...(d.type === 'zone' && (d.mid === true || hex.test(d.mid)) ? {mid:d.mid} : {})};
  if (d.id.startsWith('t_')) return base; // plantilla: solo estilo
  if (!okPt(d.a) || !ONE[d.type] && !okPt(d.b)) return null;
  if (d.type === 'trade' && !((d.s-d.a.p)*(d.b.p-d.a.p) < 0)) return null;
  const f = d.type === 'trade' && d.fin && cleanRes(d.fin.r) && {r:d.fin.r, g:cleanUsd(d.fin.g), k:cleanUsd(d.fin.k), q:+d.fin.q || 0, n:[0,1,2,3,4].includes(d.fin.n) ? d.fin.n : 0, l:+d.fin.l > 0 ? +d.fin.l : 1, c:cleanKind(d.fin.c), ...(d.fin.x === 1 ? {x:1} : {})};
  return {...base, ...(d.lock === true ? {lock:true} : {}), ...(d.mute === true ? {mute:true} : {}), a:{t:d.a.t,p:d.a.p}, ...(ONE[d.type] ? {} : {b:{t:d.b.t,p:d.b.p}}), ...(d.type === 'trade' ? {s:d.s, ...(d.lim === true ? {lim:true} : {}), ...cleanMan(d.man), ...(f ? {fin:f} : {})} : {})};
}
$('ld').onclick = () => {
  let a; try { a = JSON.parse($('code').value).map(cleanItem) } catch {}
  if (!a?.length || a.some(d => !d?.a)) return void ($('dm').textContent = 'Ese código no es válido o está incompleto. No se cambió nada.');
  const got = new Map(a.map(d => [d.id, d]));
  commit(copy(items)); items = [...items.filter(d => !got.has(d.id)), ...got.values()]; sel = null; hidden = false; save();
  $('dlg').close(); say(got.size+' dibujos cargados');
};
/* ---------- Cuenta, niveles de riesgo y operaciones ---------- */
const LEVELS = ['Conservador','Mediano','Extremo','All in','Moderado']; // Moderado solo existe en fondeo: es el plan de 3 semanas
const rank = n => [0,4,1,2,3].indexOf(n);
// ajuste automático: hasta qué banco, porcentajes de cada nivel, pérdida máxima por día y total
const TIERS = [[100,[5,10,20],20,40],[500,[2,5,10],10,20],[5000,[1,2,5],5,10],[Infinity,[.5,1,2],5,10]];
// Estadísticas en dólares o pesos. Todo se guarda en dólares; aquí solo cambia cómo se ve, con el tipo de cambio actual
let coin = store.get('moneda', 'd') === 'm' ? 'm' : 'd', fx = store.get('fx', null), fxTry = 0; if (!(fx?.v > 5 && fx.v < 100)) fx = null;
const cash = () => { const m = coin === 'm' && fx && part === 'e' ? fx.v : 1; return {usd:v => usd(v*m), signed:v => signed(v*m), short:v => short(v*m), mx:m !== 1} };
async function rate(){
  if (Date.now()-Math.max(fx?.t || 0, fxTry) < 6e5) return; fxTry = Date.now();
  for (const h of ['https://data-api.binance.vision','https://api.binance.com']){
    try { const v = +(await (await fetch(h+'/api/v3/ticker/price?symbol=USDTMXN', {signal:AbortSignal.timeout(8000)})).json()).price;
      if (v > 5 && v < 100){ fx = {v, t:Date.now()}; store.set('fx', fx); if (part === 'e' && !$('diary').hidden && !setup) draw(); return } } catch {}
  }
}
const usd = v => '$'+money(Math.abs(v)), signed = v => (v < 0 ? '−' : '+')+usd(v), cls = v => v > 0 ? 'pos' : v < 0 ? 'neg' : '';
function num(t){ // acepta 49,500.25 y también 49500,25
  t = String(t).replace(/[^\d.,]/g,''); if (!t.includes('.') && /,\d{1,2}$/.test(t) && t.split(',').length === 2) t = t.replace(',', '.'); return +t.replace(/,/g,'') || 0 }
function cleanAcc(o){
  const n = (v, d, a, b) => Number.isFinite(+v) && +v >= a && +v <= b ? +v : d, L = Array.isArray(o?.niveles) ? o.niveles : [];
  return {v:1, banco:n(o?.banco,1000,1,1e9), lote:n(o?.lote,1,1e-6,1e6), paso:n(o?.paso,.01,1e-6,1e3), nivel:[0,1,2,3].includes(o?.nivel) ? o.nivel : 0, auto:typeof o?.auto === 'boolean' ? o.auto : L.join() === '1,2,5' || !L.length, niveles:[1,2,5].map((d,i) => n(L[i],d,.01,100)), meta:n(o?.meta,10,.1,1e4), dia:n(o?.dia,5,.1,100), total:n(o?.total,10,.1,100), mod:n(o?.mod,0,0,1e15)};
}
// La cuenta de fondeo usa dólares en sus reglas, como las empresas. Los niveles son % del margen que queda antes de perderla.
const PCT = [5,10,20,100,7.5];
function cleanProp(o){
  if (!o || typeof o !== 'object') return null; const n = (v, d, a, b) => Number.isFinite(+v) && v !== null && +v >= a && +v <= b ? +v : d, L = Array.isArray(o.niveles) ? o.niveles : [], tx = (v, m) => String(v || '').slice(0, m), nombre = tx(o.nombre, 40) || 'Fondeo';
  return {f:true, id:/^[a-z0-9]{1,16}$/.test(o.id) && !['p','d','n'].includes(o.id) ? o.id : 'f', nombre, tipo:tx(o.tipo, 60), maxt:tx(o.maxt, 60), btc:typeof o.btc === 'boolean' ? o.btc : !/^Lucid/.test(nombre), banco:n(o.banco,50000,0,1e9), lote:n(o.lote,.1,1e-6,1e6), paso:n(o.paso,1,1e-6,1e3), tope:n(o.tope,0,0,1e6), nivel:[0,1,2,3,4].includes(o.nivel) ? o.nivel : 0, auto:o.auto !== false, niveles:PCT.map((d,i) => n(L[i],d,.01,100)),
    meta:n(o.meta,0,0,1e9), dia:n(o.dia,0,0,1e9), esc:n(o.esc,0,0,100), total:n(o.total,2000,.01,1e9), sigue:o.sigue !== false, intra:o.intra === true, lock:n(o.lock,0,0,1e6), cons:n(o.cons,0,0,100), fond:o.fond === true, retiros:n(o.retiros,0,0,1e9), ini:n(o.ini,0,0,1e15), desde:n(o.desde,0,0,1e15)};
}
const cleanKind = c => ['f','d','n'].includes(c) ? c : 'p', cleanDemo = o => o && typeof o === 'object' ? {...cleanAcc(o), d:true, desde:Number.isFinite(+o.desde) ? Math.max(0, +o.desde) : 0, spread:o.spread !== undefined && +o.spread >= 0 && +o.spread <= 1e4 ? +o.spread : 6.4, apal:+o.apal >= 1 && +o.apal <= 1e5 ? +o.apal : 2000, ords:(Array.isArray(o.ords) ? o.ords : []).filter(x => x && ['bl','sl','bs','ss'].includes(x.k) && +x.q > 0 && +x.l > 0 && +x.p > 0 && +x.at > 0).slice(-60).map(x => ({id:String(x.id).slice(0,30), k:x.k, d:x.k[0] === 'b' ? 1 : -1, q:+x.q, l:+x.l, p:+x.p, s:+x.s || 0, g:+x.g || 0, t:+x.t || +x.at, at:+x.at, st:['Ejecutada','Cancelada','Expirada'].includes(x.st) ? x.st : 'Cancelada'}))} : null, cleanCta = c => /^[a-z0-9]{1,16}$/.test(c || '') ? c : 'p'; // en las notas: 'p' es mi dinero, 'd' la demo, 'n' sin cuenta; lo demás es el id de una cuenta de fondeo
function cleanBook(o){
  const seen = new Set(), cuentas = (Array.isArray(o?.cuentas) ? o.cuentas : o?.fondeo ? [{...o.fondeo, id:'f'}] : []).slice(0, 20).map(cleanProp).filter(c => c && !seen.has(c.id) && seen.add(c.id));
  const demo = cleanDemo(o?.demo), usa = cleanKind(o?.usa); return {...cleanAcc(o), usa:usa === 'd' && !demo ? 'p' : usa, demo, cuentas, cual:cuentas.some(c => c.id === o?.cual) ? o.cual : cuentas[0]?.id || ''};
}
let book = cleanBook(store.get('cuenta', null)), acc;
const isF = () => book.usa === 'f' && book.cuentas.length > 0, isD = () => book.usa === 'd', isN = () => book.usa === 'n', accId = () => isF() ? acc.id : isD() ? 'd' : 'p', myId = () => isN() ? 'n' : accId(); // sin cuenta elegida, el tamaño sale de la cuenta real
const pick = () => { acc = isF() ? book.cuentas.find(c => c.id === book.cual) : isD() ? book.demo : book }; pick();
function setBook(o){ book = cleanBook({...book, ...o, mod:Date.now()}); pick(); store.set('cuenta', book); dirty = true; later(); accUi() }
const setAcc = o => { if (isF() && 'nivel' in o && o.nivel !== acc.nivel) o = {ini:Date.now(), ...o}; setBook(isF() ? {cuentas:book.cuentas.map(c => c.id === acc.id ? {...c, ...o} : c)} : isD() ? {demo:{...acc, ...o}} : o) };
/* Reglas publicadas por cada empresa, revisadas en diciembre de 2026.
   Por tamaño: saldo inicial, meta, pérdida máxima, pérdida diaria, consistencia, tope de Micro Bitcoin, contratos */
const T3 = (z, meta, cons, tope, max) => Object.fromEntries([50,100,150].map((k,i) => [k+'K', [z ? 0 : k*1000, meta ? [3000,6000,9000][i] : 0, [2000,3000,4500][i], [1000,2000,3000][i], cons, tope[i], max[i]]]));
const LMAX = ['2 minis o 20 micros','4 minis o 40 micros','6 minis o 60 micros','10 minis o 100 micros'];
const L4 = (meta, cons) => Object.fromEntries([25,50,100,150].map((k,i) => [k+'K', [k*1000, meta ? [1250,3000,6000,9000][i] : 0, [1000,2000,3000,4500][i], [600,1200,1800,2700][i], cons, 0, LMAX[i]]]));
const TMAX = ['5 minis o 50 micros','10 minis o 100 micros','15 minis o 150 micros'], XMAX = Array(3).fill('según tu saldo (Scaling Plan)');
const FIRMS = {
  Topstep:{lock:0, btc:true, planes:[
    {n:'Trading Combine', d:'Evaluación', t:T3(0,1,55,[5,10,15],TMAX)},
    {n:'Express Funded estándar', d:'Fondeada, empieza en $0', fond:true, t:T3(1,0,0,[3,6,9],XMAX), nota:'Para retirar pide 5 días ganadores de $150 o más.'},
    {n:'Express Funded consistencia', d:'Fondeada, empieza en $0', fond:true, t:T3(1,0,40,[3,6,9],XMAX), nota:'Para retirar pide 3 días operados y cumplir el 40 % de consistencia.'}]},
  Lucid:{lock:100, btc:false, planes:[
    {n:'LucidFlex', d:'Evaluación', t:L4(1,40), nota:'Con el complemento de 50 %, cambia la consistencia en Riesgo.'},
    {n:'LucidFlex fondeada', d:'Fondeada', fond:true, t:L4(0,0), nota:'Para retirar pide ganar en 5 días distintos.'},
    {n:'LucidPro', d:'Evaluación', t:L4(1,0)},
    {n:'LucidPro fondeada', d:'Fondeada', fond:true, esc:60, on:true, t:L4(0,40), nota:'El límite diario pasa a ser 60 % de tu mejor ganancia cuando superas el colchón inicial.'},
    {n:'LucidDaily', d:'Evaluación', t:L4(1,50), nota:'La consistencia puede ser de 30, 40 o 50 %, según la compraste.'},
    {n:'LucidDaily fondeada', d:'Fondeada', fond:true, intra:true, t:L4(0,0), nota:'Su límite sube durante el día, incluso con ganancias sin cerrar. La app solo ve lo que ya cerraste, así que deja más margen.'},
    {n:'LucidDirect', d:'Fondeada desde el inicio', fond:true, on:true, esc:60, t:{'50K':[50000,3000,2000,1200,20,0,LMAX[1]]}}]}
};
const amt = n => n.monto > 0 ? n.res === 'g' ? n.monto : n.res === 'p' ? -n.monto : 0 : 0;
const cta = id => book.cuentas.find(c => c.id === id);
const notesOf = id => live().filter(n => cleanCta(n.cta) === id && (id === 'p' || n.at >= ((id === 'd' ? book.demo : cta(id))?.desde || 0)));
const mine = () => notesOf(accId());
const total = id => { const c = id === 'p' ? book : id === 'd' ? book.demo : cta(id); return c.banco-(c.retiros || 0)+notesOf(id).reduce((s,n) => s+amt(n), 0) };
const bank = () => total(accId());
function prop(c = acc){ // saldo mínimo permitido: sube con el mejor cierre de día y se detiene en el saldo inicial (más $100 en Lucid)
  const {banco, total:max, sigue, intra, lock, retiros} = c, low = pk => Math.min(banco+lock, (sigue ? pk : banco)-max); let b = banco, pk = banco, day = null, dead = false, td = 0; const days = new Map(), hoy = dayKey(Date.now());
  for (const n of notesOf(c.id).filter(amt).sort((x,y) => x.at-y.at)){ const k = dayKey(n.at); if (day && k !== day) pk = Math.max(pk, b); day = k; b += amt(n); if (b <= low(pk)+1e-6) dead = true; if (intra) pk = Math.max(pk, b); days.set(k, (days.get(k) || 0)+amt(n)); if (k === hoy) td += amt(n) }
  if (day && day !== hoy) pk = Math.max(pk, b); const floor = retiros ? banco+lock : low(pk), net = b-banco, best = Math.max(0, ...days.values()); b -= retiros; if (retiros && b <= floor) dead = true;
  const dia = c.dia && c.esc && pk > banco+max+100 ? (pk-banco)*c.esc/100 : c.dia, meta = Math.max(c.meta, c.cons ? best/(c.cons/100) : 0), room = dead ? 0 : Math.max(0, b-floor);
  return {floor, room, dead, net, dia, meta, td, best, left:Math.max(0, Math.min(room, dia ? dia+td : Infinity))};
}
const PLAZOS = [[30,'30 días'],[14,'2 semanas'],[7,'1 semana'],null,[21,'3 semanas']];
function workDays(end){ // de hoy al día antes de que termine, sin importar la hora a la que empezó; el último día todavía cuenta como uno
  let n = 0; const d = new Date(), e = new Date(end), on = end > Date.now(); d.setHours(12,0,0,0); e.setHours(12,0,0,0); for (; d < e; d.setDate(d.getDate()+1)) if (d.getDay()%6) n++; return n || (on && +d === +e && d.getDay()%6 ? 1 : 0) }
function goal(i, c = acc){ // cuánto falta y a qué ritmo, según el plazo elegido
  const z = PLAZOS[i]; if (!z || !c.f || !c.meta || c.fond) return null; const p = prop(c), rest = p.meta-p.net; if (p.dead || rest <= .005) return null;
  const w = c.auto ? PCT[i] : c.niveles[i], days = workDays((i === c.nivel && c.ini ? c.ini : Date.now())+z[0]*864e5), risk = p.room*w/100;
  return {name:z[1], days, rest, day:days ? rest/days : 0, risk, wins:Math.ceil(rest/(risk*2)-1e-9), stops:Math.ceil(100/w-1e-9), td:p.td};
}
function light(c){ const {usd} = cash(); // semáforo: verde, amarillo o rojo según el margen que queda
  const p = prop(c), r = p.room/c.total;
  if (p.dead) return {k:'bad', t:'Cuenta perdida'}; if (r <= .25+1e-9) return {k:'bad', t:`Peligro: a ${usd(p.room)} de perderla`};
  if (p.dia && p.left <= .005) return {k:'mid', t:'Límite de hoy alcanzado'}; if (r < .6) return {k:'mid', t:`Con cuidado: te quedan ${usd(p.room)}`};
  return {k:'ok', t:p.meta && p.net >= p.meta-.005 ? 'Meta lograda' : `Vas bien: te quedan ${usd(p.room)}`};
}
const cap = () => isF() ? prop().room : Math.max(0, bank()); // lo que de verdad puedes perder
const rules = () => { if (isF()) return {niveles:acc.auto ? PCT : acc.niveles}; if (!acc.auto) return acc; const [, niveles, dia, total] = TIERS.find(t => bank() < t[0]); return {niveles, dia, total} };
const pctOf = n => n === 3 ? 100 : rules().niveles[n];
// cuánto arriesgas define el tamaño: pérdida permitida entre la distancia al stop
const manual = d => d.man?.c === myId() ? d.man : null;
function plan(d, n){
  const M = n === undefined ? manual(d) : null, man = !!M; n ??= acc.nivel;
  const dist = Math.abs(d.a.p-d.s), rr = Math.abs(d.b.p-d.a.p)/dist; if (d.fin) return {risk:d.fin.k, gain:d.fin.g, q:d.fin.q, n:d.fin.n, rr, man:d.fin.x === 1};
  // el broker solo acepta múltiplos del lote mínimo: se redondea hacia abajo y los dólares salen del lote real
  const max = M?.m ? M.m : M && acc.btc !== false ? dist*acc.lote*M.l : n === 3 && isF() ? leftToday(stats()) : cap()*pctOf(n)/100, one = dist*acc.lote; if (acc.btc === false) return {risk:max, gain:max*rr, q:max/dist, n, rr, max, man, over:false};
  const k = Math.min(Math.floor(max/one/acc.paso+(n === 3 ? 1e-9 : .005)), acc.tope ? Math.max(1, Math.floor(acc.tope/acc.paso)) : Infinity), q = max ? Math.max(1, k)*acc.paso*acc.lote : 0;
  return {risk:q*dist, gain:q*dist*rr, q, n, rr, max, man, over:max > 0 && k < 1};
}
const lots = (q, size = acc.lote, f = isF()) => { const l = Math.round(q/size*1e6)/1e6; return l.toLocaleString('es-MX', {maximumFractionDigits:6})+(f ? ' contrato' : ' lote')+(l === 1 ? '' : 's') };
function newTrade(d){ // tamaño inicial según lo que se ve en pantalla: objetivo al doble del stop
  const P = plot(), c = px(d.a), h = P.h*.11, w = P.w*.4, x = Math.min(c.x, P.w-w-10); d.name = ''; delete d.pos;
  d.a = {t:pt(x, c.y).t, p:d.a.p}; d.b = {t:pt(x+w, c.y).t, p:series.coordinateToPrice(c.y-2*h)}; d.s = series.coordinateToPrice(c.y+h);
}
function moveTrade(d, o, k, p){
  const e = o.a.p;
  if (k === 'e'){ d.a.t = Math.min(p.t, o.b.t-tf[2]); if ((p.p-o.s)*(p.p-o.b.p) < 0) d.a.p = p.p }
  else if (k === 'w') d.b.t = Math.max(p.t, o.a.t+tf[2]);
  else if (p.p === e) return;
  else if (k === 's'){ d.s = p.p; d.b.p = e+Math.abs(o.b.p-e)*(p.p < e ? 1 : -1) } // al cruzar la entrada cambia entre compra y venta
  else { d.b.p = p.p; d.s = e+Math.abs(o.s-e)*(p.p > e ? -1 : 1) }
}
function tradeUi(d){
  const t = d.type === 'trade', open = t && !d.fin; for (const k of ['ep','ef','er']) $(k).hidden = !open;
  $('exr').hidden = !t; $('exr').setAttribute('aria-pressed', !!d.ext); $('exr').title = d.ext ? 'Regresar a su tamaño' : 'Extender a la derecha'; $('exr').setAttribute('aria-label', $('exr').title);
  $('esl').hidden = !t; $('esl').setAttribute('aria-pressed', !!d.lim); $('eslp').style.display = d.lim ? 'none' : ''; $('esl').title = d.lim ? 'Mostrar letreros' : 'Quitar letreros'; $('esl').setAttribute('aria-label', $('esl').title);
  $('ec').hidden = $('et').hidden = $('es').hidden = t; if (t) $('ex').hidden = true; $('ek').hidden = t && !open; $('ef').disabled = !!d.lock; $('ep').disabled = !!d.lock;
  if (sub && (t ? !open || 'ctx'.includes(sub) : 'rp'.includes(sub))) setSub(sub);
  if (!open) return; sizeUi(d); const p = plan(d), [g1, p1] = $('e4').children;
  g1.innerHTML = `Tocó objetivo <span class="nb">${signed(p.gain)}</span>`; p1.innerHTML = `Tocó stop <span class="nb">${signed(-p.risk)}</span>`;
  const at = [d.id, d.a.p, d.s, d.b.p].join(); if ($('p-ok').hidden || $('p-ok').dataset.at !== at){ $('p-ok').hidden = true; $('p-ok').dataset.at = at; $('p-e').value = money(d.a.p); $('p-s').value = money(d.s); $('p-t').value = money(d.b.p) }
}
// Tamaño a mano: dólares a perder o lotes, con lo que de verdad acepta el broker
function sizeUi(d){
  const p = plan(d), M = manual(d), F = isF(), B = cap(), no = acc.btc === false, st = acc.paso*acc.lote, one = p.risk/(p.q || 1), l = p.q/acc.lote, a = document.activeElement;
  if (a !== $('m-u')) $('m-u').value = money(M?.m || p.risk); if (a !== $('m-l')) $('m-l').value = Math.round(l*1e6)/1e6;
  $('m-lw').hidden = no; $('m-lt').textContent = F ? 'Contratos' : 'Lotes'; $('m-a').disabled = p.q <= st*1.001; $('m-b').disabled = !!acc.tope && l+acc.paso > acc.tope*1.0001;
  const T = M?.m, off = T && !no && Math.abs(p.risk-T) > Math.max(.01, T*.006), pc = B > 0 ? (p.risk/B*100).toLocaleString('es-MX', {maximumFractionDigits:p.risk/B < .1 ? 2 : 0})+'% '+(F ? 'del margen que te queda' : 'de tu banco') : '';
  $('m-t').innerHTML = (off ? p.over ? `Con este stop el mínimo es ${lots(p.q)}. ` : `No hay un lotaje de ${usd(T)} exactos con este stop. ` : '')+`Pierdes <b>${usd(p.risk)}</b>${pc ? `, ${pc}` : ''}. Ganas <b>${usd(p.gain)}</b>.`+(p.risk > B+.005 ? ` <span class="neg">Es más de lo que ${F ? 'tu cuenta aguanta' : 'tienes'}.</span>` : '');
  const more = off && p.risk < T && !$('m-b').disabled, stop = off && d.a.p+Math.sign(d.s-d.a.p)*T/p.q;
  $('m-1').hidden = !more; if (more) $('m-1').innerHTML = `Usar ${lots(p.q+st)}<span>Pierdes ${usd(one*(p.q+st))}</span>`;
  $('m-2').hidden = !(stop > 0); if (stop > 0){ $('m-2').innerHTML = `Mover stop a ${money(stop)}<span>Pierdes ${usd(T)} con ${lots(p.q)}</span>`; $('m-2').dataset.s = stop }
  const L = F && goal(0) || acc.nivel === 4 ? [0,4,1,2] : [0,1,2], all = acc.nivel === 3 && !M;
  $('m-n').innerHTML = L.map(i => `<button data-i="${i}" aria-pressed="${!M && i === acc.nivel}">${goal(i)?.name || LEVELS[i]}<span>−${usd(plan(d, i).risk)}</span></button>`).join('')+`<button data-c aria-pressed="${all}"><img src="btc-192.png" alt="" width="20" height="20">${all ? 'All in' : 'Moneda'}</button>`;
  $('m-f').hidden = !all && !flip; $('m-fa').hidden = all || flip !== 'a'; $('m-fc').hidden = !all && flip !== 'a'; $('m-fc').textContent = all ? 'Quitar all in' : 'Mejor conservador';
  $('m-ft').textContent = all ? 'All in activo hasta que cierres una operación.' : flip === 'g' ? 'Girando' : flip === 'a' ? `Cayó all in: si toca el stop pierdes ${usd(plan(d, 3).risk)} de ${usd(B)}.` : 'Cayó conservador. Ya quedó puesto.';
  if (!$('m-fa').hidden) $('m-1').hidden = $('m-2').hidden = true;
}
let sizeWas = null; // mientras escribe se ve en vivo; al terminar cuenta como un solo cambio
for (const [id, k] of [['m-u','m'],['m-l','l']]){
  $(id).onfocus = e => { const d = items.find(i => i.id === sel); sizeWas = d ? {id:d.id, man:d.man, txt:e.target.value} : null; setTimeout(() => e.target.select(), 0) };
  $(id).oninput = e => { const d = sizeWas && items.find(i => i.id === sizeWas.id), v = num(e.target.value); if (!d) return; if (v > 0) Object.assign(d, cleanMan({c:myId(), [k]:v})); else if (sizeWas.man) d.man = sizeWas.man; else delete d.man; dirty = true; sizeUi(d) };
  $(id).onblur = e => { const w = sizeWas, d = w && items.find(i => i.id === w.id); sizeWas = null; if (!d) return; let man = d.man; if (w.man) d.man = w.man; else delete d.man;
    if (e.target.value === w.txt || !(num(e.target.value) > 0)) return void ui(); if (k === 'l') man = {c:myId(), l:Math.max(1, Math.round(man.l/acc.paso))*acc.paso}; commit(copy(items)); Object.assign(d, cleanMan(man)); save() };
  $(id).onkeydown = e => { if (e.key === 'Enter' || e.key === 'Escape'){ e.preventDefault(); e.target.blur() } };
}
const setLots = l => change(d => Object.assign(d, cleanMan({c:myId(), l:Math.round(l/acc.paso)*acc.paso})));
const lotsNow = () => { const d = items.find(i => i.id === sel); return d ? plan(d).q/acc.lote : 0 };
$('m-a').onclick = () => setLots(Math.max(acc.paso, lotsNow()-acc.paso)); $('m-b').onclick = $('m-1').onclick = () => setLots(lotsNow()+acc.paso);
$('m-2').onclick = e => { const s = +e.currentTarget.dataset.s; change(d => { d.s = Math.round(s*100)/100 }) };
// Niveles y moneda desde el mismo cuadro; elegir uno quita lo que se haya escrito a mano
const useLevel = i => { flip = ''; if (items.find(d => d.id === sel)?.man) change(d => { delete d.man }); const gl = goal(i); setAcc({nivel:i, ...(gl && !gl.days ? {ini:Date.now()} : {})}); ui() };
$('m-n').onclick = async e => { const b = e.target.closest('button'); if (!b || flip === 'g') return; if (b.dataset.i) return useLevel(+b.dataset.i);
  if (!(cap() > 0)) return say('Ya no tienes margen en esta cuenta'); const id = sel; if (acc.nivel === 3) setAcc({nivel:0}); flip = 'g'; ui(); $('m-n').querySelector('img').classList.add('go'); await new Promise(r => setTimeout(r, 1200));
  flip = toss(); if (flip === 'c'){ setAcc({nivel:0}); if (sel === id && items.find(d => d.id === id)?.man) change(d => { delete d.man }) } ui() };
$('m-fa').onclick = () => useLevel(3); $('m-fc').onclick = () => useLevel(0);
$('exr').onclick = () => change(d => { if (d.ext) delete d.ext; else d.ext = 2 });
$('esl').onclick = () => { change(d => { if (d.lim) delete d.lim; else d.lim = true }); if (items.find(i => i.id === sel)?.lim) say('Letreros ocultos. Toca la operación para volver a mostrarlos') };
$('ep').onclick = () => setSub('p'); $('er').onclick = () => { ui(); setSub('r') };
$('ef').onclick = () => change(d => { const e = d.a.p; d.b.p = 2*e-d.b.p; d.s = 2*e-d.s });
$('p-ok').onclick = () => {
  const [e, s, t] = ['p-e','p-s','p-t'].map(k => num($(k).value)); if (!(e > 0 && s > 0 && t > 0)) return say('Escribe los tres precios');
  if (!((s-e)*(t-e) < 0)) return say('El stop y el objetivo deben quedar en lados contrarios de la entrada');
  document.activeElement?.blur(); $('p-ok').hidden = true; change(d => { d.a.p = e; d.s = s; d.b.p = t });
};
for (const k of ['p-e','p-s','p-t']){ $(k).oninput = () => { $('p-ok').hidden = false }; $(k).onkeydown = e => { if (e.key === 'Enter'){ e.preventDefault(); $('p-ok').click() } } } // lo escrito se queda hasta aplicarlo
let closing = false;
$('e4').onclick = async e => { // cierra la operación: congela sus números y crea la nota con la captura
  const r = e.target.closest('button')?.dataset.r, d = items.find(i => i.id === sel); if (!r || !d || closing) return; if (isN()){ accs(true); return say('Elige en qué cuenta se registra y vuelve a tocar el resultado') } closing = true;
  try { await ready; if (!base) return say('Este navegador no permite guardar notas');
    const p = plan(d); if (!(p.risk > 0)) return say('Ya no tienes margen en esta cuenta. Revísalo en Day trading, Riesgo');
    change(d => d.fin = {r, g:cleanUsd(p.gain), k:cleanUsd(p.risk), q:acc.btc === false ? 0 : p.q, n:p.n, l:acc.lote, c:isF() ? 'f' : isD() ? 'd' : 'p', ...(p.man ? {x:1} : {})});
    if (await snap({res:r, monto:cleanUsd(r === 'g' ? p.gain : p.risk), riesgo:cleanUsd(p.risk), op:d.id}) !== true) step(past, future);
    else if (acc.nivel === 3 && !p.man) setAcc({nivel:0}); // el all in vale para una sola operación
  } finally { closing = false }
};

/* Partes de Day trading: diario, estadísticas y riesgo */
let part = 'd', month = null;
const typing = () => !!document.activeElement?.matches('textarea,.amt input,#vr input');
function setView(v){ part = v; for (const b of $('vt').children) b.setAttribute('aria-pressed', b.dataset.v === v); $('vd').hidden = $('q').hidden = $('add').hidden = v !== 'd'; $('ve').hidden = v !== 'e'; $('vr').hidden = v !== 'r'; $('ct').hidden = v === 'd'; $('vf').hidden = true; $('diary').scrollTop = 0; draw() }
$('vt').onclick = e => { const b = e.target.closest('button'); if (b){ if (b.dataset.v === 'e') month = null; if (b.dataset.v === 'd'){ $('q').value = ''; shown = 40 } setView(b.dataset.v) } };
function stats(){
  const t = mine().filter(n => cleanRes(n.res)).sort((a,b) => a.at-b.at), m = t.filter(n => amt(n)), W = t.filter(n => n.res === 'g'), sum = a => a.reduce((s,n) => s+Math.abs(amt(n)), 0);
  const mw = m.filter(n => amt(n) > 0), ml = m.filter(n => amt(n) < 0), gp = sum(mw), gl = sum(ml), days = new Map(), tfsm = new Map(), pts = [{v:acc.banco}];
  for (const n of t){ const k = dayKey(n.at), d = days.get(k) || {s:0, c:0}; d.s += amt(n); d.c++; days.set(k, d); const f = tfsm.get(n.tf) || {s:0, c:0, w:0}; f.s += amt(n); f.c++; if (n.res === 'g') f.w++; tfsm.set(n.tf, f) }
  let peak = acc.banco, dd = 0; for (const n of m){ const v = pts[pts.length-1].v+amt(n); pts.push({v, n}); peak = Math.max(peak, v); dd = Math.max(dd, peak-v) }
  let run = 0; for (let i = t.length-1; i >= 0 && t[i].res === t[t.length-1].res; i--) run++;
  const ds = [...days.values()].map(d => d.s);
  return {t, m, wr:t.length ? W.length/t.length*100 : 0, pf:gl ? gp/gl : null, gp, aw:mw.length ? gp/mw.length : 0, al:ml.length ? gl/ml.length : 0, days, tfsm, pts, dd, run, last:t[t.length-1]?.res, best:Math.max(0, ...ds), worst:Math.min(0, ...ds), today:days.get(dayKey(Date.now()))?.s || 0};
}
const pct = v => (Math.round(v*10)/10).toLocaleString('es-MX')+'%';
const esc = t => String(t).replace(/[&<>"]/g, c => '&#'+c.charCodeAt(0)+';');
let setup = false, wiz = {};
function drawCt(){ const {usd} = cash(); for (const b of $('ct').children){ const c = b.dataset.c, n = book.cuentas.length; b.setAttribute('aria-pressed', setup === 'd' ? c === 'd' : setup ? c === 'f' : c === book.usa); const v = c === 'f' || c === 'd' && !book.demo ? 0 : total(c); b.lastChild.textContent = c === 'd' && !book.demo ? 'Crear' : c === 'f' ? n ? n+(n === 1 ? ' cuenta' : ' cuentas') : 'Agregar' : (v < 0 ? '−' : '')+usd(v) } drawVl() }
$('ct').onclick = e => { const c = e.target.closest('button')?.dataset.c; if (!c || c === book.usa && !setup) return; setup = c === 'd' && !book.demo && 'd'; wiz = {}; flip = ''; month = null; if (!setup) setBook({usa:c}); $('diary').scrollTop = 0; draw() };
function drawVl(){
  const {usd} = cash();
  const show = part !== 'd' && isF() && !setup; $('vl').hidden = !show; if (!show) return;
  $('vl').innerHTML = book.cuentas.map(c => { const q = prop(c), v = total(c.id); return `<button data-id="${c.id}" aria-pressed="${c.id === acc.id}"><span>${esc(c.nombre)}</span><b>${v < 0 ? '−' : ''}${usd(v)}</b><em>${q.dead ? 'Cuenta perdida' : 'Te quedan '+usd(q.room)}</em></button>` }).join('')+'<button data-new><b>Agregar cuenta</b></button>';
}
$('vl').onclick = e => { const b = e.target.closest('button'); if (!b) return; flip = ''; month = null; if ('new' in b.dataset){ setup = true; wiz = {}; $('diary').scrollTop = 0 } else setBook({cual:b.dataset.id}); draw() };
function wizPlan(){ const f = FIRMS[wiz.emp], p = f?.planes[wiz.plan], t = p?.t[wiz.size]; return t && {f, p, t} }
/* Botón de la cuenta: dice dónde se registran las operaciones y abre la lista para cambiarla */
function accUi(){ const k = isF() ? 'Fondeo' : isD() ? 'Demo' : isN() ? '' : 'Real', t = isF() ? acc.nombre : k; $('acb-t').textContent = k || '– – –'; $('acb').title = 'Cuenta: '+(t || 'ninguna'); $('acb').setAttribute('aria-label', 'Cuenta para tus registros: '+(t || 'ninguna')); barDemo() }
function accs(on){
  if (!on && $('accs').hidden) return; $('accs').hidden = !on; $('acb').setAttribute('aria-expanded', on); if (!on) return; panel(false); lookPanel(false); layers(false);
  const id = myId(), bal = i => { const v = total(i); return (v < 0 ? '−' : '')+usd(v) }, row = (v, t, d, r = '') => `<button data-a="${v}" aria-pressed="${v === id}"><i></i><div><b>${t}</b><span>${d}</span></div><em>${r}</em></button>`;
  $('acs-l').innerHTML = row('p','Real','Tu dinero', bal('p'))+row('d','Demo', book.demo ? 'Dinero de práctica' : 'Practica sin arriesgar dinero', book.demo ? bal('d') : 'Crear')+book.cuentas.map(c => row(c.id, esc(c.nombre), 'Fondeo', bal(c.id))).join('')+(book.cuentas.length ? '' : row('+','Fondeo','Topstep, Lucid u otra','Agregar'))+row('n','Ninguna','No se registra en ninguna cuenta');
  const r = $('acb').getBoundingClientRect(), s = $('accs').style; s.top = r.bottom+6+'px'; s.right = Math.max(8, innerWidth-r.right)+'px'; s.maxHeight = innerHeight-r.bottom-14+'px';
}
$('acb').onclick = () => accs($('accs').hidden);
$('acs-l').onclick = async e => { const a = e.target.closest('button')?.dataset.a; if (!a) return; accs(false);
  if (a === '+' || a === 'd' && !book.demo){ await tab(true); setup = a === 'd' ? 'd' : true; wiz = {}; return setView('r') }
  if (a === myId()) return; flip = ''; month = null; if (isP(items.find(i => i.id === sel))) sel = null; setBook(['p','d','n'].includes(a) ? {usa:a} : {usa:'f', cual:a}); ui(); say(a === 'n' ? 'Sin cuenta: nada se registra en estadísticas' : 'Ahora registras en '+(a === 'p' ? 'tu cuenta real' : a === 'd' ? 'tu cuenta demo' : acc.nombre)) };
addEventListener('pointerdown', e => { if (!$('accs').hidden && !e.target.closest('#accs,#acb')) accs(false) }, true);
addEventListener('resize', () => accs(false));
function demoForm(){ // con cuánto empieza la demo y sus reglas
  const f = (k, t, d, v, u) => `<label class="fl"><div>${t}<span>${d}</span></div>${u === '$' ? '<b>$</b>' : ''}<input id="dm-${k}" inputmode="decimal" autocomplete="off" value="${v}">${u === '%' ? '<b>%</b>' : ''}</label>`;
  $('vf').innerHTML = '<h3>Crear cuenta demo</h3><p>Es dinero de práctica. No se conecta a ningún exchange y no toca tus otras cuentas.</p>'+f('banco','¿Con cuánto quieres empezar?','Pon lo que de verdad piensas usar','1,000.00','$')+'<h3>Reglas de la demo</h3>'+f('meta','Meta de ganancia','Sobre lo que empiezas','10','%')+f('dia','Pérdida máxima en un día','Si llegas, dejas de operar ese día','5','%')+f('total','Pérdida máxima total','Si llegas, pierdes la demo y la reinicias','10','%')+'<p>Todo se puede cambiar después en Riesgo.</p><button data-demo>Crear cuenta demo</button> <button data-x>Cancelar</button>';
}
function drawSetup(){
  if (setup === 'd'){ $('ve').hidden = $('vr').hidden = $('vl').hidden = true; $('vf').hidden = false; if (!$('dm-banco')) demoForm(); return }
  $('ve').hidden = $('vr').hidden = $('vl').hidden = true; $('vf').hidden = false; const f = FIRMS[wiz.emp], p = f?.planes[wiz.plan], W = wizPlan();
  const chips = (k, a) => `<div class="wz" role="group">${a.map(([v,t,d]) => `<button data-k="${k}" data-v="${v}" aria-pressed="${String(wiz[k]) === String(v)}">${t}${d ? `<span>${d}</span>` : ''}</button>`).join('')}</div>`;
  let h = '<h3>Agregar cuenta de fondeo</h3><p>Elige y las reglas se ponen solas.</p><h4>Compañía</h4>'+chips('emp', [['Topstep','Topstep'],['Lucid','Lucid'],['Otra','Otra']]);
  if (f) h += '<h4>Modalidad</h4>'+chips('plan', f.planes.map((q,i) => [i, q.n, q.d]));
  if (p) h += '<h4>Tamaño</h4>'+chips('size', Object.keys(p.t).map(k => [k, k]));
  if (W){ const [b, meta, max, dia, cons, tope, maxt] = W.t, row = (a, c) => `<div><dt>${a}</dt><dd>${c}</dd></div>`;
    h += `<h4>Reglas</h4><dl class="kp">${row('Saldo inicial', usd(b))}${row('Meta', meta ? usd(meta) : 'No tiene')}${row('Pérdida máxima', usd(max))}${row('Consistencia', cons ? cons+' %' : 'No tiene')}${row('Límite que sube', p.intra ? 'Durante el día' : 'Al cierre del día')}${row('Contratos', f.btc ? tope+' de Bitcoin (MBT)' : maxt)}</dl>
<button data-dll class="opt sx" aria-pressed="${wiz.dll}"><div>Límite de pérdida diaria de ${usd(dia)}<span>${p.on ? 'Viene incluido en esta cuenta' : 'Es opcional. Actívalo si la compraste con él'}</span></div></button>${p.nota ? `<p>${p.nota}</p>` : ''}${f.btc ? '' : '<p class="st mid">Lucid no ofrece Bitcoin. Aquí puedes llevar tus resultados y tu margen de otros futuros, pero no calcular contratos con este gráfico.</p>'}` }
  if (wiz.emp === 'Otra') h += '<p>Se crea con valores de ejemplo. Escribe tus reglas en Riesgo.</p>';
  if (W || wiz.emp === 'Otra') h += '<button data-ok>Agregar cuenta</button> '; if (book.cuentas.length) h += '<button data-x>Cancelar</button>';
  $('vf').innerHTML = h;
}
const partShow = () => { setup = false; $('vf').hidden = true; $('ve').hidden = part !== 'e'; $('vr').hidden = part !== 'r' };
$('vf').onclick = e => { const b = e.target.closest('button'), d = b?.dataset; if (!b) return;
  if (d.k){ if (d.k === 'emp') wiz = {emp:d.v}; else if (d.k === 'plan') wiz = {emp:wiz.emp, plan:+d.v, size:FIRMS[wiz.emp].planes[d.v].t[wiz.size] ? wiz.size : undefined, dll:!!FIRMS[wiz.emp].planes[d.v].on}; else wiz.size = d.v; const y = $('diary').scrollTop; drawSetup(); $('diary').scrollTop = y; if (d.k !== 'emp' || d.v !== 'Otra') [...$('vf').querySelectorAll('h4')].pop()?.scrollIntoView({block:'nearest', behavior:'smooth'}); return }
  if ('dll' in d){ wiz.dll = !wiz.dll; b.setAttribute('aria-pressed', wiz.dll); return }
  if ('x' in d){ partShow(); $('vf').innerHTML = ''; return draw() }
  if ('demo' in d){ const v = k => num($('dm-'+k).value), banco = v('banco'); if (!(banco >= 1)) return say('Escribe con cuánto quieres empezar'); if (!(v('meta') > 0 && v('dia') > 0 && v('total') > 0 && v('dia') <= 100 && v('total') <= 100)) return say('Las reglas van de 0.1 a 100 %');
    const now = Date.now(); setup = false; flip = ''; month = null; setBook({usa:'d', demo:{banco, lote:book.lote, paso:book.paso, auto:false, niveles:TIERS.find(t => banco < t[0])[1], meta:v('meta'), dia:v('dia'), total:v('total'), nivel:0, desde:now}}); $('vf').innerHTML = ''; ui(); $('diary').scrollTop = 0; draw(); return say('Cuenta demo lista. En el gráfico ya tienes SELL y BUY') }
  const W = wizPlan(), base = W ? wiz.emp+' '+wiz.size : 'Fondeo'; let nombre = base, i = 2; while (book.cuentas.some(c => c.nombre === nombre)) nombre = base+' '+i++;
  if (book.cuentas.length >= 20) return say('Ya tienes 20 cuentas. Quita una para agregar otra');
  const id = 'c'+Date.now().toString(36), c = W ? {tipo:W.p.n+', '+W.p.d.split(',')[0].toLowerCase(), banco:W.t[0], meta:W.t[1], total:W.t[2], dia:wiz.dll ? W.t[3] : 0, cons:W.t[4], tope:W.t[5], maxt:W.t[6], btc:W.f.btc, lock:W.f.lock, fond:!!W.p.fond, intra:!!W.p.intra, esc:W.p.esc || 0} : {tipo:'Mis reglas', banco:50000, meta:3000, total:2000, btc:true};
  flip = ''; wiz = {}; setup = false; setBook({usa:'f', cual:id, cuentas:[...book.cuentas, {...c, id, nombre, ini:Date.now()}]}); setView('r'); say('Cuenta agregada') };
$('r-new').onclick = e => { const b = e.currentTarget;
  if (isD()){ if (items.some(isP)) return say('Primero cierra tus operaciones y órdenes en Trading'); if (!b.dataset.si){ b.dataset.si = 1; b.textContent = 'Sí, empezar de cero con '+usd(acc.banco); return say('Tus notas se quedan en el diario') } month = null; flip = ''; setAcc({desde:Date.now(), nivel:0, ords:[]}); $('diary').scrollTop = 0; draw(); return say('Demo reiniciada') }
  if (!b.dataset.si){ b.dataset.si = 1; b.textContent = 'Sí, quitar '+acc.nombre; return say('Tus notas se quedan en el diario') } const id = acc.id; setBook({cuentas:book.cuentas.filter(c => c.id !== id)}); $('diary').scrollTop = 0; draw() };
for (const [id, k, lo, hi] of [['r-spread','spread',0,1e4],['r-apal','apal',1,1e5]]){ const i = $(id); i.onfocus = () => i.select(); i.onkeydown = e => { if (e.key === 'Enter') i.blur() }; i.onchange = () => { const v = num(i.value); if (isD() && /\d/.test(i.value) && v >= lo && v <= hi) setAcc({[k]:v}); else say('Escribe un número válido'); drawRisk() } }
$('r-sigue').onclick = () => { setAcc({sigue:!acc.sigue}); draw() };
function drawStats(){
  partShow(); rate(); const {usd, signed, mx} = cash();
  const S = stats(), end = S.pts[S.pts.length-1].v, net = end-acc.banco, now = end-(acc.retiros || 0), no = S.t.length-S.m.length;
  const kp = [['Win rate', S.t.length ? pct(S.wr) : '–'], ['Operaciones', S.t.length], ['Factor de ganancia', S.pf === null ? '–' : S.pf.toFixed(2)], ['Ganancia / pérdida media', S.aw && S.al ? (S.aw/S.al).toFixed(2) : '–'],
    ['Ganancia media', S.aw ? signed(S.aw) : '–', 1], ['Pérdida media', S.al ? signed(-S.al) : '–', -1], ['Mejor día', S.best ? signed(S.best) : '–', 1], ['Peor día', S.worst ? signed(S.worst) : '–', -1],
    ['Racha actual', S.run ? S.run+(S.last === 'g' ? (S.run === 1 ? ' ganada' : ' ganadas') : (S.run === 1 ? ' perdida' : ' perdidas')) : '–'], ['Mayor caída', S.dd ? signed(-S.dd) : '–', -1]];
  const lv = u => u >= .75-1e-9 ? 'bad' : u >= .4-1e-9 ? 'mid' : 'ok';
  const rule = (name, val, max, text, st, msg) => `<div class="lm ${st}"><p><span>${name}</span><span>${text}</span></p><i><b style="width:${Math.max(0, Math.min(100, max ? val/max*100 : 0))}%"></b></i>${msg ? `<em>${msg}</em>` : ''}</div>`;
  const F = isF(), pr = F && prop(), R = rules(), metaBase = F ? acc.meta : acc.banco*acc.meta/100, meta = F ? pr.meta : metaBase, dia = F ? pr.dia : Math.max(.01, (now-S.today)*R.dia/100), tot = F ? acc.total : acc.banco*R.total/100, L = Math.max(0, -S.today), D = Math.max(0, -net);
  const uT = F ? (pr.dead ? 1 : 1-pr.room/tot) : D/tot, uD = dia ? L/dia : 0, sT = lv(uT), sD = lv(uD), roomT = F ? pr.room : Math.max(0, tot-D), what = F ? 'quemar la cuenta' : 'tu límite';
  const cMax = F && acc.cons ? acc.cons/100*Math.max(metaBase, net) : 0, uC = cMax ? S.best/cMax : S.best && acc.cons ? 1 : 0, plan2 = F && goal(acc.nivel);
  const rulesH = `<h3>Reglas de tu cuenta</h3>${rule('Pérdida máxima', uT, 1, usd(uT*tot)+' de '+usd(tot), sT, uT >= 1-1e-9 ? (F ? '<b>Ya la rebasaste.</b> Con esta regla la cuenta está quemada.' : isD() ? '<b>Perdiste la demo.</b> Revisa qué pasó y reiníciala en Riesgo.' : '<b>Llegaste a tu límite.</b> Para y revisa tu plan.') : (sT === 'bad' ? '<b>Peligro.</b> Estás a ' : sT === 'mid' ? '<b>Con cuidado.</b> Estás a ' : '<b>Vas bien.</b> Estás a ')+usd(roomT)+' de '+what+(F ? '. No bajes a '+(pr.floor < 0 ? '−' : '')+usd(pr.floor) : '')+'.')}
${dia ? rule('Pérdida de hoy', L, dia, usd(L)+' de '+usd(dia), sD, uD >= 1-1e-9 ? '<b>Límite alcanzado.</b> Por hoy ya no operes.' : (sD === 'bad' ? '<b>Peligro.</b> ' : sD === 'mid' ? '<b>Con cuidado.</b> ' : '<b>Vas bien.</b> ')+'Hoy te quedan '+usd(F ? pr.left : dia-L)+'.') : ''}
${F && acc.cons ? rule('Consistencia', uC, 1, 'Mejor día '+usd(S.best)+(cMax ? ' de '+usd(cMax) : ''), uC > 1+1e-9 ? 'bad' : uC >= .75 ? 'mid' : 'ok', uC > 1+1e-9 ? `<b>Te pasaste del ${acc.cons} %.</b> Ahora necesitas ganar ${usd(meta)} en total.` : uC >= .75 ? '<b>Con cuidado.</b> No ganes mucho más en un solo día.' : `<b>Vas bien.</b> Ningún día debe pasar del ${acc.cons} %.`) : ''}
${meta && (metaBase || !F) ? rule('Meta de ganancia', net, meta, usd(Math.max(0,net))+' de '+usd(meta), net >= meta-.005 ? 'ok' : '', net >= meta-.005 ? '<b>Meta lograda.</b>'+(F ? ' Confirma con tu empresa los días mínimos y las demás reglas.' : '') : 'Te faltan '+usd(meta-net)+'.') : ''}
${plan2 ? `<p class="st"><b>Plan de ${plan2.name}.</b> ${plan2.days ? `Quedan ${plan2.days} ${plan2.days === 1 ? 'día hábil' : 'días hábiles'}: busca ${usd(plan2.day)} por día. Hoy llevas ${signed(plan2.td)}.` : 'Se acabó el plazo. Elige otro en Riesgo, sin subir el riesgo por prisa.'}</p>` : ''}`;
  $('ve').innerHTML = `<div class="cur" role="group" aria-label="Moneda"><button data-m="d" aria-pressed="${coin === 'd'}">Dólares</button><button data-m="m" aria-pressed="${coin === 'm'}">Pesos</button></div><p class="sub">${F ? 'Saldo, '+esc(acc.nombre)+(acc.tipo ? '. '+esc(acc.tipo) : '') : isD() ? 'Saldo, cuenta demo' : 'Saldo, cuenta real'}</p><p class="bk">${now < 0 ? '−' : ''}${usd(now)}<small> ${mx ? 'MXN' : 'USD'}</small></p>${fx ? `<p class="fx">${now < 0 ? '−' : ''}${mx ? '$'+money(Math.abs(now))+' USD' : '$'+money(Math.abs(now*fx.v))+' MXN'}<span>1 dólar = ${money(fx.v)} pesos</span></p>` : coin === 'm' ? '<p class="fx"><span>Todavía no hay tipo de cambio. Revisa tu internet; mientras tanto ves dólares.</span></p>' : ''}<p class="${cls(net)}">${net ? signed(net)+(acc.banco ? ' ('+(net < 0 ? '−' : '+')+pct(Math.abs(net)/acc.banco*100)+')' : '') : 'Sin cambios todavía'}</p>${F ? rulesH : ''}
${S.m.length ? '<div id="eq"></div>' : `<p class="nada">Aquí verás crecer tu ${F ? 'cuenta de fondeo' : 'banco'}. Marca tus notas como ganadas o perdidas y escribe el monto, o cierra una operación desde el gráfico.</p>`}
${no ? `<p class="sub">${no === 1 ? 'Hay 1 nota marcada sin monto. Cuenta' : 'Hay '+no+' notas marcadas sin monto. Cuentan'} para el win rate, pero no para el saldo.</p>` : ''}
<dl class="kp">${kp.map(([a,b,c]) => `<div><dt>${a}</dt><dd class="${b === '–' ? '' : cls(c || 0)}">${b}</dd></div>`).join('')}</dl>
${F ? '' : rulesH}
<div id="cal"></div>
${S.tfsm.size ? `<h3>Por temporalidad</h3><div>${TFS.filter(f => S.tfsm.has(f[0])).map(f => { const v = S.tfsm.get(f[0]); return `<div class="tr"><span>${f[1]}</span><span>${v.c} op.</span><span>${pct(v.w/v.c*100)}</span><span class="${cls(v.s)}">${v.s ? signed(v.s) : '$0.00'}</span></div>` }).join('')}</div>` : ''}`;
  drawCal(S.days); if (S.m.length) drawEq(S.pts);
}
$('ve').addEventListener('click', e => { const m = e.target.closest('[data-m]')?.dataset.m; if (m){ coin = m; store.set('moneda', m); if (!fx) fxTry = 0; const y = $('diary').scrollTop; draw(); $('diary').scrollTop = y } });
function drawEq(pts){
  const {usd, signed, short} = cash();
  const box = $('eq'), W = box.clientWidth, H = W > 600 ? 260 : 210, vs = pts.map(p => p.v), lo0 = Math.min(...vs), hi0 = Math.max(...vs), pad = (hi0-lo0)*.12 || 1, lo = lo0-pad, hi = hi0+pad, R = 70, B = 8;
  const X = i => 5+i*(W-R-10)/(pts.length-1), Y = v => B+(hi-v)/(hi-lo)*(H-2*B), path = pts.map((p,i) => (i ? 'L' : 'M')+X(i).toFixed(1)+' '+Y(p.v).toFixed(1)).join(''), e = pts.length-1, y0 = Y(pts[0].v), y1 = Y(pts[e].v);
  const tag = (y, v, b) => `<text x="${W-R+6}" y="${Math.max(11, Math.min(H-3, y+4)).toFixed(1)}"${b ? ' style="fill:var(--ink);font-weight:650"' : ''}>${short(v)}</text>`;
  box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Tu banco después de cada operación"><path d="M5 ${y0}H${W-R}" stroke="var(--dim)" stroke-dasharray="2 5" stroke-linecap="round"/><path d="${path}L${X(e)} ${y0}L5 ${y0}Z" fill="var(--ink)" opacity=".07"/><path d="${path}" fill="none" stroke="var(--ink)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${X(e)}" cy="${y1}" r="4.5" fill="var(--ink)" stroke="var(--bg)" stroke-width="2"/>${Math.abs(y0-y1) > 16 ? tag(y0, pts[0].v) : ''}${tag(y1, pts[e].v, 1)}<path id="eqx" stroke="var(--dim)"/><circle id="eqc" r="5" fill="var(--ink)" stroke="var(--bg)" stroke-width="2" visibility="hidden"/></svg><div id="tip" hidden></div>`;
  const off = () => { $('tip').hidden = true; $('eqx').setAttribute('d',''); $('eqc').setAttribute('visibility','hidden') };
  box.onpointermove = box.onpointerdown = ev => {
    const i = Math.max(0, Math.min(e, Math.round((ev.clientX-box.getBoundingClientRect().left-5)/((W-R-10)/e)))), p = pts[i], T = $('tip');
    T.textContent = p.n ? usd(p.v)+'  '+signed(amt(p.n))+'  '+new Date(p.n.at).toLocaleDateString('es-MX', {day:'numeric', month:'short'}) : 'Inicio '+usd(p.v); T.hidden = false;
    T.style.left = Math.max(0, Math.min(W-T.offsetWidth, X(i)-T.offsetWidth/2))+'px'; $('eqx').setAttribute('d', `M${X(i)} ${B}V${H-B}`); $('eqc').setAttribute('cx', X(i)); $('eqc').setAttribute('cy', Y(p.v)); $('eqc').setAttribute('visibility','visible') };
  box.onpointerleave = ev => { if (ev.pointerType === 'mouse') off() }; // con el dedo, el detalle se queda
}
const short = v => (v < 0 ? '−' : '')+'$'+(Math.abs(v) >= 1e5 ? (Math.abs(v)/1e3).toLocaleString('es-MX', {maximumFractionDigits:0})+'k' : Math.abs(v) >= 1e4 ? (Math.abs(v)/1e3).toLocaleString('es-MX', {maximumFractionDigits:1})+'k' : Math.abs(v).toLocaleString('es-MX', {maximumFractionDigits:Math.abs(v) < 10 ? 1 : 0}));
function drawCal(days){
  const {signed, short:sh, mx} = cash(), short = v => { const n = Math.abs(v)*(mx ? fx.v : 1); return n < 999.5 ? sh(v) : (v < 0 ? '−' : '')+'$'+(n/1e3).toLocaleString('es-MX', {maximumFractionDigits:n < 9950 ? 1 : 0})+'k' }; // en los cuadritos solo cabe lo corto
  const now = new Date(); month ||= new Date(now.getFullYear(), now.getMonth(), 1); const y = month.getFullYear(), m = month.getMonth(), n = new Date(y, m+1, 0).getDate(), lead = (month.getDay()+6)%7;
  let html = 'Lun Mar Mié Jue Vie Sáb Dom'.split(' ').map(d => `<small>${d}</small>`).join('')+'<small class="w">Semana</small>', total = 0, week = 0, wc = 0;
  for (let i = 0; i < Math.ceil((lead+n)/7)*7; i++){
    const d = i-lead+1; if (d < 1 || d > n) html += '<div></div>';
    else { const k = y+'-'+two(m+1)+'-'+two(d), v = days.get(k), t = k === dayKey(now) ? ' hoy' : '';
      if (v){ total += v.s; week += v.s; wc += v.c } const s = v && (v.s ? (v.s > 0 ? '+' : '')+short(v.s) : '$0');
      html += v ? `<button data-k="${k}" class="d ${v.s > 0 ? 'g' : v.s < 0 ? 'p' : ''}${t}" aria-label="${d}: ${s}, ${v.c} ${v.c === 1 ? 'operación' : 'operaciones'}"><span>${d}</span><b>${s}</b><span>${v.c} op.</span></button>` : `<div class="d${t}"><span>${d}</span></div>` }
    if (i%7 === 6){ html += `<div class="w d"><span>${wc ? wc+' op.' : ''}</span><b class="${cls(week)}">${wc ? (week > 0 ? '+' : '')+short(week) : ''}</b></div>`; week = wc = 0 }
  }
  const name = month.toLocaleDateString('es-MX', {month:'long', year:'numeric'}), b = (id, l, p) => `<button id="${id}" aria-label="${l}"><svg viewBox="0 0 24 24"><path d="${p}"/></svg></button>`;
  $('cal').innerHTML = `<div class="ch"><h3>${name[0].toUpperCase()+name.slice(1)}</h3><b class="${cls(total)}">${total ? signed(total) : ''}</b>${b('cal-p','Mes anterior','m15 5-7 7 7 7')}${b('cal-n','Mes siguiente','m9 5 7 7-7 7')}</div><div class="cal">${html}</div>`;
  $('cal-p').onclick = () => { month = new Date(y, m-1, 1); drawCal(days) }; $('cal-n').onclick = () => { month = new Date(y, m+1, 1); drawCal(days) };
  $('cal').querySelector('.cal').onclick = e => { const k = e.target.closest('button')?.dataset.k; if (!k) return; const [a,c,d] = k.split('-'); $('q').value = longDay(new Date(a, c-1, d).getTime()); shown = 40; setView('d') };
}
// Sugerencia según la racha. Solo propone subir si la ganancia acumulada cubre la pérdida de ese nivel.
function advice(S, cost, left){
  const net = bank()-acc.banco, w = S.last === 'g' ? S.run : 0, l = S.last === 'p' ? S.run : 0;
  if (isF() && !cap()) return {t:'Rebasaste la pérdida máxima de esta cuenta. Confírmalo con tu empresa.'};
  if (isD() && -net >= acc.banco*rules().total/100-.005) return {t:'Llegaste a la pérdida máxima total: perdiste la demo. Revisa qué pasó y reiníciala al final de esta pantalla.'};
  if (left <= .005) return {t:'Llegaste a tu pérdida máxima de hoy. Lo mejor es parar y volver mañana.'};
  if (l >= 2) return {n:0, t:`Llevas ${l} pérdidas seguidas. Quédate en Conservador hasta que vuelvas a ganar.`};
  const want = w >= 5 && S.t.length >= 10 && S.wr >= 50 ? 2 : w >= 3 ? 1 : 0; let n = want;
  while (n && (cost(n) > net+.005 || cost(n) > left+.005)) n--;
  if (n) return {n, t:`Llevas ${w} ganadas seguidas y ${usd(net)} de ganancia. Si quieres, puedes subir a ${LEVELS[n]}: si pierdes ${usd(cost(n))}, tu saldo sigue arriba del inicial. La racha no asegura la siguiente.`};
  if (want) return {n:0, t:`Llevas ${w} ganadas seguidas, pero tu ganancia todavía no cubre una pérdida más grande. Sigue en Conservador.`};
  return {n:0, t:w ? `Llevas ${w} ${w === 1 ? 'ganada' : 'ganadas seguidas'}. Sigue en Conservador; con 3 seguidas puedes pensar en Mediano.` : 'Empieza en Conservador. Con 3 ganadas seguidas puedes pensar en Mediano, y con 5 en Extremo.'};
}
const openTrade = () => items.find(i => i.id === sel && i.type === 'trade' && !i.fin) || [...items].reverse().find(i => i.type === 'trade' && !i.fin);
const costOf = op => n => op ? plan(op, n).risk : n === 3 && isF() ? leftToday(stats()) : cap()*pctOf(n)/100;
const leftToday = S => isF() ? prop().left : (bank()-S.today)*rules().dia/100+S.today;
const toss = () => crypto.getRandomValues(new Uint8Array(1))[0] & 1 ? 'a' : 'c';
let flip = ''; // '' sin lanzar, 'a' cayó all in, 'c' cayó conservador
function drawFlip(){
  const B = cap(), on = acc.nivel === 3, op = openTrade(), risk = costOf(op)(3);
  $('flip-t').textContent = on ? `All in activo para tu próxima operación. Si toca el stop pierdes ${usd(risk)} de ${usd(B)}. Al cerrarla vuelves a Conservador.` : flip === 'a' ? `Cayó all in. Si toca el stop pierdes ${usd(risk)} de tus ${usd(B)}. Tú decides si lo usas.` : flip === 'c' ? 'Cayó conservador. Ya quedó puesto.' : `Mitad y mitad: puede caer all in, donde arriesgas ${isF() ? 'todo el margen que te queda hoy' : 'todo tu banco'}, o conservador. Es puro azar, no sabe nada del mercado.`;
  $('flip-b').hidden = on || flip === 'a'; $('flip-b').textContent = flip ? 'Lanzar otra vez' : 'Lanzar moneda'; $('flip-y').hidden = on || flip !== 'a'; $('flip-n').hidden = !on && flip !== 'a'; $('flip-n').textContent = on ? 'Quitar all in' : 'Mejor conservador';
}
$('flip-b').onclick = async () => {
  if (!(cap() > 0)) return say('Ya no tienes margen en esta cuenta'); $('flip-b').disabled = true; const c = $('coin'); c.classList.remove('go'); void c.offsetWidth; c.classList.add('go'); $('flip-t').textContent = 'Girando';
  await new Promise(r => setTimeout(r, matchMedia('(prefers-reduced-motion:reduce)').matches ? 200 : 1200));
  flip = toss(); $('flip-b').disabled = false; if (flip === 'c') setAcc({nivel:0}); drawRisk();
};
$('flip-y').onclick = () => { flip = ''; setAcc({nivel:3}); drawRisk() };
$('flip-n').onclick = () => { flip = ''; setAcc({nivel:0}); drawRisk() };
$('r-auto').onclick = () => { const R = rules(); setAcc(acc.auto ? {auto:false, niveles:R.niveles, ...(isF() ? {} : {dia:R.dia, total:R.total})} : {auto:true}); drawRisk() };
$('adv-b').onclick = e => { flip = ''; setAcc({nivel:+e.currentTarget.dataset.n}); drawRisk(); say(LEVELS[acc.nivel]+' aplicado a tus operaciones abiertas') };
function range(op, B){ // lo menos y lo más que aguanta el banco con ese stop
  const one = Math.abs(op.a.p-op.s)*acc.lote*acc.paso, k = Math.min(Math.floor(B/one+1e-9), acc.tope ? Math.floor(acc.tope/acc.paso) : Infinity);
  return k < 1 ? `${isF() ? 'Tu margen' : 'Tu banco'} no alcanza para ${lots(acc.paso*acc.lote)} con ese stop: acércalo a menos de ${usd(Math.max(0,B)/acc.paso/acc.lote)}.` : `Con ese stop, el mínimo son ${lots(acc.paso*acc.lote)} y el máximo ${lots(k*acc.paso*acc.lote)}, donde perderías ${usd(k*one)}.`;
}
function drawRisk(){
  if ($('vr').contains(document.activeElement) && document.activeElement.matches('input')) return;
  partShow(); const F = isF(), B = cap(), S = stats(), op = openTrade(), left = leftToday(S), R = rules(), A = advice(S, costOf(op), left);
  $('adv-t').textContent = A.t; $('adv-b').hidden = A.n === undefined || A.n === acc.nivel; $('adv-b').textContent = 'Usar '+LEVELS[A.n || 0]; $('adv-b').dataset.n = A.n || 0;
  const ids = F && goal(0) || acc.nivel === 4 ? [0,4,1,2] : [0,1,2];
  $('r-auto').setAttribute('aria-pressed', acc.auto); $('r-autot').textContent = acc.auto ? `${F ? 'Para un margen de' : 'Para'} ${usd(B)}: ${ids.map(i => R.niveles[i]).join(' %, ')} %` : 'Apagado: usas tus propios porcentajes'; drawFlip();
  $('r-banco').value = money(acc.banco); for (const k of ['meta','dia','total','lote','paso']) $('r-'+k).value = F && 'meta dia total'.includes(k) ? money(acc[k]) : R[k] ?? acc[k];
  const nb = F && !acc.btc, gq = F && !!goal(0); $('r-nt').textContent = gq ? '¿En cuánto tiempo quieres pasarla?' : 'Nivel de riesgo'; $('r-ntt').hidden = !gq; $('r-new').textContent = isD() ? 'Reiniciar demo' : 'Quitar esta cuenta'; delete $('r-new').dataset.si;
  for (const e of $('vr').querySelectorAll('.pf')) e.hidden = !F || e.classList.contains('fo') && !acc.fond; for (const e of $('vr').querySelectorAll('.bt')) e.hidden = nb || e.classList.contains('pf') && !F; $('r-nb').hidden = !nb; $('r-new').hidden = !F && !isD(); for (const e of $('vr').querySelectorAll('.u')) e.textContent = F ? '$' : '%';
  if (F){ $('r-cons').value = acc.cons; $('r-tope').value = acc.tope; $('r-ret').value = money(acc.retiros); $('r-nombre').value = acc.nombre; $('r-max').textContent = acc.maxt ? 'Tu cuenta permite '+acc.maxt+(acc.btc ? '. Bitcoin tiene su propio tope' : '') : 'Pon 0 si no quieres límite'; $('r-sigue').setAttribute('aria-pressed', acc.sigue) }
  for (const e of $('vr').querySelectorAll('.dmo')) e.hidden = !isD(); if (isD()){ $('r-spread').value = money(acc.spread); $('r-apal').value = acc.apal }
  const tx = (id, p, f) => $(id).textContent = F ? f : p; tx('r-bt','Banco inicial','Tamaño de la cuenta'); tx('r-at','Ajustar a mi banco','Niveles sugeridos'); tx('r-metat','Sobre tu banco inicial','Lo que debes ganar para pasar'); tx('r-diat','Sobre lo que tenías al empezar el día','Pon 0 si tu cuenta no la tiene'); tx('r-totalt','Lo más que puede bajar tu cuenta','Si la rebasas, pierdes la cuenta');
  tx('r-lt','BTC por lote','BTC por contrato'); tx('r-ltt','En tu MetaTrader, 1 lote es 1 BTC','El Micro Bitcoin (MBT) es de 0.1'); tx('r-pt','Lote mínimo','Contrato mínimo'); tx('r-ptt','El lotaje sube de este tanto en este tanto','Los futuros van de 1 en 1');
  const now = bank(); $('r-now').textContent = 'Hoy tienes '+(now < 0 ? '−' : '')+usd(now)+(F ? '. Te quedan '+usd(B)+' antes de perder la cuenta' : ' con los resultados de tu diario');
  $('lvls').innerHTML = ids.map(i => { const l = LEVELS[i], r = Math.max(0,B)*R.niveles[i]/100, p = op && plan(op, i), gl = goal(i);
    return `<div class="lvl"><button data-i="${i}" aria-pressed="${i === acc.nivel}"><b>${gl ? gl.name+', '+l.toLowerCase() : l}</b>${gl ? `<span>${gl.days ? `Busca ${usd(gl.day)} por día durante ${gl.days} días hábiles. Con relación 1:2 son unas ${gl.wins} ganadas limpias` : 'Se acabó el plazo. Tócalo para empezar de nuevo'}.</span>` : ''}<span>${nb ? `Arriesgas ${usd(r)} por operación` : p ? `Pierdes ${usd(p.risk)} o ganas ${usd(p.gain)}, con ${lots(p.q)}${p.over ? '. <b class="neg" style="font-size:14px">Es el '+(F ? 'contrato' : 'lote')+' mínimo y pasa de los '+usd(p.max)+' de este nivel</b>' : ''}` : `Arriesgas ${usd(r)}. Con ${lots(acc.paso*acc.lote)}, tu stop puede estar hasta a ${usd(r/acc.paso/acc.lote)} de la entrada`}. ${gl ? `${gl.stops} stops de ${usd(gl.risk)} queman la cuenta` : `Con 5 pérdidas seguidas ${F ? 'te quedaría un margen de' : 'quedarías en'} ${usd(p?.over ? Math.max(0, B-5*p.risk) : Math.max(0,B)*(1-R.niveles[i]/100)**5)}`}${F && B && (p ? p.risk : r) >= B-.005 ? '. <b class="neg" style="font-size:14px">Si toca el stop, pierdes la cuenta</b>' : (p ? p.risk : r) > left+.005 ? '. <b class="neg" style="font-size:14px">Pasa tu límite de hoy</b>' : ''}</span></button><input data-i="${i}" inputmode="decimal" autocomplete="off" aria-label="Porcentaje de ${l}" value="${R.niveles[i]}"><b>%</b></div>` }).join('');
  $('r-op').textContent = op ? `Calculado con tu ${op.b.p > op.a.p ? 'compra' : 'venta'} en ${money(op.a.p)}. Stop a ${usd(op.a.p-op.s)}, ${Math.round(Math.abs(op.a.p-op.s)*100).toLocaleString('es-MX')} puntos.${F ? '' : ` Posición de ${usd(plan(op).q*op.a.p)}, necesitas apalancamiento de ${B > 0 ? Math.max(1, plan(op).q*op.a.p/B).toFixed(1) : '–'}x.`} ${range(op, B)}` : 'Pon una operación en el gráfico para ver el lotaje de cada nivel.';
  $('r-add').textContent = op ? 'Ver en el gráfico' : 'Poner operación en el gráfico'; $('r-add').onclick = async () => { await tab(false); if (op) goTo(op.id); else setTool('trade') };
}
$('lvls').onclick = e => { const b = e.target.closest('button'); if (b){ flip = ''; { const i = +b.dataset.i, gl = goal(i); setAcc({nivel:i, ...(gl && !gl.days ? {ini:Date.now()} : {})}) } drawRisk(); say(LEVELS[acc.nivel]+' aplicado a tus operaciones abiertas') } };
$('vr').onchange = e => { const t = e.target, v = num(t.value); const R = rules(), own = {auto:false, niveles:R.niveles, ...(isF() ? {} : {dia:R.dia, total:R.total})}, k = t.id.slice(2);
  if (k === 'nombre'){ setAcc({nombre:t.value.trim() || acc.nombre}); return void draw() }
  setAcc(t.dataset.i ? {...own, niveles:R.niveles.map((o,i) => i === +t.dataset.i ? v : o)} : {...(!isF() && (k === 'dia' || k === 'total') ? own : {}), [k === 'ret' ? 'retiros' : k]:v}); t.blur(); draw() };
$('vr').onkeydown = e => { if (e.key === 'Enter' && e.target.matches('input')) e.target.blur() };
addEventListener('resize', () => { if (part === 'e' && !$('diary').hidden) draw() });
/* ---------- Day trading: notas y capturas, guardadas en IndexedDB ---------- */
const el = (tag, o = {}, ...kids) => { const e = Object.assign(document.createElement(tag), o); e.append(...kids); return e };
let base = null, notes = [], shown = 40, urls = [], dayDrawn = '', cur = null;
const idb = q => new Promise((ok, no) => { q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error) });
const ready = (async () => {
  const q = indexedDB.open('btc-diario', 1); q.onupgradeneeded = () => q.result.createObjectStore('notas', {keyPath:'id'});
  base = await idb(q); notes = await idb(base.transaction('notas').objectStore('notas').getAll());
})().catch(() => say('Este navegador no permite guardar notas'));
function write(f){ return new Promise((ok, no) => { const t = base.transaction('notas','readwrite'); f(t.objectStore('notas')); t.oncomplete = ok; t.onerror = t.onabort = () => no(t.error) }) }
async function keep(n){ try { await write(s => s.put(n)); later(); dirty = true; return true } catch { say('No se pudo guardar la nota. Puede faltar espacio en el dispositivo'); return false } }
const two = n => String(n).padStart(2,'0');
const dayKey = t => { const d = new Date(t); return d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate()) };
const hour = t => { const d = new Date(t); return two(d.getHours())+':'+two(d.getMinutes()) };
const longDay = t => new Date(t).toLocaleDateString('es-MX', {weekday:'long', day:'numeric', month:'long', year:'numeric'});
function dayName(t){ const d = new Date(), k = dayKey(t); if (k === dayKey(d)) return 'Hoy'; d.setDate(d.getDate()-1); return k === dayKey(d) ? 'Ayer' : '' }
const label = id => TFS.find(x => x[0] === id)?.[1] || '';
const fresh = () => { const at = Date.now(); return {id:at.toString(36)+Math.random().toString(36).slice(2,8), at, mod:at, tf:tf[0], price:bars[bars.length-1]?.close || 0, text:'', img:null, pic:false, pie:'', mas:[], fuera:[], cita:'', res:'', cta:myId(), monto:0, riesgo:0} };
// resultado de la operación: 'g' ganada, 'p' perdida, '' sin marcar
const cleanRes = v => v === 'g' || v === 'p' ? v : '';
const cleanUsd = v => Number.isFinite(+v) && +v > 0 ? Math.min(Math.round(+v*100)/100, 1e9) : 0;
const RES = [['g','Ganada'],['p','Perdida']];
const live = () => notes.filter(n => !n.del && !n.borr), drafts = () => notes.filter(n => n.borr && !n.del); // borr: borrador, solo vive en este dispositivo; de: nota que edita

/* Un post puede tener varias capturas. La primera vive en la nota (img, tf, pie) y las demás en mas: {k, tf, price, at, t, img}.
   fuera guarda las que se quitaron, para que otro dispositivo no las regrese. */
const okK = k => /^[a-z0-9]{1,12}$/.test(k), MAXPIC = 10;
const cleanMas = a => (Array.isArray(a) ? a : []).filter(m => m && okK(m.k) && m.k !== '0' && Number.isFinite(m.at)).slice(0, MAXPIC-1).map(m => ({k:m.k, tf:String(m.tf), price:+m.price || 0, at:m.at, t:String(m.t || ''), img:m.img instanceof Blob ? m.img : null}));
const cleanOut = a => (Array.isArray(a) ? a : []).filter(k => typeof k === 'string' && okK(k)).slice(0, 200);
const cleanId = v => typeof v === 'string' && /^[a-z0-9]{1,40}$/i.test(v) ? v : '';
const picPath = (n, k) => `capturas/${n.id}${k === '0' ? '' : '-'+k}.jpg`;
const slides = n => [...(n.pic || n.img ? [{k:'0', tf:n.tf, at:n.at, img:n.img, t:n.pie || ''}] : []), ...(n.mas || [])];
const setPie = (n, k, v) => { if (k === '0') n.pie = v; else { const m = n.mas.find(m => m.k === k); if (m) m.t = v } n.mod = Date.now() };
function joinPics(v, o){ // une las capturas de dos versiones de la misma nota; true si v ganó alguna
  v.fuera = [...new Set([...v.fuera, ...(o?.fuera || [])])]; let more = false;
  for (const m of o?.mas || []){ const x = v.mas.find(i => i.k === m.k); if (x) x.img ||= m.img; else if (!v.fuera.includes(m.k) && v.mas.length < MAXPIC-1){ v.mas.push({...m}); more = true } }
  v.mas = v.mas.filter(m => !v.fuera.includes(m.k)).sort((a,b) => a.at-b.at); return more;
}
let post = store.get('post', null), curK = '0'; // post abierto: las siguientes capturas se le agregan
const postNote = () => { const n = post && Date.now()-post.t < 432e5 && drafts().find(n => n.id === post.id); return n || null };
function setPost(id, move){ post = id ? {id, t:Date.now(), move:!!move} : null; store.set('post', post); postUi() }
// El post abierto solo se nota por un numerito en el botón Captura; el gráfico queda libre
function postUi(){ const n = postNote(), c = n ? slides(n).length : 0; $('post').hidden = !c; $('post').textContent = c; $('shot').setAttribute('aria-label', c ? `Captura. Llevas ${c} en tu borrador` : 'Captura') }
ready.then(postUi);
async function shoot(n){
  const c = chart.takeScreenshot(), k = c.width/$('chart').clientWidth, h = Math.round(34*k);
  const o = document.createElement('canvas'); o.width = c.width; o.height = c.height+h; const x = o.getContext('2d');
  x.fillStyle = look.bg; x.fillRect(0,0,o.width,o.height); x.drawImage(c,0,h); x.drawImage(cv,0,h,c.width,c.height);
  x.fillStyle = ink(); x.font = `600 ${14*k}px Inter,system-ui,sans-serif`; x.textBaseline = 'middle';
  x.fillText('BTC/USDT   '+label(n.tf)+'   '+money(n.price)+'   '+dayKey(n.at)+' '+hour(n.at), 10*k, h/2, o.width-20*k);
  return new Promise(r => o.toBlob(r, 'image/jpeg', .9));
}
let shooting = false;
async function snap(more){
  await ready; if (!base) return say('Este navegador no permite guardar notas');
  if (shooting) return; shooting = true; try { for (let i = 0; i < 30 && !bars.length; i++) await new Promise(r => setTimeout(r, 200)); if (bars.length) await new Promise(r => setTimeout(r, 60)) } finally { shooting = false }
  if (!bars.length) return say('Espera a que cargue el gráfico');
  panel(false); lookPanel(false); if (tool) setTool(''); sel = null; ui(); render();
  const f = {...fresh(), ...more}, old = more ? null : postNote(); f.img = await shoot(f); f.pic = !!f.img; if (!f.img) return false;
  let n = f; curK = '0';
  if (old){
    if (slides(old).length >= MAXPIC) return say('Este post ya tiene 10 capturas. Publícalo para empezar otro');
    n = old; const was = {...n, mas:[...(n.mas || [])]};
    if (!slides(n).length && !(n.fuera || []).includes('0')) Object.assign(n, {img:f.img, pic:true, tf:f.tf, price:f.price});
    else { if (post.move && slides(n).length === 1 && !n.pie && n.text){ n.pie = n.text; n.text = '' } curK = f.id.slice(-8); n.mas = [...(n.mas || []), {k:curK, tf:f.tf, price:f.price, at:f.at, t:'', img:f.img}] }
    n.mod = Date.now(); if (!await keep(n)){ Object.assign(n, was); return false } setPost(n.id);
  } else { n.borr = true; if (!await keep(n)) return false; notes.push(n) }
  cur = n; navigator.storage?.persist?.().catch(() => {}); const c = slides(n).length;
  $('nt').textContent = c > 1 ? 'Captura '+c+' de tu post' : 'Captura lista'; $('nx').placeholder = c > 1 ? '¿Qué ves en '+label(f.tf)+'?' : '¿Qué pasó? Por qué entraste, qué viste, qué aprendiste'; $('no').hidden = c >= MAXPIC;
  $('nx').value = curText(); $('nr').replaceChildren(...(n.de ? [] : [marker(n)])); $('n1').hidden = false; $('n2').hidden = true; URL.revokeObjectURL($('ni').src); $('ni').src = URL.createObjectURL(f.img); $('nd').showModal(); return true;
}
const own = n => curK === '0' && !n.cita && !n.de; // en una captura suelta, la narración es el texto de la nota
const curText = () => own(cur) ? cur.text : curK === '0' ? cur.pie || '' : cur.mas.find(m => m.k === curK)?.t || '';
function putText(n, v){ if (own(n)){ n.text = v; n.mod = Date.now() } else setPie(n, curK, v) }
$('no').onclick = $('np-a').onclick = () => { const n = cur, two = !$('n1').hidden; if (two) putText(n, $('nx').value.trim()); keep(n); setPost(n.id, !n.cita && !n.de); quiet = true; $('nd').close(); if (!$('diary').hidden) tab(false); const c = slides(n).length; say((c ? c === 1 ? 'Llevas 1 captura. ' : `Llevas ${c} capturas. ` : '')+'Cambia de temporalidad y toca Captura') };
// Revisión antes de publicar: nada entra al diario hasta confirmar
let quiet = false, dUrls = [];
function review(n, edit = false){
  cur = n; curK = ''; if (!slides(n).length) edit = true; dUrls.forEach(u => URL.revokeObjectURL(u)); dUrls = [];
  $('n1').hidden = true; $('n2').hidden = false; $('nt').textContent = edit ? 'Editar publicación' : 'Así quedará tu post';
  const g = gallery(n, edit, dUrls, () => review(n, true)); let t;
  if (edit){ const x = el('textarea', {value:n.text, className:'gen', placeholder:n.cita ? '¿Qué pasó después? Escribe sobre esta publicación' : 'Nota general del post (opcional)', oninput:() => { clearTimeout(t); n.text = x.value; $('np-ok').disabled = !slides(n).length && !n.text.trim(); t = setTimeout(() => keep(n), 400) }}); x.setAttribute('aria-label','Nota general del post'); $('np').replaceChildren(g, x, ...quote(n, false)); if (n.cita && !n.text) x.focus() }
  else $('np').replaceChildren(g, ...(n.text ? [el('p', {className:'nar', textContent:n.text})] : []), ...quote(n, false), ...(n.de ? [] : [marker(n)]));
  $('np-ok').textContent = n.de ? 'Confirmar cambios' : 'Confirmar y publicar'; $('np-ok').disabled = !slides(n).length && !n.text.trim(); $('np-e').textContent = edit ? 'Ver cómo queda' : 'Editar'; $('np-e').onclick = () => review(n, !edit); $('np-a').hidden = slides(n).length >= MAXPIC; $('np-a').textContent = slides(n).length ? 'Agregar otra temporalidad' : 'Agregar captura'; if (n.cita && !n.de && edit) $('nt').textContent = 'Citar publicación';
  delete $('np-x').dataset.si; $('np-x').textContent = n.de ? 'Cancelar cambios' : 'Descartar'; if (!$('nd').open) $('nd').showModal(); $('nd').scrollTop = 0;
}
async function drop(n){ try { await write(s => s.delete(n.id)) } catch {} notes = notes.filter(i => i !== n); if (post?.id === n.id) setPost(null) }
async function discard(n){ // si venía de cerrar una operación, la vuelve a abrir
  await drop(n); if (n.op && items.some(i => i.id === n.op && i.fin)){ const was = sel; sel = n.op; change(d => { delete d.fin }); sel = was; ui() } if (!$('diary').hidden) draw();
}
$('np-x').onclick = async e => { const b = e.currentTarget, n = cur; if (!b.dataset.si){ b.dataset.si = 1; b.textContent = 'Sí, '+(n.de ? 'cancelar' : 'descartar'); return } quiet = true; $('nd').close(); await discard(n); say(n.de ? 'Tu publicación quedó como estaba' : 'Borrador descartado') };
$('np-ok').onclick = async () => {
  const n = cur, o = n.de && live().find(i => i.id === n.de); let done = n; if (post?.id === n.id) setPost(null);
  if (o){ const was = {...o}; joinPics(n, {mas:o.mas || [], fuera:o.fuera || []}); Object.assign(o, {text:n.text, pie:n.pie || '', mas:n.mas, fuera:n.fuera, tf:n.tf, price:n.price, img:n.fuera.includes('0') ? null : n.img || o.img, pic:!n.fuera.includes('0') && !!(n.pic || o.pic), mod:Date.now()}); if (!await keep(o)) return void Object.assign(o, was); done = o; await drop(n) }
  else { const was = {...n}; delete n.borr; delete n.de; delete n.op; n.mod = Date.now(); if (!await keep(n)) return void Object.assign(n, was) }
  quiet = true; $('nd').close(); if (!$('diary').hidden) draw(); published(done, !!o);
};
// Citar: una publicación nueva que lleva dentro a otra
const when = t => { const d = dayName(t); return (d || new Date(t).toLocaleDateString('es-MX', {day:'numeric', month:'short', year:'numeric'}))+', '+hour(t) };
function quote(n, link = true){
  if (!n.cita) return []; const o = live().find(i => i.id === n.cita); if (!o) return [el('div', {className:'qo nada', textContent:'La publicación citada ya no existe.'})];
  const s = slides(o), f = s.find(i => i.img), t = o.text || s.map(i => i.t).filter(Boolean).join(' / '), b = el(link ? 'button' : 'div', {className:'qo'});
  if (f){ const u = URL.createObjectURL(f.img); (link ? urls : dUrls).push(u); b.append(el('img', {src:u, alt:''})) }
  b.append(el('div', {}, el('b', {textContent:when(o.at)}), el('span', {textContent:[s.map(i => label(i.tf)).join(', '), o.res === 'g' ? 'Ganada' : o.res === 'p' ? 'Perdida' : ''].filter(Boolean).join('. ')}), el('p', {textContent:t || 'Sin texto'})));
  if (link){ b.setAttribute('aria-label', 'Ver la publicación citada de '+when(o.at)); b.onclick = () => jump(o.id) } return [b];
}
function jump(id){ // lleva a otra publicación del hilo
  $('q').value = ''; const i = live().sort((a,b) => b.at-a.at).findIndex(n => n.id === id); if (i < 0) return; shown = Math.max(shown, i+10); if (part !== 'd') setView('d'); else draw();
  const a = document.querySelector(`article[data-id="${id}"]`); a?.scrollIntoView({block:'start'}); a?.classList.add('hi'); setTimeout(() => a?.classList.remove('hi'), 1600);
}
async function quoteNote(n){ const d = {...fresh(), borr:true, cita:n.id, cta:cleanCta(n.cta)}; if (!await keep(d)) return; notes.push(d); review(d, true) }
async function editNote(n){ // trabaja sobre una copia; la original no cambia hasta confirmar
  let d = drafts().find(i => i.de === n.id);
  if (!d){ d = {...n, id:fresh().id, borr:true, de:n.id, mas:(n.mas || []).map(m => ({...m})), fuera:[...(n.fuera || [])]}; if (!await keep(d)) return; notes.push(d) } review(d, true);
}

$('shot').onclick = async () => { if (!$('diary').hidden) await tab(false); snap() };
$('ns').onclick = async () => { putText(cur, $('nx').value.trim()); if (await keep(cur)) review(cur) };
function published(cur, edited){ { const S = stats(), A = cleanCta(cur?.cta) === myId() && (cur?.res || S.run) ? advice(S, costOf(openTrade()), leftToday(S)) : {}; const pc = cta(cleanCta(cur?.cta)), al = pc && cur.res ? light(pc) : null; say(al && al.k !== 'ok' ? `${pc.nombre}. ${al.t}` : isD() && cleanCta(cur?.cta) === 'd' && A.n === undefined && A.t?.includes('perdiste la demo') ? 'Publicado. Llegaste a la pérdida máxima total de tu demo' : rank(A.n) > rank(acc.nivel) ? `Publicado. Llevas ${S.run} ganadas: mira la recomendación en Riesgo` : A.n === undefined && A.t ? 'Publicado. Llegaste a tu pérdida máxima de hoy' : edited ? 'Cambios publicados' : 'Publicado en Day trading') } }
$('nl').onclick = () => { $('nd').close(); setPost(null) }; // la siguiente captura empieza otro post
// Si la ventana se cierra de otra forma, lo escrito tampoco se pierde.
$('nd').addEventListener('close', () => { const t = $('nx').value.trim(), n = cur; clearTimeout(nxT); if (cur && curK && t !== curText()){ putText(cur, t); keep(cur) } cur = null; if (n && !quiet) say('Quedó como borrador en Day trading'); quiet = false; if (!$('diary').hidden) draw() });
let nxT; $('nx').oninput = () => { clearTimeout(nxT); const n = cur; nxT = setTimeout(() => { if (n !== cur || !n || !curK) return; putText(n, $('nx').value); keep(n) }, 400) };

function marker(n, after){
  const box = el('div', {className:'res'}), bs = RES.map(([v,t]) => el('button', {textContent:t})); box.setAttribute('role','group'); box.setAttribute('aria-label','Resultado');
  const show = () => bs.forEach((b,i) => b.setAttribute('aria-pressed', n.res === RES[i][0]));
  bs.forEach((b,i) => b.onclick = async () => { const was = n.res || ''; n.res = was === RES[i][0] ? '' : RES[i][0]; n.mod = Date.now(); show(); if (!await keep(n)){ n.res = was; show() } after?.() });
  const cap = el('span'), inp = el('input', {type:'text', inputMode:'decimal', placeholder:'0.00', autocomplete:'off', value:n.monto ? money(n.monto) : ''});
  const paintAmt = () => cap.textContent = n.res === 'g' ? 'Ganaste $' : n.res === 'p' ? 'Perdiste $' : 'Monto $. Elige ganada o perdida para contarlo';
  inp.onchange = async () => { n.monto = cleanUsd(num(inp.value)); n.mod = Date.now(); inp.value = n.monto ? money(n.monto) : ''; await keep(n); after?.() };
  inp.onkeydown = e => { if (e.key === 'Enter') inp.blur() };
  box.append(...bs); show(); paintAmt(); box.addEventListener('click', paintAmt);  const id = cleanCta(n.cta), op = [['p','Real'], ...(book.demo ? [['d','Demo']] : []), ...book.cuentas.map(c => [c.id, c.nombre]), ['n','Sin cuenta']]; if (!op.some(o => o[0] === id)) op.push([id, id === 'd' ? 'Demo' : 'Cuenta eliminada']);
  const sl = el('select', {onchange:async () => { n.cta = sl.value; n.mod = Date.now(); await keep(n); after?.() }}, ...op.map(([v,t]) => el('option', {value:v, textContent:t}))); sl.value = id;
  return el('div', {className:'mk'}, box, el('label', {className:'amt'}, cap, inp), ...(op.length > 1 ? [el('label', {className:'amt cta'}, el('span', {textContent:'Cuenta'}), sl)] : []));
}
let listed = [];
function dayInfo(k){
  const a = listed.filter(i => dayKey(i.at) === k), c = a.length, w = a.filter(i => i.res === 'g').length, l = a.filter(i => i.res === 'p').length;
  return c+(c === 1 ? ' nota' : ' notas')+(w ? ', '+w+(w === 1 ? ' ganada' : ' ganadas') : '')+(l ? ', '+l+(l === 1 ? ' perdida' : ' perdidas') : '')+(a.some(amt) ? ', '+signed(a.reduce((s,i) => s+amt(i), 0)) : '');
}
function gallery(n, edit, bag, again){
  const sl = slides(n), many = sl.length > 1, row = el('div', {className:'car', tabIndex:many ? 0 : -1}), dots = el('div', {className:'dots'}), num = el('span', {className:'num'});
  for (const s of sl){
    const f = el('figure'), l = label(s.tf);
    if (s.img){ const u = URL.createObjectURL(s.img); bag.push(u); const b = el('button', {className:'pic'}, el('img', {src:u, alt:'Captura del gráfico de '+l, loading:'lazy'})); b.setAttribute('aria-label','Ampliar captura de '+l); b.onclick = () => { $('fi').src = u; $('full').showModal() }; f.append(b) }
    else f.append(el('p', {className:'nada', textContent:'La captura todavía no se ha descargado.'}));
    if (!edit){ if (many || s.t) f.append(el('figcaption', {}, el('b', {textContent:l})), ...(s.t ? [el('p', {className:'nar', textContent:s.t})] : [])) }
    else { const t = el('textarea', {className:'pie', value:s.t, placeholder:'¿Qué ves en '+l+'?', rows:1}); t.setAttribute('aria-label','Texto de la captura de '+l); let w;
      const put = async () => { clearTimeout(w); if (t.value === s.t) return; s.t = t.value; setPie(n, s.k, t.value); if (!await keep(n)) say('No se pudo guardar el texto') }; t.oninput = () => { clearTimeout(w); w = setTimeout(put, 400) }; t.onblur = put;
      const q = el('button', {className:'qt', textContent:'Quitar'}); q.onclick = async () => { if (!q.dataset.si){ q.dataset.si = 1; q.textContent = 'Sí, quitar'; setTimeout(() => { delete q.dataset.si; q.textContent = 'Quitar' }, 4000); return }
        t.onblur = null; clearTimeout(w); n.fuera = [...(n.fuera || []), s.k]; if (s.k === '0') Object.assign(n, {img:null, pic:false, pie:''}); else n.mas = n.mas.filter(m => m.k !== s.k); n.mod = Date.now(); await keep(n); postUi(); again() };
      f.append(el('figcaption', {}, el('b', {textContent:l}), q), t) }
    row.append(f); dots.append(el('i'));
  }
  const move = d => row.scrollBy({left:d*row.clientWidth, behavior:'smooth'}), arr = (t, d, p) => { const b = el('button', {className:'arr', innerHTML:`<svg viewBox="0 0 24 24"><path d="${p}"/></svg>`, onclick:() => move(d)}); b.setAttribute('aria-label', t); return b };
  const pv = arr('Captura anterior', -1, 'm15 5-7 7 7 7'), nx = arr('Captura siguiente', 1, 'm9 5 7 7-7 7');
  const paint = () => { const i = Math.max(0, Math.min(sl.length-1, Math.round(row.scrollLeft/(row.clientWidth || 1)))); [...dots.children].forEach((d,j) => d.className = j === i ? 'on' : ''); num.textContent = (i+1)+' de '+sl.length; pv.disabled = !i; nx.disabled = i === sl.length-1 };
  if (many){ row.onscroll = paint; paint() }
  return el('div', {className:'gal'+(sl.length ? '' : ' no')}, ...(sl.length ? [row] : []), ...(many ? [el('div', {className:'gx'}, pv, dots, num, nx)] : []));
}
function card(n){
  const st = el('span', {role:'status'}), box = el('textarea', {value:n.text, placeholder:'¿Qué pasó?', id:'n-'+n.id}); box.setAttribute('aria-label', 'Nota de las '+hour(n.at));
  let t; const put = async () => { clearTimeout(t); if (box.value === n.text) return; n.text = box.value; n.mod = Date.now(); st.textContent = await keep(n) ? 'Guardado' : 'Sin guardar' };
  box.oninput = () => { st.textContent = 'Guardando'; clearTimeout(t); t = setTimeout(put, 400) }; box.onblur = put;
  const no = el('button', {textContent:'No', hidden:true}), x = el('button', {textContent:'Borrar'});
  no.onclick = () => { no.hidden = true; x.textContent = 'Borrar' };
  x.onclick = async () => { if (no.hidden){ no.hidden = false; x.textContent = 'Sí, borrar'; return }
    clearTimeout(t); box.onblur = null; const was = {...n}; Object.assign(n, {del:true, mod:Date.now(), fuera:[...(n.fuera || []), ...slides(n).map(s => s.k)], text:'', pie:'', img:null, pic:false, mas:[]}); if (!await keep(n)) Object.assign(n, was, {del:false}); postUi(); draw() };
  const sl = slides(n), a = el('article', {}, el('div', {className:'meta'}, el('b', {textContent:hour(n.at)}), el('span', {textContent:sl.length ? sl.map(s => label(s.tf)).join(', ') : 'Nota'}), el('span', {textContent:n.price ? money(n.price) : ''}), st, el('div', {className:'ac'}, x, no)));
  const cit = live().filter(i => i.cita === n.id).sort((x,y) => x.at-y.at), qb = el('button', {textContent:'Citar', onclick:() => quoteNote(n)}); x.before(qb);
  a.dataset.id = n.id; if (sl.length){ const e = el('button', {textContent:drafts().some(i => i.de === n.id) ? 'Seguir editando' : 'Editar', onclick:() => editNote(n)}); x.before(e); a.append(gallery(n, false, urls)) }
  a.append(sl.length ? el('p', {className:'nar gen', textContent:n.text, hidden:!n.text}) : box, ...quote(n), ...(cit.length ? [el('div', {className:'ci'}, el('span', {textContent:'Citada en'}), ...cit.map(i => el('button', {textContent:when(i.at), onclick:() => jump(i.id)})))] : []), marker(n, () => { const h = document.getElementById('d-'+dayKey(n.at)); if (h) h.textContent = h.dataset.l+dayInfo(dayKey(n.at)) })); return a;
}
function drawNone(){ $('ve').hidden = $('vr').hidden = $('vl').hidden = true; $('vf').hidden = false; $('vf').innerHTML = '<p class="nada">No tienes una cuenta elegida. Toca Real, Demo o Fondeo aquí arriba para ver sus estadísticas, su calendario y sus reglas.</p>' }
const plain = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
function draw(){
  drawCt(); if (part !== 'd') return void (stale = false, dayDrawn = dayKey(Date.now()), setup || book.usa === 'f' && !isF() ? drawSetup() : isN() ? drawNone() : part === 'e' ? drawStats() : drawRisk());
  const old = urls; urls = []; stale = false; dayDrawn = dayKey(Date.now());
  const q = plain($('q').value.trim()), all = live().filter(n => !q || plain(n.text+' '+slides(n).map(s => s.t+' '+label(s.tf)).join(' ')+' '+(n.res === 'g' ? 'ganada ' : n.res === 'p' ? 'perdida ' : '')+label(n.tf)+' '+longDay(n.at)+' '+dayName(n.at)).includes(q)).sort((a,b) => b.at-a.at), out = [];
  const dr = q ? [] : drafts().filter(d => !d.de).sort((a,b) => b.at-a.at); if (dr.length) out.push(el('h2', {className:'day'}, dr.length === 1 ? 'Borrador ' : 'Borradores ', el('span', {textContent:'Sin publicar, solo en este dispositivo'})), ...dr.map(d => { const s = slides(d); return el('div', {className:'dr'}, el('div', {}, el('b', {textContent:(d.cita ? 'Cita' : '')+(s.length ? (d.cita ? ' con ' : '')+(s.length === 1 ? '1 captura' : s.length+' capturas') : d.cita ? '' : 'Texto')}), el('span', {textContent:[s.map(i => label(i.tf)).join(', '), when(d.at)].filter(Boolean).join('. ')})), el('button', {textContent:'Revisar', onclick:() => review(d, !slides(d).length)})) }));
  listed = all; let k = ''; for (const n of all.slice(0, shown)){
    if (dayKey(n.at) !== k){ k = dayKey(n.at); const d = dayName(n.at), l = longDay(n.at), lead = d ? l+', ' : '';
      const sp = el('span', {id:'d-'+k, textContent:lead+dayInfo(k)}); sp.dataset.l = lead; out.push(el('h2', {className:'day'}, d || l[0].toUpperCase()+l.slice(1), ' ', sp)) }
    out.push(card(n));
  }
  if (!out.length) out.push(el('p', {className:'nada', textContent:q ? 'Ninguna nota coincide con la búsqueda.' : 'Aquí se guardan tus notas, separadas por día. En el gráfico toca Captura para guardar una imagen con tus dibujos y escribir qué pasó.'}));
  $('days').replaceChildren(...out); $('more').hidden = all.length <= shown; old.forEach(u => URL.revokeObjectURL(u));
}
async function tab(d){
  if (d){ setTool(''); panel(false); lookPanel(false); await ready; shown = 40; draw() } else document.activeElement?.blur();
  $('diary').hidden = !d; $('wrap').inert = d; document.body.classList.toggle('diary', d); $('td').setAttribute('aria-pressed', d); $('tc').setAttribute('aria-pressed', !d);
}
$('tc').onclick = () => { panel(false); lookPanel(false); tab(false) }; $('td').onclick = () => tab(true);
$('q').oninput = () => { shown = 40; draw() }; $('more').onclick = () => { shown += 40; draw() };
let adding = false;
$('add').onclick = async e => { if (adding) return; adding = true; e.currentTarget.blur(); try { await addNote() } finally { setTimeout(() => adding = false, 500) } };
async function addNote(){ if (!base) return say('Este navegador no permite guardar notas'); const n = fresh(); if (!await keep(n)) return; notes.push(n); $('q').value = ''; draw(); $('n-'+n.id).focus() }
$('fc').onclick = () => $('full').close();
// Al pasar la medianoche, lo de hoy pasa a ser de ayer.
setInterval(() => { if (!$('diary').hidden && (stale || dayDrawn !== dayKey(Date.now())) && !typing()) draw() }, 20000);
addEventListener('visibilitychange', () => { if (document.hidden && document.activeElement?.tagName === 'TEXTAREA') document.activeElement.onblur?.() });

const toData = b => new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = no; f.readAsDataURL(b) });
$('exp').onclick = async () => {
  if (!live().length) return say('Todavía no hay notas que copiar');
  const a = await Promise.all(live().map(async n => ({...n, img:n.img ? await toData(n.img) : null, mas:await Promise.all((n.mas || []).map(async m => ({...m, img:m.img ? await toData(m.img) : null})))})));
  const f = new File([JSON.stringify({app:'btc-diario', v:1, notas:a})], 'day-trading-'+dayKey(Date.now())+'.json', {type:'application/json'});
  if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({files:[f]})) try { await navigator.share({files:[f]}); return } catch (e) { if (e.name === 'AbortError') return }
  const u = URL.createObjectURL(f); el('a', {href:u, download:f.name}).click(); setTimeout(() => URL.revokeObjectURL(u), 60000);
};
$('imp').onclick = () => $('file').click();
$('file').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f || !base) return;
  try {
    const j = JSON.parse(await f.text()); if (j.app !== 'btc-diario' || !Array.isArray(j.notas)) throw 0;
    const got = j.notas.map(n => { if (typeof n.id !== 'string' || !Number.isFinite(n.at)) throw 0; const blob = d => { if (!d) return null; const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(d); if (!m) throw 0; return new Blob([Uint8Array.from(atob(m[1]), c => c.charCodeAt(0))], {type:'image/jpeg'}) }, img = blob(n.img);
      return {id:n.id, at:n.at, mod:+n.mod || n.at, tf:String(n.tf), price:+n.price || 0, text:String(n.text || ''), img, pic:!!img, pie:String(n.pie || ''), mas:cleanMas((Array.isArray(n.mas) ? n.mas : []).map(m => ({...m, img:blob(m?.img)}))), fuera:cleanOut(n.fuera), cita:cleanId(n.cita), res:cleanRes(n.res), cta:cleanCta(n.cta), monto:cleanUsd(n.monto), riesgo:cleanUsd(n.riesgo), tr:cleanTr(n.tr)} });
    // si una nota está en los dos lados, queda la editada más tarde
    const add = got.filter(n => { const o = notes.find(i => i.id === n.id); if (o?.del) n.mod = Date.now(); return !o || o.del || n.mod > o.mod });
    await write(s => add.forEach(n => s.put(n)));
    const ids = new Set(add.map(n => n.id)); notes = [...notes.filter(n => !ids.has(n.id)), ...add]; draw(); later(); say(add.length+(add.length === 1 ? ' nota cargada' : ' notas cargadas'));
  } catch { say('Ese archivo no es una copia válida. No se cambió nada') }
};
/* ---------- Sincronización con un repositorio privado de GitHub ----------
   dibujos.json, notas/<id>.json y capturas/<id>.jpg. En cada nota o dibujo gana el cambio más reciente. */
const REPO = 'grafico-btc-datos';
cloud = store.get('nube', null); let busy = false, again = false, syncT, stale = false;
const saveCloud = () => store.set('nube', cloud);
function later(ms = 3000){ if (!cloud) return; clearTimeout(syncT); syncT = setTimeout(syncNow, ms) }
class Gh extends Error { constructor(code){ super('GitHub '+code); this.code = code } }
async function gh(path, o = {}, token = cloud.token){
  const c = new AbortController(), t = setTimeout(() => c.abort(), 30000);
  try {
    const q = await fetch('https://api.github.com/'+path, {method:o.method || 'GET', cache:'no-store', signal:c.signal,
      headers:{Authorization:'Bearer '+token, Accept:o.raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json'}, body:o.body && JSON.stringify(o.body)});
    if (!q.ok) throw new Gh(q.status);
    return o.raw ? await q.blob() : await q.json();
  } finally { clearTimeout(t) }
}
const at = p => `repos/${cloud.owner}/${REPO}/${p}`;
const readBlob = sha => gh(at('git/blobs/'+sha), {raw:true});
async function putFile(files, path, blob){
  const b64 = (await toData(blob)).split(',')[1];
  const q = await gh(at('contents/'+path), {method:'PUT', body:{message:'Guardar', content:b64, ...(files[path] ? {sha:files[path]} : {})}});
  files[path] = q.content.sha;
}
const asJson = o => new Blob([JSON.stringify(o)], {type:'application/json'});
async function pool(list, f){ const q = [...list]; await Promise.all(Array.from({length:5}, async () => { while (q.length) await f(q.shift()) })) }
const why = e => e.code === 401 ? 'La clave ya no es válida. Crea otra y vuelve a conectar' : e.code === 403 ? 'La clave no tiene permiso para guardar. Revisa Contents: Read and write' :
  e.code === 404 ? 'No se encuentra '+REPO+' con esta clave' : e.code === 409 || e.code === 422 ? 'Terminando de sincronizar' : 'Sin conexión con GitHub. Se guardará aquí y se subirá después';
function syncText(t){ $('ss').textContent = t; $('cm').textContent = t }

async function syncNow(){
  if (!cloud) return; if (busy) return void (again = true);
  busy = true; clearTimeout(syncT); const me = cloud; syncText('Sincronizando');
  try {
    await ready; if (!base) throw Error();
    let tree = []; try { tree = (await gh(at(`git/trees/${encodeURIComponent(cloud.branch)}?recursive=1`))).tree } catch (e) { if (e.code !== 409) throw e } // 409: repositorio aún vacío
    const files = Object.fromEntries(tree.filter(f => f.type === 'blob').map(f => [f.path, f.sha]));
    await syncDrawings(files); if (me !== cloud) return;
    await syncAccount(files); if (me !== cloud) return;
    try { await syncPush(files); cloud.pushErr = '' } catch (e) { if (e instanceof Gh) throw e; cloud.pushErr = String(e.name || 'Error')+': '+String(e.message || '').slice(0,120) } pushUi(); if (me !== cloud) return;
    let changed = false; const byId = new Map(notes.map(n => [n.id, n]));
    await pool(Object.keys(files).filter(p => /^notas\/[a-z0-9]+\.json$/i.test(p)), async p => {
      const id = p.slice(6,-5); if (cloud.sha[p] === files[p] && byId.has(id)) return;
      if (document.activeElement?.closest('article')?.dataset.id === id && typing() || cur?.id === id) return; // se está escribiendo aquí: se une en la siguiente vuelta
      const j = JSON.parse(await (await readBlob(files[p])).text());
      if (me !== cloud || j.id !== id || !Number.isFinite(j.at) || !Number.isFinite(j.mod)) return;
      const n = byId.get(id), jm = {mas:cleanMas(j.mas), fuera:cleanOut(j.fuera)};
      if (!n || j.mod > n.mod){
        const v = {...jm, pie:String(j.pie || ''), cita:cleanId(j.cita), id, at:j.at, mod:j.mod, tf:String(j.tf), price:+j.price || 0, text:String(j.text || ''), pic:!!j.pic, res:cleanRes(j.res), cta:cleanCta(j.cta), monto:cleanUsd(j.monto), riesgo:cleanUsd(j.riesgo), tr:cleanTr(j.tr) || n?.tr || null, del:!!j.del, img:j.del || jm.fuera.includes('0') ? null : n?.img || null};
        if (!v.del && n && !n.del && joinPics(v, n)) v.mod = Date.now();
        await write(s => s.put(v)); if (n) Object.assign(n, v); else { notes.push(v); byId.set(id, v) } changed = true;
      } else if (!n.del && !j.del && n.mod > j.mod){ n.mas ||= []; n.fuera ||= []; if (joinPics(n, jm)){ n.mod = Date.now(); await write(s => s.put(n)); changed = true } }
      cloud.sha[p] = files[p]; cloud.up[id] = Math.max(cloud.up[id] || 0, j.mod);
    });
    await pool(notes.filter(n => !n.del && n.pic && !n.img && files[`capturas/${n.id}.jpg`]), async n => {
      const b = await readBlob(files[`capturas/${n.id}.jpg`]); n.img = new Blob([b], {type:'image/jpeg'}); await write(s => s.put(n)); changed = true });
    await pool(notes.filter(n => !n.del).flatMap(n => (n.mas || []).filter(m => !m.img && files[picPath(n, m.k)]).map(m => [n, m])), async ([n, m]) => {
      m.img = new Blob([await readBlob(files[picPath(n, m.k)])], {type:'image/jpeg'}); await write(s => s.put(n)); changed = true });
    if (me !== cloud) return; saveCloud(); postUi();
    if (changed){ if ($('diary').hidden || typing()) stale = true; else draw() }
    for (const n of notes.filter(n => !n.borr)){
      const p = `notas/${n.id}.json`, i = `capturas/${n.id}.jpg`, m = n.mod;
      if (!n.del && n.img && !files[i]) await putFile(files, i, n.img);
      if (!n.del) for (const x of [...(n.mas || [])]) if (x.img && !files[picPath(n, x.k)]){ await putFile(files, picPath(n, x.k), x.img); if (me !== cloud) return }
      if (m > (cloud.up[n.id] || 0) || !files[p]){
        await putFile(files, p, asJson({id:n.id, at:n.at, mod:m, tf:n.tf, price:n.price, text:n.text, pic:!!(n.pic || n.img), pie:n.pie || '', mas:(n.mas || []).map(({img, ...x}) => x), fuera:n.fuera || [], cita:n.cita || '', res:cleanRes(n.res), cta:cleanCta(n.cta), monto:cleanUsd(n.monto), riesgo:cleanUsd(n.riesgo), ...(n.tr ? {tr:n.tr} : {}), del:!!n.del}));
        if (me !== cloud) return; cloud.sha[p] = files[p]; cloud.up[n.id] = m; saveCloud();
      }
      for (const f of new Set([...(n.del ? ['0'] : []), ...(n.fuera || [])].map(k => k === '0' && n.img ? '' : picPath(n, k)))) if (files[f]){ await gh(at('contents/'+f), {method:'DELETE', body:{message:'Borrar', sha:files[f]}}); delete files[f] }
      if (me !== cloud) return;
    }
    syncText('Sincronizado a las '+hour(Date.now()));
  } catch (e) { if (me === cloud){ syncText(why(e)); if (e.code === 409 || e.code === 422) again = true } }
  finally { busy = false; if (again){ again = false; later(4000) } }
}
// Registra este dispositivo para recibir avisos con la app cerrada. avisos.json vive en el repositorio privado.
let dev = store.get('dev', ''); if (!dev){ dev = Math.random().toString(36).slice(2,10); store.set('dev', dev) }
const b64u = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
async function syncPush(files){
  const p = 'avisos.json', w = await worker; cloud.rev = !!files['estado.json']; if (!w?.pushManager || !alerts && !cloud.push) return;
  if (cloud.push && alerts && cloud.pushSha === files[p] && (await w.pushManager.getSubscription())?.endpoint === cloud.push) return;
  const v = files[p] ? JSON.parse(await (await readBlob(files[p])).text()) : {v:1, subs:{}}; v.subs ||= {};
  let sub = await w.pushManager.getSubscription();
  if (!alerts){ if (sub) await sub.unsubscribe(); if (v.subs[dev]){ delete v.subs[dev]; await putFile(files, p, asJson(v)) } cloud.push = ''; return }
  if (!v.vapid){ const k = await crypto.subtle.generateKey({name:'ECDSA', namedCurve:'P-256'}, true, ['sign','verify']), j = await crypto.subtle.exportKey('jwk', k.privateKey);
    v.vapid = {pub:b64u(await crypto.subtle.exportKey('raw', k.publicKey)), priv:{kty:j.kty, crv:j.crv, x:j.x, y:j.y, d:j.d}} }
  if (sub && b64u(sub.options.applicationServerKey) !== v.vapid.pub){ await sub.unsubscribe(); sub = null }
  sub ||= await w.pushManager.subscribe({userVisibleOnly:true, applicationServerKey:v.vapid.pub});
  const j = sub.toJSON(), mine = {endpoint:j.endpoint, keys:{p256dh:j.keys.p256dh, auth:j.keys.auth}};
  if (JSON.stringify(v.subs[dev]) !== JSON.stringify(mine)){ v.subs[dev] = mine; await putFile(files, p, asJson(v)) }
  cloud.push = j.endpoint; cloud.pushSha = files[p];
}
async function syncAccount(files){ // cuenta.json: banco, niveles y reglas; gana el cambio más reciente
  const p = 'cuenta.json';
  if (files[p] && files[p] !== cloud.sha[p]){
    const raw = JSON.parse(await (await readBlob(files[p])).text()), o = cleanBook(raw);
    if (o.mod > book.mod){ if (!('demo' in raw)) o.demo = book.demo; /* lo subió una versión sin demo */ book = o; pick(); accUi(); store.set('cuenta', book); dirty = true; if ($('diary').hidden || typing()) stale = true; else draw() }
    cloud.sha[p] = files[p]; cloud.acc = o.mod;
  }
  if (book.mod > (cloud.acc || 0) || book.mod && !files[p]){ const m = book.mod; await putFile(files, p, asJson(book)); cloud.sha[p] = files[p]; cloud.acc = m }
}
async function syncDrawings(files){
  const p = 'dibujos.json'; let theirs = null;
  if (files[p] && files[p] !== cloud.sha[p]){
    theirs = JSON.parse(await (await readBlob(files[p])).text()).d || {};
    if (drag || draft) return void (again = true);
    let ch = false;
    for (const id in theirs){
      const t = theirs[id], m = marks[id]; if (!Number.isFinite(t?.mod) || m && m.mod >= t.mod) continue;
      let d = null; if (t.j){ try { d = cleanItem(JSON.parse(t.j)) } catch {} if (!d || d.id !== id) continue }
      const L = id.startsWith('t_') ? tpls : items, k = L.findIndex(i => i.id === id); if (d) k < 0 ? L.push(d) : L[k] = d; else if (k >= 0) L.splice(k, 1);
      marks[id] = {j:d && JSON.stringify(d), mod:t.mod}; ch = true;
    }
    if (ch){ past = []; future = []; store.set('items', items); store.set('tpls', tpls); store.set('marks', marks); ui() }
    cloud.sha[p] = files[p];
  }
  const mine = JSON.stringify(marks), same = theirs && Object.keys(marks).length === Object.keys(theirs).length && Object.keys(marks).every(id => theirs[id]?.mod === marks[id].mod);
  if (!files[p] || cloud.dib !== mine || theirs && !same){
    if (!same){ await putFile(files, p, asJson({v:1, d:marks})); cloud.sha[p] = files[p] }
    cloud.dib = mine;
  }
}
function cloudUi(){
  $('c0').hidden = !!cloud; $('c1').hidden = !cloud; $('sb').textContent = cloud ? 'Sincronización' : 'Conectar';
  pushUi();
  if (!cloud) $('ss').textContent = 'Guardado solo en este dispositivo';
  $('bt').textContent = cloud ? 'Tus notas y dibujos se guardan en tu repositorio privado y en este dispositivo.' : 'Las notas se guardan solo en este dispositivo. Haz una copia de vez en cuando; también sirve para pasarlas a otro.';
}
function pushUi(){
  $('pu').hidden = !cloud; if (!cloud) return;
  $('pu').textContent = 'Avisos con la app cerrada: '+(!alerts ? 'apagados. Enciéndelos en Ajustes' : cloud.pushErr ? 'no se pudo registrar este dispositivo ('+cloud.pushErr+')' : !cloud.push ? 'registrando este dispositivo' : cloud.rev ? 'este dispositivo está registrado' : 'este dispositivo está registrado, falta la primera revisión');
}
$('ptest').onclick = async () => {
  if (!('Notification' in self)) return void ($('cm').textContent = 'Este navegador no permite notificaciones');
  const q = await Notification.requestPermission(); if (q !== 'granted') return void ($('cm').textContent = 'El teléfono tiene bloqueadas las notificaciones de esta app');
  try { const w = await worker; if (!w) throw Error('sin servicio de avisos'); await w.showNotification('Prueba de BTC', {body:'Si ves esto, las notificaciones funcionan', tag:'prueba', renotify:true, icon:'btc-192.png', vibrate:[200,100,200]}); $('cm').textContent = 'Prueba enviada. Debe aparecer ahora mismo' }
  catch (e) { $('cm').textContent = 'No se pudo mostrar: '+e.message }
};
$('sb2').onclick = () => $('sb').click();
$('sb').onclick = () => { pushUi(); $('cm').textContent = cloud ? $('ss').textContent : ''; $('cd').showModal() };
document.querySelectorAll('.cx').forEach(b => b.onclick = () => $('cd').close());
$('cgo').onclick = async () => {
  const token = $('ck').value.trim(); if (!/^[\w]{20,}$/.test(token)) return void ($('cm').textContent = 'Pega la clave completa');
  $('cgo').disabled = true; $('cm').textContent = 'Comprobando la clave';
  try {
    const login = (await gh('user', {}, token)).login, host = location.hostname.endsWith('.github.io') ? location.hostname.split('.')[0] : '';
    let q = null; for (const o of new Set([login, host].filter(Boolean))) try { q = await gh(`repos/${o}/${REPO}`, {}, token); break } catch (e) { if (e.code !== 404) throw e }
    if (!q) throw new Gh(404);
    if (!q.private) return void ($('cm').textContent = REPO+' es público y cualquiera vería tus notas. Cámbialo a privado en GitHub y vuelve a intentarlo');
    cloud = {token, owner:q.owner.login, branch:q.default_branch || 'main', sha:{}, up:{}, dib:''}; saveCloud(); $('ck').value = ''; cloudUi(); await syncNow();
  } catch (e) { $('cm').textContent = e.code ? why(e) : 'No se pudo conectar con GitHub. Revisa tu internet' }
  finally { $('cgo').disabled = false }
};
$('cnow').onclick = syncNow;
$('ccp').onclick = async () => { try { await navigator.clipboard.writeText(cloud.token); $('cm').textContent = 'Clave copiada. Pásala solo a tu otro dispositivo' } catch { $('cm').textContent = 'No se pudo copiar en este navegador' } };
$('coff').onclick = () => { cloud = null; clearTimeout(syncT); try { localStorage.removeItem('btc.nube') } catch {} cloudUi(); $('cm').textContent = 'Desconectado. Tus notas siguen en este dispositivo y en GitHub' };
setInterval(() => { if (!document.hidden) later(0) }, 30000);
addEventListener('visibilitychange', () => later(document.hidden ? 0 : 200)); addEventListener('online', () => later(0));
cloudUi(); later(500);

// Chrome avisa cuando la página se puede instalar como app
let ask = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; $('inst').hidden = false });
$('inst').onclick = async () => { const e = ask; ask = null; $('inst').hidden = true; if (e){ e.prompt(); await e.userChoice } };
addEventListener('appinstalled', () => { $('inst').hidden = true; say('App instalada. Búscala como BTC en tu teléfono') });

/* ---------- Operar en la demo: precios, órdenes, stop loss, take profit y cierre automático ---------- */
// pos: operación abierta. ord: orden pendiente (k: bl, sl, bs, ss). d 1 compra o -1 venta, q en BTC, l BTC por lote, s stop loss, g take profit, t cuándo se abrió, v desde cuándo valen sus niveles
const openPos = () => items.filter(d => d.type === 'pos'), now_ = () => bars[bars.length-1]?.close || 0, side = d => d.d > 0 ? 'Compra' : 'Venta', money2 = v => Math.round(v*100)/100;
const BUY = '#4c8dff', SELL = '#e8605a', CSL = '#e08a3c', CTP = '#4fae5a', KO = {mkt:'Mercado', bl:'Buy Limit', sl:'Sell Limit', bs:'Buy Stop', ss:'Sell Stop'};
// el gráfico es el precio de venta (bid); se compra más caro por el spread
const sp = () => book.demo ? book.demo.spread : 0, buyAt = () => now_()+sp(), out = (d, p = now_()) => d.d < 0 ? p+sp() : p, gain = (d, x) => (x-d.a.p)*d.d*d.q, pnl = (d, p) => gain(d, out(d, p));
const mName = d => (d.type === 'ord' ? KO[d.k] : d.d > 0 ? 'Buy' : 'Sell').toUpperCase(), nl = d => (Math.round(d.q/d.l*1e6)/1e6).toFixed(2), sgn = v => (v < 0 ? '−' : '+')+money(Math.abs(v)), points = (a, b) => Math.round(Math.abs(a-b)*100);
const margin = d => d.q*d.a.p/(book.demo?.apal || 1);
function wallet(){ const L = openPos(), p = now_(), bal = book.demo ? total('d') : 0, fl = L.reduce((s,d) => s+pnl(d, p), 0), mg = L.reduce((s,d) => s+margin(d), 0); return {bal, fl, eq:bal+fl, mg, free:bal+fl-mg, n:L.length} }
let barOn = store.get('operar', true) !== false, lotes = +store.get('lotes', 0) || 0, okAt = 0, scanning = false, lastBid = 0; const closingPos = new Set(), axis = [];
const fixL = v => v.toFixed(Math.max(2, (String(acc.paso).split('.')[1] || '').length));
function lot(v){ const st = acc.paso; lotes = Math.min(100, Math.max(st, Math.round((v || st)/st)*st)); lotes = Math.round(lotes*1e6)/1e6; $('ob-l').value = fixL(lotes); store.set('lotes', lotes); dirty = true; if (tk) sheetUi() }
function barDemo(){ const on = isD(); $('obt').hidden = $('tkb').hidden = $('mtb').hidden = !on; if (!on){ tk = null; desk(false) } $('obt').setAttribute('aria-pressed', barOn); $('obt').title = barOn ? 'Ocultar SELL y BUY' : 'Mostrar SELL y BUY'; $('obt').setAttribute('aria-label', $('obt').title); document.body.classList.toggle('bar', on && barOn); if (on && document.activeElement !== $('ob-l')) lot(lotes); if (on && bars.length){ $('ob-sp').textContent = money(now_()); $('ob-bp').textContent = money(buyAt()) } dirty = true; sheetUi() }
$('obt').onclick = () => { barOn = !barOn; store.set('operar', barOn); barDemo() };
$('ob-m').onclick = () => lot(lotes-acc.paso); $('ob-p').onclick = () => lot(lotes+acc.paso);
$('ob-l').onchange = e => lot(num(e.target.value)); $('ob-l').onfocus = e => e.target.select(); $('ob-l').onkeydown = e => { if (e.key === 'Enter') e.target.blur() };
const isLive = () => $('st').className === 'ok' && Date.now()-lastMsg < 15000, newId = t => t.toString(36)+Math.random().toString(36).slice(2,6).padEnd(4,'0');
let lastOpen = 0;
async function canOpen(q, p){
  if (Date.now()-lastOpen < 700) return false; lastOpen = Date.now(); await ready; if (!base) return void say('Este navegador no permite guardar operaciones');
  if (!isLive()) return void say('Espera a que el precio esté en vivo'); if (!isD()) return false; if (!(bank() > 0)) return void say('Tu demo se quedó sin saldo. Reiníciala en Day trading, Riesgo');
  if (items.filter(isP).length >= 40) return void say('Ya tienes 40 operaciones y órdenes'); if (q*p/book.demo.apal > wallet().free) return void say('No hay margen libre suficiente. Baja los lotes'); return true;
}
function market(dir, x = {}){
  const p = money2(dir > 0 ? buyAt() : now_()), t = Date.now(), d = {id:newId(t), type:'pos', color:dir > 0 ? BUY : SELL, name:'', a:{t:bars[bars.length-1].t, p}, d:dir, q:Math.round(lotes*acc.lote*1e8)/1e8, l:acc.lote, t, v:t, ...(x.s ? {s:x.s} : {}), ...(x.g ? {g:x.g} : {}), ...(x.cm ? {cm:x.cm} : {})};
  const e = bad(d, 's', d.s) || bad(d, 'g', d.g); if (e) return void say(e);
  if (tool) setTool(''); sel = null; tk = null; hidden = false; items.push(d); save();
  say(leftToday(stats()) <= .005 ? mName(d)+' abierta, pero ya llegaste a tu pérdida máxima de hoy' : `Hecho. ${mName(d)} ${nl(d)} en ${money(p)}`+(d.s || d.g ? '' : '. Toca su línea para poner SL y TP'));
}
async function trade(dir, x){ if ($('ob-l') === document.activeElement){ lot(num($('ob-l').value)); $('ob-l').blur() } if (await canOpen(lotes*acc.lote, now_())) market(dir, x) }
const quick = dir => trade(dir, tk?.k === 'mkt' ? {...tk, ...mirror(dir)} : undefined); // con la orden a mercado abierta, lleva su SL y TP
$('ob-s').onclick = () => quick(-1); $('ob-b').onclick = () => quick(1);

// mientras se arrastra algo, el gráfico no recibe el dedo: si no, se queda en modo cruz y ya no se puede mover
for (const t of ['touchstart','touchmove']) $('wrap').addEventListener(t, e => { if (drag) e.stopPropagation() }, {capture:true, passive:true});

/* Líneas en el gráfico: entrada, SL y TP, con su círculo para arrastrar y su precio en la escala */
function circles(d){ // lo que se arrastra. Si queda fuera de la pantalla, espera en la orilla para poder jalarlo
  d = eff(d); const P = plot(), x = P.w*.7, lo = 14, hi = Math.max(60, P.h-78), L = [...(d.type === 'ord' ? [{k:'p', p:d.a.p}] : []), ...['s','g'].filter(k => d[k]).map(k => ({k, p:d[k]}))].map(h => ({...h, x, y:series.priceToCoordinate(h.p)})).filter(h => h.y !== null);
  L.filter(h => h.y < 4).sort((a,b) => b.p-a.p).forEach((h, i) => { h.y = lo+i*26; h.off = '↑' }); L.filter(h => h.y > P.h-4).sort((a,b) => a.p-b.p).forEach((h, i) => { h.y = hi-i*26; h.off = '↓' });
  for (const h of L) if (h.off && L.some(o => !o.off && Math.abs(o.y-h.y) < 22)) h.x -= 48; return L;
}
function paintPos(d, P){
  d = eff(d); const on = d.id === sel || d.id === '_t', c = d.d > 0 ? BUY : SELL, C = on ? circles(d) : [];
  const row = (p, col, t, w, dash, k) => { const o = C.find(h => h.k === k), y = o ? o.y : series.priceToCoordinate(p); if (y === null) return; if (o?.off){ t += ' '+o.off; dash = [2,5] } g.strokeStyle = col; g.lineWidth = w; g.setLineDash(dash); g.beginPath(); g.moveTo(0,y); g.lineTo(P.w,y); g.stroke(); g.setLineDash([]); axis.push({y, p, c:col});
    g.font = '600 13px Inter,system-ui,sans-serif'; const W = g.measureText(t).width, free = ty => pills.filter(q => q.p && Math.abs(q.y-ty) < 16).reduce((m,q) => Math.max(m, q.x+q.w+12), ty < 58 ? 56 : 8), dn = y < 20 || o?.off === '↑';
    let ty = dn ? y+17 : y-6, x = free(ty); if (x+W > P.w){ const t2 = dn ? y-6 : y+17, x2 = free(t2); if (t2 > 12 && x2+W <= P.w){ ty = t2; x = x2 } } // si no cabe de un lado de la línea, va del otro
    g.lineJoin = 'round'; g.lineWidth = 4; g.strokeStyle = look.bg; g.strokeText(t, x, ty); g.fillStyle = col; g.fillText(t, x, ty); pills.push({id:d.id, x, y:ty, w:W, p:1}) };
  const lv = (k, col, n) => d[k] && row(d[k], col, `${n}, ${sgn(money2(gain(d, d[k])))} USD, ${points(d[k], d.a.p).toLocaleString('es-MX')} puntos`, on ? 2 : 1.2, on ? [] : [6,4], k);
  if (d.id !== '_t' || d.type === 'ord') row(d.a.p, c, `${mName(d)} ${nl(d)}`+(d.type === 'pos' ? `, ${sgn(money2(pnl(d)))} USD` : ''), on ? 2 : 1.2, [], 'p');
  lv('s', CSL, 'SL'); lv('g', CTP, 'TP');
  if (on) for (const h of C){ g.beginPath(); g.arc(h.x, h.y, 8, 0, 7); g.fillStyle = look.bg; g.fill(); g.lineWidth = 3.5; g.strokeStyle = h.k === 's' ? CSL : h.k === 'g' ? CTP : c; g.stroke() }
}
function paintAxis(W, P){ g.font = '600 12px Inter,system-ui,sans-serif'; for (const a of axis){ if (a.y < 0 || a.y > P.h) continue; const x = P.w+2, w = W-P.w-4; g.fillStyle = look.bg; g.fillRect(x, a.y-10, w, 20); g.strokeStyle = a.c; g.lineWidth = 1.5; g.strokeRect(x, a.y-10, w, 20); g.fillStyle = a.c; g.fillText(money(a.p), x+5, a.y+4.5, w-8) } }

/* Hoja de abajo: orden nueva (tk) o cambios a una operación u orden (pend). Nada vale hasta confirmar */
let pend = null, tk = null, tkEx = false, unit = ['p','k','u'].includes(store.get('unidad')) ? store.get('unidad') : 'p';
const eff = d => pend?.id === d.id ? {...d, a:{...d.a, p:pend.p}, s:pend.s, g:pend.g} : d, draftOf = d => pend = pend?.id === d.id ? pend : {id:d.id, p:d.a.p, s:d.s || 0, g:d.g || 0};
const picked = () => tk ? null : items.find(i => i.id === sel && isP(i)), tkNow = () => tk ? tkItem() : picked() && eff(picked());
function tkItem(){ const m = tk.k === 'mkt', b = now_(), dir = m ? tk.s ? tk.s < b ? 1 : -1 : tk.g ? tk.g > b ? 1 : -1 : 1 : tk.k[0] === 'b' ? 1 : -1; return {id:'_t', type:m ? 'pos' : 'ord', k:tk.k, name:'', color:BUY, d:dir, q:lotes*acc.lote, l:acc.lote, a:{t:0, p:m ? dir > 0 ? buyAt() : b : tk.p}, s:tk.s, g:tk.g} }
function bad(d, k, v){ if (!v) return ''; const b = now_(), a = buyAt();
  if (k === 'p') return {bl:v < a, sl:v > b, bs:v > a, ss:v < b}[d.k] ? '' : `El precio de un ${KO[d.k]} va ${d.k === 'bl' || d.k === 'ss' ? 'debajo' : 'arriba'} del precio actual`;
  const o = d.type === 'ord', ref = o ? d.a.p : out(d); return (k === 's' ? ref-v : v-ref)*d.d > 0 ? '' : `El ${k === 's' ? 'stop loss' : 'take profit'} de una ${side(d).toLowerCase()} va ${(k === 's') === (d.d > 0) ? 'debajo' : 'arriba'} del precio ${o ? 'de la orden' : 'actual'}, ${money(ref)}` }
const badAll = d => (d.type === 'ord' ? bad(d, 'p', d.a.p) : '') || bad(d, 's', d.s) || bad(d, 'g', d.g);
function span(){ const h = plot().h, a = series.coordinateToPrice(0), b = series.coordinateToPrice(h); return Math.max(a !== null && b !== null ? Math.abs(a-b) : 0, now_()*.004) }
function inView(p, good){ // acerca un precio a la parte visible del gráfico, si ahí es válido; si no, null
  const h = plot().h, top = series.coordinateToPrice(h*.2), low = series.coordinateToPrice(h*.68); if (top === null || low === null) return money2(p); const v = money2(Math.min(top, Math.max(low, p))); return good(v) ? v : null }
function usual(d, k){ const ref = d.type === 'ord' ? d.a.p : out(d), way = (k === 's' ? -1 : 1)*d.d, p = money2(ref+way*span()*(k === 's' ? .12 : .24)); return inView(p, v => (v-ref)*way > span()*.05) ?? p }
function openTk(k = 'mkt', ex = false){ sel = null; pend = null; tk = {k:'mkt', p:0, s:0, g:0, exp:'0', cm:''}; tkEx = ex; $('tk-x').value = '0'; $('tk-cm').value = ''; hidden = false; if (k !== 'mkt') kind(k); ui() }
function kind(k, again){ const s = tk.s, G = tk.g; tk.k = k; tk.s = tk.g = 0;
  if (k !== 'mkt'){ const up = k === 'sl' || k === 'bs' ? 1 : -1, p = money2(now_()+up*span()*.14+(k[0] === 'b' ? sp() : 0)), v = inView(p, v => (v-now_())*up > span()*.03+sp()); tk.p = v ?? p;
    if (v === null && !again){ const T = tk, q = tk.p; $('now').onclick(); setTimeout(() => { if (tk === T && tk.k === k && tk.p === q && !drag) kind(k, true) }, 120) } } // ese lado no se ve: regresa al precio actual
  if (s) tk.s = usual(tkItem(), 's'); if (G) tk.g = usual(tkItem(), 'g'); dirty = true; sheetUi(); [...$('tk-k').children].find(b => b.dataset.k === k)?.scrollIntoView({inline:'center', block:'nearest'}) }
function setLevel(d, k, v, old){ // cambia un nivel de la orden nueva o propone el cambio; si no se puede, regresa al anterior
  v = Math.max(0, money2(v || 0)); let e = '';
  if (tk){ if (k === 'p' && v){ let f = 1; if (bad(tkItem(), 'p', v)){ tk.k = flipK[tk.k]; f = -1; showK() } for (const j of ['s','g']) if (tk[j]) tk[j] = money2(v+(tk[j]-tk.p)*f) } if (k !== 'p' || v) tk[k] = v; if (k !== 'p' && tk.k !== 'mkt' && (e = bad(tkItem(), k, v))) tk[k] = old ?? 0 }
  else { const E = eff(d); e = bad(E, k, v) || (k === 'p' && !v ? 'Escribe un precio' : ''); draftOf(d)[k] = e ? old ?? (k === 'p' ? d.a.p : d[k] || 0) : v; if (pend.p === d.a.p && pend.s === (d.s || 0) && pend.g === (d.g || 0)) pend = null }
  ui(); if (e) say(e);
}
// al cruzar el precio cambia entre compra y venta: Limit es compra abajo y venta arriba; Stop, al revés. SL y TP se voltean con ella
const flipK = {bl:'sl', sl:'bl', bs:'ss', ss:'bs'}, showK = () => [...$('tk-k').children].find(b => b.dataset.k === tk.k)?.scrollIntoView({inline:'center', block:'nearest'});
const dragLevel = (m, v) => { const d = items.find(i => i.id === m.d0.id), T = m.d0.id === '_t' ? tk : d && draftOf(d); if (T){ T[m.h.k] = money2(v); if (m.h.k === 'p'){ let f = 1; if (T === tk){ const was = tk.k; tk.k = m.d0.k; if (bad(tkItem(), 'p', tk.p)){ tk.k = flipK[tk.k]; f = -1 } if (tk.k !== was) showK() } for (const k of ['s','g']) T[k] = m.d0[k] ? money2(T.p+(m.d0[k]-m.d0.a.p)*f) : 0 } } sheetUi() }; // SL y TP acompañan a la orden
const was_ = m => m.h.k === 'p' ? m.d0.a.p : m.d0[m.h.k] || 0;
function dropLevel(m, undo){ const d = m.d0.id === '_t' ? tk && tkItem() : items.find(i => i.id === m.d0.id); if (!d || !m.h?.k || !m.moved) return ui(); if (undo) return dragLevel(m, was_(m)); setLevel(d, m.h.k, tk ? tk[m.h.k] : draftOf(d)[m.h.k], was_(m)) }
const toUnit = (d, k, v) => unit === 'p' ? money(v) : (n => (n < 0 ? k === 's' ? '+' : '-' : '')+(unit === 'k' ? Math.round(Math.abs(n)*100) : money(Math.abs(n)*d.q)))((v-d.a.p)*d.d*(k === 's' ? -1 : 1));
const fromUnit = (d, k, t) => { const v = num(t)*((k === 's' ? /^\s*\+/ : /^\s*[-−]/).test(t) ? -1 : 1); /* en el stop, 20 y -20 son perder 20; +20 es asegurar 20 */ return !num(t) ? 0 : unit === 'p' ? v : d.a.p+(unit === 'k' ? v/100 : v/d.q)*d.d*(k === 's' ? -1 : 1) };
let tkSig = '';
function sheetUi(){
  const o = picked(), show = isD() && !hidden && !tool && !!(tk || o); if (pend && pend.id !== sel){ const there = items.some(i => i.id === pend.id); pend = null; dirty = true; if (there) say('No confirmaste el cambio, así que se quedó como estaba') }
  if ($('tk').hidden && show) $('msg').hidden = true; $('tk').hidden = !show; $('tkb').setAttribute('aria-pressed', !!tk); if (!show){ tkEx = false; if (tkSig){ tkSig = ''; $('views').style.setProperty('--tk', '0px') } return }
  const d = tkNow(), isNew = !!tk, m = isNew && tk.k === 'mkt', ord = d.type === 'ord', b = now_(), set = (id, v) => { const i = $(id); if (document.activeElement !== i || !i.dataset.dirty) i.value = v }, ed = !isNew && (!!pend || ['p','s','g'].some(k => $('tk-'+k).dataset.dirty));
  $('tk').classList.toggle('ex', tkEx); $('tk').classList.toggle('mod', !isNew); $('tk').classList.toggle('new_', isNew); $('tk-n').textContent = isNew ? 'BTCUSD' : `${mName(d)} ${nl(d)}`; $('tk-n').style.color = isNew ? '' : d.d > 0 ? BUY : SELL;
  $('tk-d').textContent = isNew || ord ? money(b)+'   '+money(buyAt()) : sgn(money2(pnl(d)))+' USD'; $('tk-d').className = isNew || ord ? '' : cls(money2(pnl(d)));
  for (const k of ['s','g']) $('tk-t'+k).setAttribute('aria-pressed', !!d[k]); $('tk-go').setAttribute('aria-expanded', tkEx); $('tk-go').setAttribute('aria-label', tkEx ? 'Ver el gráfico' : 'Abrir la orden completa');
  for (const x of $('tk-k').children) x.setAttribute('aria-pressed', isNew && x.dataset.k === tk.k); for (const x of $('tk-u').children) x.setAttribute('aria-pressed', x.dataset.u === unit);
  $('tk-fl').hidden = $('tk-mg').hidden = $('tk-r').hidden = !isNew; $('tk-fp').hidden = !ord; $('tk-xc').hidden = !isNew || m; $('tk-cc').hidden = !isNew; $('tk-okw').hidden = !isNew; $('tk-ok').hidden = m; $('tk-s2').hidden = $('tk-b2').hidden = !m;
  $('tk-m').hidden = isNew; $('pe-x').hidden = ed; $('pe-no').hidden = $('pe-ok').hidden = !ed; $('pe-x').textContent = ord ? 'Eliminar orden' : 'Cerrar posición';
  set('tk-p', money(d.a.p)); for (const k of ['s','g']){ set('tk-'+k, d[k] ? toUnit(d, k, d[k]) : ''); const v = d[k] ? money2(gain(d, d[k])) : 0; $('tk-'+k+'d').textContent = d[k] ? sgn(v)+' USD' : ''; $('tk-'+k+'d').className = cls(v) }
  if (isNew){ const w = wallet(), one = (d.a.p || b)*acc.lote/book.demo.apal, max = Math.max(acc.paso, Math.min(100, w.free/one)); set('tk-l', fixL(lotes)); $('tk-r').dataset.max = max; if (document.activeElement !== $('tk-r')) $('tk-r').value = Math.min(100, Math.sqrt(lotes/max)*100); $('tk-mg').innerHTML = `<span>Margen ≈ ${money(one*lotes)} USD</span><span>Libre: ${money(w.free)} USD</span>`; if (!m){ $('tk-ok').textContent = 'Colocar '+KO[tk.k]; $('tk-ok').className = tk.k[0] === 'b' ? 'by' : 'sy' } }
  const S = [tkEx, isNew, innerWidth].join(); if (S !== tkSig){ tkSig = S; if (!tkEx || $('views').style.getPropertyValue('--tk') === '0px') $('views').style.setProperty('--tk', (tkEx ? 100 : $('tk').offsetHeight)+'px'); if (!tkEx) $('tk').scrollTop = 0 }
}
const posUi = sheetUi;
$('tkb').onclick = () => { if (tk){ tk = null; dirty = true; return sheetUi() } if (!bars.length) return; if (tool) setTool(''); panel(false); lookPanel(false);
  const low = series.coordinateToPrice(plot().h*.68); openTk(low !== null && low > now_() ? 'sl' : 'bl') }; // como en MetaTrader, la línea sale lista para arrastrar
$('tk-k').onclick = e => { const k = e.target.closest('button')?.dataset.k; if (k && tk && k !== tk.k) kind(k) };
for (const k of ['s','g']) $('tk-t'+k).onclick = $('tk-i'+k).onclick = () => { const d = tkNow(); if (d) setLevel(tk ? d : picked(), k, d[k] ? 0 : usual(d, k)) };
const shut = () => { tk = null; pend = null; sel = null; ui() };
$('tk-c').onclick = () => { if (pend) say('No confirmaste el cambio, así que se quedó como estaba'); shut() }; $('tk-go').onclick = () => { tkEx = !tkEx; sheetUi() };
{ let y0 = null; const h = $('tk-t'), end = e => { if (y0 === null) return; const dy = e.clientY-y0; y0 = null; if (Math.abs(dy) < 28) return; if (dy < 0) tkEx = true; else if (tkEx) tkEx = false; else return $('tk-c').click(); sheetUi() }; h.addEventListener('pointerdown', e => { y0 = e.target.closest('button') ? null : e.clientY; if (y0 !== null) h.setPointerCapture(e.pointerId) }); h.addEventListener('pointerup', end); h.addEventListener('pointercancel', () => y0 = null) }
$('tk-u').onclick = e => { const u = e.target.closest('button')?.dataset.u; if (u){ unit = u; store.set('unidad', u); sheetUi() } };
function typed(k, t){ const d = tkNow(); if (!d) return; if (k === 'l') return lot(num(t)); if (t.trim() && !num(t)) return sheetUi(); setLevel(tk ? d : picked(), k, k === 'p' ? num(t) : fromUnit(d, k, t)) }
for (const k of ['l','p','s','g']){ const i = $('tk-'+k); i.oninput = () => { i.dataset.dirty = 1; if (!tk) sheetUi() }; i.onfocus = () => i.select(); i.onchange = () => { delete i.dataset.dirty; typed(k, i.value) }; i.onblur = () => { delete i.dataset.dirty; sheetUi() }; i.onkeydown = e => { if (e.key === 'Enter') i.blur() } }
function nudge(k, n){ const d = tkNow(); if (!d) return; if (k === 'l') return lot(lotes+n*acc.paso); const o = tk ? d : picked(); if (k === 'p') return setLevel(o, 'p', d.a.p+n); if (!d[k]) return setLevel(o, k, usual(d, k)); const st = unit === 'p' ? 1 : (unit === 'k' ? 1 : .1/d.q)*d.d*(k === 's' ? -1 : 1); setLevel(o, k, d[k]+n*st, d[k]) }
{ let T; const stop = () => clearTimeout(T); // dejar apretado sigue subiendo o bajando
  $('tk').addEventListener('pointerdown', e => { const b = e.target.closest('[data-f]'); if (!b) return; e.preventDefault(); document.activeElement?.blur?.(); let w = 420; const go = () => { nudge(b.dataset.f, +b.dataset.n); w = Math.max(45, w*.75); T = setTimeout(go, w) }; go() });
  $('tk').addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (b && !e.detail) nudge(b.dataset.f, +b.dataset.n) }); for (const v of ['pointerup','pointercancel','blur']) addEventListener(v, stop) }
$('tk-r').oninput = e => { const x = +e.target.value/100, st = acc.paso; lot(Math.floor(Math.max(st, x*x*+e.target.dataset.max)/st)*st) };
$('tk-x').onchange = e => { if (tk) tk.exp = e.target.value }; $('tk-cm').oninput = e => { if (tk) tk.cm = e.target.value.slice(0, 31) };
$('tk-s2').onclick = () => quick(-1); $('tk-b2').onclick = () => quick(1);
function mirror(dir){ const d = tkItem(); if (unit === 'p' || d.d === dir) return {}; const p = dir > 0 ? buyAt() : now_(), f = v => v ? money2(p-(v-d.a.p)) : 0; return {s:f(d.s), g:f(d.g)} } // en pips o USD la distancia vale para los dos lados
$('tk-ok').onclick = async () => { if (!tk || tk.k === 'mkt') return; const d = tkItem(), e = badAll(d); if (e) return say(e); if (!await canOpen(d.q, d.a.p) || !tk) return; const t = Date.now(), end = new Date(); end.setHours(24,0,0,0); const exp = {h:end.getTime(), s:t+7*864e5}[tk.exp];
  items.push({id:newId(t), type:'ord', k:tk.k, color:d.d > 0 ? BUY : SELL, name:'', a:{t:bars[bars.length-1].t, p:tk.p}, d:d.d, q:Math.round(d.q*1e8)/1e8, l:d.l, t, v:t, ...(tk.s ? {s:tk.s} : {}), ...(tk.g ? {g:tk.g} : {}), ...(exp ? {exp} : {}), ...(tk.cm.trim() ? {cm:tk.cm.trim()} : {})});
  const n = `${mName(d)} ${nl(d)} en ${money(tk.p)}`; tk = null; save(); say('Hecho. '+n) };
$('pe-ok').onclick = () => { const d = items.find(i => i.id === pend?.id); if (!d) return ui(); if (!isLive()) return say('Espera a que el precio esté en vivo'); const e = badAll(eff(d)); if (e) return say(e);
  if (d.type === 'ord') d.a.p = pend.p; for (const k of ['s','g']) if (pend[k]) d[k] = pend[k]; else delete d[k]; d.v = Date.now(); pend = null; tkEx = false; save(); say('Hecho. '+(d.s ? 'SL '+money(d.s) : 'Sin SL')+(d.g ? ', TP '+money(d.g) : ', sin TP')) };
$('pe-no').onclick = () => { pend = null; dirty = true; document.activeElement?.blur(); ui() };
$('pe-x').onclick = () => { const d = picked(); if (d) quit(d) };
async function quit(d){ if (d.type === 'ord'){ dropOrd(d, 'Cancelada', Date.now()); return say('Orden eliminada') } if (!isLive()) return say('Espera a que el precio esté en vivo'); await closePos(d, money2(out(d)), Date.now(), 'La cerraste tú') }

/* Lo que pasa con cada orden y operación */
function logOrd(d, st, at){ if (!book.demo) return; const L = (book.demo.ords || []).filter(o => o.id !== d.id); setBook({demo:{...book.demo, ords:[...L, {id:d.id, k:d.k, q:d.q, l:d.l, p:d.a.p, s:d.s || 0, g:d.g || 0, t:d.t, at, st}].slice(-60)}}) }
function dropOrd(d, st, at){ items = items.filter(i => i.id !== d.id); if (sel === d.id) sel = null; if (pend?.id === d.id) pend = null; logOrd(d, st, at); save(); if (st === 'Expirada') say(`${KO[d.k]} expirada`) }
function fillOrd(d, at){ logOrd(d, 'Ejecutada', at); const n = KO[d.k]; if (pend?.id === d.id) pend = null; d.type = 'pos'; delete d.k; delete d.exp; d.t = d.v = at; if (off_.delete('op|'+d.id)) saveOff(); /* ya es una operación abierta: vuelve a verse */ save(); say(`Entró tu ${n}: ${mName(d)} ${nl(d)} en ${money(d.a.p)}`); if (alerts) notify('Demo: entró tu '+n, `${nl(d)} lotes en ${money(d.a.p)}`, d.id) }
const cleanTr = o => { const n = v => Number.isFinite(+v) && +v > 0 ? +v : 0; return o && typeof o === 'object' && n(o.q) && n(o.e) && n(o.x) ? {d:o.d === -1 ? -1 : 1, q:n(o.q), l:n(o.l) || 1, e:n(o.e), x:n(o.x), s:n(o.s), g:n(o.g), t:n(o.t), w:String(o.w || '').slice(0,60), c:String(o.c || '').slice(0,31)} : null };
async function closePos(d, price, at, why){ // la quita del gráfico y deja el resultado en el diario y el historial de la demo
  if (closingPos.has(d.id)) return; closingPos.add(d.id);
  try { await ready; if (!base) return; const v = money2(gain(d, price)), id = 'op'+d.id, L = lots(d.q, d.l, false);
    if (!notes.some(n => n.id === id)){
      const n = {...fresh(), id, at, price, res:v >= 0 ? 'g' : 'p', cta:'d', monto:cleanUsd(Math.abs(v)), riesgo:d.s && (d.a.p-d.s)*d.d > 0 ? cleanUsd(Math.abs(d.a.p-d.s)*d.q) : 0, tr:cleanTr({d:d.d, q:d.q, l:d.l, e:d.a.p, x:price, s:d.s, g:d.g, t:d.t, w:why, c:d.cm}), text:`${side(d)} de ${L} en la demo. Entrada ${money(d.a.p)}, salida ${money(price)}. ${why}.`+(d.cm ? ' '+d.cm : '')};
      if ($('diary').hidden && $('mt').hidden && !document.hidden && bars.length && isD() && Date.now()-at < 60000){ if (sel === d.id) sel = null; ui(); dirty = true; render(); n.img = await shoot(n); n.pic = !!n.img }
      if (!await keep(n)) return; if (!notes.some(x => x.id === id)) notes.push(n);
    }
    items = items.filter(i => i.id !== d.id); if (sel === d.id) sel = null; if (pend?.id === d.id) pend = null; save(); stale = true; if (!$('diary').hidden && !typing()) draw(); badge(); drawDesk();
    const lost = book.demo && total('d')-book.demo.banco <= -book.demo.banco*book.demo.total/100+.005, t = `${mName({...d, type:'pos'})} ${nl(d)} cerrada: ${v < 0 ? 'perdiste' : 'ganaste'} ${usd(v)}. ${why}`;
    say(t+(lost && isD() ? '. Llegaste a la pérdida máxima total de tu demo' : '')); if (alerts && why !== 'La cerraste tú') notify('Demo: '+(v < 0 ? 'perdiste ' : 'ganaste ')+usd(v), t, id);
  } finally { closingPos.delete(d.id) }
}
const liq = d => d.a.p-d.d*Math.max(0, total('d'))/d.q; // precio de salida donde esa operación sola se acaba el saldo
function touched(d, lo, hi, only){ // si tocó los dos a la vez, cuenta el stop
  lo = out(d, lo); hi = out(d, hi); const z = liq(d), up = d.d > 0, worse = d.s && (d.s-z)*d.d > 0 ? d.s : z; if (only !== 'g' && worse > 0 && (up ? lo <= worse : hi >= worse)) return {p:worse, why:worse === d.s ? 'Tocó el stop loss' : 'Se acabó el saldo'};
  if (only !== 's' && d.g && (up ? hi >= d.g : lo <= d.g)) return {p:d.g, why:'Tocó el take profit'}; return null;
}
const trig = (d, lo, hi) => { const a = d.d > 0 ? sp() : 0; return d.k === 'bl' || d.k === 'ss' ? lo+a <= d.a.p : hi+a >= d.a.p };
async function scan(d0){ // lo que pasó con la app cerrada o en pausa: vela por vela de 1 minuto, y de 1 segundo donde algo se tocó
  const d = copy(d0), ev = [], now = Date.now(), from = Math.max(d.v, okAt), min = Math.ceil(from/6e4)*6e4;
  const any = k => d.type === 'ord' ? d.exp && +k[0]+59999 >= d.exp || trig(d, +k[3], +k[2]) : touched(d, +k[3], +k[2]);
  const one = (k, w) => { const lo = +k[3], hi = +k[2], at = Math.min(now, +k[0]+w);
    if (d.type === 'ord'){ if (d.exp && +k[0] >= d.exp){ ev.push({x:'exp', at:d.exp}); return true } if (!trig(d, lo, hi)) return false; const lim = d.k[1] === 'l'; d.type = 'pos'; ev.push({x:'fill', at}); const h = touched(d, lo, hi, lim ? 's' : 'g'); if (h) ev.push({x:'close', ...h, at}); return !!h }
    const h = touched(d, lo, hi); if (h) ev.push({x:'close', ...h, at}); return !!h };
  const secs = async (a, b) => { const L = await api(`klines?symbol=BTCUSDT&interval=1s&startTime=${a}&endTime=${b}&limit=1000`); for (const k of L) if (one(k, 999)) return true; return L.length ? false : null };
  if (min > from && await secs(Math.ceil(from/1e3)*1e3, Math.min(min-1, now))) return ev;
  for (let t = min; t <= now;){ const a = await api(`klines?symbol=BTCUSDT&interval=1m&startTime=${t}&limit=1000`);
    for (const k of a) if (any(k)){ const r = await secs(+k[0], +k[0]+59999); if (r || r === null && one(k, 59999)) return ev }
    if (a.length < 1000) break; t = +a[a.length-1][0]+6e4 }
  return ev;
}
function badge(){ const w = wallet(); $('mtb-v').textContent = w.fl < 0 && w.fl > -.005 ? '0.00' : (w.fl < 0 ? '−' : '')+money(Math.abs(w.fl)); $('mtb-v').className = w.n ? cls(money2(w.fl)) : ''; }
async function demoTick(p){
  $('ob-sp').textContent = money(p); $('ob-bp').textContent = money(p+sp()); if (lastBid && p !== lastBid) $('ob').classList.toggle('dn', p < lastBid); lastBid = p;
  badge(); if (!$('mt').hidden) deskNums(); if (tk || picked()){ dirty = true; sheetUi() }
  const L = items.filter(isP); if (!L.length){ okAt = Date.now(); return } dirty = true;
  if (scanning || cloud && performance.now() < 15000 && (busy || performance.now() < 4000)) return; // primero se une lo del otro dispositivo
  scanning = true;
  try { await ready; const t0 = Date.now(), get = id => items.find(i => i.id === id);
    if (t0-okAt > 15000){ const R = []; for (const d of L) for (const e of await scan(d)) R.push({id:d.id, v:d.v, e}); R.sort((a,b) => a.e.at-b.e.at); okAt = t0; const mine_ = new Set();
      for (const {id, v, e} of R){ const d = get(id); if (!d || d.v !== v && !mine_.has(id)) continue; mine_.add(id); if (e.x === 'exp') dropOrd(d, 'Expirada', e.at); else if (e.x === 'fill') fillOrd(d, e.at); else await closePos(d, e.p, e.at, e.why) } return }
    okAt = t0; for (const d of L){ if (!get(d.id)) continue; if (d.type === 'ord'){ if (d.exp && d.exp <= t0) dropOrd(d, 'Expirada', d.exp); else if (trig(d, p, p)) fillOrd(d, t0); continue } const h = touched(d, p, p); if (h) await closePos(d, h.p, t0, h.why) }
    if (openPos().length > 1 && wallet().eq <= 0) for (const d of openPos()) await closePos(d, money2(out(d, p)), t0, 'Se acabó el saldo');
  } catch {} finally { scanning = false }
}

/* Pantallas de Trading e Historial */
let deskV = 't', deskT = 'p', deskR = 'a', deskO = '';
async function desk(on){ if ($('mt').hidden === !on) return; if (on){ if (tool) setTool(''); panel(false); lookPanel(false); layers(false); accs(false); await ready; await tab(false); shut() } $('mt').hidden = !on; $('wrap').inert = on; document.body.classList.toggle('desk', on); $('mtb').setAttribute('aria-pressed', on); $('tc').setAttribute('aria-pressed', !on && $('diary').hidden); if (on){ deskO = ''; drawDesk(); $('mt').scrollTop = 0 } }
$('mtb').onclick = () => desk(true);
$('dock').addEventListener('click', e => { if (!$('mt').hidden && !e.target.closest('#mtb')) desk(false) }, true);
$('mt-n').onclick = async () => { await desk(false); openTk('mkt', true) };
$('mt-v').onclick = e => { const v = e.target.closest('button')?.dataset.v; if (v){ deskV = v; deskO = ''; drawDesk(); $('mt').scrollTop = 0 } };
const stamp = t => dayKey(t).replaceAll('-', '.')+' '+hour(t), dirTag = d => `<em class="${d.d > 0 ? 'by' : 'sy'}">${d.d > 0 ? 'buy' : 'sell'} ${nl(d)}</em>`, dots_ = (a, k, v = '') => `<div class="dl"><span>${a}</span><i></i><b data-n="${k}">${v}</b></div>`;
const row_ = (id, a, b, c, more) => `<div class="mr${deskO === id ? ' on' : ''}"><button data-id="${id}" aria-expanded="${deskO === id}"><div><b>${a}</b><span>${b}</span></div>${c}</button>${deskO === id ? `<div class="mo">${more}</div>` : ''}</div>`;
const kv = L => `<dl>${L.filter(x => x[1]).map(([a,b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>`;
function closedOps(){ // las que cerró la demo; las de antes de esta versión se leen de su texto
  const from = {a:0, d:new Date().setHours(0,0,0,0), s:Date.now()-7*864e5, m:Date.now()-30*864e5}[deskR];
  return notesOf('d').filter(n => amt(n) || n.id.startsWith('op')).map(n => { let r = n.tr; if (!r && n.id.startsWith('op')){ const m = /^(Compra|Venta) de ([\d.,]+) lotes? en la demo\. Entrada ([\d.,]+), salida ([\d.,]+)\.\s*([^.]*)/.exec(n.text); if (m) r = cleanTr({d:m[1] === 'Compra' ? 1 : -1, q:num(m[2])*acc.lote, l:acc.lote, e:num(m[3]), x:num(m[4].replace(/\.$/, '')), t:0, w:m[5]}) } return {n, r, v:amt(n), at:n.at} }).filter(x => x.at >= from).sort((a,b) => b.at-a.at);
}
function drawDesk(){
  if ($('mt').hidden) return; for (const b of $('mt-v').children) b.setAttribute('aria-pressed', b.dataset.v === deskV); $('mt-n').hidden = deskV !== 't'; $('mt-f').hidden = deskV === 't'; const Y = $('mt').scrollTop;
  if (deskV === 't'){
    const P = openPos(), O = items.filter(d => d.type === 'ord'), info = d => kv([['Stop loss', d.s && money(d.s)], ['Take profit', d.g && money(d.g)], [d.type === 'ord' ? 'Colocada' : 'Abierta', stamp(d.t)], ['Vence', d.exp && stamp(d.exp)], ['Comentario', d.cm && esc(d.cm)]])+`<div class="mb"><button data-m="${d.id}">Modificar</button><button data-q="${d.id}">${d.type === 'ord' ? 'Eliminar' : 'Cerrar'}</button></div>`;
    $('mt-b').innerHTML = `<p id="mt-fl" data-n="fl"></p>${dots_('Balance:','bal')}${dots_('Equidad:','eq')}${P.length ? dots_('Margen:','mg') : ''}${dots_('Margen libre:','free')}${P.length ? dots_('Nivel de margen (%):','lvl') : ''}`+
      (P.length ? '<h3>Posiciones</h3>'+P.map(d => row_(d.id, 'BTCUSD, '+dirTag(d), `${money(d.a.p)} → <u data-n="x${d.id}"></u>`, `<strong data-n="v${d.id}"></strong>`, info(d))).join('') : '')+
      (O.length ? '<h3>Órdenes</h3>'+O.map(d => row_(d.id, `BTCUSD, <em class="${d.d > 0 ? 'by' : 'sy'}">${KO[d.k].toLowerCase()}</em>`, `${nl(d)} en ${money(d.a.p)}`, `<strong data-n="x${d.id}"></strong>`, info(d))).join('') : '')+(P.length || O.length ? '' : '<p class="nada">No tienes operaciones abiertas. Toca el botón de arriba a la derecha para crear una orden.</p>'); deskNums();
  } else {
    const C = closedOps(), D = book.demo, none = '<div class="mv"><svg viewBox="0 0 24 24"><path d="M6 5h12l3 9v6H3v-6zM3 14h5a4 4 0 0 0 8 0h5"/></svg><p>Historial vacío</p></div>', val = v => `<strong class="${cls(v)}">${v < 0 ? '−' : ''}${money(Math.abs(v))}</strong>`; let H = '';
    if (deskT === 'p') H = C.filter(x => x.r).map(({n, r, v}) => row_(n.id, 'BTCUSD, '+dirTag(r), `${money(r.e)} → ${money(r.x)}`, `<div class="mt2"><small>${stamp(n.at)}</small>${val(v)}</div>`, kv([['Abierta', r.t && stamp(r.t)], ['Cerrada', stamp(n.at)], ['Stop loss', r.s && money(r.s)], ['Take profit', r.g && money(r.g)], ['Motivo', esc(r.w)], ['Comentario', esc(r.c)]])+`<div class="mb"><button data-j="${n.id}">Ver en el diario</button></div>`)).join('');
    const since = {a:0, d:new Date().setHours(0,0,0,0), s:Date.now()-7*864e5, m:Date.now()-30*864e5}[deskR], ords = D?.ords || [], ops = [...C.filter(x => x.r).map(x => ({id:x.n.id.slice(2), ...x.r, a:{p:x.r.e}, end:x.at, px:x.r.x, v:x.v})), ...openPos()];
    if (deskT === 'o'){ const L = ords.map(o => ({at:o.at, a:`BTCUSD, <em class="${o.k[0] === 'b' ? 'by' : 'sy'}">${KO[o.k].toLowerCase()}</em>`, b:`${nl(o)} en ${money(o.p)}`, c:o.st})); for (const o of ops){ if (o.t && !ords.some(x => x.id === o.id)) L.push({at:o.t, a:'BTCUSD, '+dirTag(o), b:`${nl(o)} a mercado`, c:'Ejecutada'}); if (o.end) L.push({at:o.end, a:'BTCUSD, '+dirTag({...o, d:-o.d}), b:`${nl(o)} a mercado, cierre`, c:'Ejecutada'}) }
      H = L.filter(x => x.at >= since).sort((a,b) => b.at-a.at).map(x => `<div class="mr"><div class="ml"><div><b>${x.a}</b><span>${x.b}</span></div><div class="mt2"><small>${stamp(x.at)}</small><span>${x.c}</span></div></div></div>`).join('') }
    if (deskT === 't'){ const L = []; for (const o of ops){ if (o.t) L.push({at:o.t, a:'BTCUSD, '+dirTag(o)+', in', b:'en '+money(o.a.p), v:''}); if (o.end) L.push({at:o.end, a:'BTCUSD, '+dirTag({...o, d:-o.d})+', out', b:'en '+money(o.px), v:val(o.v)}) } for (const x of C) if (!x.r) L.push({at:x.at, a:'Resultado del diario', b:esc(x.n.text.slice(0,40)), v:val(x.v)}); if (D?.desde || L.length || D) L.push({at:D?.desde || 0, a:'Balance', b:'Depósito inicial', v:val(D?.banco || 0)});
      H = L.filter(x => x.at >= since).sort((a,b) => b.at-a.at).map(x => `<div class="mr"><div class="ml"><div><b>${x.a}</b><span>${x.b}</span></div><div class="mt2"><small>${x.at ? stamp(x.at) : ''}</small>${x.v}</div></div></div>`).join('') }
    const pr = money2(C.reduce((s,x) => s+x.v, 0));
    $('mt-b').innerHTML = `<div class="mk2" role="group" aria-label="Historial">${[['p','Posiciones'],['o','Órdenes'],['t','Transacciones']].map(([k,t]) => `<button data-t="${k}" aria-pressed="${deskT === k}">${t}</button>`).join('')}</div>${H || none}${H ? `<div class="ms">${dots_('Beneficio:','', (pr < 0 ? '−' : '')+money(Math.abs(pr)))}${deskR === 'a' ? dots_('Depósito:','', money(D?.banco || 0))+dots_('Balance:','', money(total('d'))) : ''}</div>` : ''}`;
  }
  $('mt').scrollTop = Y;
}
function deskNums(){ if (deskV !== 't') return; const w = wallet(), set = (k, v, c) => { const e = $('mt-b').querySelector(`[data-n="${k}"]`); if (e){ e.textContent = v; if (c !== undefined) e.className = c } }, m = v => (v < -.004 ? '−' : '')+money(Math.abs(v)), L = items.filter(isP);
  if (L.map(d => d.id+d.type).join() !== $('mt-b').dataset.s){ $('mt-b').dataset.s = L.map(d => d.id+d.type).join(); return drawDesk() }
  set('fl', w.n ? m(w.fl)+' USD' : '', cls(money2(w.fl))); set('bal', m(w.bal)); set('eq', m(w.eq)); set('mg', m(w.mg)); set('free', m(w.free)); set('lvl', w.mg ? money(w.eq/w.mg*100) : '');
  for (const d of L){ set('x'+d.id, money(d.type === 'ord' ? d.d > 0 ? buyAt() : now_() : out(d))); if (d.type === 'pos'){ const v = money2(pnl(d)); set('v'+d.id, m(v), cls(v)) } } }
$('mt-b').onclick = async e => { const b = e.target.closest('button'), s = b?.dataset; if (!s) return; if (s.t){ deskT = s.t; deskO = ''; return drawDesk() } if (s.id){ deskO = deskO === s.id ? '' : s.id; return drawDesk() }
  if (s.q){ const d = items.find(i => i.id === s.q); if (d){ await quit(d); drawDesk() } } if (s.m){ await desk(false); sel = s.m; hidden = false; tk = null; tkEx = true; ui() } if (s.j){ await desk(false); setView('d'); await tab(true); jump(s.j) } };
$('mt-f').onchange = e => { deskR = e.target.value; drawDesk() };

/* ---------- Actualizarse sola: compara su versión con la publicada al volver a la app ---------- */
const VER = '__VERSION__', VERT = +'__FECHA__' || 0; let verAt = 0, verNew = '';
const refresh = () => { try { sessionStorage.setItem('btc.ver', verNew) } catch {} location.reload() };
// solo recarga sin preguntar si no interrumpe nada
const idle = () => !tool && !draft && !drag && !sel && !big && $('diary').hidden && $('panel').hidden && $('look').hidden && $('mt').hidden && !tk && !document.querySelector('dialog[open]') && !document.activeElement?.matches('input,textarea,select');
async function checkVer(back){
  if (!VERT || location.protocol === 'file:') return false; verAt = Date.now();
  try { const v = (await (await fetch('version.json', {cache:'no-store'})).json()).v; if (!/^[0-9a-f]{12}$/.test(v) || v === VER) return false; verNew = v } catch { return null }
  let tried = ''; try { tried = sessionStorage.getItem('btc.ver') } catch {}
  if (back && tried !== verNew && idle()) refresh(); else $('upd').hidden = false; return true;
}
$('upd').onclick = refresh; $('verw').hidden = !VERT;
$('vert').textContent = 'Tienes la del '+new Date(VERT).toLocaleDateString('es-MX', {day:'numeric', month:'long'})+', '+hour(VERT);
$('ver').onclick = async () => { const r = await checkVer(false); say(r === null ? 'No se pudo revisar. Checa tu internet' : r ? 'Hay una versión nueva' : 'Ya tienes la última versión') };
addEventListener('visibilitychange', () => { if (!document.hidden && Date.now()-verAt > 3e4) checkVer(true) });
setInterval(() => { if (!document.hidden) checkVer(false) }, 6e5); setTimeout(() => checkVer(true), 1500);

accUi(); ui(); frame(); open(tf); day();
}
