const CACHE = 'edgehope-shell-v120b4';
const SHARE_CACHE = 'saturday-edge-share-v1';
const SHARED_BET_SLIP_KEY = './shared-bet-slip';
const SHARED_HISTORY_TEXT_KEY = './shared-history-text';
const SHELL = ['./', './index.html', './styles.css?v=120b4', './app.js?v=120b4', './integrity.js?v=120b4', './cbb-model.js?v=120b4', './cbb-coverage.js?v=120b4', './cbb-research.js?v=120b4', './manifest.webmanifest', './icon-192.png', './icon-512.png'];

self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then(async cache => {
    await Promise.allSettled(SHELL.map(async url => {
      const response = await fetch(url);
      if(response.ok)await cache.put(url,response);
    }));
  }));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE && key !== SHARE_CACHE).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);

  if(event.request.method === 'POST' && url.pathname.endsWith('/share-target')){
    event.respondWith((async()=>{
      try{
        const formData = await event.request.formData();
        const file = formData.get('betSlipImage');
        const sharedText = [formData.get('sharedTitle'),formData.get('sharedText')].filter(Boolean).join('\n').trim();
        const cache = await caches.open(SHARE_CACHE);
        if(file && typeof file.arrayBuffer === 'function' && file.size){
          await cache.put(
            SHARED_BET_SLIP_KEY,
            new Response(file, {headers:{'Content-Type':file.type || 'image/png'}})
          );
          return Response.redirect(new URL('./?importBetSlip=1', event.request.url).toString(), 303);
        }
        if(sharedText){
          await cache.put(
            SHARED_HISTORY_TEXT_KEY,
            new Response(sharedText, {headers:{'Content-Type':'text/plain; charset=utf-8'}})
          );
          return Response.redirect(new URL('./?importHistory=1', event.request.url).toString(), 303);
        }
        return Response.redirect(new URL('./', event.request.url).toString(), 303);
      }catch(error){
        return Response.redirect(new URL('./?importBetSlipError=1', event.request.url).toString(), 303);
      }
    })());
    return;
  }

  if(event.request.method !== 'GET') return;
  // Never intercept provider/API requests, even if a previous version cached them.
  if(url.origin!==self.location.origin || event.request.cache==='no-store' || !SHELL.some(path=>new URL(path,self.registration.scope).href===url.href)) {
    if(event.request.mode!=='navigate')return;
    if(url.origin!==self.location.origin)return;
  }

  event.respondWith(
    fetch(event.request)
      .then(response => {
        if(response.ok){const clone = response.clone();
        caches.open(CACHE).then(cache => cache.put(event.request, clone)).catch(()=>{});}
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
