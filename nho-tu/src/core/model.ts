export type Goal = 'IELTS' | 'TOEIC';
export type FilterGoal = Goal | 'all';
export type CardKind = 'typing' | 'flip' | 'recognition';
export type Rating = 1 | 2 | 3 | 4;
export interface Deck { id: string; name: string; goal: Goal; description: string }
export interface Vocabulary {
  id: string; deckId: string; term: string; meaning: string; pos: string; ipa: string;
  englishDefinition: string; collocation: string;
  example: string; clozeStart: number; clozeEnd: number; alternatives: string[];
  tags: string[]; notes: string; source: string; difficult: boolean; suspended: boolean;
  revision: number; createdAt: string;
}
export interface Schedule { due: string; state: number; [key: string]: unknown }
export interface StudyCard { id: string; vocabularyId: string; kind: CardKind; schedule: Schedule }
export interface ReviewEvent {
  id: string; cardId: string; vocabularyId: string; at: string; rating: Rating;
  mode: 'scheduled' | 'practice'; kind: CardKind; hinted: boolean; elapsedMs: number;
  before: Schedule; after: Schedule; itemWasNew: boolean;
}
export interface Session {
  id: string; attemptId: string; goal: FilterGoal; mode: 'scheduled' | 'practice'; minutes: number;
  startedAt: string; cardId: string | null; reviewedIds: string[]; revealed: boolean;
  answer: string; hinted: boolean; correct: boolean | null; learningPreview: boolean; shownAt: string;
}
export interface Settings { timezone: string; newItemsPerDay: number; newCardsPerDay: number; minutes: number; voice: string }
export interface AppState {
  schemaVersion: 1; revision: number; scheduler: { library: string; model: string; retention: number };
  decks: Deck[]; vocabulary: Vocabulary[]; cards: StudyCard[]; reviews: ReviewEvent[];
  settings: Settings; session: Session | null; lastUndo: { eventId: string; session: Session } | null;
}
export const stateLimits = { decks: 1000, vocabulary: 10000, cards: 20000, reviews: 100000 } as const;
export const uid = () => crypto.randomUUID();
export const normalize = (value: string) => value.normalize('NFC').trim().toLocaleLowerCase('en').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ');
let dayFormatter: { timezone: string; formatter: Intl.DateTimeFormat } | undefined;
export function dayKey(at: string | Date, timezone = 'Asia/Bangkok'): string {
  if (dayFormatter?.timezone !== timezone) {
    dayFormatter = { timezone, formatter: new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }) };
  }
  const parts = dayFormatter.formatter.formatToParts(at instanceof Date ? at : new Date(at));
  return ['year', 'month', 'day'].map(t => parts.find(p => p.type === t)!.value).join('-');
}
export function belongsToDay(at: string, now: Date, key: string, timezone: string): boolean {
  // Skip distant events before formatting them. Three days also covers time-zone offset changes.
  return Math.abs(Date.parse(at) - now.getTime()) < 3 * 86400000 && dayKey(at, timezone) === key;
}
export function emptyState(): AppState {
  return { schemaVersion: 1, revision: 0, scheduler: { library: 'ts-fsrs@6.0.1', model: 'FSRS-7', retention: .9 },
    decks: [], vocabulary: [], cards: [], reviews: [], session: null, lastUndo: null,
    settings: { timezone: 'Asia/Bangkok', newItemsPerDay: 5, newCardsPerDay: 5, minutes: 10, voice: '' } };
}
export function matchesGoal(state: AppState, v: Vocabulary, goal: FilterGoal): boolean {
  return goal === 'all' || state.decks.find(d => d.id === v.deckId)?.goal === goal;
}
export function answerMatches(v: Vocabulary, value: string): boolean {
  return [v.term, ...v.alternatives].some(x => normalize(x) === normalize(value));
}
export function prompt(v: Vocabulary, kind: CardKind): string {
  if (kind === 'recognition') return v.term;
  if (v.clozeStart >= 0 && v.clozeEnd > v.clozeStart) return v.example.slice(0, v.clozeStart) + '______' + v.example.slice(v.clozeEnd);
  return v.meaning;
}
export function duplicateKey(v: Pick<Vocabulary, 'term' | 'meaning' | 'pos'>): string {
  return [v.term, v.meaning, v.pos].map(normalize).join('\u0000');
}
