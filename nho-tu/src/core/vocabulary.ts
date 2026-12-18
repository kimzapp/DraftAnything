import { duplicateKey, uid, normalize } from './model.ts';
import type { AppState, CardKind, Vocabulary } from './model.ts';
import { newSchedule } from './scheduler.ts';

export function validateVocabulary(v: Vocabulary, state: AppState): void {
  if (!v.term.trim() || !v.meaning.trim() || !state.decks.some(d => d.id===v.deckId)) throw new Error('Nhập từ, nghĩa và chọn một bộ từ.');
  if (typeof v.englishDefinition!=='string' || typeof v.collocation!=='string') throw new Error('Định nghĩa tiếng Anh và collocation phải là văn bản.');
  if (v.englishDefinition.length>2000 || v.collocation.length>2000) throw new Error('Định nghĩa tiếng Anh và collocation mỗi trường tối đa 2.000 ký tự.');
  if (v.term.length>200 || v.meaning.length>500 || v.example.length>2000 || v.notes.length>5000 || v.tags.length>30) throw new Error('Nội dung quá dài. Từ tối đa 200, nghĩa 500, ví dụ 2.000 và ghi chú 5.000 ký tự.');
  if(v.pos.length>100||v.ipa.length>200||v.source.length>2000||v.tags.some(t=>t.length>100)||v.alternatives.length>30||v.alternatives.some(a=>a.length>200))throw new Error('Loại từ tối đa 100, IPA 200, nguồn 2.000 ký tự; mỗi nhãn tối đa 100 ký tự và mỗi đáp án thay thế tối đa 200 ký tự (tối đa 30 đáp án).');
  if (v.clozeStart!==-1 || v.clozeEnd!==-1) {
    if (!Number.isInteger(v.clozeStart) || !Number.isInteger(v.clozeEnd) || v.clozeStart<0 || v.clozeEnd<=v.clozeStart || v.clozeEnd>v.example.length) throw new Error('Vùng điền khuyết không hợp lệ. Hãy chọn lại đoạn trong câu ví dụ.');
    const selected = normalize(v.example.slice(v.clozeStart,v.clozeEnd));
    if (![v.term,...v.alternatives].some(a => normalize(a)===selected)) throw new Error('Đoạn ẩn cần trùng với từ hoặc một đáp án thay thế.');
  }
}
export function upsertVocabulary(state: AppState, v: Vocabulary, kind: 'typing' | 'flip', recognition: boolean, reset = false, keepDuplicate = false, now = new Date()): void {
  validateVocabulary(v,state);
  if (!keepDuplicate && state.vocabulary.some(x => x.id!==v.id && duplicateKey(x)===duplicateKey(v))) throw new Error('Đã có mục từ cùng từ, nghĩa và loại từ. Bật “Giữ mục trùng” nếu vẫn muốn thêm.');
  const old = state.vocabulary.find(x => x.id===v.id);
  if (old) Object.assign(old, v, {revision:old.revision+1}); else state.vocabulary.push(v);
  const kinds: CardKind[] = recognition ? [kind,'recognition'] : [kind];
  const existing = state.cards.filter(c => c.vocabularyId===v.id);
  // Changing a prompt kind keeps the primary card's identity unless reset was requested.
  const primary = existing.find(c => c.kind!=='recognition');
  if (primary) primary.kind=kind;
  const remove = existing.filter(c => !kinds.includes(c.kind)).map(c => c.id);
  state.cards = state.cards.filter(c => !remove.includes(c.id));
  state.reviews = state.reviews.filter(r => !remove.includes(r.cardId));
  if(state.session)state.session.reviewedIds=state.session.reviewedIds.filter(id=>!remove.includes(id));
  for (const k of kinds) {
    const card = state.cards.find(c => c.vocabularyId===v.id && c.kind===k);
    if (card) { if (reset) card.schedule=newSchedule(now); }
    else state.cards.push({id:uid(),vocabularyId:v.id,kind:k,schedule:newSchedule(now)});
  }
  if (reset) state.reviews=state.reviews.filter(r => r.vocabularyId!==v.id);
  state.lastUndo=null;
  if (state.session?.cardId && (remove.includes(state.session.cardId) || existing.some(c=>c.id===state.session!.cardId))) state.session=null;
}
export function removeVocabulary(state: AppState, id: string): void {
  const ids = new Set(state.cards.filter(c => c.vocabularyId===id).map(c=>c.id));
  state.vocabulary=state.vocabulary.filter(v=>v.id!==id);
  state.cards=state.cards.filter(c=>!ids.has(c.id));
  state.reviews=state.reviews.filter(r=>!ids.has(r.cardId));
  state.lastUndo=null;
  if (state.session?.cardId && ids.has(state.session.cardId)) state.session=null;
  else if(state.session)state.session.reviewedIds=state.session.reviewedIds.filter(cardId=>!ids.has(cardId));
}
