import 'fake-indexeddb/auto';
import test from 'node:test';
import assert from 'node:assert/strict';
import {openStore,loadState,saveState} from '../src/data/storage.ts';
import {emptyState} from '../src/core/model.ts';
import {addStarter} from '../src/data/starter-decks.ts';

test('IndexedDB commits complete snapshots and rejects stale revisions',async()=>{
  const db=await openStore(crypto.randomUUID());const initial=await loadState(db);assert.equal(initial.revision,0);
  addStarter(initial,'toeic-travel');const saved=await saveState(db,initial,0);assert.equal(saved.revision,1);assert.equal(initial.revision,0);
  const loaded=await loadState(db);assert.deepEqual(loaded,saved);
  await assert.rejects(()=>saveState(db,emptyState(),0),/tab khác/);assert.deepEqual(await loadState(db),saved);db.close();
});
test('simultaneous writes allow one winner; no partial overwrite',async()=>{
  const db=await openStore(crypto.randomUUID()),a=emptyState(),b=emptyState();a.settings.minutes=5;b.settings.minutes=15;
  const results=await Promise.allSettled([saveState(db,a,0),saveState(db,b,0)]);assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  const stored=await loadState(db);assert.equal(stored.revision,1);assert.equal(stored.settings.minutes,5);db.close();
});
test('a storage quota failure leaves existing snapshot intact',async()=>{
  const db=await openStore(crypto.randomUUID()),saved=await saveState(db,emptyState(),0);
  const original=IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put=function(){throw new DOMException('Full','QuotaExceededError');};
  try{await assert.rejects(()=>saveState(db,{...saved,settings:{...saved.settings,minutes:15}},1),/Không lưu/);}finally{IDBObjectStore.prototype.put=original;}
  assert.deepEqual(await loadState(db),saved);db.close();
});
