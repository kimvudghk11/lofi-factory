import { useSyncExternalStore } from 'react';

export const TABS = { make: '만들기', pick: '듣고 고르기', order: '순서', publish: '올리기' };
export type Tab = keyof typeof TABS;
export type Page = 'feed' | 'new' | 'refs' | 'channel' | 'guide' | Tab;
export interface Route {
  page: Page;
  id?: string;
}

const PAGES: Record<string, Page> = { '#/new': 'new', '#/refs': 'refs', '#/channel': 'channel', '#/guide': 'guide' };

/** 주소의 # 뒤를 화면으로 바꾼다. 모르는 탭은 듣고 고르기, 모르는 주소는 피드로 보낸다. */
export function parseRoute(hash: string): Route {
  const m = /^#\/p\/([\w-]+)\/?(\w*)$/.exec(hash);
  if (m) return { page: m[2] in TABS ? (m[2] as Tab) : 'pick', id: m[1] };
  return { page: PAGES[hash] ?? 'feed' };
}
export const pathTo = (id: string, tab: Tab) => `#/p/${id}/${tab}`;

const subscribe = (listener: () => void) => {
  addEventListener('hashchange', listener);
  return () => removeEventListener('hashchange', listener);
};
export const useRoute = () => parseRoute(useSyncExternalStore(subscribe, () => location.hash));
