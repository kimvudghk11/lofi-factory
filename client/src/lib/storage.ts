/** 이 브라우저에만 남기는 값. 저장이 막혀 있어도 앱은 그대로 돌아간다. */
export function load<T>(key: string, fallback: T): T {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? 'null') as T | null) ?? fallback;
  } catch {
    return fallback;
  }
}
export function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* 저장하지 못해도 계속한다 */
  }
}
