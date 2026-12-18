import { dayKey, matchesGoal } from './model.ts';
import type { AppState, FilterGoal } from './model.ts';
export function progress(state: AppState, days = 7, goal: FilterGoal = 'all', now = new Date()) {
  const today = dayKey(now,state.settings.timezone);
  const keys = Array.from({length:days}, (_,i) => {
    const d = new Date(`${today}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - days + 1 + i); return d.toISOString().slice(0,10);
  });
  const allowed = new Set(state.vocabulary.filter(v => matchesGoal(state,v,goal)).map(v => v.id));
  const events = state.reviews.filter(r => r.mode === 'scheduled' && allowed.has(r.vocabularyId) && keys.includes(dayKey(r.at,state.settings.timezone)));
  const first = new Map<string, typeof events[number]>();
  for (const r of [...events].sort((a,b) => a.at.localeCompare(b.at))) {
    if (r.before.state !== 2) continue;
    const key = r.cardId + dayKey(r.at,state.settings.timezone);
    if (!first.has(key)) first.set(key,r);
  }
  const tested = [...first.values()], remembered = tested.filter(r => r.rating > 1).length;
  const activeDays = new Set(state.reviews.filter(r => r.mode === 'scheduled').map(r => dayKey(r.at,state.settings.timezone)));
  let streak = 0; const cursor = new Date(`${today}T12:00:00Z`);
  if (!activeDays.has(today)) cursor.setUTCDate(cursor.getUTCDate()-1);
  while (activeDays.has(cursor.toISOString().slice(0,10))) { streak++; cursor.setUTCDate(cursor.getUTCDate()-1); }
  const started = new Set(state.reviews.filter(r => r.mode === 'scheduled' && allowed.has(r.vocabularyId)).map(r => r.vocabularyId));
  const difficult = state.vocabulary.filter(v => allowed.has(v.id) && (v.difficult || new Set(events.filter(r => r.vocabularyId===v.id && r.rating===1 && keys.slice(-7).includes(dayKey(r.at,state.settings.timezone))).map(r => dayKey(r.at,state.settings.timezone))).size>=3));
  return { keys, activity: keys.map(key => ({key, count: events.filter(r => dayKey(r.at,state.settings.timezone)===key).length})),
    total:events.length, tested:tested.length, remembered, retention:tested.length ? Math.round(100*remembered/tested.length) : null,
    typed:tested.filter(r => r.kind==='typing').length, self:tested.filter(r => r.kind!=='typing').length,
    started:started.size, streak, difficult };
}
