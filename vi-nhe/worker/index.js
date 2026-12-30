// API đồng bộ. Máy chủ chỉ lưu bản mã hóa: không có khóa giải mã và không đọc được sổ.
// Mỗi lần ghi phải kèm phiên bản (X-Rev) đang có, nên hai thiết bị không thể ghi đè lẫn nhau.
const MAX_BYTES=1_900_000; // D1 giới hạn 2 MB mỗi dòng.
const baseHeaders={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const plain=(text,headers={})=>new Response(text,{headers:{...baseHeaders,'Content-Type':'text/plain; charset=utf-8',...headers}});
const reply=(status,body,headers={})=>new Response(JSON.stringify(body),{status,headers:{...baseHeaders,'Content-Type':'application/json; charset=utf-8',...headers}});
async function sha256(text){const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));return [...new Uint8Array(hash)].map(b=>b.toString(16).padStart(2,'0')).join('');}

async function read(db,id,known){
 const row=await db.prepare('SELECT rev, CASE WHEN rev = ?2 THEN NULL ELSE data END AS data FROM vaults WHERE id = ?1').bind(id,known).first();
 if(!row)return reply(404,{error:'no-vault'});
 if(row.data===null)return new Response(null,{status:204,headers:{...baseHeaders,'X-Rev':row.rev}});
 return plain(row.data,{'X-Rev':row.rev});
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

// Đăng nhập: đổi tên đăng nhập + token lấy mã đồng bộ đã mã hóa. Không cho biết tên sai hay mật khẩu sai.
async function login(env,auth,request){
 const {success}=await env.LOGIN_LIMIT.limit({key:request.headers.get('CF-Connecting-IP')||'local'});
 if(!success)return reply(429,{error:'slow-down'});
 const row=await env.DB.prepare('SELECT wrapped FROM accounts WHERE username = ?1 AND auth = ?2').bind(await request.text(),auth).first();
 return row?plain(row.wrapped):reply(401,{error:'bad-login'});
}

// Quản lý tài khoản dùng token của sổ: ai có mã đồng bộ đều đặt lại được mật khẩu, nên mã cũng là mã khôi phục.
async function readAccount(db,id){
 const row=await db.prepare('SELECT a.username FROM vaults v LEFT JOIN accounts a ON a.vault = v.id WHERE v.id = ?1').bind(id).first();
 return row?plain(row.username||''):reply(404,{error:'no-vault'});
}
async function writeAccount(db,id,request){
 const {username,token,wrapped}=await request.json().catch(()=>null)||{};
 if([username,token,wrapped].some(x=>typeof x!=='string')||!/^[a-z0-9._-]{3,32}$/.test(username)||!/^[0-9a-f]{64}$/.test(token)||!wrapped||wrapped.length>1000)return reply(400,{error:'bad-account'});
 try{
  const saved=await db.prepare('INSERT INTO accounts (vault, username, auth, wrapped, updated_at) SELECT ?1, ?2, ?3, ?4, ?5 WHERE EXISTS (SELECT 1 FROM vaults WHERE id = ?1) ON CONFLICT (vault) DO UPDATE SET username = excluded.username, auth = excluded.auth, wrapped = excluded.wrapped, updated_at = excluded.updated_at RETURNING username').bind(id,username,await sha256(token),wrapped,new Date().toISOString()).first();
  return saved?reply(200,{ok:true}):reply(404,{error:'no-vault'});
 }catch(e){if(/UNIQUE/.test(e.message))return reply(409,{error:'username-taken'});throw e;}
}

const methods={'/api/vault':'GET, PUT, DELETE','/api/account':'GET, PUT','/api/login':'POST'};
export default {
 async fetch(request,env){
  const {pathname}=new URL(request.url),allow=methods[pathname];
  if(!allow)return reply(404,{error:'not-found'});
  if(!allow.split(', ').includes(request.method))return reply(405,{error:'method'},{Allow:allow});
  const token=/^Bearer ([0-9a-f]{64})$/.exec(request.headers.get('Authorization')||'')?.[1];
  if(!token)return reply(401,{error:'unauthorized'});
  const known=request.headers.get('X-Rev')||'';
  try{
   const id=await sha256(token);
   if(pathname==='/api/login')return await login(env,id,request);
   if(pathname==='/api/account')return request.method==='GET'?await readAccount(env.DB,id):await writeAccount(env.DB,id,request);
   switch(request.method){
    case 'GET':return await read(env.DB,id,known);
    case 'PUT':return await write(env.DB,id,known,request,Number(env.MAX_VAULTS)||5);
    default:await env.DB.prepare('DELETE FROM vaults WHERE id = ?1').bind(id).run();return reply(200,{ok:true});
   }
  }catch(e){console.error(e);return reply(503,{error:'storage'});}
 }
};
