import type { Idea } from '../../../src/domain/types.ts';
import { api, messageOf } from '../lib/api.ts';
import { createStore } from '../lib/store.ts';
import { toast } from './ui.ts';

const EMPTY = { feeling: '', look: '', minutes: 60, idea: null as Idea | null, title: '', busy: false };
/** 아직 플리가 되지 않은 느낌과 추천. 다른 화면에 다녀와도 남아 있다. */
export const draft = createStore(EMPTY);
export const clearDraft = () => draft.set(EMPTY);

export async function think(feeling: string) {
  draft.set({ feeling, idea: null, title: '', busy: true });
  try {
    const idea = await api<Idea>('POST', 'ideas', { feeling, look: draft.get().look });
    draft.set({ idea, title: idea.titles[0] });
  } catch (error) {
    toast(messageOf(error), true);
  }
  draft.set({ busy: false });
}
