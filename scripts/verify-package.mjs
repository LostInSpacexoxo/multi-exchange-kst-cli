import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const name = "multi-exchange-kst-cli";
const scratch = resolve(".scratch");
mkdirSync(scratch, { recursive: true });
const dir = mkdtempSync(join(scratch, "verify-"));
const run = (command, args, cwd = dir) =>
  execFileSync(command, args, {
    cwd,
    encoding: "utf8",
    env: { ...process.env, TMPDIR: dir },
  });

const privateData = [
  /[/\\](?:home|Users|workspace|private[/\\]var|root)[/\\]/i,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /(?:gh[pousr]_|github_pat_|npm_|sk-|AKIA)[a-zA-Z0-9_-]{16,}/,
  /(?:api[_-]?key|secret|password|token|passphrase)["']?\s*[:=]\s*["']?[^\s"']{6,}/i,
  /(?:bearer\s+|https?:\/\/[^/\s]+:[^/\s]+@)[\w.-]+/i,
];

try {
  const [pack] = JSON.parse(
    run("npm", ["pack", "--json", "--pack-destination", dir], process.cwd()),
  );
  assert.equal(pack.name, name);
  assert.equal(pack.version, "0.1.0");
  const files = [
    "LICENSE",
    "README.md",
    "package.json",
    ...["cli", "index", "kst", "venues"].flatMap((file) => [
      `dist/${file}.js`,
      `dist/${file}.d.ts`,
    ]),
  ];
  assert.deepEqual(pack.files.map((f) => f.path).sort(), files.sort());
  for (const path of files) {
    const text = run("tar", ["-xOzf", pack.filename, `package/${path}`]);
    assert.ok(
      !privateData.some((pattern) => pattern.test(text)),
      `Possible secret or private path in ${path}`,
    );
  }
  console.log(`PASS ${pack.filename} contents and private data scan (${files.length} files)`);

  writeFileSync(join(dir, "package.json"), JSON.stringify({ private: true, type: "module" }));
  run("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund", `./${pack.filename}`]);
  run("npm", ["ls", "--omit=dev", "--all"]);
  const help = run(join(dir, "node_modules", ".bin", name), ["--help"]);
  assert.match(help, /Usage: multi-exchange-kst-cli/);

  const example = `import { computeKst, scan } from "${name}";
const {kst, signal} = computeKst(Array(53).fill(100));
if(kst !== 0 || signal !== 0 || typeof scan !== "function") throw new Error("ESM smoke test failed");
`;
  writeFileSync(join(dir, "example.ts"), example);
  run(process.execPath, [
    resolve("node_modules/typescript/bin/tsc"),
    "--module",
    "nodenext",
    "--strict",
    "--noEmit",
    "example.ts",
  ]);
  run(process.execPath, ["--input-type=module", "--eval", example]);
  console.log("PASS isolated install, dependency tree, CLI, declarations and ESM");
} finally {
  rmSync(dir, { recursive: true, force: true });
}
