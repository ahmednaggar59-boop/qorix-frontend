// QORIX: cache only an offline notice and public static icons.
// Never cache API responses, accounts, admin pages, orders or checkout.
const CACHE='qorix-offline-v1';
const SAFE_FILES=['/offline.html','/icon-192.png','/icon-512.png'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(SAFE_FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('qorix-offline-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url);
 if(req.method!=='GET'||url.origin!==self.location.origin)return;
 if(req.mode==='navigate'&&!url.pathname.startsWith('/admin')){
  event.respondWith(fetch(req).catch(()=>caches.match('/offline.html')));
 }else if(SAFE_FILES.includes(url.pathname)){
  event.respondWith(caches.match(req).then(found=>found||fetch(req)));
 }
});
