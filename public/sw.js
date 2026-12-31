/* The version is a fingerprint of the app's files. scripts/stamp.mjs updates it and the file list. */
const VERSION="58dc4676c1",FILES=["./","config.js","fonts/atkinson-hyperlegible-latin-400-normal.woff2","fonts/inter-latin-400-normal.woff2","fonts/inter-latin-500-normal.woff2","fonts/inter-latin-600-normal.woff2","fonts/newsreader-latin-600-normal.woff2","icons/icon-180.png","icons/icon-192.png","icons/icon-512.png","js/account.js","js/app.js","js/books.js","js/catalog.js","js/check.js","js/friends.js","js/mic.js","js/parse.js","js/profile.js","js/random.js","js/store.js","js/sync.js","js/trouble.js","manifest.webmanifest","privacy.html","styles.css","vendor/supabase.js"];
const CACHE="scripture-"+VERSION;
addEventListener("install",e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(u=>new Request(u,{cache:"reload"})))).then(()=>skipWaiting())));
addEventListener("activate",e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith("scripture-")&&x!==CACHE).map(x=>caches.delete(x)))).then(()=>clients.claim())));
addEventListener("fetch",e=>{
  const u=new URL(e.request.url);if(e.request.method!=="GET"||u.origin!==location.origin)return;
  const page=e.request.mode==="navigate"&&!u.pathname.endsWith("privacy.html");
  e.respondWith(caches.open(CACHE).then(async c=>(await c.match(page?"./":e.request,{ignoreSearch:true}))||fetch(e.request)));
});
