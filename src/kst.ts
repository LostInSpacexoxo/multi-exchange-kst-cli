const components = [
  { lag: 10, smoothing: 10, weight: 1 },
  { lag: 15, smoothing: 10, weight: 2 },
  { lag: 20, smoothing: 10, weight: 3 },
  { lag: 30, smoothing: 15, weight: 4 },
] as const;
const signalLength = 9;
const required =
  Math.max(...components.map(({ lag, smoothing }) => lag + smoothing)) + signalLength - 1;

export interface Candle {
  /** UTC bucket start, in Unix milliseconds. */
  openTime: number;
  close: number;
}

export interface Kst {
  kst: number;
  signal: number;
}

/** Latest KST and SMA(9) of KST from consecutive, oldest-first closes. */
export function computeKst(closes: readonly number[]): Kst {
  if (closes.length < required) throw new RangeError(`Need at least ${required} closes`);
  const prices = closes.slice(-required);
  for (const close of prices) {
    if (!Number.isFinite(close) || close <= 0)
      throw new RangeError("Expected finite positive closes");
  }
  let kst = 0;
  let sum = 0;
  for (let t = required - signalLength; t < required; t++) {
    kst = 0;
    for (const { lag, smoothing, weight } of components) {
      let rocSum = 0;
      for (let i = t - smoothing + 1; i <= t; i++) {
        rocSum += 100 * (prices[i] / prices[i - lag] - 1);
      }
      kst += weight * (rocSum / smoothing);
    }
    sum += kst;
  }
  if (!Number.isFinite(sum)) throw new RangeError("KST overflow");
  return { kst, signal: sum / signalLength };
}

/** Select consecutive closed buckets ending at an exclusive UTC boundary (ms). */
export function closedWindow(candles: readonly Candle[], step: number, end: number): number[] {
  if (!Number.isSafeInteger(step) || step <= 0 || !Number.isSafeInteger(end) || end % step !== 0) {
    throw new RangeError("Invalid candle boundary");
  }
  const start = end - required * step;
  const byTime = new Map<number, number>();
  for (const { openTime, close } of candles) {
    if (!Number.isSafeInteger(openTime)) throw new RangeError("Invalid candle timestamp");
    if (openTime < start || openTime >= end) continue;
    if (openTime % step !== 0) throw new RangeError("Misaligned candle timestamp");
    if (byTime.has(openTime) && byTime.get(openTime) !== close) {
      throw new RangeError(`Conflicting closes at ${new Date(openTime).toISOString()}`);
    }
    byTime.set(openTime, close);
  }
  // Walk the expected timestamps, so older bars can never conceal an interior gap.
  return Array.from({ length: required }, (_, i) => {
    const time = start + i * step;
    const close = byTime.get(time);
    if (close === undefined)
      throw new RangeError(`Missing candle at ${new Date(time).toISOString()}`);
    return close;
  });
}
