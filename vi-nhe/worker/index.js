// API đồng bộ. Máy chủ chỉ lưu bản mã hóa: không có khóa giải mã và không đọc được sổ.
// Mỗi lần ghi phải kèm phiên bản (X-Rev) đang có, nên hai thiết bị không thể ghi đè lẫn nhau.
const MAX_BYTES=1_900_000; // D1 giới hạn 2 MB mỗi dòng.
const baseHeaders={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const reply=(status,body,headers={})=>new Response(JSON.stringify(body),{status,headers:{...baseHeaders,'Content-Type':'application/json; charset=utf-8',...headers}});
async function sha256(text){const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));return [...new Uint8Array(hash)].map(b=>b.toString(16).padStart(2,'0')).join('');}

async function read(db,id,known){
 const row=await db.prepare('SELECT rev, CASE WHEN rev = ?2 THEN NULL ELSE data END AS data FROM vaults WHERE id = ?1').bind(id,known).first();
 if(!row)return reply(404,{error:'no-vault'});
 if(row.data===null)return new Response(null,{status:204,headers:{...baseHeaders,'X-Rev':row.rev}});
 return new Response(row.data,{headers:{...baseHeaders,'Content-Type':'text/plain; charset=utf-8','X-Rev':row.rev}});
}

async function write(db,id,known,request,maxVaults){
 if(Number(request.headers.get('Content-Length'))>MAX_BYTES)return reply(413,{error:'too-large'});
 const data=await request.text();
 if(!data)return reply(400,{error:'empty'});
 if(data.length>MAX_BYTES)return reply(413,{error:'too-large'});
 const rev=crypto.randomUUID(),now=new Date().toISOString();
 const saved=known
  ?await db.prepare('UPDATE vaults SET rev = ?1, data = ?2, updated_at = ?3 WHERE id = ?4 AND rev = ?5 RETURNING rev').bind(rev,data,now,id,known).first()
  :await db.prepare('INSERT INTO vaults (id, rev, data, updated_at) SELECT ?1, ?2, ?3, ?4 WHERE (SELECT COUNT(*) FROM vaults) < ?5 ON CONFLICT DO NOTHING RETURNING rev').bind(id,rev,data,now,maxVaults).first();
 if(saved)return reply(200,{ok:true},{'X-Rev':rev});
 const exists=await db.prepare('SELECT 1 AS found FROM vaults WHERE id = ?1').bind(id).first();
 if(exists)return reply(409,{error:'conflict'});
 return known?reply(404,{error:'no-vault'}):reply(403,{error:'vault-limit'});
}

export default {
 async fetch(request,env){
  if(new URL(request.url).pathname!=='/api/vault')return reply(404,{error:'not-found'});
  const token=/^Bearer ([0-9a-f]{64})$/.exec(request.headers.get('Authorization')||'')?.[1];
  if(!token)return reply(401,{error:'unauthorized'});
  const known=request.headers.get('X-Rev')||'';
  try{
   const id=await sha256(token);
   switch(request.method){
    case 'GET':return await read(env.DB,id,known);
    case 'PUT':return await write(env.DB,id,known,request,Number(env.MAX_VAULTS)||5);
    case 'DELETE':await env.DB.prepare('DELETE FROM vaults WHERE id = ?1').bind(id).run();return reply(200,{ok:true});
    default:return reply(405,{error:'method'},{Allow:'GET, PUT, DELETE'});
   }
  }catch(e){console.error(e);return reply(503,{error:'storage'});}
 }
};
