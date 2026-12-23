// Offline cache: the app works without internet once opened.
const CACHE = 'aura-v39';
const FILES = ['./', 'index.html', 'css/style.css', 'js/app.js', 'js/store.js', 'js/ui.js', 'js/pomodoro.js', 'js/sync.js', 'js/sync-config.js', 'js/merge.js', 'js/undo.js', 'js/motion.js', 'js/ids.js', 'js/images.js', 'js/moods.js', 'js/wheel.js', 'js/ics.js', 'js/layout.js', 'js/areas.js', 'js/collage.js', 'js/journal.js', 'js/intro.js', 'js/nav.js', 'js/photo.js', 'js/summary.js',
  'js/data/quotes.js', 'js/data/lists.js', 'js/data/finance.js', 'js/data/places.js', 'js/data/world.js', 'js/views/map.js',
  'js/views/home.js', 'js/views/vision.js', 'js/views/tasks.js', 'js/views/health.js', 'js/views/kitchen.js', 'js/views/chores.js', 'js/views/lenses.js', 'js/views/goals.js', 'js/views/habits.js', 'js/views/year.js', 'js/views/money.js', 'js/views/challenges.js', 'js/views/notes.js', 'js/views/projects.js', 'js/views/people.js', 'js/views/travel.js',
  'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'icon-round-48.png', 'icon-round-192.png', 'icon-round-512.png'];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())
));
// Network first, so updates show up; cache when offline.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' }).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});

// Tapping a reminder opens the app on the chores page.
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = './' + (e.notification.data?.url || '');
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const win = list[0];
    return win ? win.navigate(url).then(w => (w || win).focus()) : self.clients.openWindow(url);
  }));
});
