// Service worker : l'appli marche hors ligne après la première ouverture.
// Tous les fichiers de l'appli sont mis en cache à l'installation ; ensuite le
// cache sert d'abord, le réseau ne sert qu'aux fichiers absents.
// À chaque publication, VERSION change (tools/publish_app.mjs) : le nouveau
// service worker recharge tout et efface l'ancien cache.

const VERSION = '0.34-20261206-2e2a766';
const CACHE = `fastmetal-${VERSION}`;

// Liste contrôlée par tests/app_files.test.js : chaque fichier de l'appli doit y être.
const APP_FILES = [
  './',
  'index.html',
  'manifest.json',
  'data/profiles.json',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'src/core/cutting.js',
  'src/core/estimate.js',
  'src/core/fishmouth.js',
  'src/core/format.js',
  'src/core/pricing.js',
  'src/core/profiles.js',
  'src/core/project.js',
  'src/core/report.js',
  'src/core/weights.js',
  'src/storage/draft-store.js',
  'src/storage/settings-store.js',
  'src/templates/common.js',
  'src/templates/door.js',
  'src/templates/fishmouth-sketch.js',
  'src/templates/frame.js',
  'src/templates/gate.js',
  'src/templates/guardrail-sketch.js',
  'src/templates/guardrail.js',
  'src/templates/menuiserie-sketch.js',
  'src/templates/parts-list.js',
  'src/templates/registry.js',
  'src/templates/sketch-kit.js',
  'src/ui/forms.js',
  'src/ui/main.js',
  'src/ui/price-views.js',
  'src/ui/styles.css',
  'src/ui/thumbs.js',
  'src/ui/version.js',
  'src/ui/views.js',
];

self.addEventListener('install', (event) => {
  // cache: 'reload' : chaque fichier est relu sur le serveur, jamais dans le cache HTTP
  // du navigateur (GitHub Pages le garde 10 minutes), sinon une mise à jour
  // pourrait remplir le nouveau cache avec d'anciens fichiers.
  const requests = APP_FILES.map((f) => new Request(f, { cache: 'reload' }));
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(requests)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('fastmetal-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(req).catch(() => (req.mode === 'navigate' ? caches.match('index.html') : Response.error()));
    }),
  );
});
