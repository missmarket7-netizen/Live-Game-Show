const CACHE_NAME = "wcq-v20261219-live-game-show-v13";
const APP_SHELL = [
"/",
"/index.html",
"/media-render-final.js?v=20261201-mrf-v1",
"/output-snapshot.js?v=20261202-output-media-v2",
"/flag-view.js?v=20261202-flag-media-v1",
"/flag-path-resolver.js?v=20261202-flag-resolver-v2",
"/flag-name-resolver.js?v=20261201-resolver-v1",
"/app.js?v=20261217-question-cycle-v2",
"/style.css?v=20261202-show-floor-v5",
"/arena-extras.css?v=120",
"/manifest.json?v=20261106",
"/favicon.svg",
"/space-station/",
"/space-station/space-station-3d.js",
"/space-station/tiktok-live-client.js",
"/output",
"/output.css?v=20261202-question-media-v1",
"/output.js?v=20261202-question-media-v1",
"/studio",
"/studio/control/",
"/studio-control",
"/studio/assets/studio.css?v=20261202-question-media-v1",
"/studio-director-state.js?v=20261118-independent-studio-v1",
"/studio/assets/studio.js?v=20261202-question-media-v1",
"/studio/assets/studio-control.css?v=20261118-independent-studio-v1",
"/studio/assets/studio-control.js?v=20261118-independent-studio-v1",
"/images/qaddaha.png",
"/images/logo.png",
"/images/girl-team.png",
"/images/boy-team.png"
];
const MEDIA_PREFIX = /^\/(flags|guess|name|images|sounds)\//;
const MAROO_PREFIX = /^\/studio\/maroo(?:\/|$)/;
const ZODIAC_PREFIX = /^\/zodiac(?:\/|$)/;
self.addEventListener("install", (event) => {
event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (event) => {
event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener("message", (event) => {
if (!event.data || event.data.type !== "CLEAR_CACHES") return;
const clearPromise = caches.keys().then((keys) => Promise.all(keys.map((key) => caches.delete(key))));
if (event.ports && event.ports[0]) event.waitUntil(clearPromise.then(() => event.ports[0].postMessage({ type: "CACHES_CLEARED" })));
else event.waitUntil(clearPromise);
});
self.addEventListener("fetch", (event) => {
const request = event.request;
const url = new URL(request.url);
if (request.method !== "GET" || url.pathname.startsWith("/api/") || url.pathname.startsWith("/live/") || MAROO_PREFIX.test(url.pathname) || ZODIAC_PREFIX.test(url.pathname)) return;
/* الوسائط الثابتة: cache-first مع تحديث خلفي — لا سقوط عند اهتزاز الشبكة */
if (url.origin === self.location.origin && MEDIA_PREFIX.test(url.pathname)) {
event.respondWith((async () => {
const cache = await caches.open(CACHE_NAME);
const cached = await cache.match(request, { ignoreSearch: true });
const network = fetch(request).then((res) => {
if (res && res.ok) cache.put(request, res.clone());
return res;
}).catch(() => null);
if (cached) { network; return cached; }
const res = await network;
if (res) return res;
return Response.error();
})());
return;
}
event.respondWith(fetch(request).then((response) => {
if (response.ok && url.origin === self.location.origin) {
const copy = response.clone();
caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
}
return response;
}).catch(() => caches.match(request).then((cached) => cached || caches.match("/index.html"))));
});
