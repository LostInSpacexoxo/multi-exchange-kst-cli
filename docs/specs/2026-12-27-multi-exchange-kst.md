# Multi-exchange KST v0.1.0

## Goal
Compare Know Sure Thing and its signal on public candles from Gate.io, KuCoin,
Coinbase, Hyperliquid, Kraken, HTX, Binance, Bybit, OKX and Bitget through a
keyless Node.js CLI and typed ESM library.

## Decisions
- Use the ten published Siebly REST clients with their default attribution.
  No trading, credentials or custom HTTP. Use BTC or ETH, USD on Coinbase and
  Kraken, USDT elsewhere except Hyperliquid's perpetual. Default to BTC and 1h,
  also support 5m and 15m.
- Capture one UTC boundary before fetching. Compare only the immediately
  preceding closed bucket. Sort by open time, ignore forming candles, require
  53 contiguous closes and report missing data per venue without filling gaps.
- Smooth percentage ROC(10,15,20,30) with SMA(10,10,10,15), weight by
  1,2,3,4 and use a nine-value SMA of KST for the signal.

## Acceptance criteria
- Table and JSON give the common time, markets and finite results or explicit
  venue failures. Partial failures preserve successes and set a nonzero exit.
- Ship an MIT package with CLI, ESM, declarations, reproducible README example,
  SDK links and a working isolated install.

## Test plan
Check known values, warmup, alignment, gaps, newest-first data and malformed
responses. Intercept HTTP beneath all real clients, including Coinbase. Run
typecheck, lint, build, offline tests and pack/scan/install verification.
Provide RUN_LIVE_TESTS=1 for per-venue public production checks. Standing
rule 6 precludes running that mode during this change.
