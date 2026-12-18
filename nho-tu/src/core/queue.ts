import { dayKey, matchesGoal } from './model.ts';
import type { AppState, FilterGoal, StudyCard } from './model.ts';

export function queue(state: AppState, now = new Date(), goal: FilterGoal = 'all') {
  const today = dayKey(now, state.settings.timezone);
  const todayEvents = state.reviews.filter(r => r.mode === 'scheduled' && dayKey(r.at, state.settings.timezone) === today);
  const newItems = new Set(todayEvents.filter(r => r.itemWasNew).map(r => r.vocabularyId));
  const newCards = new Set(todayEvents.filter(r => r.before.state === 0).map(r => r.cardId));
  const seen = new Map<string, Set<string>>();
  for (const r of todayEvents) {
    if (!seen.has(r.vocabularyId)) seen.set(r.vocabularyId, new Set());
    seen.get(r.vocabularyId)!.add(r.cardId);
  }
  const due: StudyCard[] = [], fresh: StudyCard[] = [], buried: StudyCard[] = [], waiting: StudyCard[] = [];
  for (const card of state.cards) {
    const v = state.vocabulary.find(v => v.id === card.vocabularyId);
    if (!v || v.suspended || !matchesGoal(state, v, goal)) continue;
    const sibling = seen.get(v.id);
    if (sibling && !sibling.has(card.id)) { buried.push(card); continue; }
    if (card.schedule.state === 0) fresh.push(card);
    else if (new Date(card.schedule.due).getTime() <= now.getTime()) due.push(card);
    else waiting.push(card);
  }
  const priority = (card: StudyCard) => card.schedule.state === 1 || card.schedule.state === 3 ? 0 : 1;
  due.sort((a,b) => priority(a) - priority(b) || Date.parse(a.schedule.due) - Date.parse(b.schedule.due));
  const availableItems = Math.max(0, state.settings.newItemsPerDay - newItems.size);
  const availableCards = Math.max(0, state.settings.newCardsPerDay - newCards.size);
  const selectedItems = new Set<string>();
  const selectedNewItems = new Set<string>();
  const selected: StudyCard[] = [];
  for (const c of fresh) {
    if (selected.length >= availableCards) break;
    if (selectedItems.has(c.vocabularyId)) continue;
    if (!newItems.has(c.vocabularyId) && selectedNewItems.size >= availableItems) continue;
    if (!newItems.has(c.vocabularyId)) selectedNewItems.add(c.vocabularyId);
    selectedItems.add(c.vocabularyId); selected.push(c);
  }
  waiting.sort((a,b) => Date.parse(a.schedule.due) - Date.parse(b.schedule.due));
  return { due, fresh, available: selected, buried, waiting, cards: [...due, ...selected], newItemsToday: newItems.size, newCardsToday: newCards.size };
}
export function nextCard(state: AppState, now = new Date()): StudyCard | undefined {
  const s = state.session;
  if (!s) return;
  if (s.mode === 'practice') return state.cards.find(c => !s.reviewedIds.includes(c.id) && state.vocabulary.some(v => v.id === c.vocabularyId && !v.suspended && matchesGoal(state,v,s.goal)));
  return queue(state, now, s.goal).cards[0];
}
