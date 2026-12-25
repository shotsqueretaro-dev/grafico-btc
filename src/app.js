{
const $ = id => document.getElementById(id);
// id de Binance, etiqueta, segundos por vela
const TFS = [['1M','1 mes',2592000],['1w','1 semana',604800],['1d','1 día',86400],['4h','4 h',14400],['1h','1 h',3600],
  ['30m','30 min',1800],['15m','15 min',900],['5m','5 min',300],['1m','1 min',60]];
const SOURCES = [
  {rest:'https://data-api.binance.vision/api/v3/', ws:'wss://data-stream.binance.vision/ws/'},
  {rest:'https://api.binance.com/api/v3/', ws:'wss://stream.binance.com:9443/ws/'}];
const COLORS = ['#2fb59a','#f0574b','#5aa9f5','#e8c84a','#c98af0','#eef1f3'];
const PAGE = 1000;
const store = {
  get(k, d){ try { const v = localStorage.getItem('btc.'+k); return v ? JSON.parse(v) : d } catch { return d } },
  set(k, v){ try { localStorage.setItem('btc.'+k, JSON.stringify(v)) } catch { say('No se pudo guardar en este navegador') } }};
const money = n => n.toLocaleString('es-MX', {minimumFractionDigits:2, maximumFractionDigits:2});
let msgT;
function say(t){ $('msg').textContent = t; $('msg').hidden = false; clearTimeout(msgT); msgT = setTimeout(() => $('msg').hidden = true, 3500) }

/* ---------- Gráfico ---------- */
const chart = LightweightCharts.createChart($('chart'), {
  autoSize:true,
  layout:{background:{color:'#16191c'}, textColor:'#a3adb6', fontSize:12},
  grid:{vertLines:{color:'#20252a'}, horzLines:{color:'#20252a'}},
  crosshair:{mode:0},
  rightPriceScale:{borderColor:'#343b42'},
  timeScale:{borderColor:'#343b42', rightOffset:12, timeVisible:true, secondsVisible:false},
  localization:{locale:'es-MX', priceFormatter:money}});
const series = chart.addCandlestickSeries({upColor:'#2fb59a', downColor:'#f0574b', borderVisible:false, wickUpColor:'#2fb59a', wickDownColor:'#f0574b'});
const ts = chart.timeScale();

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
  closeWs(); bars = []; noOlder = loadingOld = syncing = false; off = shift(); series.setData([]); header(); paintTfs();
  status('mid','Cargando');
  try {
    const a = await klines(PAGE); if (me !== run) return;
    bars = a; series.setData(bars.map(view)); series.priceScale().applyOptions({autoScale:true});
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
  const l = bars[bars.length-1]; if (!l) return;
  $('price').textContent = money(l.close); document.title = money(l.close)+' BTC';
  if (open24){ const p = (l.close/open24-1)*100; $('chg').textContent = (p >= 0 ? '+' : '')+p.toFixed(2)+'% en 24 h'; $('chg').style.color = p >= 0 ? 'var(--up)' : 'var(--down)' }
}
function closeAt(){ const t = bars[bars.length-1].t; if (tf[0] !== '1M') return t+tf[2]; const d = new Date(t*1000); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth()+1, 1)/1000 }
setInterval(() => {
  if (!bars.length) return void ($('left').textContent = '');
  let s = Math.max(0, Math.round(closeAt()-Date.now()/1000)); const d = Math.floor(s/86400), p = n => String(n).padStart(2,'0'); s %= 86400;
  $('left').textContent = 'Cierre de vela en '+(d ? d+' d ' : '')+(d || s >= 3600 ? p(Math.floor(s/3600))+':' : '')+p(Math.floor(s/60)%60)+':'+p(s%60);
}, 1000);

/* ---------- Dibujos: se guardan por fecha real y precio, así valen en todas las temporalidades ---------- */
let items = store.get('items', []), past = [], future = [], tool = '', sel = null, draft = null, drag = null, hidden = false, dirty = true;
let color = store.get('color', COLORS[0]);
const copy = x => JSON.parse(JSON.stringify(x));
function commit(before){ past.push(before); if (past.length > 100) past.shift(); future = []; save() }
function save(){ store.set('items', items); ui() }
function step(from, to){ if (!from.length) return; to.push(copy(items)); items = from.pop(); sel = null; draft = drag = null; save() }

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
const plot = () => ({w:ts.width(), h:$('wrap').clientHeight-ts.height()});

const cv = $('ov'), g = cv.getContext('2d');
let sig = '';
function frame(){
  requestAnimationFrame(frame);
  const W = $('wrap').clientWidth, H = $('wrap').clientHeight, s = bars.length ? scale() : null, r = devicePixelRatio || 1;
  const k = [W,H,r,bars.length,tf[0],s?.x0,s?.w,s && series.coordinateToPrice(0),s && series.coordinateToPrice(H)].join();
  if (k === sig && !dirty) return; sig = k; dirty = false;
  if (cv.width !== Math.round(W*r) || cv.height !== Math.round(H*r)){ cv.width = Math.round(W*r); cv.height = Math.round(H*r); cv.style.width = W+'px'; cv.style.height = H+'px' }
  g.setTransform(r,0,0,r,0,0); g.clearRect(0,0,W,H);
  if (!s || hidden) return;
  const P = plot(); g.save(); g.beginPath(); g.rect(0,0,P.w,P.h); g.clip();
  for (const d of draft ? [...items, draft] : items) paint(d, P);
  g.restore();
}
function paint(d, P){
  const a = px(d.a), b = d.b && px(d.b), on = d.id === sel; if (a.y === null || b && b.y === null) return;
  g.strokeStyle = g.fillStyle = d.color; g.lineWidth = on ? 2.5 : 1.75; g.font = '600 13px Inter,system-ui,sans-serif';
  let lx, ly;
  if (d.type === 'zone'){
    const x = Math.min(a.x,b.x), y = Math.min(a.y,b.y), w = Math.abs(a.x-b.x), h = Math.abs(a.y-b.y);
    g.globalAlpha = .2; g.fillRect(x,y,w,h); g.globalAlpha = 1; g.lineWidth = on ? 2 : 1; g.strokeRect(x,y,w,h);
    lx = Math.max(x,0)+7; ly = y+17;
  } else if (d.type === 'line'){
    g.beginPath(); g.moveTo(a.x,a.y); g.lineTo(b.x,b.y); g.stroke();
    const m = a.x < b.x ? a : b; lx = Math.max(m.x,0)+7; ly = m.y-9;
  } else {
    g.beginPath(); g.moveTo(0,a.y); g.lineTo(P.w,a.y); g.stroke();
    const t = money(d.a.p); g.fillText(t, P.w-g.measureText(t).width-8, a.y-6); lx = 8; ly = a.y-6;
  }
  if (d.name) g.fillText(d.name, lx, ly);
  if (on) for (const h of handles(d)){ g.beginPath(); g.arc(h.x,h.y,5.5,0,7); g.fillStyle = '#16191c'; g.fill(); g.lineWidth = 2; g.stroke() }
}
function handles(d){
  if (d.type === 'hline') return [];
  const a = px(d.a), b = px(d.b), H = [{...a,tx:'a',py:'a'},{...b,tx:'b',py:'b'}];
  if (d.type === 'zone') H.push({x:a.x,y:b.y,tx:'a',py:'b'},{x:b.x,y:a.y,tx:'b',py:'a'});
  return H;
}
function hit(x, y, touch){
  if (hidden || !bars.length) return null; const m = touch ? 16 : 7;
  const s = items.find(d => d.id === sel);
  if (s) for (const h of handles(s)) if (Math.hypot(h.x-x,h.y-y) < m+4) return {d:s, h};
  for (let i = items.length-1; i >= 0; i--){
    const d = items[i], a = px(d.a), b = d.b && px(d.b);
    if (d.type === 'hline'){ if (Math.abs(a.y-y) < m) return {d} }
    else if (d.type === 'line'){
      const dx = b.x-a.x, dy = b.y-a.y, u = Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy || 1)));
      if (Math.hypot(a.x+u*dx-x, a.y+u*dy-y) < m) return {d};
    } else {
      const l = Math.min(a.x,b.x), r = Math.max(a.x,b.x), t = Math.min(a.y,b.y), e = Math.max(a.y,b.y);
      if (x > l-m && x < r+m && y > t-m && y < e+m){
        const edge = x < l+m || x > r-m || y < t+m || y > e-m;
        // dentro de una zona sin seleccionar se puede seguir moviendo el gráfico; un toque la selecciona
        return {d, soft:!edge && d.id !== sel};
      }
    }
  }
  return null;
}
const freeze = f => chart.applyOptions({handleScroll:!f, handleScale:!f});
function setTool(t){ tool = t; draft = null; if (t){ sel = null; if (hidden) hidden = false } freeze(!!t); $('wrap').classList.toggle('draw', !!t); $('wrap').classList.remove('hit'); ui();
  if (t) say(t === 'hline' ? 'Toca el precio donde quieres la línea' : t === 'zone' ? 'Arrastra de una esquina a la otra' : 'Arrastra del inicio al final de la línea') }
const pos = e => { const r = $('wrap').getBoundingClientRect(); return {x:e.clientX-r.left, y:e.clientY-r.top} };
const inPlot = q => { const P = plot(); return q.x >= 0 && q.y >= 0 && q.x < P.w && q.y < P.h };
function finish(){ const d = draft; setTool(''); $('msg').hidden = true; commit(copy(items)); items.push(d); sel = d.id; save() }

let tap = null, active = null;
$('wrap').addEventListener('pointerdown', e => {
  if (e.button || !bars.length || e.target.closest('#edit') || active !== null && active !== e.pointerId) return;
  const q = pos(e); if (!inPlot(q)) return; const p = pt(q.x,q.y);
  if (tool){
    active = e.pointerId;
    if (draft){ draft.b = p; draft.second = true }
    else { draft = {id:Date.now().toString(36)+Math.random().toString(36).slice(2,6), type:tool, color, name:'', a:p}; if (tool !== 'hline') draft.b = {...p} }
    tap = q; dirty = true; return;
  }
  const h = hit(q.x,q.y,e.pointerType !== 'mouse');
  tap = {...q, id:h ? h.d.id : null};
  if (h && !h.soft){ active = e.pointerId; freeze(true); sel = h.d.id; drag = {q, h:h.h, d0:copy(h.d), before:copy(items), moved:false}; ui() }
}, true);
addEventListener('pointermove', e => {
  if (!bars.length) return; const q = pos(e);
  if (active === e.pointerId || draft && active === null){
    if (draft){ const p = pt(q.x,q.y); if (draft.b) draft.b = p; else draft.a = p; dirty = true; return }
    if (drag){
      if (!drag.moved && Math.hypot(q.x-drag.q.x,q.y-drag.q.y) < 4) return; drag.moved = true;
      const d = items.find(i => i.id === drag.d0.id), o = drag.d0;
      if (drag.h){ const p = pt(q.x,q.y); d[drag.h.tx].t = p.t; d[drag.h.py].p = p.p }
      else for (const k of ['a','b']) if (o[k]){ const c = px(o[k]); d[k] = pt(c.x+q.x-drag.q.x, c.y+q.y-drag.q.y) }
      dirty = true; return;
    }
  }
  if (!tool && e.pointerType === 'mouse' && !e.buttons){ const h = inPlot(q) && e.target.closest('#chart') && hit(q.x,q.y); $('wrap').classList.toggle('hit', !!h && !h.soft) }
});
function up(e){
  const q = pos(e);
  if (active === e.pointerId){
    active = null;
    if (e.type === 'pointercancel'){ if (drag){ items = drag.before; drag = null; freeze(false) } draft = null; dirty = true; return }
    if (draft){
      const far = Math.hypot(q.x-tap.x,q.y-tap.y) > 6;
      if (draft.type === 'hline' || far || draft.second){ delete draft.second; finish() } else say('Ahora marca el segundo punto');
    } else if (drag){ freeze(false); const m = drag; drag = null; if (m.moved) commit(m.before); else ui() }
  } else if (tap && !tool && e.type === 'pointerup' && Math.hypot(q.x-tap.x,q.y-tap.y) < 6){ sel = tap.id; ui() }
  tap = null;
}
addEventListener('pointerup', up); addEventListener('pointercancel', up);

/* ---------- Controles ---------- */
function paintTfs(){ for (const b of $('tfs').children) b.setAttribute('aria-pressed', b.dataset.tf === tf[0]) }
$('tfs').innerHTML = TFS.map(t => `<button data-tf="${t[0]}">${t[1]}</button>`).join('');
$('tfs').onclick = e => { const b = e.target.closest('button'); if (b && b.dataset.tf !== tf[0]){ if (draft) setTool(''); open(TFS.find(t => t[0] === b.dataset.tf)) } };
$('sws').innerHTML = COLORS.map((c,i) => `<button class="sw" data-c="${c}" aria-label="Color ${i+1}" style="--c:${c}"><i></i></button>`).join('');
const tools = [...document.querySelectorAll('[data-tool]')];
tools.forEach(b => b.onclick = () => setTool(b.dataset.tool));
function ui(){
  dirty = true; const d = items.find(i => i.id === sel); if (!d) sel = null;
  tools.forEach(b => b.setAttribute('aria-pressed', b.dataset.tool === tool));
  $('edit').hidden = !d || hidden;
  if (d){ if (document.activeElement !== $('name') || $('name').dataset.id !== d.id) $('name').value = d.name; $('name').dataset.id = d.id;
    for (const s of $('sws').children) s.setAttribute('aria-pressed', s.dataset.c === d.color) }
  $('undo').disabled = !past.length; $('redo').disabled = !future.length; $('clear').disabled = !items.length;
  $('hide').textContent = hidden ? 'Mostrar' : 'Ocultar'; $('hide').setAttribute('aria-pressed', hidden);
}
$('sws').onclick = e => { const b = e.target.closest('button'), d = items.find(i => i.id === sel); if (!b || !d) return; commit(copy(items)); d.color = color = b.dataset.c; store.set('color', color); save() };
$('name').onchange = e => { const d = items.find(i => i.id === e.target.dataset.id), v = e.target.value.trim(); if (!d || d.name === v) return; commit(copy(items)); d.name = v; save() };
$('name').onkeydown = e => { if (e.key === 'Enter') e.target.blur() };
function del(){ if (!sel) return; commit(copy(items)); items = items.filter(i => i.id !== sel); sel = null; save() }
$('del').onclick = del;
$('undo').onclick = () => step(past, future); $('redo').onclick = () => step(future, past);
$('hide').onclick = () => { hidden = !hidden; if (hidden) setTool(''); sel = null; ui() };
$('clear').onclick = () => { commit(copy(items)); items = []; sel = null; save(); say('Dibujos borrados. Puedes recuperarlos con Deshacer') };
$('now').onclick = () => { ts.scrollToRealTime(); series.priceScale().applyOptions({autoScale:true}) };
addEventListener('keydown', e => {
  if (e.target.matches('input,textarea') || $('dlg').open) return; const k = e.key.toLowerCase();
  if (e.ctrlKey || e.metaKey){ if (k === 'z'){ e.preventDefault(); e.shiftKey ? step(future,past) : step(past,future) } else if (k === 'y'){ e.preventDefault(); step(future,past) } return }
  if (k === 'escape'){ sel = null; setTool('') } else if (k === 'delete' || k === 'backspace') del();
  else if (k === 'z') setTool('zone'); else if (k === 'l') setTool('line'); else if (k === 'h') setTool('hline');
});
/* ---------- Pasar dibujos entre dispositivos ---------- */
$('pass').onclick = () => { setTool(''); $('code').value = JSON.stringify(items); $('dm').textContent = items.length+' dibujos en este dispositivo'; $('dlg').showModal() };
$('cl').onclick = () => $('dlg').close();
$('empty').onclick = () => { $('code').value = ''; $('code').focus() };
$('cp').onclick = async () => { try { await navigator.clipboard.writeText($('code').value); $('dm').textContent = 'Copiado' } catch { $('code').focus(); $('code').select(); $('dm').textContent = 'Texto seleccionado: cópialo desde el menú' } };
const okPt = q => q && Number.isFinite(q.t) && Number.isFinite(q.p);
$('ld').onclick = () => {
  let a; try { a = JSON.parse($('code').value) } catch {}
  if (!Array.isArray(a) || !a.length || !a.every(d => d && typeof d.id === 'string' && ['zone','line','hline'].includes(d.type) && COLORS.includes(d.color) && okPt(d.a) && (d.type === 'hline' || okPt(d.b))))
    return void ($('dm').textContent = 'Ese código no es válido o está incompleto. No se cambió nada.');
  const got = new Map(a.map(d => [d.id, {id:d.id, type:d.type, color:d.color, name:String(d.name || '').slice(0,40), a:{t:d.a.t,p:d.a.p}, ...(d.type === 'hline' ? {} : {b:{t:d.b.t,p:d.b.p}})}]));
  commit(copy(items)); items = [...items.filter(d => !got.has(d.id)), ...got.values()]; sel = null; hidden = false; save();
  $('dlg').close(); say(got.size+' dibujos cargados');
};
ui(); frame(); open(tf); day();
}
