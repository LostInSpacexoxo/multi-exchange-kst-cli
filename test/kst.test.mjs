import assert from "node:assert/strict";
import test from "node:test";
import { closedWindow, computeKst } from "../dist/kst.js";

const prices = Array.from({ length: 53 }, (_, i) => 100 + i + (i % 7));
const hour = 3600000;
const end = Date.UTC(2026, 1, 1);
const bars = prices.map((close, i) => ({ openTime: end - (53 - i) * hour, close }));

test("KST matches a separate ROC series calculation at exactly 53 closes", () => {
  const result = computeKst(prices);
  assert.ok(Math.abs(result.kst - 177.4991692235797) < 1e-10);
  assert.ok(Math.abs(result.signal - 183.30667306145588) < 1e-10);
  assert.deepEqual(computeKst([10, ...prices]), result);
});

test("flat prices and a single final jump isolate the signal period", () => {
  const flat = Array(53).fill(100);
  assert.deepEqual(computeKst(flat), { kst: 0, signal: 0 });
  flat[52] = 200;
  const expected = 100 * (6 / 10 + 4 / 15);
  const { kst, signal } = computeKst(flat);
  assert.ok(Math.abs(kst - expected) < 1e-10);
  assert.ok(Math.abs(signal - expected / 9) < 1e-10);
});

test("rejects insufficient, invalid or overflowing series", () => {
  assert.throws(() => computeKst(prices.slice(1)), /53/);
  for (const price of [0, -5, Number.NaN, Infinity, Number.MIN_VALUE]) {
    assert.throws(() => computeKst([price, ...prices.slice(1)]));
  }
});

test("orders only the closed window and tolerates identical duplicates", () => {
  const rows = [
    ...bars,
    bars[5],
    { openTime: end, close: 999 },
    { openTime: end + hour, close: 999 },
  ].reverse();
  assert.deepEqual(closedWindow(rows, hour, end), prices);
  assert.equal(rows[0].close, 999);
});

test("does not shift time, compress gaps or silently choose conflicting closes", () => {
  const older = { openTime: end - 54 * hour, close: 99 };
  for (const i of [0, 21, 52]) {
    assert.throws(() => closedWindow([older, ...bars.toSpliced(i, 1)], hour, end), /missing/i);
  }
  assert.throws(() => closedWindow([...bars, { ...bars[4], close: 99 }], hour, end), /conflict/i);
  assert.throws(
    () => closedWindow([...bars, { openTime: end - 1, close: 99 }], hour, end),
    /align/i,
  );
});
