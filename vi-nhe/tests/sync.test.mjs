import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {emptyState,validateState,demoState} from '../core.js';
import {createSync,mergeStates,sameState,newCode,normalizeCode} from '../sync.js';
import worker from '../worker/index.js';

const tx=(id,over={})=>({id,date:'2026-12-10',amount:1000,note:id,category:'food',type:'expense',...over});
const bill={id:'rent',name:'Nhà',amount:3000000,day:5,start:'2026-12',category:'living'};
const book=(...transactions)=>({...emptyState(),transactions});
const ids=s=>s.transactions.map(t=>t.id).sort();

// Worker thật chạy trên SQLite thật; chỉ thay lớp binding D1.
function cloud(maxVaults='5'){
 const db=new DatabaseSync(':memory:');for(const file of ['0001_vaults.sql','0002_accounts.sql','0003_api.sql'])db.exec(readFileSync(new URL('../migrations/'+file,import.meta.url),'utf8'));
 let logins=0;
 const env={MAX_VAULTS:maxVaults,LOGIN_LIMIT:{limit:async()=>({success:++logins<=10})},API_LIMIT:{limit:async()=>({success:true})},DB:{prepare:sql=>({bind:(...v)=>({first:async()=>db.prepare(sql).get(...v)??null,run:async()=>db.prepare(sql).run(...v),all:async()=>({results:db.prepare(sql).all(...v)})})})}};
 return {db,handle:(path,init)=>worker.fetch(new Request('https://app.test'+path,init),env)};
}
function device(server,state){
 const store=new Map(),d={state,offline:false,before:null,after:null};
 const request=async(path,init)=>{if(d.offline)throw new TypeError('offline');await d.before?.(init);const res=await server.handle(path,init);await d.after?.(init);return res;};
 d.sync=createSync({storage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},getLocal:()=>d.state?.demo?null:d.state&&structuredClone(d.state),applyState:s=>{d.state=validateState(structuredClone(s));},request,lock:fn=>fn()});
 return d;
}
async function pair(...transactions){const server=cloud(),a=device(server,book(...transactions)),code=await a.sync.enable(),b=device(server,demoState());await b.sync.join(code);return {server,a,b,code};}

test('merge keeps additions from both sides and honours deletions',()=>{
 const merged=mergeStates(book(tx('1'),tx('2'),tx('3')),book(tx('1'),tx('3'),tx('a')),book(tx('1'),tx('2'),tx('b')));
 assert.deepEqual(ids(merged),['1','a','b']);
});
test('merge: an edit beats a deletion, later sync wins, and first connection prefers the cloud',()=>{
 const base=book(tx('1'),tx('2')),edit=n=>tx('1',{amount:n});
 assert.equal(mergeStates(base,book(edit(5)),book(edit(7),tx('2'))).transactions[0].amount,5);
 assert.deepEqual(ids(mergeStates(base,book(tx('2')),book(edit(7),tx('2')))),['1','2']);
 assert.equal(mergeStates(null,book(edit(5)),book(edit(7))).transactions[0].amount,7);
});
test('merge: plans and limits combine per month and category',()=>{
 const l=emptyState(),r=emptyState();l.plans['2026-12']={opening:5,reserve:0};r.plans['2027-01']={opening:9,reserve:1};l.limits.food=100;r.limits.fun=200;
 const m=mergeStates(emptyState(),l,r);assert.deepEqual(Object.keys(m.plans).sort(),['2026-12','2027-01']);assert.equal(m.limits.food,100);assert.equal(m.limits.fun,200);
});
test('merge result stays valid when a bill is paid twice or deleted while being paid',()=>{
 const base={...book(),bills:[bill]},pay=id=>({...book(tx(id,{billId:'rent',category:'living'})),bills:[bill]});
 const twice=validateState(mergeStates(base,pay('a'),pay('b')));assert.equal(twice.transactions.length,2);assert.equal(twice.transactions.filter(t=>t.billId).length,1);
 const gone=validateState(mergeStates(base,pay('a'),book()));assert.equal(gone.bills.length,0);assert.equal(gone.transactions[0].billId,undefined);
});
test('codes tolerate lowercase, spacing and look-alike characters',()=>{
 const code=newCode();assert.match(code,/^([0-9A-HJKMNP-TV-Z]{4}-){5}[0-9A-HJKMNP-TV-Z]{4}$/);
 assert.equal(normalizeCode(' '+code.toLowerCase().replaceAll('-',' ')),code);assert.equal(normalizeCode('oil0'.repeat(6)),Array(6).fill('0110').join('-'));assert.throws(()=>normalizeCode('abc'),/24 ký tự/);
});
test('two devices converge, including deletions and offline edits',async()=>{
 const {a,b}=await pair(tx('1'),tx('2'));assert.equal(b.state.demo,false);assert.deepEqual(ids(b.state),['1','2']);
 b.offline=true;b.state.transactions.push(tx('b'));await b.sync.sync();assert.equal(b.sync.status().phase,'offline');
 a.state.transactions=a.state.transactions.filter(t=>t.id!=='1');a.state.transactions.push(tx('a'));await a.sync.sync();
 b.offline=false;await b.sync.sync();await a.sync.sync();
 assert.deepEqual(ids(a.state),['2','a','b']);assert.ok(sameState(a.state,b.state));assert.equal(a.sync.status().phase,'idle');
});
test('a write racing between read and save is merged, not overwritten',async()=>{
 const {a,b}=await pair(tx('1'));b.state.transactions.push(tx('b'));a.state.transactions.push(tx('a'));let raced=false;
 a.before=async init=>{if(init.method==='PUT'&&!raced){raced=true;await b.sync.sync();}};
 await a.sync.sync();await b.sync.sync();assert.ok(raced);assert.deepEqual(ids(a.state),['1','a','b']);assert.ok(sameState(a.state,b.state));
});
test('an entry added while a sync is in flight is kept and uploaded',async()=>{
 const {a,b}=await pair(tx('1'));a.state.transactions.push(tx('a'));let done=false;
 a.after=async init=>{if(init.method==='PUT'&&!done){done=true;a.state.transactions.push(tx('late'));}};
 await a.sync.sync();await b.sync.sync();assert.deepEqual(ids(b.state),['1','a','late']);
});
test('a lost upload response does not duplicate or lose anything',async()=>{
 const {a,b}=await pair(tx('1'));a.state.transactions.push(tx('a'));let lost=false;
 a.after=async init=>{if(init.method==='PUT'&&!lost){lost=true;throw new TypeError('reset');}};
 await a.sync.sync();assert.equal(a.sync.status().phase,'offline');await a.sync.sync();await b.sync.sync();assert.deepEqual(ids(b.state),['1','a']);
});
test('a wiped or unreadable local book never deletes the cloud copy',async()=>{
 const {a,b}=await pair(tx('1'),tx('2'));a.state=null;await a.sync.sync();assert.deepEqual(ids(a.state),['1','2']);
 a.sync.forgetBase();a.state=book(tx('new'));await a.sync.sync();await b.sync.sync();assert.deepEqual(ids(b.state),['1','2','new']);
});
test('server stores no readable data and rejects bad or unknown credentials',async()=>{
 const {server,code}=await pair(tx('1',{note:'Bí mật'}));const row=server.db.prepare('SELECT * FROM vaults').get();
 assert.doesNotMatch(Buffer.from(row.data,'base64').toString('utf8')+JSON.stringify(row),/Bí mật|transactions/);assert.ok(!JSON.stringify(row).includes(code));
 assert.equal((await server.handle('/api/vault',{})).status,401);assert.equal((await server.handle('/api/vault',{headers:{Authorization:'Bearer '+'0'.repeat(64)}})).status,404);
 const c=device(server,book(tx('c')));await assert.rejects(c.sync.join(newCode()),/Không tìm thấy/);assert.equal(c.sync.enabled(),false);assert.deepEqual(ids(c.state),['c']);
});
test('vault limit and size limit are enforced',async()=>{
 const server=cloud('1');await device(server,book()).sync.enable();await assert.rejects(device(server,book()).sync.enable(),/đủ số sổ/);
 assert.equal((await server.handle('/api/vault',{method:'PUT',headers:{Authorization:'Bearer '+'0'.repeat(64)},body:'x'.repeat(1_900_001)})).status,413);
});
test('deleting the cloud copy turns sync off elsewhere and keeps local books',async()=>{
 const {a,b}=await pair(tx('1'));await a.sync.destroy();await b.sync.sync();assert.equal(b.sync.enabled(),false);assert.deepEqual(ids(b.state),['1']);assert.match(b.sync.status().message,/đã bị xóa/);
});
test('disconnecting mid-sync leaves the device disconnected',async()=>{
 const {a}=await pair(tx('1'));a.after=async()=>a.sync.disconnect();a.state.transactions.push(tx('x'));await a.sync.sync();assert.equal(a.sync.enabled(),false);assert.deepEqual(ids(a.state),['1','x']);
});

test('an account opens the same book on another device, whatever the case or accent encoding',async()=>{
 const server=cloud(),a=device(server,book(tx('1')));await a.sync.setAccount('Giap.K','mật khẩu dài');assert.equal(a.sync.username(),'giap.k');
 const b=device(server,demoState()),{code,username}=await b.sync.login(' giap.K ','mật khẩu dài'.normalize('NFD'));assert.equal(code,a.sync.code());assert.equal(b.sync.enabled(),false);
 await b.sync.join(code,username);assert.deepEqual(ids(b.state),['1']);b.state.transactions.push(tx('b'));await b.sync.sync();await a.sync.sync();assert.deepEqual(ids(a.state),['1','b']);
 assert.equal(a.sync.username(),'giap.k');assert.equal(b.sync.username(),'giap.k');
});
test('login rejects wrong passwords and unknown names alike, then slows down',async()=>{
 const server=cloud(),a=device(server,book()),b=device(server,book());await a.sync.setAccount('giap','mat-khau-dung');
 await assert.rejects(b.sync.login('giap','mat-khau-sai!'),/Sai tên/);await assert.rejects(b.sync.login('khac','mat-khau-dung'),/Sai tên/);assert.equal(b.sync.enabled(),false);
 for(let i=0;i<8;i++)await server.handle('/api/login',{method:'POST',headers:{Authorization:'Bearer '+'0'.repeat(64)},body:'giap'});
 await assert.rejects(b.sync.login('giap','mat-khau-dung'),/quá nhiều lần/);
});
test('the server never receives or stores the password or sync code',async()=>{
 const server=cloud(),a=device(server,book()),sent=[];a.before=async init=>{sent.push(JSON.stringify(init));};await a.sync.setAccount('giap','mat-khau-dung');
 const all=sent.join()+JSON.stringify(server.db.prepare('SELECT * FROM accounts').all());assert.match(all,/giap/);assert.ok(!all.includes('mat-khau-dung')&&!all.includes(a.sync.code())&&!all.includes(a.sync.code().replaceAll('-','')));
 const token=JSON.parse(JSON.parse(sent.at(-1)).body).token;assert.ok(!JSON.stringify(server.db.prepare('SELECT * FROM accounts').all()).includes(token));
});
test('usernames are unique, and a taken name can be retried without a second book',async()=>{
 const server=cloud(),a=device(server,book()),b=device(server,book(tx('b')));await a.sync.setAccount('giap','mat-khau-cua-a');
 await assert.rejects(b.sync.setAccount('giap','mat-khau-cua-b'),/đã có người dùng/);await b.sync.setAccount('giap2','mat-khau-cua-b');
 assert.equal(server.db.prepare('SELECT COUNT(*) AS n FROM vaults').get().n,2);assert.equal((await b.sync.login('giap','mat-khau-cua-a')).code,a.sync.code());
});
test('the sync code resets a forgotten password and reveals the existing account',async()=>{
 const server=cloud(),a=device(server,book(tx('1'))),b=device(server,demoState());await a.sync.setAccount('giap','mat-khau-cu-1');
 await b.sync.join(a.sync.code());assert.equal(b.sync.username(),'giap');await b.sync.setAccount('giap','mat-khau-moi-2');
 await assert.rejects(b.sync.login('giap','mat-khau-cu-1'),/Sai tên/);assert.equal((await b.sync.login('giap','mat-khau-moi-2')).code,a.sync.code());
});
test('bad account input is refused, and deleting the cloud copy deletes the account',async()=>{
 const server=cloud(),a=device(server,book());await assert.rejects(a.sync.setAccount('Giáp','mat-khau-dung'),/không dấu/);await assert.rejects(a.sync.setAccount('giap','ngan'),/10 ký tự/);assert.equal(a.sync.enabled(),false);
 const headers={Authorization:'Bearer '+'0'.repeat(64)},token='1'.repeat(64);
 assert.equal((await server.handle('/api/account',{method:'PUT',headers,body:JSON.stringify({token,wrapped:'x'})})).status,400);assert.equal((await server.handle('/api/account',{method:'PUT',headers,body:JSON.stringify({username:'giap',token,wrapped:'x'})})).status,404);assert.equal((await server.handle('/api/login',{headers})).status,405);
 await a.sync.setAccount('giap','mat-khau-dung');await a.sync.destroy();assert.equal(server.db.prepare('SELECT COUNT(*) AS n FROM accounts').get().n,0);assert.equal(a.sync.username(),'');
});

const post=(server,key,body)=>server.handle('/api/transactions',{method:'POST',headers:{Authorization:'Bearer '+key},body:typeof body==='string'?body:JSON.stringify(body)});
const waitingCount=server=>server.db.prepare('SELECT COUNT(*) AS n FROM inbox').get().n;
test('API transactions wait encrypted, then reach every device exactly once',async()=>{
 const {server,a,b}=await pair(tx('1')),key=await a.sync.createApiKey();assert.match(key,/^vn_[0-9a-f]{64}$/);assert.equal(await b.sync.createApiKey(),key);assert.equal(await b.sync.apiKey(),key);
 const res=await post(server,key,{text:'cà phê bí mật 35k'});assert.equal(res.status,201);const {transaction}=await res.json();assert.equal(transaction.amount,35000);assert.equal(transaction.category,'food');
 assert.equal((await post(server,key,{amount:'15000000',note:'Lương',type:'income',date:'2026-12-01'})).status,201);
 const stored=JSON.stringify([server.db.prepare('SELECT * FROM inbox').all(),server.db.prepare('SELECT * FROM api_keys').all()]);assert.ok(!stored.includes('bí mật')&&!stored.includes(key));
 await Promise.all([a.sync.sync(),b.sync.sync()]);await a.sync.sync();await b.sync.sync();
 for(const d of [a,b]){assert.equal(d.sync.status().phase,'idle');assert.equal(d.state.transactions.length,3);assert.equal(d.state.transactions.find(t=>t.id===transaction.id).note,'cà phê bí mật');}
 assert.equal(waitingCount(server),0);
});
test('API transactions survive a lost connection at every step without duplicates',async()=>{
 for(const [method,path] of [['PUT','/api/vault'],['DELETE','/api/inbox']])for(const when of ['before','after']){
  const {server,a,b}=await pair(tx('1')),key=await a.sync.createApiKey();await post(server,key,{text:'phở 50k'});let lost=false;
  a[when]=async init=>{if(init.method===method&&!lost){lost=true;throw new TypeError('reset');}};
  await a.sync.sync();assert.ok(lost,path);assert.equal(a.sync.status().phase,'offline');await a.sync.sync();await b.sync.sync();
  assert.equal(a.state.transactions.length,2);assert.ok(sameState(a.state,b.state));assert.equal(waitingCount(server),0);
 }
});
test('API rejects bad input and bad keys, and limits the queue',async()=>{
 const {server,a}=await pair(),key=await a.sync.createApiKey();
 for(const body of ['không phải json','[]','null',{},{text:'cà phê'},{text:5},{amount:1.5,note:'x'},{amount:-1,note:'x'},{amount:1000},{amount:1000,note:'x'.repeat(201)},{amount:1000,note:'x',category:'la'},{amount:1000,note:'x',type:'la'},{amount:1000,note:'x',date:'2026-02-30'},{amount:1000,note:'x',date:'2999-01-01'}]){const res=await post(server,key,body);assert.equal(res.status,400,JSON.stringify(body));assert.ok((await res.json()).message);}
 assert.equal((await post(server,'vn_'+'0'.repeat(64),{text:'phở 50k'})).status,401);assert.equal((await post(server,'0'.repeat(64),{text:'phở 50k'})).status,401);assert.equal((await server.handle('/api/transactions')).status,405);assert.equal(waitingCount(server),0);
 const {vault}=server.db.prepare('SELECT vault FROM api_keys').get(),insert=server.db.prepare('INSERT INTO inbox VALUES (?, ?, ?, ?)');for(let i=0;i<200;i++)insert.run('junk'+i,vault,'junk','');
 assert.equal((await post(server,key,{text:'phở 50k'})).status,429);await a.sync.sync();assert.equal(a.sync.status().phase,'idle');assert.equal(a.state.transactions.length,0);
});
test('revoking a key keeps waiting transactions, blocks the old key and allows a new one',async()=>{
 const {server,a}=await pair(),old=await a.sync.createApiKey();await post(server,old,{text:'phở 50k'});
 a.offline=true;await assert.rejects(a.sync.revokeApiKey(),/không có kết nối/);a.offline=false;
 await a.sync.revokeApiKey();assert.equal(a.state.transactions.length,1);assert.equal(await a.sync.apiKey(),'');assert.equal((await post(server,old,{text:'phở 50k'})).status,401);
 const next=await a.sync.createApiKey();assert.notEqual(next,old);assert.equal((await post(server,next,{text:'phở 50k'})).status,201);
 await a.sync.destroy();assert.equal(waitingCount(server),0);assert.equal(server.db.prepare('SELECT COUNT(*) AS n FROM api_keys').get().n,0);
});
