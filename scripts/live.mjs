import { scan } from "../dist/index.js";

if (process.env.RUN_LIVE_TESTS !== "1") {
  console.log("SKIP public production checks (set RUN_LIVE_TESTS=1 to enable)");
} else {
  const { rows, openTime } = await scan();
  const time = new Date(openTime).toISOString();
  for (const row of rows) {
    if ("error" in row || !Number.isFinite(row.kst) || !Number.isFinite(row.signal)) {
      console.log(`FAIL ${row.venue} ${row.market} ${time} ${row.error ?? "Non-finite result"}`);
      process.exitCode = 1;
    } else {
      console.log(`PASS ${row.venue} ${row.market} ${time} KST=${row.kst} signal=${row.signal}`);
    }
  }
}
