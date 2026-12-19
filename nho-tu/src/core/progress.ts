import { dayKey, matchesGoal } from './model.ts';
import type { AppState, FilterGoal } from './model.ts';
export function progress(state: AppState, days = 7, goal: FilterGoal = 'all', now = new Date()) {
  const today = dayKey(now,state.settings.timezone);
  const keys = Array.from({length:days}, (_,i) => {
    const d = new Date(`${today}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - days + 1 + i); return d.toISOString().slice(0,10);
  });
  const allowed = new Set(state.vocabulary.filter(v => matchesGoal(state,v,goal)).map(v => v.id));
  const activity = new Map(keys.map(key => [key, 0]));
  const started = new Set<string>();
  const activeDays = new Set<string>();
  const recentDays = new Set(keys.slice(-7));
  const forgotten = new Map<string, Set<string>>();
  const events: { review: AppState['reviews'][number]; day: string }[] = [];
  for (const review of state.reviews) {
    if (review.mode !== 'scheduled') continue;
    const day = dayKey(review.at, state.settings.timezone);
    activeDays.add(day);
    if (!allowed.has(review.vocabularyId)) continue;
    started.add(review.vocabularyId);
    if (!activity.has(day)) continue;
    activity.set(day, activity.get(day)! + 1);
    events.push({ review, day });
    if (review.rating === 1 && recentDays.has(day)) {
      const daysForWord = forgotten.get(review.vocabularyId) ?? new Set<string>();
      daysForWord.add(day);
      forgotten.set(review.vocabularyId, daysForWord);
    }
  }
  const first = new Map<string, AppState['reviews'][number]>();
  for (const {review:r,day} of events.sort((a,b) => a.review.at.localeCompare(b.review.at))) {
    if (r.before.state !== 2) continue;
    const key = r.cardId + day;
    if (!first.has(key)) first.set(key,r);
  }
  const tested = [...first.values()], remembered = tested.filter(r => r.rating > 1).length;
  let streak = 0; const cursor = new Date(`${today}T12:00:00Z`);
  if (!activeDays.has(today)) cursor.setUTCDate(cursor.getUTCDate()-1);
  while (activeDays.has(cursor.toISOString().slice(0,10))) { streak++; cursor.setUTCDate(cursor.getUTCDate()-1); }
  const difficult = state.vocabulary.filter(v => allowed.has(v.id) && (v.difficult || (forgotten.get(v.id)?.size ?? 0)>=3));
  return { keys, activity: keys.map(key => ({key, count: activity.get(key)!})),
    total:events.length, tested:tested.length, remembered, retention:tested.length ? Math.round(100*remembered/tested.length) : null,
    typed:tested.filter(r => r.kind==='typing').length, self:tested.filter(r => r.kind!=='typing').length,
    started:started.size, streak, difficult };
}
