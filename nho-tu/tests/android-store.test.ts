import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyState } from '../src/core/model.ts';
import { addStarter } from '../src/data/starter-decks.ts';
import { rateCard, revealAnswer, startSession, undoReview } from '../src/core/study.ts';
import { androidStore } from '../src/data/android-store.ts';
import type { AndroidStateBridge } from '../src/data/android-store.ts';

test('Android reload replays a review and undo over a compressed snapshot', async () => {
  let revision = 0, text: string | null = null, patches: string[] = [];
  const bridge: AndroidStateBridge = {
    async loadState() { return { revision, text, patches }; },
    async saveState(options) {
      assert.equal(options.expectedRevision, revision++);
      text = options.text;
      patches = [];
    },
    async saveStudyPatch(options) {
      assert.equal(options.expectedRevision, revision++);
      patches.push(options.text);
    },
  };
  const store = androidStore(bridge), now = new Date('2026-12-18T00:00:00Z');
  const initial = emptyState();
  addStarter(initial, 'ielts-education');
  initial.vocabulary[0].notes = 'Unicode Việt 📖 '.repeat(40_000);
  startSession(initial, 'all', 10, 'scheduled', now);
  initial.session!.learningPreview = false;
  revealAnswer(initial, initial.vocabulary[0].term);
  const saved = await store.save(initial, 0);
  assert.match(text ?? '', /^gzip:/);
  const graded = structuredClone(saved);
  rateCard(graded, 3, now);
  const reviewed = await store.saveStudy!(graded, saved);
  assert.deepEqual(await androidStore(bridge).load(), reviewed);
  assert.equal(patches.length, 1);
  assert.ok(patches[0].length < 5000);

  const undone = structuredClone(reviewed);
  undoReview(undone);
  const restored = await store.saveStudy!(undone, reviewed);
  assert.deepEqual(await androidStore(bridge).load(), restored);
  assert.equal(restored.reviews.length, 0);
  assert.deepEqual(restored.cards, saved.cards);
});
