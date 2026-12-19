import type { AppState } from '../core/model.ts';
import { loadState, openStore, saveState } from './storage.ts';

export interface StateStore {
  load(): Promise<AppState>;
  save(next: AppState, expectedRevision: number): Promise<AppState>;
  saveStudy?(next: AppState, previous: AppState): Promise<AppState>;
  recoveryText(): Promise<string>;
}

export async function indexedDBStore(): Promise<StateStore> {
  const db = await openStore();
  return {
    load: () => loadState(db),
    save: (next, revision) => saveState(db, next, revision),
    recoveryText: async () => JSON.stringify(await loadState(db), null, 2),
  };
}
