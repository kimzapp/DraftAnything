import { DefaultScheduler } from 'ts-fsrs';
import type { Rating, Schedule } from './model.ts';

export const engine = await DefaultScheduler({ version: 'FSRS-7', desiredRetention: .9,
  enableShortTerm: true, learningSteps: ['1m', '10m'], relearningSteps: ['10m'], enableFuzz: false });
type EngineCard = ReturnType<typeof engine.newCard>;
export function pack(card: EngineCard): Schedule {
  return { ...JSON.parse(JSON.stringify(card)), due: card.dueAt.toISOString() };
}
export function hydrate(s: Schedule): EngineCard {
  const { due: _due, ...rest } = s;
  return { ...rest, dueAt: new Date(s.due), lastReviewAt: s.lastReviewAt ? new Date(String(s.lastReviewAt)) : null } as EngineCard;
}
export const newSchedule = (now = new Date()) => pack(engine.newCard({ now }));
export const scheduleReview = (s: Schedule, rating: Rating, now = new Date()) => pack(engine.review({ card: hydrate(s), grade: rating, now }).card);
export const previewReview = (s: Schedule, now = new Date()) => [...engine.preview({card: hydrate(s), now})].map(r => ({rating:r.grade as Rating, schedule:pack(r.card)}));
export function relativeDue(due: string, now = new Date()): string {
  const minutes = Math.max(1, Math.ceil((Date.parse(due)-now.getTime())/60000));
  if (minutes < 60) return `${minutes} phút`;
  if (minutes < 1440) return `${Math.round(minutes/60)} giờ`;
  return `${Math.round(minutes/1440)} ngày`;
}
