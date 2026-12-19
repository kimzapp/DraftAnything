import { answerMatches, uid } from './model.ts';
import type { AppState, FilterGoal, Rating } from './model.ts';
import { nextCard } from './queue.ts';
import { scheduleReview } from './scheduler.ts';

export function selectNext(state: AppState, now=new Date()): void {
  const s=state.session;
  if (!s) return;
  const card=nextCard(state,now);
  Object.assign(s,{attemptId:uid(),cardId:card?.id??null,answer:'',revealed:false,hinted:false,correct:null,
    learningPreview:card?.schedule.state===0 && s.mode==='scheduled',shownAt:now.toISOString()});
}
export function startSession(state: AppState, goal: FilterGoal, minutes: number, mode: 'scheduled'|'practice'='scheduled', now=new Date()): void {
  state.session={id:uid(),attemptId:uid(),goal,minutes,mode,startedAt:now.toISOString(),shownAt:now.toISOString(),cardId:null,reviewedIds:[],revealed:false,answer:'',hinted:false,correct:null,learningPreview:false};
  state.lastUndo=null; selectNext(state,now);
}
export function revealAnswer(state: AppState, answer: string, hinted=false): void {
  const s=state.session, card=state.cards.find(c=>c.id===s?.cardId), v=state.vocabulary.find(v=>v.id===card?.vocabularyId);
  if (!s || !card || !v || s.learningPreview) throw new Error('Hãy xem trước từ mới trước khi trả lời.');
  if (s.revealed) return;
  s.answer=answer; s.hinted=hinted; s.correct=card.kind==='typing' ? answerMatches(v,answer) : null; s.revealed=true;
}
export function rateCard(state: AppState, rating: Rating, now=new Date(), elapsedMs?: number): void {
  const s=state.session, card=state.cards.find(c=>c.id===s?.cardId);
  if (!s || !card || !s.revealed || s.learningPreview) throw new Error('Hãy trả lời và mở đáp án trước.');
  if (![1,2,3,4].includes(rating)) throw new Error('Mức đánh giá không hợp lệ.');
  const id=s.attemptId;
  if (state.reviews.some(r=>r.id===id)) throw new Error('Lượt này đã được lưu.');
  if (s.hinted || s.correct===false) rating=1;
  const before=structuredClone(card.schedule), after=s.mode==='scheduled' ? scheduleReview(before,rating,now) : structuredClone(before);
  const itemWasNew=!state.reviews.some(r=>r.vocabularyId===card.vocabularyId && r.mode==='scheduled');
  state.lastUndo={eventId:id,session:structuredClone(s)};
  state.reviews.push({id,cardId:card.id,vocabularyId:card.vocabularyId,at:now.toISOString(),rating,mode:s.mode,kind:card.kind,hinted:s.hinted,elapsedMs:Math.max(0,Math.round(elapsedMs??(now.getTime()-Date.parse(s.shownAt)))),before,after,itemWasNew});
  card.schedule=after; s.reviewedIds.push(card.id); selectNext(state,now);
}
export function undoReview(state: AppState): void {
  const undo=state.lastUndo;
  if (!undo) throw new Error('Chưa có lượt để hoàn tác.');
  const event=state.reviews.find(r=>r.id===undo.eventId), card=state.cards.find(c=>c.id===event?.cardId);
  if (!event || !card) throw new Error('Không tìm thấy lượt ôn gần nhất.');
  card.schedule=structuredClone(event.before); state.reviews=state.reviews.filter(r=>r.id!==event.id);
  state.session=structuredClone(undo.session); state.lastUndo=null;
}
