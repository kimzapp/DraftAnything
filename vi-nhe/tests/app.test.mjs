import test from 'node:test';
import assert from 'node:assert/strict';
import {localDate} from '../core.js';

// Controller smoke test with small DOM/storage doubles; not a browser layout test.
test('UI controller: navigation, quick review, persistence, filters, simulation and deletion',async()=>{
 const listeners={},nodes=new Map(),stored=new Map();
 const node=id=>{if(!nodes.has(id))nodes.set(id,{innerHTML:'',textContent:'',classList:{add(){},remove(){}},showModal(){this.open=true;},close(){this.open=false;}});return nodes.get(id);};
 const previous={document:globalThis.document,localStorage:globalThis.localStorage,window:globalThis.window,FormData:globalThis.FormData,setTimeout:globalThis.setTimeout,clearTimeout:globalThis.clearTimeout,setInterval:globalThis.setInterval};
 globalThis.setTimeout=()=>1;globalThis.clearTimeout=()=>{};globalThis.setInterval=()=>1;
 globalThis.document={querySelector:node,addEventListener:(type,fn)=>listeners[type]=fn};
 globalThis.window={scrollTo(){},addEventListener(){}};
 globalThis.localStorage={getItem:k=>stored.get(k)||null,setItem:(k,v)=>stored.set(k,v)};
 globalThis.FormData=class{constructor(f){this.values=f.values;}[Symbol.iterator](){return Object.entries(this.values)[Symbol.iterator]();}};
 const click=dataset=>listeners.click({target:{closest:()=>({dataset})}});
 const submit=(id,values,dataset={})=>listeners.submit({target:{id,values,dataset,elements:{}},preventDefault(){}});
 try{
  await import('../app.js?ui-smoke');
  assert.match(node('#app').innerHTML,/Bạn đang xem sổ mẫu/);
  for(const [nav,title] of [['transactions','Từng khoản nhỏ'],['budget','Dành chỗ'],['bills','Những khoản cần'],['settings','Một chiếc ví'],['overview','Tiền rõ ràng']]){click({nav});assert.ok(node('#app').innerHTML.includes(title));assert.doesNotMatch(node('#app').innerHTML,/undefined|NaN/);}
  submit('quick-form',{quick:'cà phê 35k'});
  assert.equal(node('#modal').open,true);assert.match(node('#modal').innerHTML,/value="35000"/);
  submit('tx-form',{amount:'35000',type:'expense',note:'Kiểm thử cà phê',category:'food',date:localDate()});
  assert.equal(node('#modal').open,false);
  let saved=JSON.parse(stored.get('vi-nhe:v1'));
  assert.equal(saved.transactions.at(-1).note,'Kiểm thử cà phê');
  click({nav:'transactions'});
  listeners.input({target:{id:'search',value:'Kiểm thử'}});
  assert.match(node('#tx-results').innerHTML,/Kiểm thử cà phê/);
  assert.doesNotMatch(node('#tx-results').innerHTML,/Đi chợ cuối tuần/);
  click({nav:'overview'});listeners.input({target:{id:'whatif',value:'1000000000'}});
  assert.match(node('#whatif-result').innerHTML,/Thiếu/);
  const id=saved.transactions.at(-1).id;click({action:'tx-delete',id});node('#confirm-go').onclick();
  saved=JSON.parse(stored.get('vi-nhe:v1'));assert.equal(saved.transactions.some(t=>t.id===id),false);
  click({action:'reset'});node('#confirm-go').onclick();
  saved=JSON.parse(stored.get('vi-nhe:v1'));assert.equal(saved.demo,false);assert.equal(saved.transactions.length,0);assert.match(node('#app').innerHTML,/Dành chỗ cho điều quan trọng/);
  submit('plan-form',{opening:'5000000',reserve:'1000000'});
  assert.equal(JSON.parse(stored.get('vi-nhe:v1')).plans[localDate().slice(0,7)].opening,5000000);
  globalThis.localStorage.setItem=()=>{throw new Error('QuotaExceeded');};
  submit('plan-form',{opening:'9000000',reserve:'1000000'});
  assert.match(node('#toast').textContent,/Chưa lưu được/);
  assert.equal(JSON.parse(stored.get('vi-nhe:v1')).plans[localDate().slice(0,7)].opening,5000000);
 }finally{Object.assign(globalThis,previous);}
});
