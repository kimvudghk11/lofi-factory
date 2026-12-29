/** 초마다 잰 RMS(dB)로 파형과 문제를 만든다. 귀를 대신하지 않는다: 확실히 못 쓸 곡만 걸러 낸다. */
export const toLevels = (rms: number[]) =>
  rms.map((db) => Math.round(Math.max(0, Math.min(100, (db + 48) * (100 / 40)))));

/** 소리가 실제로 끝나는 곳. 엔진이 곡 끝에 몇 초씩 무음을 붙여 곡 사이가 비는 것을 막는다. */
export function audibleSeconds(rms: number[], duration: number): number {
  const last = rms.findLastIndex((db) => db > -40);
  return last < 0 ? duration : Math.min(duration, last + 1);
}

export function findIssues(rms: number[], lufs: number, wanted?: number): string[] {
  const out: string[] = [],
    n = rms.length;
  if (n < 10) return ['너무 짧다'];
  const mid = [...rms].sort((a, b) => a - b)[Math.floor(n / 2)];
  if (lufs < -40) out.push('소리가 거의 없다');
  // 끝의 빈 곳은 영상에서 저절로 잘리니 알리지 않는다. 시작과 끝을 먼저 재고, 그 사이만 "중간 끊김"으로 본다.
  let lead = 0;
  while (lead < n && rms[lead] < mid - 20) lead++;
  if (lead >= 4) out.push(`시작이 ${lead}초 비어 있다`);
  let tail = 0;
  while (tail < n && rms[n - 1 - tail] < mid - 25) tail++;
  const body = rms.slice(lead, n - Math.max(tail, 8));
  let run = 0,
    longest = 0;
  for (const db of body) {
    run = db < mid - 25 ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  if (longest >= 2) out.push(`중간에 ${longest}초 끊긴다`);
  const spread = Math.max(...body) - Math.min(...body);
  if (body.length > 30 && spread < 0.5) out.push('크기 변화가 전혀 없다(잡음일 수 있다)');
  if (wanted && n < wanted * 0.7) out.push('주문한 길이보다 많이 짧다');
  return out;
}
