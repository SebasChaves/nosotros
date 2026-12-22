// Guarda la app en caché para que funcione sin internet.
// Sube el número de versión cada vez que cambies archivos.
const CACHE = 'nosotros-v1.75.0';
const FILES = ['./', './index.html', './styles.css', './app.js', './core.js', './data.js', './home.js', './alerts.js', './decide.js',
  './love.js', './moments.js', './photo-save.js', './lists.js', './money.js', './places.js', './trips.js', './trips-extra.js', './trips-dreams.js', './us.js', './quiz.js',
  './summary.js', './settings.js', './calendar.js', './shows.js', './tmdb-config.js', './games.js', './games-data.js', './booking.js', './stay-parse.js','./search.js', './tour.js', './testing.js', './tracking.js', './admin.js', './admin-juegos.js', './admin-pet.js', './admin-pregunta.js', './admin-guess.js','./recipes.js', './recipes-data.js', './daily.js', './map.js', './music.js', './badges.js', './lock.js', './location.js', './reminders.js', './snaps.js', './push.js', './push-config.js', './pet.js', './pet-art.js', './pet-data.js','./pet-games.js', './guess.js', './guess-data.js', './week.js', './cravings.js', './advent.js', './advent-gifts.js', './sorpresa.js', './racha.js', './tree.js', './diary.js', './liga.js', './mejengas.js', './toque.js', './presence.js', './icons.js','./lejos.js','./vacations.js', './plata.js', './plata-intro.js', './plata.css', './plata.html', './plata.webmanifest', './icon-plata-180.png', './empleo.js', './empleo.css', './postulaciones.html', './postulaciones.webmanifest', './icon-empleo-180.png','./car.js', './car-report.js','./season.js', './menu.js', './uso.js', './aprende.js', './pregunta.js', './preguntas-data.js', './arrows.js', './gifts.js', './bus.js', './fruta.js', './fruta-engine.js', './reportar.js', './money-tour.js', './money-charts.js', './money-mejengas.js', './shows-finder.js', './firebase-config.js', './manifest.json', './icon-180.png', './icon-192.png', './icon-512.png', './icon-badge.png'];
// Además de la app: la librería de Firebase, la tipografía y los pósters de películas.
const HOSTS = ['www.gstatic.com', 'fonts.googleapis.com', 'fonts.gstatic.com', 'image.tmdb.org'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});

// Primero intenta la red (para recibir actualizaciones); si no hay, usa la caché.
// Las conexiones con la base de datos pasan directo (Firebase maneja su propio modo sin internet).
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  const mine = url.origin === self.location.origin || HOSTS.includes(url.hostname);
  if (e.request.method !== 'GET' || !mine || url.pathname.endsWith('/version.json')) return;
  // Los archivos de la app se piden "sin caché" del navegador (con revalidación) para que una versión nueva llegue al instante.
  const own = url.origin === self.location.origin;
  e.respondWith(
    fetch(own ? new Request(url.href, { cache: 'no-cache', credentials: 'same-origin' }) : e.request)
      .then(res => {
        if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: e.request.mode === 'navigate' })) // ?snap, ?emu…
  );
});

/* ---------- Notificaciones (push.js / notificaciones/worker.js) ---------- */
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data ? e.data.text() : '' }; }
  // Urgentes (antojo 🔥): la etiqueta empieza con «urgente-». En Android se quedan en pantalla hasta tocarlas y vibran más.
  const loud = String(d.tag || '').startsWith('urgente-');
  // Salida en curso: la notificación queda fija (Android) con el botón «＋ Anotar gasto»; al terminar se quita
  const sticky = d.tag === 'outing-live';
  // Toque (toque.js, 1.23.0): cada tipo vibra distinto en Android (en iPhone no se puede)
  const TQ = { corazon: [70], latido: [90, 110, 90, 500, 90, 110, 90], abrazo: [600, 120, 600], beso: [40, 60, 40, 60, 220], extrano: [300, 200, 300, 200, 300], sync: [90, 110, 90, 300, 90, 110, 90, 300, 400] };
  const tq = String(d.tag || '').startsWith('toque-') ? TQ[String(d.tag).slice(6)] : null;
  const before = d.tag === 'outing-done' ? self.registration.getNotifications({ tag: 'outing-live' }).then(l => l.forEach(n => n.close())) : Promise.resolve();
  e.waitUntil(before.then(() => self.registration.showNotification(d.title || 'Futari', {
    body: d.body || '', icon: 'icon-192.png', badge: 'icon-badge.png', tag: d.tag || undefined, renotify: !!d.tag,
    ...(tq ? { vibrate: tq, silent: false } : {}),
    ...(loud ? { requireInteraction: true, vibrate: [400, 120, 400, 120, 800], silent: false } : {}),
    ...(sticky ? { requireInteraction: true, actions: [{ action: 'gasto', title: '＋ Anotar gasto' }] } : {}),
    data: { url: d.url || './' } })));
});
// Al tocar el aviso: si Futari ya está abierta, la trae al frente y le dice qué abrir; si no, la abre ahí.
self.addEventListener('notificationclick', e => {
  // La de la salida en curso no se cierra al tocarla: sigue ahí para el siguiente gasto
  if (e.notification.tag !== 'outing-live') e.notification.close();
  const url = new URL(e.notification.data?.url || './', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const c = list.find(w => w.url.startsWith(self.registration.scope));
    if (c) { c.postMessage({ futariOpen: url }); return c.focus(); }
    return self.clients.openWindow(url);
  }));
});
