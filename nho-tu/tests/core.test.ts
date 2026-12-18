import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyState,dayKey,answerMatches,prompt,uid} from '../src/core/model.ts';
import type {AppState,Vocabulary} from '../src/core/model.ts';
import {queue} from '../src/core/queue.ts';
import {progress} from '../src/core/progress.ts';
import {newSchedule,hydrate,pack,engine,scheduleReview,previewReview} from '../src/core/scheduler.ts';
import {startSession,rateCard,revealAnswer,undoReview,selectNext} from '../src/core/study.ts';
import {upsertVocabulary,removeVocabulary} from '../src/core/vocabulary.ts';
import {addStarter,starterDecks} from '../src/data/starter-decks.ts';
import {validateBackup,backupText,parseDelimited,guessMapping,prepareImport,commitImport,vocabularyCSV} from '../src/data/import-export.ts';

const now=new Date('2026-12-14T12:00:00Z');
function seeded(count=1):AppState{const s=emptyState();addStarter(s,'ielts-education',now);for(const v of [...s.vocabulary].slice(count))removeVocabulary(s,v.id);return s;}
function reveal(s:AppState,answer?:string){s.session!.learningPreview=false;const card=s.cards.find(c=>c.id===s.session!.cardId)!,v=s.vocabulary.find(v=>v.id===card.vocabularyId)!;revealAnswer(s,answer??v.term);}

test('FSRS adapter preserves full FSRS-7 state and matches library for all grades',()=>{
  const schedule=newSchedule(now);assert.equal(schedule.state,0);assert.equal(schedule.stabilityFast,0);
  assert.deepEqual(pack(hydrate(schedule)),schedule);
  for(const {rating,schedule:next} of previewReview(schedule,now)){
    assert.deepEqual(next,pack(engine.review({card:hydrate(schedule),grade:rating,now}).card));
    assert.deepEqual(scheduleReview(schedule,rating,now),next);assert.ok(Date.parse(next.due)>now.getTime());
  }
  assert.equal(schedule.state,0);
});
test('FSRS learning, review, relearning, overdue and serialization',()=>{
  const fresh=newSchedule(now),learning=scheduleReview(fresh,1,now);assert.equal(learning.state,1);
  const review=scheduleReview(fresh,3,now);assert.equal(review.state,2);
  const late=new Date('2027-01-14T12:00:00Z'),again=scheduleReview(review,1,late);assert.equal(again.state,3);assert.equal(again.lapses,1);
  assert.deepEqual(pack(hydrate(JSON.parse(JSON.stringify(again)))),again);
});
test('answer matching normalizes punctuation and whitespace but rejects typos',()=>{
  const v=seeded().vocabulary[0];v.term='don’t give up';v.alternatives=['keep trying'];
  assert.ok(answerMatches(v,"  DON'T   give up "));assert.ok(answerMatches(v,'keep trying'));assert.equal(answerMatches(v,'dont give up'),false);
  assert.equal(answerMatches(v,'don’t gave up'),false);
});
test('cloze uses exact range including repeated terms',()=>{
  const v=seeded().vocabulary[0];v.term='go';v.example='go then go';v.clozeStart=8;v.clozeEnd=10;
  assert.equal(prompt(v,'typing'),'go then ______');assert.equal(prompt(v,'recognition'),'go');
});
test('starter content has 60 valid original entries; repeated install skips duplicates',()=>{
  const s=emptyState();for(const set of starterDecks)assert.equal(addStarter(s,set.deck.id,now),10);
  assert.equal(s.vocabulary.length,60);assert.equal(s.cards.length,60);assert.equal(addStarter(s,'ielts-education',now),0);
  assert.equal(validateBackup(JSON.parse(backupText(s))).vocabulary.length,60);
});
test('queue prioritizes due learning, review then new; excludes suspended',()=>{
  const s=seeded(4);s.cards[0].schedule=scheduleReview(s.cards[0].schedule,1,new Date(now.getTime()-120000));
  s.cards[1].schedule=scheduleReview(s.cards[1].schedule,3,new Date('2026-11-01T12:00:00Z'));
  s.vocabulary[3].suspended=true;
  const q=queue(s,now);assert.equal(q.cards.length,3);assert.equal(q.cards[0].id,s.cards[0].id);assert.equal(q.cards[1].id,s.cards[1].id);assert.equal(q.cards[2].id,s.cards[2].id);
  s.settings.newCardsPerDay=0;assert.equal(queue(s,now).available.length,0);
});
test('wrong answer and hint force Again; only a committed rating changes schedule',()=>{
  const s=seeded();startSession(s,'all',10,'scheduled',now);const initial=structuredClone(s.cards[0].schedule);
  reveal(s,'wrong');assert.deepEqual(s.cards[0].schedule,initial);rateCard(s,4,now);assert.equal(s.reviews[0].rating,1);
  assert.equal(queue(s,now).cards.length,0);assert.equal(queue(s,now).waiting.length,1);
  undoReview(s);revealAnswer(s,'',true);s.session!.hinted=true;rateCard(s,3,now);assert.equal(s.reviews[0].rating,1);
});
test('new item/card limits, sibling burying and day rollover use local day',()=>{
  const s=seeded(3);const v=s.vocabulary[0];upsertVocabulary(s,v,'typing',true,false,true,now);
  s.settings.newItemsPerDay=1;s.settings.newCardsPerDay=2;
  startSession(s,'all',10,'scheduled',now);reveal(s);rateCard(s,3,now);
  const q=queue(s,now);assert.equal(q.newItemsToday,1);assert.equal(q.newCardsToday,1);assert.equal(q.available.length,0);assert.equal(q.buried.length,1);
  assert.equal(queue(s,new Date('2026-12-14T17:00:01Z')).buried.length,0);
  assert.equal(dayKey('2026-12-14T16:59:59Z'),'2026-12-14');assert.equal(dayKey('2026-12-14T17:00:00Z'),'2026-12-15');
});
test('undo restores state, session, limits and event history together; local reload keeps undo',()=>{
  let s=seeded(2);startSession(s,'all',10,'scheduled',now);reveal(s);
  const original=structuredClone(s);rateCard(s,3,now);s=validateBackup(JSON.parse(backupText(s)),true);undoReview(s);
  assert.deepEqual(s.cards,original.cards);assert.deepEqual(s.session,original.session);assert.deepEqual(s.reviews,original.reviews);assert.equal(queue(s,now).newCardsToday,0);
});
test('practice changes neither FSRS nor daily quotas or retention',()=>{
  const s=seeded();const before=structuredClone(s.cards);startSession(s,'all',5,'practice',now);reveal(s);rateCard(s,3,now);
  assert.deepEqual(s.cards,before);assert.equal(queue(s,now).newItemsToday,0);assert.equal(progress(s,7,'all',now).total,0);
});
test('empty, suspended and waiting sessions have no current card; resume when due',()=>{
  const s=emptyState();startSession(s,'all',5,'scheduled',now);assert.equal(s.session!.cardId,null);
  const b=seeded();b.vocabulary[0].suspended=true;startSession(b,'all',5,'scheduled',now);assert.equal(b.session!.cardId,null);
  b.vocabulary[0].suspended=false;startSession(b,'all',5,'scheduled',now);reveal(b,'wrong');rateCard(b,1,now);assert.equal(b.session!.cardId,null);
  selectNext(b,new Date(now.getTime()+120000));assert.equal(b.session!.cardId,b.cards[0].id);
});
test('progress counts first periodic review per card/day, excluding learning and practice',()=>{
  const s=seeded();s.cards[0].schedule=scheduleReview(s.cards[0].schedule,3,new Date('2026-12-01T12:00:00Z'));
  startSession(s,'all',10,'scheduled',now);reveal(s);rateCard(s,1,now);
  s.cards[0].schedule={...s.cards[0].schedule,state:2,scheduleStatus:'review',due:now.toISOString(),dueAt:now.toISOString()};
  selectNext(s,now);reveal(s);rateCard(s,3,now);
  startSession(s,'all',5,'practice',now);reveal(s);rateCard(s,3,now);
  const p=progress(s,7,'all',now);assert.equal(p.total,2);assert.equal(p.tested,1);assert.equal(p.retention,0);assert.equal(p.started,1);
});
test('editing duplicate/reset, removing a card and deleting a studied word keep backup valid',()=>{
  const s=seeded(2);const v=structuredClone(s.vocabulary[0]);
  assert.throws(()=>upsertVocabulary(s,{...v,id:uid()},'typing',false),/Đã có/);
  upsertVocabulary(s,v,'typing',true);startSession(s,'all',10,'scheduled',now);reveal(s);rateCard(s,3,now);
  removeVocabulary(s,v.id);assert.doesNotThrow(()=>validateBackup(JSON.parse(backupText(s)),true));
  const other=structuredClone(s.vocabulary[0]);upsertVocabulary(s,other,'flip',false,true);assert.equal(s.cards[0].schedule.state,0);
});
test('backup round-trip retains memory states; restore clears undo; rejects broken data',()=>{
  const s=seeded();startSession(s,'all',10,'scheduled',now);reveal(s);rateCard(s,3,now);
  const restored=validateBackup(JSON.parse(backupText(s)));assert.deepEqual(restored.cards,s.cards);assert.deepEqual(restored.reviews,s.reviews);assert.equal(restored.lastUndo,null);
  for(const change of [(x:AppState)=>{x.schemaVersion=2 as 1;},(x:AppState)=>{x.cards[0].vocabularyId='missing';},(x:AppState)=>{x.cards[0].schedule.stability=-1;},(x:AppState)=>{x.cards[0].schedule.due='bad';},(x:AppState)=>{x.vocabulary[0].tags='bad' as unknown as string[];},(x:AppState)=>{x.settings.newItemsPerDay=NaN;}]){
    const broken=structuredClone(s);change(broken);assert.throws(()=>validateBackup(broken));
  }
});
test('deleting a reviewed item does not reuse the current attempt ID',()=>{
  const s=seeded(4);startSession(s,'all',10,'scheduled',now);
  const first=s.vocabulary[0].id;reveal(s);rateCard(s,3,now);reveal(s);rateCard(s,3,now);
  removeVocabulary(s,first);reveal(s);assert.doesNotThrow(()=>rateCard(s,3,now));
  assert.equal(new Set(s.reviews.map(r=>r.id)).size,2);assert.doesNotThrow(()=>validateBackup(JSON.parse(backupText(s)),true));
});
test('CSV/TSV parsing supports BOM, commas, escaped quotes, multiline and Unicode',()=>{
  const rows=parseDelimited('\uFEFFterm,meaning,example\r\n"word, phrase","nghĩa","He said ""hello"".\nNext line."\r\n');
  assert.equal(rows[1][0],'word, phrase');assert.equal(rows[1][2],'He said "hello".\nNext line.');
  assert.equal(parseDelimited('term\tmeaning\nhello\txin chào')[1][1],'xin chào');
  assert.throws(()=>parseDelimited('term,meaning\n"unclosed,x'),/chưa đóng/);
});
test('CSV mapping, row errors, duplicate policy and export spreadsheet formula defense',()=>{
  const s=seeded(),v=s.vocabulary[0],text=`term,meaning,pos\n${v.term},${v.meaning},${v.pos}\nnew term,nghĩa mới,noun\n,thiếu từ,noun`;
  const rows=parseDelimited(text),m=guessMapping(rows[0]),result=prepareImport(rows,m,s,s.decks[0].id,false,now);
  assert.equal(result.items.length,1);assert.equal(result.duplicates,1);assert.equal(result.errors[0].line,4);
  assert.equal(prepareImport(rows,m,s,s.decks[0].id,true,now).items.length,2);commitImport(s,result.items);assert.equal(s.vocabulary.length,2);
  s.vocabulary[0].term='=HYPERLINK("x")';assert.ok(vocabularyCSV(s).includes('"\'=HYPERLINK'));
  assert.throws(()=>prepareImport(rows,{...m,meaning:m.term},s,s.decks[0].id,false),/hai cột riêng/);
});
test('overlong import fields and alternatives are rejected before they can break reload',()=>{
  const s=seeded(),v=structuredClone(s.vocabulary[0]);
  for(const invalid of [{...v,tags:['x'.repeat(101)]},{...v,alternatives:['x'.repeat(201)]},{...v,pos:'x'.repeat(101)}])assert.throws(()=>upsertVocabulary(s,invalid,'typing',false),/tối đa/);
  const rows=parseDelimited(`term,meaning,pos\nvalid,nghĩa,${'x'.repeat(101)}`),result=prepareImport(rows,guessMapping(rows[0]),s,s.decks[0].id,false);
  assert.equal(result.items.length,0);assert.equal(result.errors.length,1);
});

test('CSV vocabulary details preserve IPA, quoted definitions and multiline collocations on export and reimport',()=>{
  const s=seeded();
  const text='term,meaning,english_definition,collocation,pronunciation\r\nachieve,đạt được,"to succeed, especially after effort","achieve a goal\nachieve success",/əˈtʃiːv/';
  const rows=parseDelimited(text),m=guessMapping(rows[0]);
  const result=prepareImport(rows,m,s,s.decks[0].id,false,now);
  assert.deepEqual(result.errors,[]);assert.equal(result.items.length,1);
  const v=result.items[0];
  assert.equal(v.englishDefinition,'to succeed, especially after effort');
  assert.equal(v.collocation,'achieve a goal\nachieve success');assert.equal(v.ipa,'/əˈtʃiːv/');
  commitImport(s,result.items);
  const exported=parseDelimited(vocabularyCSV(s)),target=seeded();
  const reimported=prepareImport(exported,guessMapping(exported[0]),target,target.decks[0].id,false,now);
  assert.deepEqual(reimported.errors,[]);assert.equal(reimported.items.length,1);
  for(const key of ['englishDefinition','collocation','ipa'] as const)assert.equal(reimported.items[0][key],v[key]);
  assert.deepEqual(validateBackup(JSON.parse(backupText(s))).vocabulary,s.vocabulary);
  for(const header of ['english definition','englishDefinition','English_Definition','english-definition'])assert.equal(guessMapping([header]).englishDefinition,0);
  for(const header of ['ipa','pronunciation','Pronunciation (IPA)'])assert.equal(guessMapping([header]).ipa,0);
});

test('legacy backups and CSV files default new details without modifying source or schedules',()=>{
  const s=seeded();startSession(s,'all',10,'scheduled',now);reveal(s);rateCard(s,3,now);
  const legacy=JSON.parse(backupText(s));delete legacy.vocabulary[0].englishDefinition;delete legacy.vocabulary[0].collocation;
  const restored=validateBackup(legacy,true);
  assert.equal(restored.vocabulary[0].englishDefinition,'');assert.equal(restored.vocabulary[0].collocation,'');
  assert.equal(Object.hasOwn(legacy.vocabulary[0],'englishDefinition'),false);
  assert.deepEqual(restored.cards,s.cards);assert.deepEqual(restored.reviews,s.reviews);
  assert.deepEqual(restored.session,s.session);assert.deepEqual(restored.lastUndo,s.lastUndo);
  assert.equal(restored.vocabulary[0].notes,s.vocabulary[0].notes);
  const rows=parseDelimited('term,meaning\nhello,xin chào'),result=prepareImport(rows,guessMapping(rows[0]),s,s.decks[0].id,false,now);
  assert.deepEqual(result.errors,[]);
  assert.equal(result.items[0].englishDefinition,'');assert.equal(result.items[0].collocation,'');assert.equal(result.items[0].ipa,'');
});

test('invalid new vocabulary details are rejected in backups and reported per import row',()=>{
  const s=seeded();
  for(const key of ['englishDefinition','collocation','ipa'] as const){
    const limit=key==='ipa'?200:2000;
    const broken=JSON.parse(backupText(s));broken.vocabulary[0][key]=null;
    assert.throws(()=>validateBackup(broken));
    broken.vocabulary[0][key]='x'.repeat(limit+1);assert.throws(()=>validateBackup(broken));
    const rows=parseDelimited(`term,meaning,${key}\nvalid,nghĩa,${'x'.repeat(limit+1)}`);
    const result=prepareImport(rows,guessMapping(rows[0]),s,s.decks[0].id,false,now);
    assert.equal(result.items.length,0);assert.equal(result.errors[0].line,2);
  }
});
