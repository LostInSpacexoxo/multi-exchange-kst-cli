import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { boundary, venues } from "./markets.mjs";

function run(args, env = {}) {
  const result = spawnSync(process.execPath, ["--import", "./test/preload.mjs", ...args], {
    encoding: "utf8",
    env: { ...process.env, RUN_LIVE_TESTS: "", MOCK_FAILURES: "", ...env },
    timeout: 15000,
  });
  assert.ifError(result.error);
  return result;
}

test("CLI prints a shared UTC range and ten rows", () => {
  const { status, stdout, stderr } = run(["dist/cli.js", "--asset", "BTC", "--interval", "1h"]);
  assert.equal(status, 0, stderr);
  assert.match(stdout, /2026-01-05T11:00:00.000Z.*2026-01-05T12:00:00.000Z/);
  assert.match(stdout, /KST\s+Signal/);
  for (const name of venues) assert.match(stdout, new RegExp(`^${name}\\s`, "m"));
});

test("CLI JSON preserves successes on partial failure", () => {
  const { status, stdout } = run(["dist/cli.js", "--json"], { MOCK_FAILURES: "1" });
  assert.equal(status, 1);
  const { closeTime, rows } = JSON.parse(stdout);
  assert.equal(closeTime, boundary);
  assert.equal(rows.length, 10);
  assert.ok(Number.isFinite(rows.find((r) => r.venue === "kraken").signal));
  assert.match(rows.find((r) => r.venue === "coinbase").error, /Missing candle/);
});

test("help and invalid options need no network", () => {
  assert.match(run(["dist/cli.js", "--help"]).stdout, /--interval/);
  for (const arg of ["--live", "--interval=1d", "--asset=XYZ"]) {
    const { status, stderr } = run(["dist/cli.js", arg]);
    assert.equal(status, 2);
    assert.match(stderr, /Usage/);
  }
});

test("live runner is gated and reports each venue with network intercepted", () => {
  assert.match(run(["scripts/live.mjs"]).stdout, /SKIP/);
  const { status, stdout } = run(["scripts/live.mjs"], { RUN_LIVE_TESTS: "1", MOCK_FAILURES: "1" });
  assert.equal(status, 1);
  for (const name of venues) assert.match(stdout, new RegExp(`^(PASS|FAIL) ${name}\\s`, "m"));
  assert.match(stdout, /FAIL coinbase/);
  assert.match(stdout, /PASS kucoin/);
});
