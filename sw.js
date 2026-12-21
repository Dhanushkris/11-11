const C='academy1111-web-v2',F=['/','/index.html','/manifest.json','/icon-192.png','/icon-512.png','/icon-512-maskable.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(F)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))));self.clients.claim()});
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;const u=new URL(e.request.url);
 if(u.origin===location.origin&&(e.request.mode==='navigate'||u.pathname==='/'||u.pathname==='/index.html')){
  e.respondWith(fetch(e.request).then(r=>{const cp=r.clone();caches.open(C).then(c=>c.put('/index.html',cp));return r}).catch(()=>caches.match('/index.html')));return}
 e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request).then(res=>{if(u.origin===location.origin||u.host.endsWith('gstatic.com')||u.host.endsWith('googleapis.com')){const cp=res.clone();caches.open(C).then(c=>c.put(e.request,cp))}return res})))});
