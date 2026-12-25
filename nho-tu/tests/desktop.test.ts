import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import path from 'node:path';
const require=createRequire(import.meta.url);
const {assetPath,handleAsset,allowedNavigation}=require('../desktop/assets.cjs');
const root=path.resolve('tests/fixtures/desktop');
test('desktop protocol only exposes packaged resources',async()=>{
  assert.equal(assetPath(root,'nho-tu://app/'),path.join(root,'index.html'));
  for(const url of ['https://example.com','nho-tu://evil/','nho-tu://app/package.json','nho-tu://app/desktop/main.cjs','nho-tu://app/assets/..%2F..%2Fpackage.json','nho-tu://app/assets/..%5C..%5Cpackage.json','nho-tu://app/%00','nho-tu://user@app/','nho-tu://app:80/'])assert.equal(assetPath(root,url),null,url);
  const html=await handleAsset(root,new Request('nho-tu://app/'));
  assert.equal(html.status,200);assert.match(html.headers.get('content-type'),/text\/html/);assert.match(html.headers.get('content-security-policy'),/object-src 'none'/);
  assert.equal((await handleAsset(root,new Request('nho-tu://app/',{method:'POST'}))).status,405);
  assert.equal((await handleAsset(root,new Request('nho-tu://app/%E0%A4%A'))).status,400);
});
test('desktop navigation stays on the local app page',()=>{
  for(const url of ['nho-tu://app/','nho-tu://app/index.html#settings'])assert.ok(allowedNavigation(url));
  for(const url of ['https://example.com','file:///C:/Windows/win.ini','nho-tu://app/assets/script.js','javascript:alert(1)','nho-tu://another/'])assert.equal(allowedNavigation(url),false);
});
const {normalizeTimes,dueSlot,nextSlot,tomorrowResume,reminderText}=require('../desktop/reminders.cjs');
const at=(day:number,hours:number,minutes=0)=>new Date(2026,11,day,hours,minutes).getTime();
test('study times are validated, sorted and capped',()=>{
  assert.deepEqual(normalizeTimes(['20:00','08:30','20:00']),['08:30','20:00']);
  assert.deepEqual(normalizeTimes([]),[]);
  for(const value of [null,'20:00',['24:00'],['8:00'],['20:60'],[''],[2000],['01:00','02:00','03:00','04:00','05:00','06:00','07:00']])assert.equal(normalizeTimes(value),null,JSON.stringify(value));
});
test('a study time fires once, is caught up the same day and is not replayed the next day',()=>{
  const times=['08:00','20:00'];
  assert.equal(dueSlot(times,at(25,7),at(25,7,59)),null);
  assert.equal(dueSlot(times,at(25,7),at(25,8)),at(25,8));
  assert.equal(dueSlot(times,at(25,8),at(25,8,1)),null);
  // Machine asleep over both times: one reminder, for the latest slot.
  assert.equal(dueSlot(times,at(25,7),at(25,22)),at(25,20));
  // Yesterday's missed slot stays missed until today's first one arrives.
  assert.equal(dueSlot(times,at(24,9),at(25,7)),null);
  assert.equal(dueSlot(times,at(25,23,59),at(26,0,1)),null);
  assert.equal(dueSlot(['00:00'],at(25,23,59),at(26,0,0)),at(26,0));
  // A clock set back does not fire anything twice.
  assert.equal(dueSlot(times,at(25,21),at(25,20,30)),null);
  assert.equal(dueSlot([],0,at(25,22)),null);
});
test('next study time and pause until tomorrow',()=>{
  assert.equal(nextSlot(['08:00','20:00'],at(25,8)),at(25,20));
  assert.equal(nextSlot(['08:00','20:00'],at(25,21)),at(26,8));
  assert.equal(nextSlot([],at(25,8)),null);
  assert.equal(tomorrowResume(['09:15','20:00'],at(31,23)),new Date(2027,0,1,9,15).getTime());
  assert.equal(tomorrowResume([],at(25,1)),at(26,8));
});
test('reminder text lists only what is left',()=>{
  assert.equal(reminderText(5,8),'Hôm nay còn 5 từ mới và 8 thẻ cần ôn.');
  assert.equal(reminderText(5,0),'Hôm nay còn 5 từ mới.');
  assert.equal(reminderText(0,8),'Hôm nay còn 8 thẻ cần ôn.');
  assert.equal(reminderText(0,0),null);
});
