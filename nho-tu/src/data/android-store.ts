import { emptyState } from '../core/model.ts';
import type { AppState, ReviewEvent, StudyCard } from '../core/model.ts';
import type { StateStore } from './state-store.ts';
import { decodeBridgeText, encodeBridgeText } from '../platform/bridge-text.ts';

interface StoredState {
  text: string | null;
  revision?: number;
  patches?: string[];
}

interface StudyPatch {
  revision: number;
  session: AppState['session'];
  lastUndo: AppState['lastUndo'];
  card?: StudyCard;
  appendReview?: ReviewEvent;
  removeReview?: string;
}

export interface AndroidStateBridge {
  loadState(): Promise<StoredState>;
  saveState(options: { text: string; expectedRevision: number; schemaVersion: number }): Promise<void>;
  saveStudyPatch(options: { text: string; expectedRevision: number }): Promise<void>;
}

async function loadSnapshot(stored: StoredState): Promise<AppState> {
  if (stored.text === null) return emptyState();
  const state: AppState = JSON.parse(await decodeBridgeText(stored.text));
  const cards = new Map(state.cards.map((card, index) => [card.id, index]));
  for (const raw of stored.patches ?? []) {
    const patch: StudyPatch = JSON.parse(raw);
    if (patch.revision !== state.revision + 1) throw new Error('Thiếu bản ghi học trong sổ từ.');
    if (patch.card) {
      const index = cards.get(patch.card.id);
      if (index === undefined) throw new Error('Không tìm thấy thẻ của lượt ôn.');
      state.cards[index] = patch.card;
    }
    if (patch.removeReview) {
      const index = state.reviews.findIndex(review => review.id === patch.removeReview);
      if (index < 0) throw new Error('Không tìm thấy lượt ôn cần hoàn tác.');
      state.reviews.splice(index, 1);
    }
    if (patch.appendReview) state.reviews.push(patch.appendReview);
    state.revision = patch.revision;
    state.session = patch.session;
    state.lastUndo = patch.lastUndo;
  }
  if (stored.revision !== undefined && state.revision !== stored.revision) throw new Error('Phiên bản sổ từ không khớp.');
  return state;
}

export function androidStore(bridge: AndroidStateBridge): StateStore {
  let studyWrites = 0;
  async function save(next: AppState, expectedRevision: number) {
    const snapshot = { ...next, revision: expectedRevision + 1 };
    await bridge.saveState({ text: await encodeBridgeText(JSON.stringify(snapshot)), expectedRevision, schemaVersion: snapshot.schemaVersion });
    studyWrites = 0;
    return snapshot;
  }

  return {
    async load() {
      const stored = await bridge.loadState();
      const state = await loadSnapshot(stored);
      studyWrites = stored.patches?.length ?? 0;
      return state;
    },
    save,
    async saveStudy(next, previous) {
      if (previous.revision === 0 || studyWrites >= 511) return save(next, previous.revision);
      const revision = previous.revision + 1;
      const patch: StudyPatch = { revision, session: next.session, lastUndo: next.lastUndo };
      if (next.reviews.length > previous.reviews.length) {
        patch.appendReview = next.reviews.at(-1);
        patch.card = next.cards.find(card => card.id === patch.appendReview?.cardId);
      } else if (next.reviews.length < previous.reviews.length) {
        patch.removeReview = previous.lastUndo?.eventId;
        patch.card = next.cards.find(card => card.id === next.session?.cardId);
      }
      const text=JSON.stringify(patch);
      if (text.length>100_000) return save(next,previous.revision);
      await bridge.saveStudyPatch({ text, expectedRevision: previous.revision });
      studyWrites++;
      return { ...next, revision };
    },
    async recoveryText() {
      const stored = await bridge.loadState();
      try { return JSON.stringify(await loadSnapshot(stored)); }
      catch { return stored.text === null ? JSON.stringify(emptyState()) : decodeBridgeText(stored.text); }
    },
  };
}
