# multi-exchange-kst-cli

Compare Know Sure Thing (KST) and its signal on the same closed candle across
ten venues. Version 0.1.0 provides a CLI and a typed ESM library for Node.js
22.14 or newer. It reads public market data without credentials. It has no
trading commands.

## Install and run

From the repository root, install the locked dependencies and compile.

```sh
npm ci
npm run build
node dist/cli.js --help
```

These commands query public production markets. The default is BTC on hourly
candles. Choose BTC or ETH with `--asset` and 5m, 15m or 1h with `--interval`.

```sh
node dist/cli.js
node dist/cli.js --asset ETH --interval 15m --json
```

To install the local package in a separate project, run the following from the
repository root. This also installs the CLI in that project's local bin directory.

```sh
npm pack
mkdir -p .scratch/example
cd .scratch/example
npm init -y
npm install ../../multi-exchange-kst-cli-0.1.0.tgz
npx multi-exchange-kst-cli --asset BTC --interval 5m
cd ../..
```

The table rounds to four decimals. JSON retains full precision and includes
`asset`, `interval`, `openTime` (inclusive), `closeTime` (exclusive) and `rows`.
Both times are UTC Unix milliseconds. Each row gives the venue and market with
either `kst` and `signal` or an `error`. Exit codes are 0 for ten successes, 1
for any venue failure and 2 for invalid arguments.

## Reproduce an offline comparison

After building, run the CLI with HTTP intercepted beneath the real SDKs.

```sh
node --import ./test/preload.mjs dist/cli.js
```

Captured output follows. The fixtures use the same synthetic prices in each
venue's format, so matching values check the conversions and time alignment.
These are not live prices.

```text
BTC 1h  2026-01-05T11:00:00.000Z to 2026-01-05T12:00:00.000Z
Venue        Market               KST        Signal
gateio       BTC_USDT        127.7646      131.4839
kucoin       BTC-USDT        127.7646      131.4839
coinbase     BTC-USD         127.7646      131.4839
hyperliquid  BTC-PERP        127.7646      131.4839
kraken       XBTUSD          127.7646      131.4839
htx          btcusdt         127.7646      131.4839
binance      BTCUSDT         127.7646      131.4839
bybit        BTCUSDT         127.7646      131.4839
okx          BTC-USDT        127.7646      131.4839
bitget       BTCUSDT         127.7646      131.4839
```

## ESM library

Run this example in a project with the tarball installed. Only `scan` makes
network requests.

```js
import { computeKst, scan } from "multi-exchange-kst-cli";

const closes = Array.from({ length: 53 }, (_, i) => 100 + i + (i % 7));
console.log(computeKst(closes));

const report = await scan({ asset: "BTC", interval: "1h" });
for (const row of report.rows) {
  if ("error" in row) console.error(row.venue, row.error);
  else console.log(row.venue, row.kst, row.signal);
}
```

`computeKst(closes)` takes consecutive positive closes, oldest first, and
uses the last 53. For unordered data, `closedWindow(candles, step, end)`
returns those closes from `{ openTime, close }` objects. Supply the interval
length and exclusive close boundary in milliseconds. Both functions throw
on invalid required data. `scan()` reports venue failures in individual rows.

## Calculation and alignment

For each lag, percentage ROC is `100 × (close[t] / close[t − lag] − 1)`.
Take a trailing simple moving average (SMA) of each ROC and add the four
weighted averages.

| ROC lag | SMA length | Weight |
| ---: | ---: | ---: |
| 10 | 10 | 1 |
| 15 | 10 | 2 |
| 20 | 10 | 3 |
| 30 | 15 | 4 |

The signal is the mean of the last nine KST values, including the latest.
The longest component needs 45 closes for one value and eight more for the
signal. No intermediate values are rounded.

The scanner rounds the system clock down to the interval boundary once
before starting requests. At 12:34 UTC on 1h bars, every result covers
11:00 through 12:00 UTC. Keep the system clock synchronized. The scanner
requests about 100 buckets, normalizes open times to milliseconds, excludes
forming candles and checks closure flags on Gate.io and OKX. It reads the
53 expected timestamps in order. Identical duplicates are harmless. A gap,
conflicting close or delayed last bucket produces a venue error. There is
no forward fill or fallback to an older candle.

[Coinbase public candles](https://docs.cdp.coinbase.com/api-reference/advanced-trade-api/rest-api/public/get-public-product-candles)
use explicit Unix-second bounds and the candle's `start` field, so newest-first
responses and an extra candle at the end boundary work the same way.
[Kraken OHLC](https://docs.kraken.com/api/docs/rest-api/get-ohlc-data/)
includes a forming candle, which the time cutoff excludes.

## Markets and SDKs

This project uses the Siebly SDKs because their typed clients make it easy to
check interval names, request parameters and response shapes. The clients
handle request serialization and signing for endpoints that require it.
These public reads need no signing. SDK broker and referral defaults are
preserved.

BTC examples are shown below. ETH uses the same quotes. Hyperliquid is a
perpetual market. The other nine are spot markets. Quotes and contract types
can affect the comparison.

| Venue | Market | npm | GitHub |
| --- | --- | --- | --- |
| Gate.io | BTC_USDT | [gateio-api](https://www.npmjs.com/package/gateio-api) | [Source](https://github.com/sieblyio/gateio-api) |
| KuCoin | BTC-USDT | [kucoin-api](https://www.npmjs.com/package/kucoin-api) | [Source](https://github.com/sieblyio/kucoin-api) |
| Coinbase | BTC-USD | [coinbase-api](https://www.npmjs.com/package/coinbase-api) | [Source](https://github.com/sieblyio/coinbase-api) |
| Hyperliquid | BTC-PERP | [@siebly/hyperliquid-api](https://www.npmjs.com/package/@siebly/hyperliquid-api) | [Source](https://github.com/sieblyio/hyperliquid-api) |
| Kraken | XBTUSD | [@siebly/kraken-api](https://www.npmjs.com/package/@siebly/kraken-api) | [Source](https://github.com/sieblyio/kraken-api) |
| HTX | btcusdt | [@siebly/htx-api](https://www.npmjs.com/package/@siebly/htx-api) | [Source](https://github.com/sieblyio/htx-api) |
| Binance | BTCUSDT | [binance](https://www.npmjs.com/package/binance) | [Source](https://github.com/sieblyio/binance) |
| Bybit | BTCUSDT | [bybit-api](https://www.npmjs.com/package/bybit-api) | [Source](https://github.com/sieblyio/bybit-api) |
| OKX | BTC-USDT | [okx-api](https://www.npmjs.com/package/okx-api) | [Source](https://github.com/sieblyio/okx-api) |
| Bitget | BTCUSDT | [bitget-api](https://www.npmjs.com/package/bitget-api) | [Source](https://github.com/sieblyio/bitget-api) |

## Development checks

```sh
npm run typecheck
npm run lint
npm run build
npm test
npm run verify:package
npm run test:live
```

The tests disable outbound connections and mock HTTP responses through the
installed SDKs. Package verification requires npm and tar. It packs and
scans the actual archive for unexpected files, common secrets and private
paths, then checks the dependency tree, CLI, ESM and declarations in a fresh
install under `.scratch`.

The live test skips by default. In an environment authorized for public
production reads, enable it explicitly.

```sh
RUN_LIVE_TESTS=1 npm run test:live
```

It prints PASS or FAIL per venue for the same BTC hourly candle and exits
nonzero if any venue fails. Network restrictions, rate limits and data
publication delays can cause failures.

## License

[MIT](LICENSE)
