/* global VERSION, LISTA */
// scripts/serviceWorker.ts antepone VERSION ("espiralia-" y un hash del build) y LISTA ([ruta, integridad]).
// Solo guarda los archivos de LISTA. Los datos de los perfiles no son peticiones de red y nunca pasan por aquí.
const ALCANCE = self.registration.scope;
const PORTADA = `${ALCANCE}index.html`;
const MARCA = `${ALCANCE}activada`;

const guardar = async (cache, ruta, integridad) => {
  const url = ALCANCE + ruta;
  // Los archivos con integridad conservan el nombre entre versiones: se revalidan, y si el servidor aún entrega el
  // anterior la instalación falla y se reintenta en la próxima revisión. Los demás llevan el hash en el nombre.
  const respuesta = (!integridad && await caches.match(url)) || await fetch(url, integridad ? { cache: 'no-cache', integrity: integridad } : undefined);
  if (!respuesta.ok || respuesta.redirected) throw new Error(`No se pudo guardar ${ruta}`);
  await cache.put(url, respuesta);
};

self.addEventListener('install', evento => {
  evento.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    await Promise.all(LISTA.map(([ruta, integridad]) => guardar(cache, ruta, integridad)));
  })());
});

// Quedan la versión nueva y la que estaba en uso, porque otra pestaña puede seguir pidiendo sus archivos.
// El origen se comparte con otros proyectos: solo se borran las cachés propias.
const limpiar = async () => {
  const previas = [];
  for (const nombre of await caches.keys()) {
    if (!nombre.startsWith('espiralia-') || nombre === VERSION) continue;
    const marca = await (await caches.open(nombre)).match(MARCA);
    previas.push({ nombre, activada: marca ? Number(await marca.text()) : 0 });
  }
  previas.sort((a, b) => b.activada - a.activada);
  await Promise.all(previas.filter((p, i) => i > 0 || !p.activada).map(p => caches.delete(p.nombre)));
  await (await caches.open(VERSION)).put(MARCA, new Response(String(Date.now())));
};

self.addEventListener('activate', evento => {
  evento.waitUntil(limpiar().then(() => self.clients.claim()));
});

// Sin esta orden, la versión nueva espera a que se cierren todas las pestañas.
self.addEventListener('message', evento => {
  if (evento.data === 'activar') void self.skipWaiting();
});

const buscar = async clave => {
  const actual = await (await caches.open(VERSION)).match(clave, { ignoreVary: true });
  return actual ?? await caches.match(clave, { ignoreVary: true }) ?? fetch(clave);
};

self.addEventListener('fetch', evento => {
  const { url, method, mode } = evento.request;
  if (method !== 'GET' || !url.startsWith(ALCANCE)) return;
  if (mode !== 'navigate') {
    evento.respondWith(buscar(evento.request));
    return;
  }
  const { pathname } = new URL(url);
  const resto = pathname.slice(new URL(ALCANCE).pathname.length);
  if (resto === '' || resto === 'index.html') {
    evento.respondWith(buscar(PORTADA));
    return;
  }
  // La portada usa rutas relativas y no funciona en una subcarpeta: se vuelve a la raíz, como hace 404.html.
  const vista = resto.replace(/\/+$/, '');
  evento.respondWith(Response.redirect(ALCANCE + (vista === 'index.html' ? '' : `#/${vista}`)));
});
