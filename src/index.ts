import { type Candle, closedWindow, computeKst, type Kst } from "./kst.js";
import { type Asset, type Interval, intervals, markets, type Venue } from "./venues.js";

export { type Candle, closedWindow, computeKst, type Kst } from "./kst.js";
export type { Asset, Interval, Venue } from "./venues.js";

export interface ScanOptions {
  asset?: Asset;
  interval?: Interval;
}

export type Row = { venue: Venue; market: string } & (Kst | { error: string });

export interface Report {
  asset: Asset;
  interval: Interval;
  /** Inclusive UTC open and exclusive UTC close in Unix milliseconds. */
  openTime: number;
  closeTime: number;
  rows: Row[];
}

// Only expose recognized status codes. SDK exceptions can contain HTTP headers.
function requestFailure(error: unknown): string {
  if (error && typeof error === "object") {
    const status = "status" in error ? error.status : "code" in error ? error.code : undefined;
    if (typeof status === "number" && Number.isInteger(status) && status >= 400 && status <= 599) {
      return `Public candle request failed (HTTP ${status})`;
    }
    if (status === "ECONNABORTED" || status === "ETIMEDOUT")
      return "Public candle request timed out";
  }
  return "Public candle request failed or invalid response";
}

export async function scan({ asset = "BTC", interval = "1h" }: ScanOptions = {}): Promise<Report> {
  if (asset !== "BTC" && asset !== "ETH") throw new RangeError("Expected asset BTC or ETH");
  if (!Object.hasOwn(intervals, interval)) throw new RangeError("Expected interval 5m, 15m or 1h");
  const step = intervals[interval].minutes * 60_000;
  const closeTime = Math.floor(Date.now() / step) * step;
  const rows = await Promise.all(
    markets(asset, interval, closeTime).map(async (source) => {
      const { venue, market } = source;
      let candles: Candle[];
      try {
        candles = await source.load();
      } catch (error) {
        return { venue, market, error: requestFailure(error) };
      }
      try {
        return { venue, market, ...computeKst(closedWindow(candles, step, closeTime)) };
      } catch (error) {
        return {
          venue,
          market,
          error: error instanceof RangeError ? error.message : "Invalid candle data",
        };
      }
    }),
  );
  return { asset, interval, openTime: closeTime - step, closeTime, rows };
}
