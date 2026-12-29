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

/**
 * 30fps로 잰 저음 크기에서 박자 간격과 첫 박을 찾는다. 만든 곡의 실제 빠르기는 주문한 BPM과 조금 다를 수 있어 앞뒤 4%를 살핀다.
 * 빠른 곡은 두 박에 한 번만 움직여 화면이 떨리지 않게 한다.
 */
export function findBeat(levels: number[], bpm = 90): { period: number; phase: number } {
  const e = levels.map((db) => 10 ** (Math.max(-80, db) / 20)),
    hit = e.map((x, i) => Math.max(0, x - (e[i - 1] ?? x)));
  const base = (1800 / bpm) * (bpm > 125 ? 2 : 1);
  let best = { period: base, phase: 0 },
    top = -1;
  for (let period = base * 0.96; period <= base * 1.04; period += 0.02)
    for (let phase = 0; phase < period; phase++) {
      let sum = 0,
        n = 0;
      for (let k = phase; k < hit.length; k += period, n++) sum += hit[Math.round(k)] ?? 0;
      if (n && sum / n > top) {
        top = sum / n;
        best = { period, phase };
      }
    }
  return best;
}
