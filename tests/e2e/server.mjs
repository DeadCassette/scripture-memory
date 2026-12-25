// A stand-in for Supabase: serves public/, a tiny sign-in API, and the real supabase/schema.sql on an in-memory Postgres.
import{createServer}from"node:http";import{readFileSync,existsSync}from"node:fs";import{randomUUID}from"node:crypto";import{PGlite}from"@electric-sql/pglite";
const root=new URL("../../",import.meta.url).pathname,port=+process.env.PORT||8130,db=new PGlite();
await db.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key,email text unique,pw text,created_at timestamptz default now());
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('app.uid',true),'')::uuid$$;grant usage on schema auth to anon,authenticated;grant execute on function auth.uid() to anon,authenticated;`);
const schema=readFileSync(root+"supabase/schema.sql","utf8");await db.exec(schema);await db.exec(schema); // must be safe to run twice
const b64=o=>Buffer.from(JSON.stringify(o)).toString("base64url"),T={".js":"text/javascript",".html":"text/html",".css":"text/css",".png":"image/png",".woff2":"font/woff2",".webmanifest":"application/manifest+json"};
const sess=u=>{const exp=Math.floor(Date.now()/1000)+3600;return{access_token:`${b64({alg:"HS256",typ:"JWT"})}.${b64({sub:u.id,exp,role:"authenticated"})}.c2ln`,token_type:"bearer",expires_in:3600,expires_at:exp,refresh_token:u.id,user:{id:u.id,email:u.email,aud:"authenticated",role:"authenticated",app_metadata:{},user_metadata:{},created_at:new Date().toISOString()}}};
const as=(role,uid,f)=>db.transaction(async t=>{await t.query("select set_config('app.uid',$1,true)",[uid||""]);await t.exec(`set local role ${role}`);return f(t)});
createServer(async(q,r)=>{
  let body="";for await(const c of q)body+=c;const u=new URL(q.url,"http://x"),j=body?JSON.parse(body):{};
  const out=(s,o)=>{r.writeHead(s,{"content-type":"application/json"});r.end(o===undefined?"":JSON.stringify(o))};
  const tok=(q.headers.authorization||"").split(".")[1];let uid="";try{uid=JSON.parse(Buffer.from(tok,"base64url")).sub||""}catch(e){}
  try{
    if(u.pathname==="/auth/v1/signup"){const id=randomUUID();try{await db.query("insert into auth.users(id,email,pw) values($1,$2,$3)",[id,j.email,j.password])}catch(e){return out(422,{code:"user_already_exists",msg:"User already registered"})}return out(200,sess({id,email:j.email}))}
    if(u.pathname==="/auth/v1/token"){const pw=u.searchParams.get("grant_type")==="password";const x=pw?await db.query("select * from auth.users where email=$1 and pw=$2",[j.email,j.password]):await db.query("select * from auth.users where id=$1",[j.refresh_token]);return x.rows[0]?out(200,sess(x.rows[0])):out(400,{code:"invalid_credentials",msg:"Invalid login credentials"})}
    if(u.pathname==="/auth/v1/logout")return out(204);
    if(u.pathname.startsWith("/rest/v1/rpc/")){const f=u.pathname.slice(13),ks=Object.keys(j);if(!/^[a-z_]+$/.test(f)||ks.some(k=>!/^[a-z_]+$/.test(k)))return out(400,{});const sql=`select public.${f}(${ks.map((k,i)=>`${k}=>$${i+1}`).join(",")}) x`,a=ks.map(k=>j[k]);
      const x=await as(uid?"authenticated":"anon",uid,t=>t.query(sql,a));return out(200,x.rows[0].x||null)}
    if(u.pathname==="/test/sql"){try{const x=await as(j.role,j.uid,t=>t.query(j.sql));return out(200,x.rows)}catch(e){return out(200,{error:e.message})}}
  }catch(e){return out(400,{code:e.code,message:e.message})}
  if(u.pathname==="/config.js"){r.writeHead(200,{"content-type":T[".js"]});return r.end(`window.APP_CONFIG={supabaseUrl:"http://localhost:${port}",supabaseKey:"test"};`)}
  const p=root+"public"+(u.pathname==="/"?"/index.html":u.pathname);if(!existsSync(p)){r.writeHead(404);return r.end()}
  r.writeHead(200,{"content-type":T[p.slice(p.lastIndexOf("."))]||"text/plain"});r.end(readFileSync(p));
}).listen(port,()=>console.log("ready",port));
