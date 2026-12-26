// Muestra avisos y pide la página siempre fresca al abrirla; no guarda copias.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({type:'window', includeUncontrolled:true}).then(c => c[0] ? c[0].focus() : self.clients.openWindow('./')));
});
self.addEventListener('fetch', e => { if (e.request.mode === 'navigate') e.respondWith(fetch(e.request.url, {cache:'no-cache', credentials:'same-origin'}).catch(() => fetch(e.request))) });
// Avisos que llegan con la app cerrada
self.addEventListener('push', e => e.waitUntil((async () => {
  let m = {}; try { m = e.data.json() } catch {}
  const n = v => Number(v).toLocaleString('es-MX', {minimumFractionDigits:2, maximumFractionDigits:2}), o = {icon:'btc-192.png', vibrate:[200,100,200]};
  if (m.t === 'google') return self.registration.showNotification('Revisor de cada minuto activado', {...o, body:'Google revisará el precio cada minuto, aunque la app esté cerrada', tag:'inicio'});
  if (m.t !== 'zona') return self.registration.showNotification('Avisos con la app cerrada activados', {...o, body:'Este dispositivo recibirá un aviso cuando BTC toque tus zonas', tag:'inicio'});
  try { await (await caches.open('avisos')).put('./aviso/'+m.id, new Response(String(m.at))) } catch {} // la app lo consulta para no repetirlo
  const before = await self.registration.getNotifications({tag:m.id}); // si la app abierta ya avisó, se actualiza sin volver a sonar
  const hour = new Date(m.at).toLocaleTimeString('es-MX', {hour:'2-digit', minute:'2-digit', hour12:false});
  return self.registration.showNotification('BTC tocó '+m.name, {...o, tag:m.id, renotify:!before.length, body:'A las '+hour+(m.a === m.b ? ', línea en '+n(m.a) : ', zona de '+n(m.a)+' a '+n(m.b))});
})()));
