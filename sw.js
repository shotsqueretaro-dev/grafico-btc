// Solo muestra avisos; no guarda copias de la página, para que siempre se abra la última versión.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({type:'window', includeUncontrolled:true}).then(c => c[0] ? c[0].focus() : self.clients.openWindow('./')));
});
