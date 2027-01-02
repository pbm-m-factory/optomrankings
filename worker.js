// Network first. Cache only public files, never queries, external links or analytics.
const root=new URL(self.registration.scope);
const prefix='optomrankings:'+root.pathname+':';
const version=prefix+'17';
const files=['index.html','app.js','style.css','eye.jpg','app.webmanifest','app-192.png','app-512.png',
 'countries.html','institutions.html','methodology.html','achievements.html','statistics.html',
 'snapshot.js','status.js','export.js','analytics.js','daily.js','highlights.js','highlights.css','install.js',
 'history.html','projections.html','study-2026.html','projection-names.js','validation.js'];
const url=name=>new URL(name,root).href;
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(version);
  await cache.addAll(files.map(name=>new Request(url(name),{cache:'no-cache'})));
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  await Promise.all((await caches.keys()).filter(k=>k.startsWith(prefix)&&k!==version).map(k=>caches.delete(k)));
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const req=event.request,u=new URL(req.url);
  if(req.method!=='GET'||u.origin!==root.origin||!u.pathname.startsWith(root.pathname))return;
  const file=u.pathname.slice(root.pathname.length)||'index.html';
  // A manual check must never report a saved offline copy as a fresh network result.
  if(file==='snapshot.js'&&u.searchParams.has('refresh'))return;
  if(!files.includes(file))return;
  const key=url(file);
  event.respondWith((async()=>{
    try{
      const res=await fetch(req,{cache:'no-cache'});
      if(res.ok&&!res.redirected&&(!u.search||['?v=summary','?v=designation','?v=align','?v=names','?v=periods','?v=calendar','?v=annual','?v=highlights','?v=monthly','?v=halfyear','?v=milestones','?v=daily','?v=editorial','?v=pages','?v=leaders','?v=curators','?v=refresh'].includes(u.search))){
        try{const cache=await caches.open(version);await cache.put(key,res.clone())}catch{}
      }
      return res;
    }catch{
      const saved=await caches.match(key,{cacheName:version});
      if(saved){
        if(event.clientId)(await self.clients.get(event.clientId))?.postMessage('saved-copy');
        return saved;
      }
      return Response.error();
    }
  })());
});
