import nock from "nock";

nock.disableNetConnect();

export const boundary = Date.UTC(2026, 0, 5, 12);
export const hour = 3600000;
export const venues = [
  "gateio",
  "kucoin",
  "coinbase",
  "hyperliquid",
  "kraken",
  "htx",
  "binance",
  "bybit",
  "okx",
  "bitget",
];

export function mockMarkets({ faults = false } = {}) {
  const first = boundary - 100 * hour;
  const bars = Array.from({ length: 101 }, (_, i) => {
    const t = first + i * hour;
    const c = i === 100 ? "99999" : String(100 + i + (i % 7));
    return { t, s: String(t / 1000), c };
  });
  const latest = bars.toReversed();
  const ohlc = ({ t, c }) => [String(t), "105", "220", "98", c, "1", "2"];
  const get = (host, path, query, body, status = 200) =>
    nock(`https://${host}`).get(path).query(query).reply(status, body);

  get(
    "api.gateio.ws",
    "/api/v4/spot/candlesticks",
    { currency_pair: "BTC_USDT", interval: "1h", limit: 100 },
    bars.map(({ s, c, t }) => [
      s,
      "1",
      c,
      "220",
      "98",
      "105",
      "2",
      String(t < boundary && (!faults || t < boundary - hour)),
    ]),
  );
  get(
    "api.kucoin.com",
    "/api/v1/market/candles",
    { symbol: "BTC-USDT", type: "1hour", startAt: first / 1000, endAt: boundary / 1000 },
    { code: "200000", data: latest.map(({ s, c }) => [s, "105", c, "220", "98", "1", "2"]) },
  );
  get(
    "api.coinbase.com",
    "/api/v3/brokerage/market/products/BTC-USD/candles",
    { start: first / 1000, end: boundary / 1000, granularity: "ONE_HOUR" },
    {
      candles: latest
        .filter(({ t }) => !faults || t !== boundary - 23 * hour)
        .map(({ s, c }) => ({
          start: s,
          close: c,
          open: "105",
          high: "220",
          low: "98",
          volume: "1",
        })),
    },
  );

  const info = (body, response) =>
    nock("https://api.hyperliquid.xyz").post("/info", body).reply(200, response);
  info({ type: "allPerpMetas" }, [{ universe: [{ name: "BTC", szDecimals: 5 }] }]);
  info({ type: "spotMeta" }, { tokens: [], universe: [] });
  info({ type: "perpDexs" }, [null]);
  info(
    {
      type: "candleSnapshot",
      req: { coin: "BTC", interval: "1h", startTime: first, endTime: boundary },
    },
    bars.map(({ t, c }) => ({ t, T: t + hour - 1, c, s: "BTC", i: "1h" })),
  );
  get(
    "api.kraken.com",
    "/0/public/OHLC",
    { pair: "XBTUSD", interval: 60, since: first / 1000 },
    {
      error: [],
      result: {
        last: boundary / 1000,
        XXBTZUSD: bars.map(({ s, c }) => [Number(s), "105", "220", "98", c, "111", "1", 2]),
      },
    },
  );
  get(
    "api-aws.huobi.pro",
    "/market/history/kline",
    { symbol: "btcusdt", period: "60min", size: 100 },
    {
      status: "ok",
      data: latest.map(({ s, c }) => ({ id: Number(s), open: 105, close: Number(c) })),
    },
  );
  get(
    "api.binance.com",
    "/api/v3/klines",
    { symbol: "BTCUSDT", interval: "1h", limit: 100 },
    faults
      ? { msg: "service unavailable" }
      : bars.map((row) => [
          row.t,
          ...ohlc(row).slice(1, 6),
          row.t + hour - 1,
          "2",
          2,
          "1",
          "2",
          "0",
        ]),
    faults ? 503 : 200,
  );
  get(
    "api.bybit.com",
    "/v5/market/kline",
    { category: "spot", symbol: "BTCUSDT", interval: "60", limit: 100 },
    {
      retCode: faults ? 10001 : 0,
      retMsg: "fixture",
      result: { category: "spot", symbol: "BTCUSDT", list: latest.map(ohlc) },
    },
  );
  get(
    "www.okx.com",
    "/api/v5/market/candles",
    { instId: "BTC-USDT", bar: "1H", limit: 100 },
    {
      code: "0",
      msg: "",
      data: latest.map((row) => [
        ...ohlc(row),
        "2",
        row.t < boundary && (!faults || row.t < boundary - hour) ? "1" : "0",
      ]),
    },
  );
  get(
    "api.bitget.com",
    "/api/v3/market/candles",
    { category: "SPOT", symbol: "BTCUSDT", interval: "1H", limit: 100 },
    { code: "00000", msg: "success", data: faults ? [[null]] : bars.map(ohlc) },
  );
  return bars.slice(0, -1).map(({ c }) => Number(c));
}
