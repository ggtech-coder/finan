const CACHE = 'financas-v8';
const BASE = '/finan';
const ASSETS = [
  '/', '/index.html', '/css/main.css', '/legal.css', '/manifest.json', '/privacidade.html', '/termos.html',
  '/icons/icon-192.png', '/icons/icon-512.png',
  ...['config','db','utils','ui','insights','calendar','transactions','goals','patrimony','cards','budget',
      'reports','dashboard','backup','notifications','settings','app','auth'].map(f => `/js/${f}.js`)
].map(p => BASE + p);

// ── Push (Firebase Cloud Messaging) ─────────────────────────
try {
  importScripts('https://www.gstatic.com/firebasejs/9.23.0/firebase-app-compat.js');
  importScripts('https://www.gstatic.com/firebasejs/9.23.0/firebase-messaging-compat.js');
  firebase.initializeApp({
    apiKey: "AIzaSyCr1E15vm1plODoJzY4_oU2C50Kkxymxco",
    authDomain: "finan-981b3.firebaseapp.com",
    projectId: "finan-981b3",
    storageBucket: "finan-981b3.firebasestorage.app",
    messagingSenderId: "387175228025",
    appId: "1:387175228025:web:751927cad80704b58aeaa8"
  });
  // Mensagens com "notification" são exibidas automaticamente pelo SDK em segundo plano
  firebase.messaging();
} catch (e) { /* offline na instalação: segue sem push */ }

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.FCM_MSG && e.notification.data.FCM_MSG.notification && e.notification.data.FCM_MSG.notification.click_action) || (BASE + '/');
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) if (c.url.includes(BASE) && 'focus' in c) return c.focus();
    return clients.openWindow(url);
  }));
});

// ── Cache ───────────────────────────────────────────────────
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.allSettled(ASSETS.map(u => c.add(u)))));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);

  // Navegação: rede primeiro (sempre a versão mais nova), cache se offline
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(() =>
      caches.match(e.request).then(r => r || caches.match(BASE + '/index.html'))));
    return;
  }

  // Firebase / Google / CDNs: sempre rede (com fallback de cache)
  if (url.origin !== location.origin) {
    if (/gstatic|jsdelivr|fonts\./.test(url.hostname)) {
      e.respondWith(caches.match(e.request).then(cached => {
        const net = fetch(e.request).then(r => {
          if (r && r.status === 200) { const rc = r.clone(); caches.open(CACHE).then(c => c.put(e.request, rc)); }
          return r;
        }).catch(() => cached);
        return cached || net;
      }));
    }
    return;
  }

  // Arquivos do app: responde do cache e atualiza em segundo plano
  e.respondWith(caches.match(e.request).then(cached => {
    const net = fetch(e.request).then(r => {
      if (r && r.status === 200) { const rc = r.clone(); caches.open(CACHE).then(c => c.put(e.request, rc)); }
      return r;
    }).catch(() => cached);
    return cached || net;
  }));
});
