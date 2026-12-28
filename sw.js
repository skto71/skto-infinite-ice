// Кеш только для этой установки. Игровые данные хранятся отдельно в IndexedDB.
const own='skto-circle:'+self.registration.scope+':';
const hashes={"apple-touch-icon.png":"bd568ded42cce76c568990546e3aeb7eccd5d15f1683f95d0f17831694185793","icon-192.png":"5a6575807c1ee4fbb6c27148743a12c00b2d81586624f3f829e6f0698b3ffc39","icon-512.png":"27076f883b8f51c7bc2b95c169edfd241087d4fbc9d1a93730cb37cdf76549fe","icon-maskable-512.png":"cb7d898cfef12a7bcfcb9987af8e0dc581cc357a4af76db6600382cd82ed5cce","index.html":{"head":"2e3f1fd1c187ba3a496468a679197291954211b16120d826e5cee18ae2a1a63d","body":"0cbaa2509b97810c5a0feece7f3b41ee1daecfa103eae9890c2f6ba0d969c5ff"},"manifest.webmanifest":"79432b9a65b3fe6b23f965004f93557292771802b59cf805addf9f8cfd46a179"};
const version=own+'1.10.1-5cd07263517970';
const base=self.registration.scope;
const route=path=>new URL(path,base).href;
// Платформа может вставить свои служебные теги до или после игры.
// Проверяем именно те два фрагмента HTML, которые были собраны вместе.
function marker(bytes,label,offset){
 const pat=new TextEncoder().encode('<!--'+label+'-->');
 for(let at=bytes.indexOf(pat[0],offset);at>=0;at=bytes.indexOf(pat[0],at+1)){
   if(pat.every((b,i)=>bytes[at+i]===b))return [at,at+pat.length]
 }
 throw Error('Missing '+label)
}
async function match(data,hash){
 const bin=await crypto.subtle.digest('SHA-256',data);
 return Array.from(new Uint8Array(bin),n=>n.toString(16).padStart(2,'0')).join('')===hash;
}
async function verify(html,checks){
 const bytes=new Uint8Array(html);
 let from=0;
 for(const tag of ['head','body']){
   const start=marker(bytes,'skto-'+tag,from);
   const end=marker(bytes,'end-'+tag,start[1]);
   if(!await match(bytes.subarray(start[1],end[0]),checks[tag]))return false;
   from=end[1];
 }
 return true
}
async function installGame(){
 const cache=await caches.open(version);
 try{
  for(const [path,hash] of Object.entries(hashes)){
   const req=new Request(route(path),{cache:'reload',credentials:'same-origin'});
   const res=await fetch(req);
   if(res.status!==200||res.redirected)throw Error(path);
   const raw=await res.clone().arrayBuffer();
   const ok=path==='index.html'?await verify(raw,hash):await match(raw,hash);
   if(!ok)throw Error('Incomplete update '+path);
   await cache.put(req,res);
  }
 }catch(err){await caches.delete(version);throw err}
}
self.addEventListener('install',e=>e.waitUntil(installGame()));
self.addEventListener('message',e=>{if(e.data==='apply')e.waitUntil(self.skipWaiting())});
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith(own)&&key!==version)await caches.delete(key);
 await self.clients.claim()
})()));
self.addEventListener('fetch',e=>{
 const r=e.request;
 if(r.method!=='GET'||!r.url.startsWith(base))return;
 const rel=r.url.slice(base.length).split('?')[0]||'index.html';
 if(!Object.prototype.hasOwnProperty.call(hashes,rel))return;
 e.respondWith((async()=>{
   try{const c=await caches.open(version);const hit=await c.match(route(rel));if(hit)return hit}catch{}
   return fetch(r)
 })())
});
