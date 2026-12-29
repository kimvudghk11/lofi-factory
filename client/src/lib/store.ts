import { useSyncExternalStore } from 'react';

/** 여러 화면이 함께 보는 값. use로 고른 부분이 바뀔 때만 그 컴포넌트를 다시 그린다. */
export function createStore<T extends object>(initial: T) {
  let state = initial;
  const listeners = new Set<() => void>();
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };
  return {
    get: () => state,
    set(patch: Partial<T>) {
      state = { ...state, ...patch };
      listeners.forEach((listener) => listener());
    },
    subscribe,
    /** pick은 저장된 값을 그대로 돌려줘야 한다. 새 배열이나 객체를 만들면 끝없이 다시 그린다. */
    use: <S>(pick: (state: T) => S): S => useSyncExternalStore(subscribe, () => pick(state)),
  };
}
