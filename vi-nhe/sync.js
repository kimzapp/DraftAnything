import {categories,emptyState,validateState} from './core.js';
const CONFIG='vi-nhe:sync',ALPHABET='0123456789ABCDEFGHJKMNPQRSTVWXYZ',CODE_LENGTH=24;
export class SyncError extends Error{constructor(message,kind='error'){super(message);this.kind=kind;}}

// --- Gộp ba chiều: base là bản đã đồng bộ gần nhất, nên phân biệt được "máy kia mới thêm" và "máy này đã xóa". ---
const stable=x=>x&&typeof x==='object'?JSON.stringify(Object.entries(x).sort(([a],[b])=>a<b?-1:1)):JSON.stringify(x);
const byId=(a,b)=>a.id<b.id?-1:1;
const canonical=s=>JSON.stringify([[...s.transactions].sort(byId).map(stable),[...s.bills].sort(byId).map(stable),Object.keys(s.plans).sort().map(m=>[m,stable(s.plans[m])]),categories.map(c=>s.limits[c.id])]);
export const sameState=(a,b)=>canonical(a)===canonical(b);
export function mergeStates(base,local,remote){
 const old=base||emptyState();
 const pick=(b,l,r)=>{
  if(stable(l)===stable(r)||stable(r)===stable(b))return l;
  if(stable(l)===stable(b))return r;
  if(l===undefined)return r; // Một bên xóa, một bên sửa: giữ bản sửa.
  if(r===undefined)return l;
  return base?l:r; // Cùng sửa một mục: bản đồng bộ sau thắng. Mới kết nối: bản trên cloud thắng.
 };
 const list=name=>{const [b,l,r]=[old,local,remote].map(s=>new Map(s[name].map(x=>[x.id,x])));return [...new Set([...l.keys(),...r.keys()])].map(id=>pick(b.get(id),l.get(id),r.get(id))).filter(Boolean).map(x=>({...x}));};
 const next=emptyState();
 next.transactions=list('transactions');next.bills=list('bills');
 next.plans=Object.fromEntries([...new Set([...Object.keys(local.plans),...Object.keys(remote.plans)])].map(m=>[m,pick(old.plans[m],local.plans[m],remote.plans[m])]).filter(([,p])=>p));
 for(const c of categories)next.limits[c.id]=pick(old.limits[c.id],local.limits[c.id],remote.limits[c.id]);
 // Hóa đơn bị xóa ở máy kia, hoặc cả hai máy cùng ghi đã trả: giữ giao dịch, chỉ bỏ liên kết thừa.
 const bills=new Set(next.bills.map(b=>b.id)),paid=new Set();
 for(const t of next.transactions)if(t.billId){const key=t.billId+':'+t.date.slice(0,7);if(!bills.has(t.billId)||paid.has(key))delete t.billId;else paid.add(key);}
 return next;
}

// --- Mã đồng bộ và mã hóa: từ một mã suy ra token truy cập và khóa AES riêng biệt. ---
export function newCode(){const bytes=crypto.getRandomValues(new Uint8Array(CODE_LENGTH));return formatCode([...bytes].map(b=>ALPHABET[b%32]).join(''));}
const formatCode=c=>c.match(/.{4}/g).join('-');
export function normalizeCode(input){
 const c=String(input).toUpperCase().replace(/[\s-]/g,'').replace(/O/g,'0').replace(/[IL]/g,'1');
 if(c.length!==CODE_LENGTH||[...c].some(x=>!ALPHABET.includes(x)))throw new SyncError('Mã đồng bộ gồm 24 ký tự, chia thành 6 nhóm. Hãy kiểm tra lại.');
 return formatCode(c);
}
const utf8=new TextEncoder(),hex=buffer=>[...new Uint8Array(buffer)].map(b=>b.toString(16).padStart(2,'0')).join('');
export const sha256=async text=>hex(await crypto.subtle.digest('SHA-256',utf8.encode(text)));
async function split(secret,authInfo,keyInfo){
 const root=await crypto.subtle.importKey('raw',secret,'HKDF',false,['deriveBits','deriveKey']);
 const params=info=>({name:'HKDF',hash:'SHA-256',salt:new Uint8Array(),info:utf8.encode(info)});
 const token=hex(await crypto.subtle.deriveBits(params(authInfo),root,256));
 return {token,key:await crypto.subtle.deriveKey(params(keyInfo),root,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])};
}
const derive=code=>split(utf8.encode(code.replaceAll('-','')),'vi-nhe/auth','vi-nhe/data');
// Khóa API mã hóa các giao dịch đang chờ; máy chủ chỉ có khóa này trong lúc xử lý một yêu cầu.
export const splitApiKey=apiKey=>split(utf8.encode(apiKey),'vi-nhe/api','vi-nhe/inbox');
// Tài khoản: mật khẩu không rời khỏi máy. Máy chủ chỉ nhận token, còn khóa dùng để mã hóa mã đồng bộ thì giữ lại.
// Đổi ITERATIONS hoặc cách tạo salt sẽ làm mọi tài khoản cũ không đăng nhập được.
const ITERATIONS=600_000;
export function normalizeUsername(input){
 const name=String(input).trim().toLowerCase();
 if(!/^[a-z0-9._-]{3,32}$/.test(name))throw new SyncError('Tên đăng nhập gồm 3–32 ký tự: chữ không dấu, số, dấu chấm, gạch ngang hoặc gạch dưới.');
 return name;
}
async function deriveAccount(username,password){
 // NFKC: cùng một mật khẩu có dấu được gõ như nhau trên mọi hệ điều hành.
 const root=await crypto.subtle.importKey('raw',utf8.encode(password.normalize('NFKC')),'PBKDF2',false,['deriveBits']);
 const secret=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:utf8.encode('vi-nhe/account:'+username),iterations:ITERATIONS},root,256);
 return split(secret,'vi-nhe/login','vi-nhe/wrap');
}
const pipe=async(bytes,stream)=>new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
export async function seal(key,state){
 const iv=crypto.getRandomValues(new Uint8Array(12)),plain=await pipe(utf8.encode(JSON.stringify(state)),new CompressionStream('gzip'));
 const body=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},key,plain)),all=new Uint8Array(12+body.length);all.set(iv);all.set(body,12);
 let text='';for(let i=0;i<all.length;i+=8192)text+=String.fromCharCode(...all.subarray(i,i+8192));return btoa(text);
}
async function decrypt(key,data){const all=Uint8Array.from(atob(data),c=>c.charCodeAt(0));const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:all.subarray(0,12)},key,all.subarray(12));return JSON.parse(new TextDecoder().decode(await pipe(plain,new DecompressionStream('gzip'))));}
async function unseal(key,data){
 let state;
 try{state=await decrypt(key,data);}
 catch{throw new SyncError('Không giải mã được sổ trên cloud. Sổ trên máy này không bị thay đổi.');}
 try{return validateState(state);}catch{throw new SyncError('Sổ trên cloud thuộc phiên bản khác. Hãy tải lại trang để cập nhật app.');}
}

// getLocal trả null khi máy chưa có sổ thật (sổ mẫu, chưa có hoặc hỏng); khi đó chỉ nhận dữ liệu về, không coi là đã xóa.
export function createSync({storage,getLocal,applyState,onChange=()=>{},request=(...a)=>fetch(...a),lock=fn=>globalThis.navigator?.locks?navigator.locks.request('vi-nhe-sync',fn):fn()}){
 let status={phase:'idle',message:'',at:null},running=null,again=false;
 const load=()=>{try{const c=JSON.parse(storage.getItem(CONFIG));return c?.code?c:null;}catch{return null;}};
 const save=c=>storage.setItem(CONFIG,JSON.stringify(c)),patch=c=>save({...load(),...c});
 const setStatus=(phase,message='')=>{status={phase,message,at:phase==='idle'&&load()?new Date():status.at};onChange(status);};
 async function api(method,token,{rev='',body,path='/api/vault'}={}){
  let res;
  try{res=await request(path,{method,body,headers:{Authorization:'Bearer '+token,...(rev?{'X-Rev':rev}:{})},signal:AbortSignal.timeout(20000)});}
  catch{throw new SyncError('Chưa kết nối được. Sổ vẫn lưu trên máy và sẽ tự đồng bộ khi có mạng.','offline');}
  if(res.ok)return {rev:res.headers.get('X-Rev'),inbox:Number(res.headers.get('X-Inbox')),data:res.status===200&&(method==='GET'||method==='POST')?await res.text().catch(()=>{throw new SyncError('Kết nối bị ngắt giữa chừng. App sẽ tự thử lại.','offline');}):null};
  const error=(await res.json().catch(()=>({}))).error;
  if(error==='conflict')return {conflict:true};
  if(error==='no-vault')throw new SyncError('Không tìm thấy sổ trên cloud với mã này.','missing');
  if(error==='too-large')throw new SyncError('Sổ đã quá lớn để đồng bộ. Dữ liệu vẫn lưu trên máy này.');
  if(error==='bad-login')throw new SyncError('Sai tên đăng nhập hoặc mật khẩu.');
  if(error==='slow-down')throw new SyncError('Bạn đã thử quá nhiều lần. Hãy đợi một phút rồi thử lại.');
  if(error==='username-taken')throw new SyncError('Tên đăng nhập này đã có người dùng. Hãy chọn tên khác.');
  if(error==='vault-limit')throw new SyncError('Máy chủ đã đủ số sổ cho phép (MAX_VAULTS).');
  if(error==='storage')throw new SyncError('Cloud đang bận hoặc hết hạn mức miễn phí trong ngày. App sẽ tự thử lại.');
  throw new SyncError('Địa chỉ này không có máy chủ đồng bộ. Hãy mở app từ địa chỉ Cloudflare.');
 }
 // Giao dịch gửi qua API đang chờ vào sổ. Mục không đọc được thì để nguyên trên cloud.
 async function waiting(token,key){
  const {key:wrapped,items}=JSON.parse((await api('GET',token,{path:'/api/inbox'})).data);if(!items.length)return [];
  const inbox=(await splitApiKey((await decrypt(key,wrapped)).key)).key,list=[];
  for(const {id,data} of items)try{const t={...await decrypt(inbox,data),id};validateState({...emptyState(),transactions:[t]});list.push(t);}catch{}
  return list;
 }
 async function round(){
  const code=load()?.code;if(!code)return;
  const {token,key}=await derive(code);
  const current=()=>{const c=load();return c?.code===code?c:null;}; // null: người dùng vừa ngắt đồng bộ.
  for(let i=0;i<5;i++){
   const known=current();if(!known)return;
   const got=await api('GET',token,{rev:known.base?known.rev:''});
   const remote=got.data===null?known.base:await unseal(key,got.data);
   const extra=got.inbox?await waiting(token,key):[],clear=async()=>{if(extra.length)await api('DELETE',token,{path:'/api/inbox',body:JSON.stringify(extra.map(t=>t.id))});};
   if(!current())return;
   // Từ đây đến lúc lưu không có await, nên không chen được thao tác nào của người dùng.
   const local=getLocal(),merged=mergeStates(local&&known.base,local||emptyState(),remote);
   // Id giữ nguyên từ máy chủ, nên hai máy cùng nhận hoặc nhận lại sau khi mất mạng cũng không ghi trùng.
   const have=new Set(merged.transactions.map(t=>t.id));merged.transactions.push(...extra.filter(t=>!have.has(t.id)));
   if(!local||!sameState(merged,local))applyState(merged);
   patch({rev:got.rev,base:remote});
   if(sameState(merged,remote))return clear();
   const put=await api('PUT',token,{rev:got.rev,body:await seal(key,merged)});
   if(put.conflict)continue;
   if(!current())return;
   patch({rev:put.rev,base:merged});
   await clear(); // Chỉ bỏ khỏi hộp chờ khi sổ mới đã nằm trên cloud.
   const now=getLocal();if(now&&sameState(now,merged))return;
  }
  throw new SyncError('Sổ đang được sửa liên tục ở nơi khác. App sẽ tự thử lại.');
 }
 function sync(){
  if(!load())return Promise.resolve();
  if(running){again=true;return running;}
  setStatus('syncing');
  running=(async()=>{try{do{again=false;await lock(round);}while(again);setStatus('idle');}
   catch(e){
    if(e.kind==='missing'){storage.removeItem(CONFIG);setStatus('error','Bản trên cloud đã bị xóa nên đồng bộ đã tắt. Sổ trên máy này vẫn còn.');}
    else setStatus(e.kind==='offline'?'offline':'error',e instanceof SyncError?e.message:'Chưa đồng bộ được: '+e.message);
   }finally{running=null;}})();
  return running;
 }
 async function enable(){
  const local=getLocal();if(!local)throw new SyncError('Hãy bắt đầu sổ của bạn trước khi bật đồng bộ.');
  const code=newCode(),{token,key}=await derive(code),put=await api('PUT',token,{body:await seal(key,local)});
  save({code,rev:put.rev,base:local});await sync();return code;
 }
 // Hỏi lại máy chủ, vì tài khoản có thể được tạo hoặc đổi tên từ thiết bị khác.
 async function account(){
  const code=load()?.code;if(!code)return '';
  const username=(await api('GET',(await derive(code)).token,{path:'/api/account'})).data;
  if(load()?.code===code)patch({username});
  return username;
 }
 const vault=async()=>{const code=load()?.code;if(!code)throw new SyncError('Hãy đăng nhập hoặc bật đồng bộ trước.');return derive(code);};
 async function apiKey(){const {token,key}=await vault(),{data}=await api('GET',token,{path:'/api/key'});return data?(await decrypt(key,data)).key:'';}
 return {
  apiKey,
  async createApiKey(){
   const {token,key}=await vault(),created='vn_'+hex(crypto.getRandomValues(new Uint8Array(32)));
   const put=await api('PUT',token,{path:'/api/key',body:JSON.stringify({auth:await sha256(created),wrapped:await seal(key,{key:created})})});
   return put.conflict?apiKey():created; // Thiết bị khác đã tạo khóa trước.
  },
  // Nhận nốt giao dịch đang chờ rồi mới thu hồi, vì thu hồi sẽ xóa phần còn lại.
  async revokeApiKey(){
   const {token}=await vault();await sync();if(status.phase==='offline')throw new SyncError('Chưa thu hồi được vì không có kết nối. Hãy thử lại.','offline');
   await api('DELETE',token,{path:'/api/key'});
  },
  sync,status:()=>status,enabled:()=>!!load(),code:()=>load()?.code||'',username:()=>load()?.username||'',account,enable,
  // Gọi khi sổ trên máy bị mất hoặc hỏng, để lần tới gộp thêm thay vì hiểu nhầm là đã xóa.
  forgetBase(){if(load())patch({rev:'',base:null});},
  // Tạo tài khoản cho sổ này, hoặc đổi tên đăng nhập/mật khẩu nếu đã có.
  async setAccount(name,password){
   const username=normalizeUsername(name);
   if([...password].length<10)throw new SyncError('Mật khẩu cần ít nhất 10 ký tự.');
   const login=await deriveAccount(username,password);
   // Nếu tên đã có người dùng thì đồng bộ vẫn bật; người dùng chỉ cần chọn tên khác.
   if(!load())await enable();
   const code=load()?.code;if(!code)throw new SyncError('Đồng bộ vừa bị tắt. Hãy thử lại.');
   await api('PUT',(await derive(code)).token,{path:'/api/account',body:JSON.stringify({username,token:login.token,wrapped:await seal(login.key,{code})})});
   if(load()?.code===code)patch({username});
  },
  // Chỉ kiểm tra tài khoản và trả mã đồng bộ; gọi join để thật sự kết nối.
  async login(name,password){
   const username=normalizeUsername(name),{token,key}=await deriveAccount(username,password);
   const {data}=await api('POST',token,{path:'/api/login',body:username});
   return {username,code:(await decrypt(key,data)).code};
  },
  async join(input,username=''){const code=normalizeCode(input),{token,key}=await derive(code);await unseal(key,(await api('GET',token)).data);save({code,rev:'',base:null,username});await sync();if(!username)await account().catch(()=>{});},
  disconnect(){storage.removeItem(CONFIG);setStatus('idle');},
  async destroy(){const code=load()?.code;if(!code)return;await api('DELETE',(await derive(code)).token);storage.removeItem(CONFIG);setStatus('idle');}
 };
}
