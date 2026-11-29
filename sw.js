const CACHE = 'semester-planner-public-v2';
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.add('/semester-planner/offline.html')));
});
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith('semester-planner-public-') && name !== CACHE) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  // Only fingerprinted public code/styles are immutable; never cache account responses.
  if(/^\/assets\/[a-zA-Z0-9_-]+-[A-Z0-9]{8}\.(js|css)$/.test(url.pathname)) {
    event.respondWith((async()=>{
      let cache;try{cache=await caches.open(CACHE);}catch{return fetch(event.request);}
      const hit=await cache.match(event.request).catch(()=>null);
      if(hit)return hit;
      const response=await fetch(event.request);
      if(response.ok && /javascript|text\/css/.test(response.headers.get('content-type')||'')){
        const copy=response.clone();
        event.waitUntil((async()=>{try{await cache.put(event.request,copy);
        const keys=await cache.keys();
        for(const key of keys.slice(0,Math.max(0,keys.length-40)))if(new URL(key.url).pathname.startsWith('/assets/'))await cache.delete(key);
        }catch{}})());
      }
      return response;
    })());
    return;
  }
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).catch(() => caches.match('/semester-planner/offline.html')));
  }
});
