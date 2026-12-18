export const categories = [
  {id:'food',name:'Ăn uống',icon:'◒',color:'#d3883d'},
  {id:'transport',name:'Di chuyển',icon:'↗',color:'#5b86bd'},
  {id:'shopping',name:'Mua sắm',icon:'◇',color:'#9a76b4'},
  {id:'living',name:'Sinh hoạt',icon:'⌂',color:'#4e987a'},
  {id:'fun',name:'Trải nghiệm',icon:'✦',color:'#d06c83'},
  {id:'health',name:'Sức khỏe',icon:'✚',color:'#669b9c'},
  {id:'other',name:'Khác',icon:'⋯',color:'#8b91a2'}
];
export const money = n => new Intl.NumberFormat('vi-VN',{style:'currency',currency:'VND',maximumFractionDigits:0}).format(n);
export function localDate(d=new Date()){ return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; }
export const uid=()=>globalThis.crypto.randomUUID();
export function validDate(s){if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const d=new Date(s+'T12:00:00');return !isNaN(d)&&localDate(d)===s;}
export function daysInMonth(m){return new Date(Number(m.slice(0,4)),Number(m.slice(5,7)),0).getDate();}
export function billDate(b,m){return `${m}-${String(Math.min(b.day,daysInMonth(m))).padStart(2,'0')}`;}
export function emptyState(){return {version:1,demo:false,transactions:[],bills:[],plans:{},limits:Object.fromEntries(categories.map(c=>[c.id,0]))};}
export function monthTransactions(s,m,today=localDate()){return s.transactions.filter(t=>t.date.startsWith(m)&&t.date<=today);}
export function summary(s,m,today=localDate()){
 const tx=monthTransactions(s,m,today),plan=s.plans[m]||{opening:0,reserve:0};
 const income=tx.filter(t=>t.type==='income').reduce((a,t)=>a+t.amount,0),expense=tx.filter(t=>t.type==='expense').reduce((a,t)=>a+t.amount,0);
 const bills=s.bills.filter(b=>b.start<=m).map(b=>({...b,date:billDate(b,m),paid:tx.some(t=>t.billId===b.id&&t.type==='expense')}));
 const pending=bills.filter(b=>!b.paid).reduce((a,b)=>a+b.amount,0),balance=plan.opening+income-expense,available=balance-pending-plan.reserve;
 const remaining=m===today.slice(0,7)?daysInMonth(m)-Number(today.slice(8))+1:m>today.slice(0,7)?daysInMonth(m):0;
 const byCategory=categories.map(c=>({...c,spent:tx.filter(t=>t.type==='expense'&&t.category===c.id).reduce((a,t)=>a+t.amount,0),limit:s.limits[c.id]||0}));
 return {tx,income,expense,bills,pending,balance,available,reserve:plan.reserve,opening:plan.opening,remaining,daily:remaining?Math.floor(Math.max(0,available)/remaining):0,byCategory};
}
export function parseQuick(input){
 const matches=[...input.matchAll(/(?:^|\s)(\d+(?:[.,]\d+)*)(\s*(?:triệu|tr|nghìn|ngàn|k|đ|vnd))?(?=\s|$)/gi)];
 if(matches.length!==1)throw new Error('Hãy nhập một số tiền, ví dụ: cà phê 35k hoặc siêu thị 250.000đ.');
 const hit=matches[0],unit=(hit[2]||'').trim().toLowerCase();let n;
 if(['k','nghìn','ngàn','tr','triệu'].includes(unit))n=Number(hit[1].replace(',','.'))*(['tr','triệu'].includes(unit)?1e6:1e3);
 else n=Number(hit[1].replace(/[.,]/g,''));
 if(!Number.isSafeInteger(n)||n<=0||n>1e12)throw new Error('Số tiền cần là số nguyên VND từ 1 đến 1.000 tỷ.');
 const note=input.replace(hit[0],' ').trim();if(!note)throw new Error('Thêm mô tả, ví dụ: ăn trưa 50k.');
 const normalized=note.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').toLowerCase();
 const rules={food:/ca phe|cafe|an |com|bun|pho|tra sua|sieu thi|thuc pham/,transport:/grab|xang|xe|taxi|bus/,shopping:/mua|ao|giay|shopee/,living:/dien|nuoc|nha|internet|wifi/,fun:/phim|netflix|spotify|du lich/,health:/thuoc|kham|benh/};
 return {amount:n,note,category:Object.entries(rules).find(([,r])=>r.test(normalized))?.[0]||'other',type:/luong|thu nhap|thuong/.test(normalized)?'income':'expense'};
}
export function validateState(s){
 const fail=()=>{throw new Error('Tệp sao lưu không hợp lệ hoặc không đúng phiên bản Ví Nhẹ.');};
 const amount=n=>Number.isSafeInteger(n)&&n>=0&&n<=1e12;
 const str=x=>typeof x==='string'&&x.length>0&&x.length<=200;
 const month=x=>typeof x==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(x)&&validDate(x+'-01');
 if(!s||s.version!==1||typeof s.demo!=='boolean'||!Array.isArray(s.transactions)||!Array.isArray(s.bills)||s.transactions.length>100000||s.bills.length>1000||!s.plans||!s.limits)fail();
 const ids=new Set();
 for(const t of s.transactions){if(!str(t.id)||ids.has(t.id)||!['expense','income'].includes(t.type)||!amount(t.amount)||!t.amount||!str(t.note)||!validDate(t.date)||!categories.some(c=>c.id===t.category)||(t.billId!==undefined&&!str(t.billId)))fail();ids.add(t.id);}
 const bids=new Set();for(const b of s.bills){if(!str(b.id)||bids.has(b.id)||!str(b.name)||!amount(b.amount)||!b.amount||!Number.isInteger(b.day)||b.day<1||b.day>31||!month(b.start)||!categories.some(c=>c.id===b.category))fail();bids.add(b.id);}
 const linked=new Set();for(const t of s.transactions)if(t.billId){const key=t.billId+':'+t.date.slice(0,7);if(!bids.has(t.billId)||t.type!=='expense'||linked.has(key))fail();linked.add(key);}
 for(const [m,p]of Object.entries(s.plans))if(!month(m)||!p||!Number.isSafeInteger(p.opening)||Math.abs(p.opening)>1e12||!amount(p.reserve))fail();
 for(const c of categories)if(!amount(s.limits[c.id]))fail();
 return s;
}
export function demoState(today=localDate()){
 const s=emptyState(),m=today.slice(0,7),day=Number(today.slice(8));s.demo=true;s.plans[m]={opening:12500000,reserve:2000000};s.limits={food:3000000,transport:800000,shopping:1500000,living:4500000,fun:700000,health:500000,other:500000};
 s.bills=[{id:uid(),name:'Tiền nhà',amount:3500000,day:15,start:m,category:'living'},{id:uid(),name:'Internet',amount:220000,day:20,start:m,category:'living'},{id:uid(),name:'Spotify',amount:59000,day:25,start:m,category:'fun'}];
 const samples=[['Cà phê sáng',35000,'food'],['Đi chợ cuối tuần',420000,'food'],['Grab đi làm',42000,'transport'],['Bữa trưa',65000,'food'],['Một cuốn sách hay',189000,'shopping'],['Ăn tối cùng bạn',245000,'food'],['Đổ xăng',70000,'transport'],['Vé xem phim',110000,'fun'],['Thuốc & vitamin',125000,'health'],['Siêu thị',315000,'food']];
 s.transactions=samples.map(([note,amount,category],i)=>({id:uid(),type:'expense',note,amount,category,date:`${m}-${String(Math.max(1,day-Math.floor(i/2))).padStart(2,'0')}`}));return s;
}
