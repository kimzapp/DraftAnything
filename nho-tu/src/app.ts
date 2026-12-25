import './styles.css';
import './platform/android.css';
import { emptyState, uid, prompt, stateLimits } from './core/model.ts';
import type { AppState, Vocabulary, FilterGoal, Rating, Deck } from './core/model.ts';
import { queue } from './core/queue.ts';
import { upsertVocabulary, removeVocabulary } from './core/vocabulary.ts';
import { startSession, selectNext, revealAnswer, rateCard, undoReview } from './core/study.ts';
import { indexedDBStore } from './data/state-store.ts';
import type { StateStore } from './data/state-store.ts';
import { androidStore } from './data/android-store.ts';
import { android, isAndroid, minimizeAndroid, watchAndroid } from './platform/android.ts';
import { pickDocument, saveDocument } from './platform/documents.ts';
import { addStarter, starterDecks, starterVocabulary } from './data/starter-decks.ts';
import { backupText, validateBackup, vocabularyCSV, parseDelimited, guessMapping, prepareImport, commitImport } from './data/import-export.ts';
import type { Mapping } from './data/import-export.ts';
import { shell, answerBlock, desktopReminderSettings, maxStudyTimes } from './ui/views.ts';
import type { UIState, View } from './ui/views.ts';
import { esc, icon, timeLabel } from './ui/helpers.ts';

const root=document.querySelector<HTMLDivElement>('#app')!, modal=document.querySelector<HTMLDialogElement>('#modal')!;
let state:AppState=emptyState(),store:StateStore|undefined,busy=false,toastTimer:ReturnType<typeof setTimeout>;
const ui:UIState={view:'home',goal:'all',search:'',deck:'',tag:'',status:'',days:7,readOnly:false,voices:[]};
const channel=!isAndroid&&typeof BroadcastChannel!=='undefined'?new BroadcastChannel('nho-tu-changes'):null;
const viewNames=['home','study','library','progress','settings'];
const viewHistory:View[]=[];
let modalEdited=false, active=true;
let draftTimer:ReturnType<typeof setTimeout>|undefined;
let writingDraft:Promise<void>|undefined;
let pendingDraft:{attemptId:string;answer:string}|undefined;
let timedAttempt:string|undefined, activeSince:number|undefined, studiedMs=0;
const desktopBridge=location.protocol==='nho-tu:'?window.nhoTuDesktop:undefined;
function publishSchedule(){
  if(!desktopBridge)return;
  const current=queue(state,new Date());
  const nextDue=current.waiting.reduce<number|null>((soonest,card)=>{
    const due=Date.parse(card.schedule.due);
    return soonest===null||due<soonest?due:soonest;
  },null);
  desktopBridge.publishSchedule({due:current.due.map(card=>({id:card.id,due:card.schedule.due})),newCount:current.available.length,nextDue});
}
// Redraws only this panel so half-typed values elsewhere on the page survive.
function renderDesktopPanel(){
  const panel=root.querySelector('#desktop-settings');
  if(!panel||!ui.desktop)return;
  const typed=panel.querySelector<HTMLInputElement>('#study-time')?.value;
  panel.outerHTML=desktopReminderSettings(ui.desktop);
  const input=root.querySelector<HTMLInputElement>('#study-time');
  if(input&&typed)input.value=typed;
}
async function updateDesktopSettings(changes:DesktopChanges){
  if(!desktopBridge)return;
  try{ui.desktop=await desktopBridge.updateSettings(changes);}
  catch(error){toast((error as Error).message);try{ui.desktop=await desktopBridge.getSettings();}catch{}}
  renderDesktopPanel();
}
async function addStudyTime(time:string){
  const times=ui.desktop?.studyTimes;
  if(!times)return;
  if(!time){toast('Chọn giờ nhắc trước.');return;}
  if(times.includes(time)){toast('Giờ này đã có trong danh sách.');return;}
  if(times.length>=maxStudyTimes){toast(`Đặt tối đa ${maxStudyTimes} giờ nhắc.`);return;}
  await updateDesktopSettings({studyTimes:[...times,time]});
}
function trackStudyTime(){
  if(!isAndroid)return;
  const now=performance.now(), session=state.session;
  const attempt=session&&!session.learningPreview&&session.cardId?session.attemptId:undefined;
  if(activeSince!==undefined)studiedMs+=now-activeSince;
  if(timedAttempt!==attempt){timedAttempt=attempt;studiedMs=0;}
  activeSince=attempt&&active&&ui.view==='study'?now:undefined;
}
function stopSpeech(){if(isAndroid)void android.stopSpeech().catch(()=>{});}
function toast(message:string){const t=document.querySelector('#toast');if(!t)return;t.textContent=message;t.classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('visible'),5000);}
function render(){
  const searchFocused=document.activeElement?.id==='search', selection=searchFocused?(document.activeElement as HTMLInputElement).selectionStart:null;
  root.innerHTML=shell(state,ui);
  if(searchFocused){const input=root.querySelector<HTMLInputElement>('#search')!;input.focus();input.setSelectionRange(selection,selection);}
}
function navigate(view:View,remember=true){
  if(isAndroid&&ui.view!==view){
    if(remember)viewHistory.push(ui.view);
    void flushDraft();
    stopSpeech();
  }
  ui.view=view;trackStudyTime();history.replaceState(null,'',`#${view}`);render();window.scrollTo({top:0,behavior:'instant'});
}

async function flushDraft(){
  clearTimeout(draftTimer);
  if(busy||writingDraft||!store)return;
  const draft=pendingDraft, session=state.session;
  pendingDraft=undefined;
  if(!draft||!session||session.revealed||session.attemptId!==draft.attemptId||session.answer===draft.answer)return;
  const next={...state,session:{...session,answer:draft.answer}};
  writingDraft=(store.saveStudy?.(next,state)??store.save(next,state.revision)).then(saved=>{state=saved;}).catch(error=>toast(error.message));
  try{await writingDraft;}finally{writingDraft=undefined;if(pendingDraft&&!busy)void flushDraft();}
}
function cloneStudyDraft(previous:AppState):AppState {
  const changedCards=new Set([previous.session?.cardId,previous.lastUndo?.session.cardId]);
  return {...previous,session:structuredClone(previous.session),reviews:[...previous.reviews],
    cards:previous.cards.map(card=>changedCards.has(card.id)?{...card}:card)};
}

const mutateStudy=(action:(draft:AppState)=>void)=>mutate(action,true);

async function mutate(action:(draft:AppState)=>void,studyOnly=false):Promise<boolean>{
  if(ui.readOnly){toast('Tab này chỉ xem. Đóng tab đang học rồi tải lại để chỉnh sửa.');return false;}
  if(busy||!store)return false;
  busy=true;
  const input=root.querySelector<HTMLInputElement>('#answer'), attempt=state.session?.attemptId;
  try{
    await writingDraft;
    const draft=studyOnly&&store.saveStudy?cloneStudyDraft(state):structuredClone(state);
    if(!isAndroid||pendingDraft?.attemptId===attempt)pendingDraft=undefined;
    if(input&&draft.session?.attemptId===attempt&&draft.session&&!draft.session.revealed)draft.session.answer=input.value;
    action(draft);
    const limits={decks:'bộ từ',vocabulary:'mục từ',cards:'thẻ',reviews:'lượt ôn'};
    for(const key of ['decks','vocabulary','cards','reviews'] as const){
      if(draft[key].length>stateLimits[key])throw new Error(`Sổ đã đạt giới hạn ${stateLimits[key].toLocaleString('vi-VN')} ${limits[key]}. Thay đổi chưa được lưu.`);
    }
    state=await (studyOnly&&store.saveStudy?store.saveStudy(draft,state):store.save(draft,state.revision));
    if(attempt!==state.session?.attemptId)stopSpeech();
    trackStudyTime();channel?.postMessage('changed');publishSchedule();render();return true;
  }
  catch(e){toast((e as Error).message);return false;}
  finally{busy=false;if(pendingDraft)void flushDraft();}
}
function openModal(title:string,body:string,subtitle=''){
  modalEdited=false;
  modal.innerHTML=`<div class="modal-header"><div><h2>${esc(title)}</h2>${subtitle?`<p>${esc(subtitle)}</p>`:''}</div><button class="icon-button" data-action="close-modal" aria-label="Đóng hộp thoại">${icon('close')}</button></div><div class="modal-body">${body}</div>`;
  if(!modal.open)modal.showModal();
}
function closeModal(){modal.close();modal.innerHTML='';}
function dismissModal(){
  if(isAndroid&&modalEdited&&!window.confirm('Bỏ thay đổi chưa lưu?'))return;
  closeModal();
}
function confirmModal(title:string,text:string,label:string,callback:()=>Promise<void>,danger=false,extra=''){
  openModal(title,`<p class="muted">${esc(text)}</p>${extra}<div class="modal-actions"><button class="button secondary" data-action="close-modal">Hủy</button><button class="button ${danger?'danger':'primary'}" id="confirm-action">${esc(label)}</button></div>`);
  modal.querySelector('#confirm-action')!.addEventListener('click',async()=>{const b=modal.querySelector<HTMLButtonElement>('#confirm-action')!;b.disabled=true;try{await callback();}catch(e){toast((e as Error).message);b.disabled=false;}});
}
async function download(filename:string,text:string,mime='application/json'){
  try{if(await saveDocument(filename,text,mime)&&isAndroid)toast('Đã lưu file.');}catch(e){toast((e as Error).message);}
}
function backup(){download(`nho-tu-${new Date().toISOString().slice(0,10)}.json`,backupText(state));}
async function filePicker(kind:'csv'|'json',handler:(text:string)=>void){
  try{const text=await pickDocument(kind);if(text!==null)handler(text);}catch(e){toast((e as Error).message);}
}
function requireWritable(){if(ui.readOnly){toast('Tab này chỉ xem. Hãy mở lại sau khi đóng tab đang học.');return false;}return true;}
async function readVoices(){
  if(isAndroid){ui.voices=(await android.listVoices()).voices;return;}
  ui.voices=typeof speechSynthesis==='undefined'?[]:speechSynthesis.getVoices().filter(v=>v.lang.toLowerCase().startsWith('en'));
}
function speak(text:string){
  if(isAndroid){void android.speak({text,voice:state.settings.voice}).catch(e=>toast(e.message));return;}
  if(typeof speechSynthesis==='undefined'||!ui.voices.length){toast('Chưa có giọng tiếng Anh trên thiết bị. Bạn vẫn có thể học bằng chữ.');return;}
  speechSynthesis.cancel();const utterance=new SpeechSynthesisUtterance(text);utterance.lang='en-US';utterance.rate=.88;
  const voices=speechSynthesis.getVoices().filter(v=>v.lang.toLowerCase().startsWith('en'));
  utterance.voice=voices.find(v=>v.voiceURI===state.settings.voice)??voices.find(v=>v.localService)??voices[0]??null;
  utterance.onerror=()=>toast('Giọng đọc chưa khả dụng. Thử giọng khác trong Cài đặt.');speechSynthesis.speak(utterance);
}
function begin(mode:'scheduled'|'practice'='scheduled'){
  const minutes=Number(root.querySelector<HTMLSelectElement>('#session-minutes')?.value??state.settings.minutes);
  if(mode==='scheduled'&&state.session&&state.session.goal===ui.goal&&state.session.mode===mode){navigate('study');return;}
  const run=async()=>{if(await mutateStudy(d=>startSession(d,ui.goal,minutes,mode))){closeModal();navigate('study');}};
  if(state.session?.cardId)confirmModal('Bắt đầu buổi mới?','Buổi hiện tại sẽ kết thúc. Những lượt đã lưu vẫn được giữ.','Bắt đầu buổi mới',run);else void run();
}
function showStarter(id:string){
  const set=starterDecks.find(s=>s.deck.id===id)!;
  openModal(`${set.deck.goal} · ${set.deck.name}`,`<p class="starter-description">10 mục từ/cụm từ với ví dụ tự soạn. Đây là bộ khởi đầu, không phải danh sách từ chính thức hoặc bộ đề thi.</p><div>${starterVocabulary(id).map(v=>`<div class="starter-word"><strong lang="en">${esc(v.term)}</strong><p>${esc(v.meaning)}</p><em lang="en">${esc(v.example)}</em></div>`).join('')}</div><div class="modal-actions"><button class="button secondary" data-action="close-modal">Để sau</button><button class="button primary" data-action="add-starter" data-id="${id}">${icon('plus')} Thêm bộ vào sổ</button></div>`);
}
function wordForm(id?:string){
  if(!requireWritable())return;
  if(!state.decks.length){deckForm(undefined,()=>wordForm());return;}
  const existing=state.vocabulary.find(v=>v.id===id),v:Vocabulary=existing?structuredClone(existing):{id:uid(),deckId:state.decks.find(d=>ui.goal==='all'||d.goal===ui.goal)?.id??state.decks[0].id,term:'',meaning:'',pos:'',ipa:'',englishDefinition:'',collocation:'',example:'',clozeStart:-1,clozeEnd:-1,alternatives:[],tags:[],notes:'',source:'',difficult:false,suspended:false,revision:1,createdAt:new Date().toISOString()};
  const cards=state.cards.filter(c=>c.vocabularyId===v.id),primary=cards.find(c=>c.kind!=='recognition');
  openModal(existing?'Chỉnh sửa từ':'Thêm một từ đáng nhớ',`<form id="word-form"><div class="form-grid"><label>Từ / cụm từ *<input name="term" required maxlength="200" value="${esc(v.term)}" lang="en" placeholder="Ví dụ: renewable energy"/></label><label>Nghĩa cụ thể *<input name="meaning" required maxlength="500" value="${esc(v.meaning)}" placeholder="năng lượng tái tạo"/></label><label>Bộ từ *<select name="deckId">${state.decks.map(d=>`<option value="${esc(d.id)}" ${v.deckId===d.id?'selected':''}>${esc(d.goal)} · ${esc(d.name)}</option>`).join('')}</select></label><label>Kiểu hỏi chính<select name="kind"><option value="typing" ${primary?.kind!=='flip'?'selected':''}>Gõ từ tiếng Anh</option><option value="flip" ${primary?.kind==='flip'?'selected':''}>Thẻ lật · tự đánh giá</option></select></label><label>Loại từ<input name="pos" maxlength="100" value="${esc(v.pos)}" placeholder="noun, verb, phrase…"/></label><label>Phiên âm IPA (nếu có)<input name="ipa" maxlength="200" value="${esc(v.ipa)}" lang="en" placeholder="/əˈtʃiːv/"/></label><label class="full">Định nghĩa tiếng Anh<textarea name="englishDefinition" maxlength="2000" lang="en" placeholder="Ví dụ: to succeed in doing something">${esc(v.englishDefinition)}</textarea></label><label class="full">Collocation (cụm từ kết hợp)<textarea name="collocation" maxlength="2000" lang="en" placeholder="Mỗi dòng một cụm, ví dụ: achieve a goal">${esc(v.collocation)}</textarea></label><label class="full">Câu ví dụ<textarea name="example" id="word-example" maxlength="2000" lang="en" placeholder="Viết một câu ngắn với từ này…">${esc(v.example)}</textarea></label><div class="full cloze-tools"><button class="text-button" type="button" id="select-cloze">${icon('edit')} Ẩn đoạn đang chọn</button><button class="text-button" type="button" id="clear-cloze">Bỏ điền khuyết</button><span class="form-help">Bôi chọn chính xác từ/cụm từ trong câu rồi bấm Ẩn.</span></div><div id="cloze-preview" class="inline-preview full"></div><label class="full">Đáp án thay thế (mỗi dòng một đáp án)<textarea name="alternatives" maxlength="3000">${esc(v.alternatives.join('\n'))}</textarea></label><label class="full">Nhãn (ngăn cách bằng dấu phẩy)<input name="tags" maxlength="1000" value="${esc(v.tags.join(', '))}" placeholder="collocation, môi trường…"/></label><label class="full">Word family / ghi chú cách dùng<textarea name="notes" maxlength="5000">${esc(v.notes)}</textarea></label><label class="full">Nguồn<input name="source" maxlength="2000" value="${esc(v.source)}" placeholder="Tên sách, bài đọc hoặc URL…"/></label><label class="full checkbox-label"><input type="checkbox" name="recognition" ${cards.some(c=>c.kind==='recognition')?'checked':''}/>Thêm thẻ nhận diện Anh → Việt (có lịch riêng)</label><label class="checkbox-label"><input type="checkbox" name="difficult" ${v.difficult?'checked':''}/>Đánh dấu từ khó</label><label class="checkbox-label"><input type="checkbox" name="suspended" ${v.suspended?'checked':''}/>Tạm ngưng ôn</label><label class="full checkbox-label"><input type="checkbox" name="keepDuplicate"/>Giữ mục trùng nếu đã có cùng từ, nghĩa và loại từ</label>${existing?'<label class="full">Khi thay đổi nội dung / kiểu hỏi<select name="reset"><option value="keep">Giữ lịch hiện tại</option><option value="reset">Đặt lại lịch và xóa lịch sử của mục này</option></select></label>':''}</div><p class="form-error" role="alert" id="word-error"></p><div class="modal-actions">${existing?`<button type="button" class="button danger" data-action="delete-word" data-id="${v.id}">Xóa từ</button>`:''}<button class="button secondary" type="button" data-action="close-modal">Hủy</button><button class="button primary" type="submit">Lưu từ ${icon('check')}</button></div></form>`, 'Mỗi mục tập trung vào một nghĩa và một cách dùng.');
  let start=v.clozeStart,end=v.clozeEnd;
  const example=modal.querySelector<HTMLTextAreaElement>('#word-example')!;
  const updatePreview=()=>{const tmp={...v,example:example.value,meaning:(modal.querySelector('[name=meaning]') as HTMLInputElement).value,clozeStart:start,clozeEnd:end};modal.querySelector('#cloze-preview')!.innerHTML=`<strong>MẶT HỎI DỰ KIẾN</strong>${esc(prompt(tmp,'typing')||'Nhập nghĩa hoặc một câu ví dụ để xem trước.')}`;};
  example.oninput=()=>{start=-1;end=-1;updatePreview();};
  modal.querySelector('[name=meaning]')!.addEventListener('input',updatePreview);
  modal.querySelector('#select-cloze')!.addEventListener('click',()=>{if(example.selectionEnd>example.selectionStart){start=example.selectionStart;end=example.selectionEnd;modalEdited=true;updatePreview();}else toast('Bôi chọn đoạn cần ẩn trong câu ví dụ trước.');});
  modal.querySelector('#clear-cloze')!.addEventListener('click',()=>{if(start!==-1)modalEdited=true;start=-1;end=-1;updatePreview();});updatePreview();
  modal.querySelector('#word-form')!.addEventListener('submit',async e=>{
    e.preventDefault();const f=new FormData(e.target as HTMLFormElement),get=(key:string)=>String(f.get(key)??'').trim();
    const edited:Vocabulary={...v,term:get('term'),meaning:get('meaning'),deckId:get('deckId'),pos:get('pos'),ipa:get('ipa'),englishDefinition:get('englishDefinition'),collocation:get('collocation'),example:String(f.get('example')??''),clozeStart:start,clozeEnd:end,alternatives:get('alternatives').split('\n').map(x=>x.trim()).filter(Boolean),tags:get('tags').split(',').map(x=>x.trim()).filter(Boolean),notes:get('notes'),source:get('source'),difficult:f.has('difficult'),suspended:f.has('suspended')};
    const draft=structuredClone(state);
    try{upsertVocabulary(draft,edited,get('kind') as 'typing'|'flip',f.has('recognition'),get('reset')==='reset',f.has('keepDuplicate'));}
    catch(error){modal.querySelector('#word-error')!.textContent=(error as Error).message;return;}
    if(await mutate(d=>Object.assign(d,draft))){closeModal();toast('Đã lưu từ vào sổ.');}
  });
}
function deckForm(id?:string,after?:()=>void){
  if(!requireWritable())return;
  const existing=state.decks.find(d=>d.id===id);
  openModal(existing?'Sửa bộ từ':'Tạo một bộ từ',`<form id="deck-form" class="stack-form"><label>Tên bộ *<input name="name" required maxlength="150" value="${esc(existing?.name??'')}" placeholder="Ví dụ: IELTS — Công nghệ"/></label><label>Mục tiêu<select name="goal"><option ${existing?.goal==='IELTS'||ui.goal!=='TOEIC'?'selected':''}>IELTS</option><option ${existing?.goal==='TOEIC'||!existing&&ui.goal==='TOEIC'?'selected':''}>TOEIC</option></select></label><label>Mô tả<input name="description" maxlength="2000" value="${esc(existing?.description??'')}"/></label><div class="modal-actions"><button type="button" class="button secondary" data-action="close-modal">Hủy</button><button type="submit" class="button primary">Lưu bộ từ</button></div></form>`);
  modal.querySelector('#deck-form')!.addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(e.target as HTMLFormElement),deck:Deck={id:id??uid(),name:String(f.get('name')).trim(),goal:f.get('goal') as Deck['goal'],description:String(f.get('description')).trim()};if(!deck.name)return;if(await mutate(d=>{const old=d.decks.find(x=>x.id===deck.id);if(old)Object.assign(old,deck);else d.decks.push(deck);})){closeModal();if(after)after();else deckManager();}});
}
function deckManager(){
  openModal('Bộ từ của bạn',`<div>${state.decks.length?state.decks.map(d=>`<div class="deck-manager-row"><div><strong>${esc(d.name)}</strong><small>${d.goal} · ${state.vocabulary.filter(v=>v.deckId===d.id).length} mục từ</small></div><button class="icon-button" data-action="edit-deck" data-id="${esc(d.id)}" aria-label="Sửa bộ ${esc(d.name)}">${icon('edit')}</button><button class="text-button" data-action="delete-deck" data-id="${esc(d.id)}">Xóa</button></div>`).join(''):'<p class="muted">Chưa có bộ từ. Tạo một bộ theo chủ đề bạn muốn học.</p>'}</div><div class="modal-actions"><button class="button primary" data-action="add-deck">${icon('plus')} Tạo bộ từ</button></div>`);
}
function csvImport(){
  if(!requireWritable())return;
  if(!state.decks.length){deckForm(undefined,csvImport);return;}
  openModal('Nhập từ CSV / TSV',`<p class="muted">File UTF-8 có dòng tiêu đề. Cần ít nhất hai cột từ và nghĩa. Bạn sẽ chọn cột và xem trước trước khi nhập.</p><p class="fine-print">Cột gợi ý: term, meaning, example, pos, tags, collocation, english_definition, pronunciation (IPA). Nhãn ngăn bằng dấu chấm phẩy. Lần nhập này tạo thẻ mới, không nhập lịch sử.</p><div class="button-row"><button class="button secondary" data-action="csv-template">Tải CSV mẫu</button><button class="button primary" id="choose-csv">Chọn file</button></div>`);
  modal.querySelector('#choose-csv')!.addEventListener('click',()=>filePicker('csv',text=>{
    const rows=parseDelimited(text);showCSVPreview(rows,guessMapping(rows[0]));
  }));
}
function showCSVPreview(rows:string[][],mapping:Mapping){
  const labels:Record<keyof Mapping,string>={term:'Từ *',meaning:'Nghĩa *',englishDefinition:'Định nghĩa tiếng Anh',collocation:'Collocation',ipa:'Phiên âm IPA',example:'Ví dụ',pos:'Loại từ',tags:'Nhãn'};
  openModal('Xem trước & chọn cột',`<form id="mapping-form"><div class="form-grid"><label class="full">Nhập vào bộ<select name="deckId">${state.decks.map(d=>`<option value="${esc(d.id)}">${esc(d.goal)} · ${esc(d.name)}</option>`).join('')}</select></label>${(Object.keys(mapping) as (keyof Mapping)[]).map(key=>`<label>${labels[key]}<select name="${key}" aria-label="${esc(labels[key])}"><option value="-1">Bỏ qua</option>${rows[0].map((h,i)=>`<option value="${i}" ${mapping[key]===i?'selected':''}>${esc(h)} (cột ${i+1})</option>`).join('')}</select></label>`).join('')}<label class="full checkbox-label"><input type="checkbox" name="keepDuplicates"/>Giữ dòng trùng (mặc định bỏ qua)</label></div><div class="import-preview"><table><thead><tr>${rows[0].map(h=>`<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.slice(1,6).map(row=>`<tr>${row.map(c=>`<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div><div id="import-summary"></div><div class="modal-actions"><button class="button secondary" type="button" data-action="close-modal">Hủy</button><button class="button primary" type="submit" id="commit-import">Nhập các dòng hợp lệ</button></div></form>`,'Hiển thị tối đa 5 dòng mẫu. Dòng lỗi sẽ được bỏ qua và báo rõ.');
  const form=modal.querySelector<HTMLFormElement>('#mapping-form')!;
  function prepare(){const f=new FormData(form),m={...mapping};for(const key of Object.keys(m) as (keyof Mapping)[])m[key]=Number(f.get(key));return prepareImport(rows,m,state,String(f.get('deckId')),f.has('keepDuplicates'));}
  function summary(){const summary=modal.querySelector('#import-summary')!;try{const result=prepare();summary.innerHTML=`<p class="notice">${result.items.length} dòng sẽ nhập · ${result.duplicates} dòng trùng · ${result.errors.length} dòng lỗi.</p>${result.errors.length>20?'<p class="fine-print">Hiển thị 20 lỗi đầu tiên. <button type="button" class="text-button" id="download-import-errors">Tải toàn bộ danh sách lỗi</button></p>':''}${result.errors.slice(0,20).map(e=>`<p class="fine-print">Dòng ${e.line}: ${esc(e.message)}</p>`).join('')}`;summary.querySelector('#download-import-errors')?.addEventListener('click',()=>download('nho-tu-import-errors.txt',result.errors.map(e=>`Dòng ${e.line}: ${e.message}`).join('\r\n'),'text/plain;charset=utf-8'));(modal.querySelector('#commit-import') as HTMLButtonElement).disabled=!result.items.length;}catch(e){summary.innerHTML=`<p class="form-error">${esc((e as Error).message)}</p>`;(modal.querySelector('#commit-import') as HTMLButtonElement).disabled=true;}}
  form.addEventListener('change',summary);summary();
  form.addEventListener('submit',async e=>{e.preventDefault();try{const result=prepare();if(!result.items.length)return;if(await mutate(d=>commitImport(d,result.items))){closeModal();navigate('library');toast(`Đã nhập ${result.items.length} mục từ. Bỏ qua ${result.errors.length} dòng lỗi.`);}}catch(error){toast((error as Error).message);}});
}
function restore(){
  if(!requireWritable())return;
  void filePicker('json',text=>{
    let restored:AppState;
    try{restored=validateBackup(JSON.parse(text.replace(/^\uFEFF/,'')),false,true);}catch(e){if(e instanceof SyntaxError)throw new Error('File JSON không hợp lệ hoặc chưa tải xong.');throw e;}
    confirmModal('Thay sổ bằng bản sao lưu?',`${restored.vocabulary.length} mục từ, ${restored.cards.length} thẻ và ${restored.reviews.length} lượt ôn sẽ thay thế toàn bộ sổ hiện tại. Hãy tải bản sao lưu hiện tại trước nếu cần giữ.`, 'Khôi phục & thay thế',async()=>{restored.revision=state.revision;if(await mutate(d=>Object.assign(d,restored))){closeModal();navigate('home');toast('Đã khôi phục sổ và lịch ôn.');}},true,'<button class="button secondary" data-action="backup">Tải backup sổ hiện tại</button>');
  });
}

document.addEventListener('click',async e=>{
  const target=(e.target as Element).closest<HTMLElement>('[data-action],[data-view],[data-goal]');if(!target||target.hasAttribute('disabled'))return;
  if(target.dataset.view){navigate(target.dataset.view as View);return;}
  if(target.dataset.goal){ui.goal=target.dataset.goal as FilterGoal;ui.deck='';render();return;}
  const action=target.dataset.action,id=target.dataset.id??'';
  switch(action){
    case'pause-reminders':await updateDesktopSettings({pausedUntil:new Date(Date.now()+60*60*1000).toISOString()});break;
    case'pause-reminders-tomorrow':await updateDesktopSettings({pauseUntilTomorrow:true});break;
    case'remove-study-time':await updateDesktopSettings({studyTimes:ui.desktop?.studyTimes.filter(time=>time!==target.dataset.time)??[]});break;
    case'resume-reminders':await updateDesktopSettings({pausedUntil:null,remindersEnabled:true});break;
    case'close-modal':dismissModal();break;
    case'browse-starters':document.querySelector('#starter-section')?.scrollIntoView({behavior:'smooth',block:'start'});break;
    case'start':begin();break;
    case'practice':begin('practice');break;
    case'starter':showStarter(id);break;
    case'add-starter':{let count=0;if(await mutate(d=>{count=addStarter(d,id);})){closeModal();toast(count?`Đã thêm ${count} từ. Sẵn sàng bắt đầu học!`:'Các từ trong bộ này đã có trong sổ.');}break;}
    case'add-word':wordForm();break;
    case'edit-word':wordForm(id);break;
    case'preview-word':{const v=state.vocabulary.find(v=>v.id===id)!;openModal('Xem mục từ',`${answerBlock(v)}<p class="fine-print">Xem tại thư viện không thay đổi lịch ôn.</p><div class="modal-actions"><button class="button secondary" data-action="edit-word" data-id="${id}">Chỉnh sửa</button></div>`);break;}
    case'delete-word':{const v=state.vocabulary.find(v=>v.id===id)!;confirmModal('Xóa mục từ?',`“${v.term}” cùng thẻ và lịch sử liên quan sẽ được xóa khỏi sổ.`, 'Xóa mục từ',async()=>{if(await mutate(d=>removeVocabulary(d,id))){closeModal();toast('Đã xóa mục từ.');}},true);break;}
    case'toggle-difficult':if(await mutate(d=>{const v=d.vocabulary.find(v=>v.id===id);if(v)v.difficult=!v.difficult;}))toast(state.vocabulary.find(v=>v.id===id)?.difficult?'Đã đánh dấu từ khó.':'Đã bỏ đánh dấu từ khó.');break;
    case'learn-preview':await mutateStudy(d=>{if(d.session){d.session.learningPreview=false;d.session.shownAt=new Date().toISOString();}});setTimeout(()=>root.querySelector<HTMLInputElement>('#answer')?.focus(),0);break;
    case'reveal':await mutateStudy(d=>revealAnswer(d,''));break;
    case'give-up':await mutateStudy(d=>revealAnswer(d,'',true));break;
    case'hint':await mutateStudy(d=>{if(d.session){d.session.hinted=true;d.session.answer=root.querySelector<HTMLInputElement>('#answer')?.value??'';}});break;
    case'rate':if(await rate(Number(target.dataset.rating) as Rating)){root.querySelector<HTMLInputElement>('#answer')?.focus();}break;
    case'undo':if(await mutateStudy(undoReview)){ui.view='study';render();toast('Đã hoàn tác lượt gần nhất.');}break;
    case'end-session':if(await mutateStudy(d=>{d.session=null;d.lastUndo=null;}))navigate('home');break;
    case'speak':speak(target.dataset.text??'');break;
    case'speech-settings':void android.openSpeechSettings().catch(e=>toast(e.message));break;
    case'days':ui.days=Number(target.dataset.days);render();break;
    case'deck-manager':deckManager();break;
    case'add-deck':deckForm();break;
    case'edit-deck':deckForm(id);break;
    case'delete-deck':{const d=state.decks.find(d=>d.id===id)!;confirmModal('Xóa bộ từ?',`Xóa bộ “${d.name}” và tất cả từ, thẻ, lịch sử bên trong.`, 'Xóa bộ từ',async()=>{if(await mutate(s=>{for(const v of [...s.vocabulary].filter(v=>v.deckId===id))removeVocabulary(s,v.id);s.decks=s.decks.filter(d=>d.id!==id);})){ui.deck='';closeModal();render();deckManager();}},true);break;}
    case'backup':backup();break;
    case'restore':restore();break;
    case'export-csv':download('nho-tu-vocabulary.csv',vocabularyCSV(state),'text/csv;charset=utf-8');break;
    case'csv-import':csvImport();break;
    case'csv-template':download('nho-tu-template.csv','\uFEFFterm,meaning,example,pos,tags,collocation,english_definition,pronunciation\r\nachieve,đạt được,She worked hard to achieve her goal.,verb,IELTS;goals,achieve a goal,to succeed in doing something,/əˈtʃiːv/','text/csv;charset=utf-8');break;
  }
});
document.addEventListener('submit',async e=>{
  const form=e.target as HTMLFormElement;
  if(form.id==='study-time-form'){e.preventDefault();await addStudyTime(String(new FormData(form).get('studyTime')??''));}
  if(form.id==='answer-form'){e.preventDefault();const value=new FormData(form).get('answer') as string;if(!value.trim()){toast('Gõ đáp án, hoặc chọn “Chưa nhớ”.');return;}await mutateStudy(d=>revealAnswer(d,value));}
  if(form.id==='settings-form'){
    e.preventDefault();const f=new FormData(form),timezone=String(f.get('timezone')).trim();
    try{new Intl.DateTimeFormat('en',{timeZone:timezone});}catch{toast('Múi giờ không hợp lệ. Ví dụ: Asia/Bangkok.');return;}
    const items=Number(f.get('newItemsPerDay')),cards=Number(f.get('newCardsPerDay')),minutes=Number(f.get('minutes'));
    if(!Number.isInteger(items)||items<0||items>100||!Number.isInteger(cards)||cards<0||cards>200||![5,10,15].includes(minutes)){toast('Giới hạn học chưa hợp lệ.');return;}
    if(await mutate(d=>{d.settings={timezone,newItemsPerDay:items,newCardsPerDay:cards,minutes,voice:String(f.get('voice'))};}))toast('Đã lưu nhịp học của bạn.');
  }
});
function rate(rating:Rating){
  trackStudyTime();
  return mutateStudy(d=>rateCard(d,rating,new Date(),isAndroid?studiedMs:undefined));
}

document.addEventListener('input',e=>{
  const input=e.target as HTMLInputElement;
  if(input.id==='search'){ui.search=input.value;render();}
  if(!isAndroid)return;
  if(input.closest('#word-form,#deck-form'))modalEdited=true;
  if(input.id==='answer'&&state.session&&!state.session.revealed){
    pendingDraft={attemptId:state.session.attemptId,answer:input.value};
    clearTimeout(draftTimer);
    draftTimer=setTimeout(()=>void flushDraft(),550);
  }
});
document.addEventListener('change',e=>{const input=e.target as HTMLSelectElement;const key=({'deck-filter':'deck','tag-filter':'tag','status-filter':'status'} as const)[input.id as 'deck-filter'];if(key){ui[key]=input.value;render();}});
document.addEventListener('change',e=>{
  const input=e.target as HTMLInputElement;
  if(input.name==='openAtLogin')void updateDesktopSettings({openAtLogin:input.checked});
  if(input.name==='runInBackground')void updateDesktopSettings({runInBackground:input.checked});
  if(input.name==='remindersEnabled')void updateDesktopSettings({remindersEnabled:input.checked});
});
document.addEventListener('keydown',e=>{
  if(modal.open||ui.view!=='study'||!state.session||state.session.learningPreview||['INPUT','TEXTAREA','SELECT'].includes((e.target as Element).tagName)||e.ctrlKey||e.metaKey||e.altKey||e.repeat)return;
  if(e.code==='Space'&&!state.session.revealed&&(e.target as Element).tagName!=='BUTTON'){e.preventDefault();const card=state.cards.find(c=>c.id===state.session?.cardId);if(card?.kind!=='typing')void mutateStudy(d=>revealAnswer(d,''));}
  if(state.session.revealed&&['1','2','3','4'].includes(e.key)){e.preventDefault();void rate(Number(e.key) as Rating);}
});
modal.addEventListener('click',e=>{if(e.target===modal){const rect=modal.getBoundingClientRect();if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)dismissModal();}});
modal.addEventListener('cancel',e=>{e.preventDefault();dismissModal();});
window.addEventListener('hashchange',()=>{const view=location.hash.slice(1);if(viewNames.includes(view)){ui.view=view as View;render();}});
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
async function refresh(){if(busy||!store)return;try{const latest=await store.load();if(latest.revision!==state.revision){state=validateBackup(latest,true);render();}publishSchedule();}catch(e){toast((e as Error).message);}}
channel?.addEventListener('message',()=>void refresh());
document.addEventListener('visibilitychange',()=>{if(!isAndroid&&document.visibilityState==='visible')void refresh();});
function advanceWaitingCard(){
  if(active&&ui.view==='study'&&state.session&&!state.session.cardId&&!busy&&!modal.open&&!ui.readOnly&&queue(state,new Date(),state.session.goal).cards.length)void mutateStudy(d=>selectNext(d));
}
setInterval(advanceWaitingCard,15000);

async function updateAndroidVoices(){
  await readVoices();
  const select=root.querySelector<HTMLSelectElement>('[name=voice]');
  if(!select)return;
  const voiceNotice=root.querySelector<HTMLElement>('#voice-notice');
  if(voiceNotice)voiceNotice.hidden=ui.voices.length>0;
  const current=select.value;
  const options=ui.voices.map(v=>new Option(`${v.name} (${v.lang})${v.localService?' · cục bộ':''}`,v.voiceURI));
  select.replaceChildren(new Option('Tự chọn · ưu tiên giọng cục bộ',''),...options);
  select.value=options.some(option=>option.value===current)?current:
    options.some(option=>option.value===state.settings.voice)?state.settings.voice:'';
}

function onAndroidActive(next:boolean){
  active=next;trackStudyTime();
  if(!active){stopSpeech();void flushDraft();return;}
  if(ui.view==='home'&&!modal.open)render();
  advanceWaitingCard();
  void updateAndroidVoices().catch(()=>{});
}

function onAndroidBack(){
  if(busy)return;
  if(modal.open){dismissModal();return;}
  const previous=viewHistory.pop();
  if(previous||ui.view!=='home'){navigate(previous??'home',false);return;}
  void flushDraft();
  void minimizeAndroid().catch(e=>toast(e.message));
}

async function initialize(){
  try{
    store=isAndroid?androidStore(android):await indexedDBStore();state=validateBackup(await store.load(),true,true);
    if(!isAndroid&&navigator.locks){
      let ready!:()=>void;const acquired=new Promise<void>(resolve=>ready=resolve);
      void navigator.locks.request('nho-tu-writer',{ifAvailable:true},async lock=>{ui.readOnly=!lock;ready();if(lock)await new Promise<void>(resolve=>window.addEventListener('pagehide',()=>resolve(),{once:true}));});
      await acquired;
    }
    if(!isAndroid){await readVoices();if(typeof speechSynthesis!=='undefined')speechSynthesis.addEventListener('voiceschanged',()=>{void readVoices();if(ui.view==='settings')render();});}
    if(desktopBridge){
      ui.desktop=await desktopBridge.getSettings();
      desktopBridge.onRefreshSchedule(publishSchedule);
      desktopBridge.onOpenStudy(()=>navigate('study'));
      desktopBridge.onSettingsChanged(settings=>{if(JSON.stringify(settings)===JSON.stringify(ui.desktop))return;ui.desktop=settings;renderDesktopPanel();});
    }
    const view=location.hash.slice(1);if(viewNames.includes(view))ui.view=view as View;
    render();publishSchedule();
    if(isAndroid)void watchAndroid(onAndroidActive,onAndroidBack).catch(e=>toast(e.message));
  }catch(e){root.innerHTML=`<div class="error-screen"><h1>Chưa mở được sổ từ.</h1><p>${esc((e as Error).message)}</p><p>Thử mở lại Nhớ Từ hoặc lưu bản dữ liệu thô để phục hồi.</p><button class="button secondary" id="reload">Tải lại</button><button class="button secondary" id="recover">Lưu bản dữ liệu thô để phục hồi</button><p id="recovery-status" role="status"></p></div>`;document.querySelector('#reload')?.addEventListener('click',()=>location.reload());document.querySelector('#recover')?.addEventListener('click',async()=>{const status=document.querySelector('#recovery-status')!;try{if(!store)throw new Error('Chưa truy cập được kho dữ liệu.');if(await saveDocument('nho-tu-recovery.json',await store.recoveryText(),'application/json'))status.textContent='Đã lưu dữ liệu thô.';}catch(e){status.textContent=(e as Error).message;}});}
}
if(isAndroid)document.documentElement.classList.add('android');
void initialize();
