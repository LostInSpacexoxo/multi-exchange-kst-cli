import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import nock from "nock";
import { computeKst, scan } from "../dist/index.js";
import { boundary, hour, mockMarkets, venues } from "./markets.mjs";

afterEach(() => {
  const pending = nock.pendingMocks();
  nock.cleanAll();
  assert.deepEqual(pending, []);
});

test("all ten SDKs agree on equivalent mixed-order candles at a single cutoff", async (t) => {
  const closes = mockMarkets();
  t.mock.method(Date, "now", () => boundary + hour - 1);
  const report = await scan();
  assert.equal(report.openTime, boundary - hour);
  assert.equal(report.closeTime, boundary);
  assert.deepEqual(
    report.rows.map((r) => r.venue),
    venues,
  );
  const expected = computeKst(closes);
  for (const row of report.rows) {
    assert.equal(row.error, undefined, row.venue);
    assert.deepEqual({ kst: row.kst, signal: row.signal }, expected, row.venue);
  }
});

test("a Coinbase gap, open flags, bad payload and API failures stay local", async (t) => {
  mockMarkets({ faults: true });
  t.mock.method(Date, "now", () => boundary);
  const { rows } = await scan();
  const errors = Object.fromEntries(rows.filter((r) => r.error).map((r) => [r.venue, r.error]));
  assert.deepEqual(Object.keys(errors), [
    "gateio",
    "coinbase",
    "binance",
    "bybit",
    "okx",
    "bitget",
  ]);
  assert.match(errors.coinbase, /Missing candle at 2026-01-04T13:00/);
  assert.match(errors.okx, /Missing candle/);
  assert.match(errors.gateio, /Missing candle/);
});

test("rejects malformed scan options before any requests", async () => {
  await assert.rejects(scan({ asset: "" }), /asset/i);
  await assert.rejects(scan({ interval: "toString" }), /interval/i);
});

test("Coinbase uses a bounded ETH window for both shorter intervals", async (t) => {
  t.mock.method(Date, "now", () => boundary + 1234);
  for (const [interval, minutes, granularity] of [
    ["5m", 5, "FIVE_MINUTE"],
    ["15m", 15, "FIFTEEN_MINUTE"],
  ]) {
    const step = minutes * 60_000;
    const candles = Array.from({ length: 53 }, (_, i) => ({
      start: String((boundary - (53 - i) * step) / 1000),
      close: String(100 + i),
    }));
    nock("https://api.coinbase.com")
      .get("/api/v3/brokerage/market/products/ETH-USD/candles")
      .query({ start: (boundary - step * 100) / 1000, end: boundary / 1000, granularity })
      .reply(200, { candles });
    const { openTime, rows } = await scan({ asset: "ETH", interval });
    assert.equal(openTime, boundary - step);
    assert.deepEqual(
      rows.find((r) => r.venue === "coinbase"),
      {
        venue: "coinbase",
        market: "ETH-USD",
        ...computeKst(candles.map((row) => Number(row.close))),
      },
    );
  }
});
