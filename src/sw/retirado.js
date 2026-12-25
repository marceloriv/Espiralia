// Retirada de emergencia: ocupa el lugar de sw.js, borra las cachés propias y se da de baja.
// Borrar sw.js del sitio no sirve: con un 404, el service worker ya instalado sigue funcionando.
self.addEventListener('install', () => {
  void self.skipWaiting();
});

self.addEventListener('activate', evento => {
  evento.waitUntil((async () => {
    const propias = (await caches.keys()).filter(nombre => nombre.startsWith('espiralia-'));
    await Promise.all(propias.map(nombre => caches.delete(nombre)));
    await self.registration.unregister();
  })());
});
