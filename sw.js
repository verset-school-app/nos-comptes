const V='nc-4',F=['./','index.html','style.css','config.js','app.js','qrcode.js','gabarito.woff2','manifest.webmanifest','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(F.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
// Le domaine peut héberger d'autres applis : on ne touche qu'à nos propres caches.
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('nc-')&&x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const r=e.request;if(r.method!=='GET'||!r.url.startsWith(self.registration.scope))return;
 e.respondWith(caches.open(V).then(async c=>{const hit=await c.match(r,{ignoreSearch:true});const net=fetch(r.mode==='navigate'?r:new Request(r,{cache:'no-cache'})).then(x=>{if(x.ok)c.put(r,x.clone());return x});
  if(hit){e.waitUntil(net.catch(()=>{}));return hit}return net.catch(()=>c.match('index.html'))}))});
