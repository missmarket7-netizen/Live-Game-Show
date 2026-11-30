const CACHE_NAME = "wcq-v20261130-live-game-show-v8";
const APP_SHELL = [
"/",
"/index.html",
"/media-render-final.js?v=20261130-mrf-v1",
"/output-snapshot.js?v=20261118-output-bridge-v1",
"/app.js?v=20261118-independent-output-v1",
"/style.css?v=20261118-operator-write-auth-v1",
"/arena-extras.css?v=110",
"/manifest.json?v=20261106",
"/favicon.svg",
"/space-station/",
"/space-station/space-station-3d.js",
"/space-station/tiktok-live-client.js",
"/output",
"/output.css?v=20261118-independent-output-v1",
"/output.js?v=20261118-independent-output-v1",
"/studio",
"/studio-control",
"/studio.css?v=20261118-independent-studio-v1",
"/studio-director-state.js?v=20261118-independent-studio-v1",
"/studio.js?v=20261118-independent-studio-v1",
"/studio-control.css?v=20261118-independent-studio-v1",
"/studio-control.js?v=20261118-independent-studio-v1",
"/images/qaddaha.png",
"/images/logo.png",
"/images/girl-team.png",
"/images/boy-team.png"
];
const MEDIA_PREFIX = /^\/(flags|guess|name|images|sounds)\//;
self.addEventListener("install", (event) => {
event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (event) => {
event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (event) => {
const request = event.request;
const url = new URL(request.url);
if (request.method !== "GET" || url.pathname.startsWith("/api/") || url.pathname.startsWith("/live/")) return;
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
