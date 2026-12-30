/** `ametadata=print` 출력에서 프레임(1초)마다 RMS(dB)를 읽는다. -inf(무음)는 -120으로. */
export function parseRmsLog(log: string): number[] {
  const out: number[] = [];
  for (const m of log.matchAll(/lavfi\.astats\.Overall\.RMS_level=(-?inf|-?[\d.]+)/g)) {
    out.push(m[1].endsWith('inf') ? -120 : Number(m[1]));
  }
  return out;
}

/**
 * 숏 클립 시작 초. 평균 RMS가 가장 큰 clip초 구간을 고르되, 곡 앞뒤 margin초는 피한다
 * (도입·끝맺음은 조용해서 30초짜리로는 힘이 없다). 곡이 짧으면 0.
 */
export function pickHighlight(rmsPerSec: number[], clip: number, margin: number): number {
  const lo = margin;
  const hi = rmsPerSec.length - margin - clip;
  if (hi < lo) return 0;
  let sum = 0;
  for (let i = lo; i < lo + clip; i++) sum += rmsPerSec[i];
  let best = sum;
  let bestAt = lo;
  for (let s = lo + 1; s <= hi; s++) {
    sum += rmsPerSec[s + clip - 1] - rmsPerSec[s - 1];
    if (sum > best) {
      best = sum;
      bestAt = s;
    }
  }
  return bestAt;
}
