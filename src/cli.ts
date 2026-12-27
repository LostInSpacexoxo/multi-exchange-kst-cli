#!/usr/bin/env node
import { parseArgs } from "node:util";
import { type Report, scan } from "./index.js";

import { parseMarket } from "./venues.js";

const usage = `Usage: multi-exchange-kst-cli [--asset BTC|ETH] [--interval 5m|15m|1h] [--json]
Compare KST and signal on the last closed UTC candle across ten public markets.
Defaults to BTC and 1h. No credentials required.

  --json      Print unrounded results as JSON
  -h, --help  Print this help`;

function table(report: Report) {
  const { asset, interval, openTime, closeTime, rows } = report;
  const header = `${asset} ${interval}  ${new Date(openTime).toISOString()} to ${new Date(closeTime).toISOString()}`;
  const line = (venue: string, market: string, kst: string, signal: string) =>
    `${venue.padEnd(13)}${market.padEnd(11)}${kst.padStart(13)} ${signal.padStart(13)}`;
  return [
    header,
    line("Venue", "Market", "KST", "Signal"),
    ...rows.map((row) =>
      "error" in row
        ? `${row.venue.padEnd(13)}${row.market.padEnd(11)}ERROR  ${row.error}`
        : line(row.venue, row.market, row.kst.toFixed(4), row.signal.toFixed(4)),
    ),
  ].join("\n");
}

async function main() {
  const { values } = parseArgs({
    options: {
      asset: { type: "string" },
      interval: { type: "string" },
      json: { type: "boolean" },
      help: { type: "boolean", short: "h" },
    },
  });
  if (values.help) {
    console.log(usage);
    return;
  }
  const report = await scan(parseMarket(values.asset, values.interval));
  console.log(values.json ? JSON.stringify(report, null, 2) : table(report));
  if (report.rows.some((row) => "error" in row)) process.exitCode = 1;
}
try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : "Invalid arguments");
  console.error(usage);
  process.exitCode = 2;
}
