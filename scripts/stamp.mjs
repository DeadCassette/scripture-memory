// Fingerprints public/ into sw.js so installed apps notice updates. Netlify runs this on every deploy.
import{readFileSync,writeFileSync,readdirSync,statSync}from"node:fs";import{createHash}from"node:crypto";import{join}from"node:path";
const root=new URL("../public/",import.meta.url).pathname,files=[];
(function walk(d){for(const f of readdirSync(join(root,d)).sort()){const p=d?d+"/"+f:f;statSync(join(root,p)).isDirectory()?walk(p):p!=="sw.js"&&!f.startsWith(".")&&files.push(p)}})("");
const h=createHash("sha256");for(const f of files)h.update(f).update(readFileSync(join(root,f)));
// Bible books are fetched when someone adds them, not stored up front
const list=["./",...files.filter(f=>f!=="index.html"&&!f.startsWith("bible/"))],sw=join(root,"sw.js");
writeFileSync(sw,readFileSync(sw,"utf8").replace(/^const VERSION=.*$/m,`const VERSION="${h.digest("hex").slice(0,10)}",FILES=${JSON.stringify(list)};`));
console.log("stamped",list.length,"files");
