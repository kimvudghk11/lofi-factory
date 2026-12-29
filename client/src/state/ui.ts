import type { ReactNode } from 'react';
import { messageOf } from '../lib/api.ts';
import { createStore } from '../lib/store.ts';

export const ui = createStore({
  toast: null as { text: string; error: boolean } | null,
  modal: null as { title: string; body: ReactNode } | null,
});

let timer: ReturnType<typeof setTimeout> | undefined;
export function toast(text: string, error = false) {
  clearTimeout(timer);
  ui.set({ toast: { text, error } });
  timer = setTimeout(() => ui.set({ toast: null }), error ? 8000 : 2600);
}
/** 실패하면 화면에 알린다. 단추가 아닌 곳에서 시작한 일에 쓴다. */
export async function attempt(work: () => unknown) {
  try {
    await work();
  } catch (error) {
    toast(messageOf(error), true);
  }
}
export const openModal = (title: string, body: ReactNode) => ui.set({ modal: { title, body } });
export const closeModal = () => ui.set({ modal: null });
