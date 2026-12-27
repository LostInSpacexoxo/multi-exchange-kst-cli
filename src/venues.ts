import { SpotClient as Htx } from "@siebly/htx-api";
import { RestClient as Hyperliquid } from "@siebly/hyperliquid-api";
import { SpotClient as Kraken } from "@siebly/kraken-api";
import { MainClient as Binance } from "binance";
import { RestClientV3 as Bitget } from "bitget-api";
import { RestClientV5 as Bybit } from "bybit-api";
import { CBAdvancedTradeClient as Coinbase } from "coinbase-api";
import { RestClient as Gate } from "gateio-api";
import { SpotClient as Kucoin } from "kucoin-api";
import { RestClient as Okx } from "okx-api";
import type { Candle } from "./kst.js";

export type Asset = "BTC" | "ETH";
export const intervals = {
  "5m": { minutes: 5, kucoin: "5min", coinbase: "FIVE_MINUTE", bybit: "5" },
  "15m": { minutes: 15, kucoin: "15min", coinbase: "FIFTEEN_MINUTE", bybit: "15" },
  "1h": { minutes: 60, kucoin: "1hour", coinbase: "ONE_HOUR", bybit: "60" },
} as const;
export type Interval = keyof typeof intervals;

export function parseMarket(
  asset: string = "BTC",
  interval: string = "1h",
): { asset: Asset; interval: Interval } {
  if (asset !== "BTC" && asset !== "ETH") throw new RangeError("Expected asset BTC or ETH");
  if (interval !== "5m" && interval !== "15m" && interval !== "1h")
    throw new RangeError("Expected interval 5m, 15m or 1h");
  return { asset, interval };
}

const network = { timeout: 15_000 };
const limit = 100;

function numeric(value: unknown): number {
  return typeof value === "number" || typeof value === "string" ? Number(value) : Number.NaN;
}

function seconds(time: unknown, close: unknown): Candle {
  return { openTime: numeric(time) * 1000, close: numeric(close) };
}

function milliseconds(time: unknown, close: unknown): Candle {
  return { openTime: numeric(time), close: numeric(close) };
}

function standard([time, , , , close]: readonly unknown[]): Candle {
  return milliseconds(time, close);
}

export function markets(asset: Asset, interval: Interval, end: number) {
  const period = intervals[interval];
  const start = end - limit * period.minutes * 60_000;
  const symbol = `${asset}USDT`;
  const dashed = `${asset}-USDT`;
  const pair = asset === "BTC" ? "XBTUSD" : "ETHUSD";
  const bar = interval === "1h" ? "1H" : interval;

  return [
    {
      venue: "gateio",
      market: `${asset}_USDT`,
      async load() {
        const rows = await new Gate({}, network).getSpotCandles({
          currency_pair: this.market,
          interval,
          limit,
        });
        // Gate can encode its closed flag as a JSON boolean or a string.
        return rows
          .filter((row) => String(row[7]) === "true")
          .map((row) => seconds(row[0], row[2]));
      },
    },
    {
      venue: "kucoin",
      market: dashed,
      async load() {
        const { code, data } = await new Kucoin({}, network).getKlines({
          symbol: dashed,
          type: period.kucoin,
          startAt: start / 1000,
          endAt: end / 1000,
        });
        if (code !== "200000") throw new Error();
        return data.map((row) => seconds(row[0], row[2]));
      },
    },
    {
      venue: "coinbase",
      market: `${asset}-USD`,
      async load() {
        const { candles } = await new Coinbase({}, network).getPublicProductCandles({
          product_id: this.market,
          start: String(start / 1000),
          end: String(end / 1000),
          granularity: period.coinbase,
        });
        return candles.map((row) => seconds(row.start, row.close));
      },
    },
    {
      venue: "hyperliquid",
      market: `${asset}-PERP`,
      async load() {
        const rows = await new Hyperliquid({}, network).getCandles({
          coin: asset,
          interval,
          startTime: start,
          endTime: end,
        });
        return rows.map((row) => milliseconds(row.t, row.c));
      },
    },
    {
      venue: "kraken",
      market: pair,
      async load() {
        const { result, error } = await new Kraken({}, network).getCandles({
          pair,
          interval: period.minutes,
          since: start / 1000,
        });
        // The returned pair key can be canonicalized, e.g. XBTUSD -> XXBTZUSD.
        const rows = Object.values(result).find((value) => Array.isArray(value));
        if (error.length || !rows) throw new Error();
        return rows.map((row) => seconds(row[0], row[4]));
      },
    },
    {
      venue: "htx",
      market: symbol.toLowerCase(),
      async load() {
        const { status, data } = await new Htx({}, network).getKlines({
          symbol: this.market,
          period: `${period.minutes}min`,
          size: limit,
        });
        if (status !== "ok") throw new Error();
        return data.map((row) => seconds(row.id, row.close));
      },
    },
    {
      venue: "binance",
      market: symbol,
      async load() {
        const rows = await new Binance({}, network).getKlines({ symbol, interval, limit });
        return rows.map(standard);
      },
    },
    {
      venue: "bybit",
      market: symbol,
      async load() {
        const { retCode, result } = await new Bybit({}, network).getKline({
          category: "spot",
          symbol,
          interval: period.bybit,
          limit,
        });
        if (retCode !== 0) throw new Error();
        return result.list.map(standard);
      },
    },
    {
      venue: "okx",
      market: dashed,
      async load() {
        const rows = await new Okx({}, network).getCandles({
          instId: dashed,
          bar,
          limit: String(limit),
        });
        return rows.filter((row) => String(row[8]) === "1").map(standard);
      },
    },
    {
      venue: "bitget",
      market: symbol,
      async load() {
        const { code, data } = await new Bitget({}, network).getCandles({
          category: "SPOT",
          symbol,
          interval: bar,
          limit: String(limit),
        });
        if (code !== "00000") throw new Error();
        return data.map(standard);
      },
    },
  ] as const;
}

export type Venue = ReturnType<typeof markets>[number]["venue"];
