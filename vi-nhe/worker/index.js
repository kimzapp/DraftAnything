import {emptyState,parseQuick,validateState} from '../core.js';
import {seal,sha256,splitApiKey} from '../sync.js';
// API đồng bộ. Máy chủ chỉ lưu bản mã hóa: không có khóa giải mã và không đọc được sổ.
// Mỗi lần ghi phải kèm phiên bản (X-Rev) đang có, nên hai thiết bị không thể ghi đè lẫn nhau.
const MAX_BYTES=1_900_000; // D1 giới hạn 2 MB mỗi dòng.
const baseHeaders={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const plain=(text,headers={})=>new Response(text,{headers:{...baseHeaders,'Content-Type':'text/plain; charset=utf-8',...headers}});
const reply=(status,body,headers={})=>new Response(JSON.stringify(body),{status,headers:{...baseHeaders,'Content-Type':'application/json; charset=utf-8',...headers}});
const clientIp=request=>request.headers.get('CF-Connecting-IP')||'local';

async function read(db,id,known){
 const row=await db.prepare('SELECT rev, CASE WHEN rev = ?2 THEN NULL ELSE data END AS data, (SELECT COUNT(*) FROM inbox WHERE vault = ?1) AS inbox FROM vaults WHERE id = ?1').bind(id,known).first();
 if(!row)return reply(404,{error:'no-vault'});
 const headers={'X-Rev':row.rev,'X-Inbox':String(row.inbox)};
 if(row.data===null)return new Response(null,{status:204,headers:{...baseHeaders,...headers}});
 return plain(row.data,headers);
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
 const {success}=await env.LOGIN_LIMIT.limit({key:clientIp(request)});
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

// Khóa API: app tạo và giữ khóa, máy chủ chỉ lưu mã băm cùng bản đã mã hóa bằng khóa của sổ.
async function manageKey(db,id,request){
 if(request.method==='DELETE'){await db.prepare('DELETE FROM api_keys WHERE vault = ?1').bind(id).run();return reply(200,{ok:true});}
 const row=await db.prepare('SELECT k.wrapped FROM vaults v LEFT JOIN api_keys k ON k.vault = v.id WHERE v.id = ?1').bind(id).first();
 if(!row)return reply(404,{error:'no-vault'});
 if(request.method==='GET')return plain(row.wrapped||'');
 const {auth,wrapped}=await request.json().catch(()=>null)||{};
 if([auth,wrapped].some(x=>typeof x!=='string')||!/^[0-9a-f]{64}$/.test(auth)||!wrapped||wrapped.length>1000)return reply(400,{error:'bad-key'});
 const saved=await db.prepare('INSERT INTO api_keys (vault, auth, wrapped, created_at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (vault) DO NOTHING RETURNING vault').bind(id,auth,wrapped,new Date().toISOString()).first();
 return saved?reply(200,{ok:true}):reply(409,{error:'conflict'});
}
async function manageInbox(db,id,request){
 if(request.method==='GET'){
  const {results}=await db.prepare('SELECT i.id, i.data, k.wrapped FROM inbox i JOIN api_keys k ON k.vault = i.vault WHERE i.vault = ?1 ORDER BY i.created_at').bind(id).all();
  return reply(200,{key:results[0]?.wrapped||'',items:results.map(({id,data})=>({id,data}))});
 }
 const ids=await request.json().catch(()=>null);
 if(!Array.isArray(ids)||ids.some(x=>typeof x!=='string'))return reply(400,{error:'bad-ids'});
 await db.prepare('DELETE FROM inbox WHERE vault = ?1 AND id IN (SELECT value FROM json_each(?2))').bind(id,JSON.stringify(ids)).run();
 return reply(200,{ok:true});
}

// API công khai: thêm một giao dịch. Nội dung được mã hóa ngay trước khi lưu; app đưa vào sổ ở lần đồng bộ kế tiếp.
const MAX_WAITING=200;
function parseTransaction(input){
 if(!input||typeof input!=='object'||Array.isArray(input))throw new Error('Nội dung gửi lên cần là một đối tượng JSON, ví dụ {"text":"cà phê 35k"}.');
 const today=new Date(Date.now()+7*3600_000).toISOString().slice(0,10); // Giờ Việt Nam.
 if(input.text!==undefined&&typeof input.text!=='string')throw new Error('text cần là chuỗi, ví dụ "cà phê 35k".');
 const quick=input.text===undefined?{}:parseQuick(input.text);
 const t={id:crypto.randomUUID(),type:input.type??quick.type??'expense',amount:Number(input.amount??quick.amount),note:String(input.note??quick.note??'').trim(),category:input.category??quick.category??'other',date:input.date??today};
 if(!Number.isSafeInteger(t.amount)||t.amount<1||t.amount>1e12)throw new Error('amount cần là số nguyên VND từ 1 đến 1.000 tỷ.');
 if(!t.note||t.note.length>200)throw new Error('note cần có từ 1 đến 200 ký tự.');
 try{validateState({...emptyState(),transactions:[t]});}catch{throw new Error('type cần là expense hoặc income; category là food, transport, shopping, living, fun, health hoặc other; date có dạng YYYY-MM-DD.');}
 if(t.date>today)throw new Error('date không được ở tương lai.');
 return t;
}
async function addTransaction(env,request){
 const fail=(status,error,message)=>reply(status,{error,message});
 if(!(await env.API_LIMIT.limit({key:clientIp(request)})).success)return fail(429,'slow-down','Gửi quá nhanh. Hãy đợi một phút rồi thử lại.');
 const apiKey=/^Bearer (vn_[0-9a-f]{64})$/.exec(request.headers.get('Authorization')||'')?.[1];
 const owner=apiKey&&await env.DB.prepare('SELECT vault FROM api_keys WHERE auth = ?1').bind(await sha256(apiKey)).first();
 if(!owner)return fail(401,'unauthorized','Khóa API không đúng hoặc đã bị thu hồi.');
 if(Number(request.headers.get('Content-Length'))>10_000)return fail(413,'too-large','Nội dung gửi lên quá lớn.');
 let transaction;
 try{transaction=parseTransaction(await request.json().catch(()=>null));}catch(e){return fail(400,'bad-transaction',e.message);}
 const saved=await env.DB.prepare('INSERT INTO inbox (id, vault, data, created_at) SELECT ?1, ?2, ?3, ?4 WHERE (SELECT COUNT(*) FROM inbox WHERE vault = ?2) < ?5 RETURNING id').bind(transaction.id,owner.vault,await seal((await splitApiKey(apiKey)).key,transaction),new Date().toISOString(),MAX_WAITING).first();
 return saved?reply(201,{ok:true,transaction}):fail(429,'inbox-full',`Đã có ${MAX_WAITING} giao dịch đang chờ. Hãy mở app để đưa vào sổ.`);
}

const methods={'/api/vault':'GET, PUT, DELETE','/api/account':'GET, PUT','/api/login':'POST','/api/key':'GET, PUT, DELETE','/api/inbox':'GET, DELETE','/api/transactions':'POST'};
export default {
 async fetch(request,env){
  const {pathname}=new URL(request.url),allow=methods[pathname];
  if(!allow)return reply(404,{error:'not-found'});
  if(!allow.split(', ').includes(request.method))return reply(405,{error:'method'},{Allow:allow});
  if(pathname==='/api/transactions')try{return await addTransaction(env,request);}catch(e){console.error(e);return reply(503,{error:'storage',message:'Máy chủ đang bận. Hãy thử lại sau.'});}
  const token=/^Bearer ([0-9a-f]{64})$/.exec(request.headers.get('Authorization')||'')?.[1];
  if(!token)return reply(401,{error:'unauthorized'});
  const known=request.headers.get('X-Rev')||'';
  try{
   const id=await sha256(token);
   if(pathname==='/api/login')return await login(env,id,request);
   if(pathname==='/api/account')return request.method==='GET'?await readAccount(env.DB,id):await writeAccount(env.DB,id,request);
   if(pathname==='/api/key')return await manageKey(env.DB,id,request);
   if(pathname==='/api/inbox')return await manageInbox(env.DB,id,request);
   switch(request.method){
    case 'GET':return await read(env.DB,id,known);
    case 'PUT':return await write(env.DB,id,known,request,Number(env.MAX_VAULTS)||5);
    default:await env.DB.prepare('DELETE FROM vaults WHERE id = ?1').bind(id).run();return reply(200,{ok:true});
   }
  }catch(e){console.error(e);return reply(503,{error:'storage'});}
 }
};
