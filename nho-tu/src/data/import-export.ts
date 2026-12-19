import { emptyState, uid, duplicateKey, stateLimits } from '../core/model.ts';
import type { AppState, Vocabulary, Schedule, Goal } from '../core/model.ts';
import { validateVocabulary, upsertVocabulary } from '../core/vocabulary.ts';
import { hydrate, engine } from '../core/scheduler.ts';

function fail():never{throw new Error('File sao lưu không hợp lệ hoặc thiếu trường dữ liệu. Sổ hiện tại chưa thay đổi.');}
const record=(x:unknown): x is Record<string,unknown>=>typeof x==='object'&&x!==null&&!Array.isArray(x);
const str=(x:unknown,max=10000):x is string=>typeof x==='string'&&x.length<=max;
const date=(x:unknown):x is string=>str(x,40)&&Number.isFinite(Date.parse(x));
const integer=(x:unknown,min=0,max=1000000):x is number=>typeof x==='number'&&Number.isInteger(x)&&x>=min&&x<=max;
function validateSchedule(s:unknown, checkScheduler=true):asserts s is Schedule {
  if(!record(s)||!date(s.due)||!date(s.dueAt)||s.due!==s.dueAt||!integer(s.state,0,3)||!str(s.cardId,200))fail();
  for(const k of ['stability','stabilityFast','difficulty','scheduledDays'])if(typeof s[k]!=='number'||!Number.isFinite(s[k])||(s[k] as number)<0)fail();
  if((s.difficulty as number)>10||!integer(s.reps)||!integer(s.lapses)||!integer(s.learningStep,0,100)||!['new','learning','review','relearning'].includes(String(s.scheduleStatus)))fail();
  if(s.lastReviewAt!==null&&!date(s.lastReviewAt))fail();
  if(s.scheduleStatus!==['new','learning','review','relearning'][s.state as number])fail();
  if(checkScheduler)try{engine.preview({card:hydrate(s as Schedule),now:new Date(s.due as string)});}catch{fail();}
}
export function validateBackup(raw:unknown,preserveUndo=false,ownsSnapshot=false):AppState {
  if(!record(raw))fail();
  if(raw.schemaVersion!==1)throw new Error('Phiên bản file chưa được hỗ trợ. Cần schemaVersion = 1; không tự hạ phiên bản.');
  const s=(ownsSnapshot?raw:structuredClone(raw)) as unknown as AppState;
  if(!integer(s.revision)||!record(s.scheduler)||s.scheduler.library!=='ts-fsrs@6.0.1'||s.scheduler.model!=='FSRS-7'||s.scheduler.retention!==.9)throw new Error('Cấu hình scheduler không tương thích với bản app này.');
  for(const key of ['decks','vocabulary','cards','reviews'] as const)if(!Array.isArray(s[key])||s[key].length>stateLimits[key])fail();
  if(!record(s.settings)||!integer(s.settings.newItemsPerDay,0,100)||!integer(s.settings.newCardsPerDay,0,200)||![5,10,15].includes(s.settings.minutes)||!str(s.settings.voice,300)||!str(s.settings.timezone,100))fail();
  try{new Intl.DateTimeFormat('en',{timeZone:s.settings.timezone});}catch{fail();}
  function unique(rows:{id:string}[]){const ids=new Set<string>();for(const r of rows){if(!record(r)||!str(r.id,200)||!r.id||ids.has(r.id))fail();ids.add(r.id);}}
  unique(s.decks);unique(s.vocabulary);unique(s.cards);unique(s.reviews);
  for(const d of s.decks)if(!str(d.name,150)||!d.name.trim()||!['IELTS','TOEIC'].includes(d.goal)||!str(d.description,2000))fail();
  for(const v of s.vocabulary){
    // Older schema-1 data predates these optional vocabulary details.
    if(!Object.hasOwn(v,'englishDefinition'))v.englishDefinition='';
    if(!Object.hasOwn(v,'collocation'))v.collocation='';
    for(const k of ['term','meaning','pos','ipa','englishDefinition','collocation','example','notes','source','createdAt'] as const)if(!str(v[k]))fail();
    if(!Array.isArray(v.tags)||!v.tags.every(t=>str(t,100))||!Array.isArray(v.alternatives)||!v.alternatives.every(t=>str(t,200))||!integer(v.revision,1)||!date(v.createdAt)||typeof v.difficult!=='boolean'||typeof v.suspended!=='boolean')fail();
    validateVocabulary(v,s);
  }
  const cardsByWord=new Map(s.vocabulary.map(v=>[v.id,{count:0,primary:0}]));
  const cardsById=new Map(s.cards.map(c=>[c.id,c]));
  for(const c of s.cards){
    const count=cardsByWord.get(c.vocabularyId);
    if(!count||!['typing','flip','recognition'].includes(c.kind))fail();
    count.count++;
    if(c.kind!=='recognition')count.primary++;
    validateSchedule(c.schedule);
  }
  for(const {count,primary} of cardsByWord.values())if(count<1||count>2||primary!==1)fail();
  for(const r of s.reviews){
    const c=cardsById.get(r.cardId);
    if(!c||c.vocabularyId!==r.vocabularyId||!date(r.at)||!integer(r.rating,1,4)||!['scheduled','practice'].includes(r.mode)||!['typing','flip','recognition'].includes(r.kind)||typeof r.hinted!=='boolean'||typeof r.itemWasNew!=='boolean'||!integer(r.elapsedMs,0,Number.MAX_SAFE_INTEGER))fail();
    validateSchedule(r.before,false);validateSchedule(r.after,false);
    if(r.before.cardId!==c.schedule.cardId||r.after.cardId!==c.schedule.cardId)fail();
  }
  function validateSession(x:AppState['session']){
    if(x===null)return;
    if(!record(x)||!str(x.id,200)||!str(x.attemptId,200)||!x.attemptId||!['all','IELTS','TOEIC'].includes(x.goal)||!['scheduled','practice'].includes(x.mode)||![5,10,15].includes(x.minutes)||!date(x.startedAt)||!date(x.shownAt)||!Array.isArray(x.reviewedIds)||!x.reviewedIds.every(id=>cardsById.has(id))||!str(x.answer)||typeof x.revealed!=='boolean'||typeof x.hinted!=='boolean'||typeof x.learningPreview!=='boolean'||![true,false,null].includes(x.correct)||(x.cardId!==null&&!cardsById.has(x.cardId)))fail();
  }
  validateSession(s.session);
  // Undo is a local convenience. A restore starts a new undo boundary.
  if(preserveUndo&&s.lastUndo!==null){
    if(!record(s.lastUndo)||!str(s.lastUndo.eventId,250)||!s.lastUndo.session)fail();
    const last=s.reviews.find(r=>r.id===s.lastUndo!.eventId);
    if(!last)fail();
    validateSchedule(last.before);
    validateSession(s.lastUndo.session);
  }
  if(!preserveUndo)s.lastUndo=null;
  return s;
}
export function backupText(state:AppState):string{return JSON.stringify(state,null,2);}

export function parseDelimited(text:string):string[][] {
  text=text.replace(/^\uFEFF/,'');
  const firstLine=text.split(/\r?\n/)[0]??'';
  const separator=firstLine.includes('\t')?'\t':',';
  const rows:string[][]=[];let row:string[]=[],cell='',quoted=false,closed=false;
  for(let i=0;i<text.length;i++){
    const ch=text[i];
    if(quoted){if(ch==='"'&&text[i+1]==='"'){cell+='"';i++;}else if(ch==='"'){quoted=false;closed=true;}else cell+=ch;continue;}
    if(ch==='"'&&!cell&&!closed){quoted=true;continue;}
    if(ch===separator){row.push(cell);cell='';closed=false;continue;}
    if(ch==='\n'||ch==='\r'){if(ch==='\r'&&text[i+1]==='\n')i++;row.push(cell);if(row.some(x=>x.trim()))rows.push(row);row=[];cell='';closed=false;continue;}
    if(closed&&ch.trim())throw new Error('CSV sai định dạng sau dấu nháy đóng.');
    if(ch==='"')throw new Error('CSV có dấu nháy không hợp lệ.');
    cell+=ch;
  }
  if(quoted)throw new Error('CSV có ô chưa đóng dấu nháy.');
  row.push(cell);if(row.some(x=>x.trim()))rows.push(row);
  if(rows.length<2)throw new Error('Cần dòng tiêu đề và ít nhất một dòng dữ liệu.');
  if(rows.length>10001)throw new Error('Mỗi lần nhập tối đa 10.000 dòng.');
  return rows;
}
export type Mapping=Record<'term'|'meaning'|'englishDefinition'|'collocation'|'ipa'|'example'|'pos'|'tags',number>;
export function guessMapping(headers:string[]):Mapping{
  const normalizeHeader=(h:string)=>h.trim().toLowerCase().replace(/[_\s-]+/g,' ');
  const find=(names:string[])=>headers.findIndex(h=>names.includes(normalizeHeader(h)));
  return {term:find(['term','word','từ','từ vựng']),meaning:find(['meaning','definition','nghĩa']),englishDefinition:find(['english definition','englishdefinition','định nghĩa tiếng anh']),collocation:find(['collocation','collocations','cụm từ kết hợp']),ipa:find(['ipa','pronunciation','pronunciation ipa','pronunciation (ipa)','phiên âm','phiên âm ipa']),example:find(['example','ví dụ']),pos:find(['pos','loại từ']),tags:find(['tags','nhãn'])};
}
export function prepareImport(rows:string[][],mapping:Mapping,state:AppState,deckId:string,keepDuplicates:boolean,now=new Date()){
  if(mapping.term<0||mapping.meaning<0||mapping.term===mapping.meaning)throw new Error('Chọn hai cột riêng cho từ và nghĩa.');
  const errors:{line:number;message:string}[]=[],items:Vocabulary[]=[],seen=new Set(state.vocabulary.map(duplicateKey));let duplicates=0;
  rows.slice(1).forEach((row,i)=>{
    const get=(key:keyof Mapping)=>mapping[key]>=0?(row[mapping[key]]??'').trim():'';
    const v:Vocabulary={id:uid(),deckId,term:get('term'),meaning:get('meaning'),englishDefinition:get('englishDefinition'),collocation:get('collocation'),ipa:get('ipa'),example:get('example'),pos:get('pos'),tags:get('tags').split(/[;|]/).map(t=>t.trim()).filter(Boolean),notes:'',source:'CSV/TSV do người dùng nhập',clozeStart:-1,clozeEnd:-1,alternatives:[],difficult:false,suspended:false,revision:1,createdAt:now.toISOString()};
    try{validateVocabulary(v,state);const key=duplicateKey(v);if(seen.has(key)){duplicates++;if(!keepDuplicates)return;}seen.add(key);items.push(v);}catch(e){errors.push({line:i+2,message:(e as Error).message});}
  });
  return {items,errors,duplicates};
}
export function commitImport(state:AppState,items:Vocabulary[]):void{for(const v of items)upsertVocabulary(state,v,'typing',false,false,true);}
export function vocabularyCSV(state:AppState):string{
  const escape=(x:string)=>`"${(/^(?:\s*[=+@\-]|[\t\r\n])/.test(x)?"'":'')+x.replaceAll('"','""')}"`;
  return '\uFEFF'+[['term','meaning','pos','example','tags','collocation','english_definition','pronunciation','deck','goal'],...state.vocabulary.map(v=>{const d=state.decks.find(d=>d.id===v.deckId);return[v.term,v.meaning,v.pos,v.example,v.tags.join(';'),v.collocation,v.englishDefinition,v.ipa,d?.name??'',d?.goal??''];})].map(row=>row.map(escape).join(',')).join('\r\n');
}
