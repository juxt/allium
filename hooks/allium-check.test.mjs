import { execFileSync } from "child_process";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, symlinkSync, rmSync, existsSync, chmodSync } from "fs";
import path from "path";
import { tmpdir } from "os";

const hook = new URL("./allium-check.mjs", import.meta.url).pathname;
let passed = 0;
let failed = 0;

// Tests that use the real CLI get their own cache, with the update notice
// already marked as shown, so they neither depend on the installed version
// nor write markers into the user's cache.
const hermeticCache = mkdtempSync(path.join(tmpdir(), "allium-hook-cache-"));
{
  const v = /const MINIMUM_CLI_VERSION = "([^"]+)"/.exec(readFileSync(hook, "utf-8"))[1];
  mkdirSync(path.join(hermeticCache, "allium"), { recursive: true });
  writeFileSync(path.join(hermeticCache, "allium", `cli-update-notice-${v}`), "shown\n");
}

function run(input, env = {}) {
  try {
    execFileSync("node", [hook], {
      input: JSON.stringify(input),
      encoding: "utf-8",
      stdio: ["pipe", "pipe", "pipe"],
      env: { ...process.env, XDG_CACHE_HOME: hermeticCache, ...env },
    });
    return { status: 0, stderr: "" };
  } catch (e) {
    return { status: e.status, stderr: e.stderr || "" };
  }
}

function assert(name, actual, expected) {
  if (actual === expected) {
    console.log(`  pass: ${name}`);
    passed++;
  } else {
    console.log(`  FAIL: ${name} (expected ${expected}, got ${actual})`);
    failed++;
  }
}

// Set up fixtures
const projectRoot = mkdtempSync(path.join(tmpdir(), "allium-hook-test-"));
const validFile = path.join(projectRoot, "test.allium");
writeFileSync(validFile, "-- allium: 3\n");
const invalidFile = path.join(projectRoot, "bad.allium");
writeFileSync(invalidFile, "this is not valid allium\n");

const subDir = path.join(projectRoot, "specs", "nested");
mkdirSync(subDir, { recursive: true });
const nestedFile = path.join(subDir, "deep.allium");
writeFileSync(nestedFile, "-- allium: 3\n");

const outsideDir = mkdtempSync(path.join(tmpdir(), "allium-hook-outside-"));
const outsideFile = path.join(outsideDir, "evil.allium");
writeFileSync(outsideFile, "-- allium: 3\n");

// Second workspace root for multi-root tests
const secondRoot = mkdtempSync(path.join(tmpdir(), "allium-hook-second-"));
const secondRootFile = path.join(secondRoot, "other.allium");
writeFileSync(secondRootFile, "-- allium: 3\n");
const secondRootInvalid = path.join(secondRoot, "broken.allium");
writeFileSync(secondRootInvalid, "this is not valid allium\n");

// Symlink inside the project pointing to a file outside it
const symlinkFile = path.join(projectRoot, "linked.allium");
symlinkSync(outsideFile, symlinkFile);

const claudeEnv = { CLAUDE_PROJECT_ROOT: projectRoot };

// --- Claude Code format: { tool_input: { file_path } } ---

console.log("Claude Code — early exit:");

assert(
  "missing file_path skipped",
  run({ tool_input: {} }, claudeEnv).status,
  0,
);

assert(
  "non-.allium extension skipped",
  run({ tool_input: { file_path: path.join(projectRoot, "readme.md") } }, claudeEnv).status,
  0,
);

assert(
  "non-existent .allium file skipped",
  run({ tool_input: { file_path: path.join(projectRoot, "ghost.allium") } }, claudeEnv).status,
  0,
);

console.log("\nClaude Code — path boundary:");

assert(
  "file outside project root rejected",
  run({ tool_input: { file_path: outsideFile } }, claudeEnv).status,
  0,
);

assert(
  "path traversal rejected",
  run({ tool_input: { file_path: path.join(projectRoot, "..", "etc", "passwd.allium") } }, claudeEnv).status,
  0,
);

assert(
  "prefix confusion rejected",
  run({ tool_input: { file_path: projectRoot + "other/file.allium" } }, claudeEnv).status,
  0,
);

assert(
  "symlink escaping project rejected",
  run({ tool_input: { file_path: symlinkFile } }, claudeEnv).status,
  0,
);

console.log("\nClaude Code — accepted:");

assert(
  "valid file at project root level",
  run({ tool_input: { file_path: validFile } }, claudeEnv).status,
  0,
);

assert(
  "valid file in nested subdirectory",
  run({ tool_input: { file_path: nestedFile } }, claudeEnv).status,
  0,
);

const invalidResult = run({ tool_input: { file_path: invalidFile } }, claudeEnv);
assert(
  "invalid file reaches checker (exit 1)",
  invalidResult.status,
  1,
);

assert(
  "checker diagnostics forwarded to stderr",
  invalidResult.stderr.length > 0,
  true,
);

console.log("\nClaude Code — resilience:");

assert(
  "invalid CLAUDE_PROJECT_ROOT exits cleanly",
  run({ tool_input: { file_path: validFile } }, { CLAUDE_PROJECT_ROOT: "/nonexistent/path" }).status,
  0,
);

// --- Cursor format: { file_path, workspace_roots } ---

console.log("\nCursor — early exit:");

assert(
  "missing file_path skipped",
  run({ workspace_roots: [projectRoot] }).status,
  0,
);

assert(
  "non-.allium extension skipped",
  run({ file_path: path.join(projectRoot, "readme.md"), workspace_roots: [projectRoot] }).status,
  0,
);

assert(
  "non-existent .allium file skipped",
  run({ file_path: path.join(projectRoot, "ghost.allium"), workspace_roots: [projectRoot] }).status,
  0,
);

console.log("\nCursor — path boundary:");

assert(
  "file outside workspace roots rejected",
  run({ file_path: outsideFile, workspace_roots: [projectRoot] }).status,
  0,
);

assert(
  "symlink escaping workspace rejected",
  run({ file_path: symlinkFile, workspace_roots: [projectRoot] }).status,
  0,
);

console.log("\nCursor — accepted:");

assert(
  "valid file at workspace root level",
  run({ file_path: validFile, workspace_roots: [projectRoot] }).status,
  0,
);

assert(
  "valid file in nested subdirectory",
  run({ file_path: nestedFile, workspace_roots: [projectRoot] }).status,
  0,
);

const cursorInvalidResult = run({ file_path: invalidFile, workspace_roots: [projectRoot] });
assert(
  "invalid file reaches checker (exit 1)",
  cursorInvalidResult.status,
  1,
);

assert(
  "checker diagnostics forwarded to stderr",
  cursorInvalidResult.stderr.length > 0,
  true,
);

console.log("\nCursor — resilience:");

assert(
  "missing workspace_roots falls back to cwd",
  run({ file_path: validFile }).status,
  0,
);

assert(
  "empty workspace_roots falls back to cwd",
  run({ file_path: validFile, workspace_roots: [] }).status,
  0,
);

// --- Windsurf format: { tool_info: { file_path }, ... } ---
// Windsurf sends file_path inside tool_info. Working directory defaults to
// workspace root, so no workspace_roots equivalent — cwd is the fallback.

console.log("\nWindsurf — early exit:");

assert(
  "missing tool_info.file_path skipped",
  run({ tool_info: {} }).status,
  0,
);

assert(
  "non-.allium extension skipped",
  run({ tool_info: { file_path: path.join(projectRoot, "readme.md") } }, claudeEnv).status,
  0,
);

console.log("\nWindsurf — accepted:");

assert(
  "valid file via tool_info.file_path",
  run({ tool_info: { file_path: validFile } }, claudeEnv).status,
  0,
);

const windsurfInvalidResult = run({ tool_info: { file_path: invalidFile } }, claudeEnv);
assert(
  "invalid file via tool_info.file_path reaches checker",
  windsurfInvalidResult.status,
  1,
);

// --- Format precedence ---

console.log("\nFormat precedence:");

assert(
  "tool_input.file_path wins over top-level file_path",
  run({ tool_input: { file_path: invalidFile }, file_path: validFile, workspace_roots: [projectRoot] }, claudeEnv).status,
  1,
);

assert(
  "tool_input.file_path wins over tool_info.file_path",
  run({ tool_input: { file_path: invalidFile }, tool_info: { file_path: validFile } }, claudeEnv).status,
  1,
);

assert(
  "top-level file_path used when tool_input has no file_path",
  run({ tool_input: {}, file_path: invalidFile, workspace_roots: [projectRoot] }).status,
  1,
);

assert(
  "tool_info.file_path used when tool_input and file_path absent",
  run({ tool_info: { file_path: invalidFile } }, claudeEnv).status,
  1,
);

// --- Multiple workspace roots ---

console.log("\nMultiple workspace roots:");

assert(
  "file in first workspace root accepted",
  run({ file_path: validFile, workspace_roots: [projectRoot, secondRoot] }).status,
  0,
);

assert(
  "file in second workspace root accepted",
  run({ file_path: secondRootFile, workspace_roots: [projectRoot, secondRoot] }).status,
  0,
);

const secondRootInvalidResult = run({ file_path: secondRootInvalid, workspace_roots: [projectRoot, secondRoot] });
assert(
  "invalid file in second workspace root reaches checker",
  secondRootInvalidResult.status,
  1,
);

assert(
  "file outside all workspace roots rejected",
  run({ file_path: outsideFile, workspace_roots: [projectRoot, secondRoot] }).status,
  0,
);

// --- Root precedence ---
// Use invalid files so exit 1 = checker ran (accepted), exit 0 = rejected at boundary.

console.log("\nRoot precedence:");

assert(
  "file in CLAUDE_PROJECT_ROOT accepted even when workspace_roots points elsewhere",
  run({ file_path: invalidFile, workspace_roots: [outsideDir] }, claudeEnv).status,
  1,
);

assert(
  "file in workspace_roots but not CLAUDE_PROJECT_ROOT also accepted (multi-root)",
  run({ file_path: outsideFile, workspace_roots: [outsideDir] }, claudeEnv).status,
  0,
);

// outsideFile is valid allium, so exit 0 above could be acceptance + valid check.
// Use a dedicated invalid file outside the project root to distinguish.
const outsideInvalid = path.join(outsideDir, "outside-bad.allium");
writeFileSync(outsideInvalid, "this is not valid allium\n");

assert(
  "invalid file in workspace_roots reaches checker when CLAUDE_PROJECT_ROOT also set",
  run({ file_path: outsideInvalid, workspace_roots: [outsideDir] }, claudeEnv).status,
  1,
);

// --- Malformed input ---

console.log("\nMalformed input:");

function runRaw(rawStdin, env = {}) {
  try {
    execFileSync("node", [hook], {
      input: rawStdin,
      encoding: "utf-8",
      stdio: ["pipe", "pipe", "pipe"],
      env: { ...process.env, ...env },
    });
    return { status: 0, stderr: "" };
  } catch (e) {
    return { status: e.status, stderr: e.stderr || "" };
  }
}

assert(
  "invalid JSON exits cleanly",
  runRaw("{not json}", claudeEnv).status,
  0,
);

assert(
  "empty stdin exits cleanly",
  runRaw("", claudeEnv).status,
  0,
);

// --- Root prefix confusion ---

console.log("\nRoot prefix confusion:");

// Create /tmp/allium-hook-prefix- and /tmp/allium-hook-prefix-XYZ so one is a
// string prefix of the other (before the path separator).
const prefixBase = mkdtempSync(path.join(tmpdir(), "allium-hook-prefix-"));
const prefixExtended = mkdtempSync(path.join(tmpdir(), "allium-hook-prefix-"));
const prefixBaseFile = path.join(prefixBase, "a.allium");
writeFileSync(prefixBaseFile, "-- allium: 3\n");
const prefixExtendedFile = path.join(prefixExtended, "b.allium");
writeFileSync(prefixExtendedFile, "-- allium: 3\n");

assert(
  "file in root A not accepted under root B when A is a string prefix of B",
  run({ file_path: prefixBaseFile, workspace_roots: [prefixExtended] }).status,
  0,
);

assert(
  "file in root B not accepted under root A when A is a string prefix of B",
  run({ file_path: prefixExtendedFile, workspace_roots: [prefixBase] }).status,
  0,
);

assert(
  "both roots present, file in A accepted",
  run({ file_path: prefixBaseFile, workspace_roots: [prefixBase, prefixExtended] }).status,
  0,
);

assert(
  "both roots present, file in B accepted",
  run({ file_path: prefixExtendedFile, workspace_roots: [prefixBase, prefixExtended] }).status,
  0,
);

// --- Trailing slash on roots ---

console.log("\nTrailing slash on roots:");

assert(
  "workspace_root with trailing slash still accepts file",
  run({ file_path: validFile, workspace_roots: [projectRoot + "/"] }).status,
  0,
);

assert(
  "CLAUDE_PROJECT_ROOT with trailing slash still accepts file",
  run({ tool_input: { file_path: validFile } }, { CLAUDE_PROJECT_ROOT: projectRoot + "/" }).status,
  0,
);

assert(
  "workspace_root with trailing slash still rejects outside file",
  run({ file_path: outsideFile, workspace_roots: [projectRoot + "/"] }).status,
  0,
);

// --- Empty string CLAUDE_PROJECT_ROOT ---

console.log("\nEmpty CLAUDE_PROJECT_ROOT:");

assert(
  "empty string CLAUDE_PROJECT_ROOT falls back to workspace_roots",
  run({ file_path: validFile, workspace_roots: [projectRoot] }, { CLAUDE_PROJECT_ROOT: "" }).status,
  0,
);

assert(
  "empty string CLAUDE_PROJECT_ROOT without workspace_roots falls back to cwd",
  run({ file_path: validFile }, { CLAUDE_PROJECT_ROOT: "" }).status,
  0,
);

// --- All roots unresolvable ---

console.log("\nAll roots unresolvable:");

assert(
  "all workspace_roots invalid exits cleanly",
  run({ file_path: validFile, workspace_roots: ["/nonexistent/a", "/nonexistent/b"] }).status,
  0,
);

assert(
  "CLAUDE_PROJECT_ROOT and workspace_roots all invalid exits cleanly",
  run(
    { file_path: validFile, workspace_roots: ["/nonexistent/a"] },
    { CLAUDE_PROJECT_ROOT: "/nonexistent/b" },
  ).status,
  0,
);

// --- Symlinked workspace root ---

console.log("\nSymlinked workspace root:");

const symlinkRoot = path.join(outsideDir, "link-to-project");
symlinkSync(projectRoot, symlinkRoot);

assert(
  "file accepted when workspace_root is a symlink to the real root",
  run({ file_path: validFile, workspace_roots: [symlinkRoot] }).status,
  0,
);

assert(
  "file outside symlinked root still rejected",
  run({ file_path: outsideFile, workspace_roots: [symlinkRoot] }).status,
  0,
);

// --- Spaces and special characters in paths ---

console.log("\nSpecial characters in paths:");

const spacesDir = mkdtempSync(path.join(tmpdir(), "allium hook spaces-"));
const spacesFile = path.join(spacesDir, "my spec.allium");
writeFileSync(spacesFile, "-- allium: 3\n");
const spacesInvalid = path.join(spacesDir, "my broken spec.allium");
writeFileSync(spacesInvalid, "this is not valid allium\n");

assert(
  "file with spaces in path accepted",
  run({ file_path: spacesFile, workspace_roots: [spacesDir] }).status,
  0,
);

const spacesInvalidResult = run({ file_path: spacesInvalid, workspace_roots: [spacesDir] });
assert(
  "invalid file with spaces in path reaches checker",
  spacesInvalidResult.status,
  1,
);

const unicodeDir = mkdtempSync(path.join(tmpdir(), "allium-hök-ünïcödé-"));
const unicodeFile = path.join(unicodeDir, "spëc.allium");
writeFileSync(unicodeFile, "-- allium: 3\n");

assert(
  "file with unicode in path accepted",
  run({ file_path: unicodeFile, workspace_roots: [unicodeDir] }).status,
  0,
);

// --- Non-string file_path ---

console.log("\nNon-string file_path:");

assert(
  "numeric file_path exits cleanly",
  run({ file_path: 42, workspace_roots: [projectRoot] }).status,
  0,
);

assert(
  "boolean file_path exits cleanly",
  run({ file_path: true, workspace_roots: [projectRoot] }).status,
  0,
);

assert(
  "null file_path exits cleanly",
  run({ file_path: null, workspace_roots: [projectRoot] }).status,
  0,
);

assert(
  "array file_path exits cleanly",
  run({ file_path: [validFile], workspace_roots: [projectRoot] }).status,
  0,
);

assert(
  "numeric tool_input.file_path exits cleanly",
  run({ tool_input: { file_path: 99 } }, claudeEnv).status,
  0,
);

// --- Non-string workspace_roots entries ---

console.log("\nNon-string workspace_roots entries:");

assert(
  "numeric workspace_root skipped, valid root still works",
  run({ file_path: validFile, workspace_roots: [42, projectRoot] }).status,
  0,
);

assert(
  "null workspace_root skipped, valid root still works",
  run({ file_path: validFile, workspace_roots: [null, projectRoot] }).status,
  0,
);

assert(
  "all non-string workspace_roots exits cleanly",
  run({ file_path: validFile, workspace_roots: [42, true, null] }).status,
  0,
);

// --- workspace_roots not an array ---

console.log("\nworkspace_roots not an array:");

assert(
  "string workspace_roots exits cleanly",
  run({ file_path: validFile, workspace_roots: projectRoot }).status,
  0,
);

assert(
  "numeric workspace_roots exits cleanly",
  run({ file_path: validFile, workspace_roots: 42 }).status,
  0,
);

assert(
  "boolean workspace_roots exits cleanly",
  run({ file_path: validFile, workspace_roots: true }).status,
  0,
);

// --- Non-object tool_input ---

console.log("\nNon-object tool_input:");

assert(
  "string tool_input exits cleanly",
  run({ tool_input: "hello" }, claudeEnv).status,
  0,
);

assert(
  "numeric tool_input exits cleanly",
  run({ tool_input: 42 }, claudeEnv).status,
  0,
);

assert(
  "null tool_input exits cleanly",
  run({ tool_input: null }, claudeEnv).status,
  0,
);

// --- Empty string file_path ---

console.log("\nEmpty string file_path:");

assert(
  "empty string file_path exits cleanly",
  run({ file_path: "", workspace_roots: [projectRoot] }).status,
  0,
);

assert(
  "empty string tool_input.file_path exits cleanly",
  run({ tool_input: { file_path: "" } }, claudeEnv).status,
  0,
);

// --- file_path equals root directory ---

console.log("\nfile_path equals root:");

// Create a directory that ends in .allium so it passes the extension check
const rootAsFile = mkdtempSync(path.join(tmpdir(), "allium-hook-rootdir-"));
const alliumDir = path.join(rootAsFile, "specs.allium");
mkdirSync(alliumDir);

assert(
  "file_path that is a directory exits cleanly",
  run({ file_path: alliumDir, workspace_roots: [rootAsFile] }).status,
  0,
);

assert(
  "file_path equal to workspace root exits cleanly",
  run({ file_path: rootAsFile + path.sep + "test.allium", workspace_roots: [rootAsFile] }).status,
  0,
);

// --- use paths ---

console.log("\nuse paths:");

const importRoot = mkdtempSync(path.join(tmpdir(), "allium-hook-imports-"));

function writeSpec(name, ...lines) {
  const file = path.join(importRoot, name);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, ["-- allium: 3", "", ...lines, ""].join("\n"));
  return file;
}

function edit(file) {
  return run({ file_path: file, workspace_roots: [importRoot] });
}

// A spec that uses `type` from the file at `usePath` and has no findings of its own.
function importing(usePath, type) {
  return [
    `use "${usePath}" as lib`,
    `entity Order { total: lib/${type} }`,
    "rule OrderShipped {",
    "    when: order: Order.created",
    "    ensures: OrderShipped(total: order.total)",
    "}",
  ];
}

writeSpec("shared/money.allium", "value Money { cents: Integer }");
const importResult = edit(writeSpec("specs/shop.allium", ...importing("../shared/money.allium", "Money")));
assert("use path to an existing file passes (exit 0)", importResult.status, 0);
assert("use path to an existing file emits nothing", importResult.stderr, "");

// Both files have an unused entity, so both have a finding.
const noisyImport = writeSpec("shared/noisy.allium", "value Money { cents: Integer }", "entity UnusedImport { a: String }");
assert("the imported file has a finding of its own", edit(noisyImport).stderr.includes("UnusedImport"), true);
assert(
  "findings in an imported file are ignored (exit 0)",
  edit(writeSpec("specs/clean.allium", ...importing("../shared/noisy.allium", "Money"))).status,
  0,
);
const ownFinding = edit(
  writeSpec("specs/own.allium", ...importing("../shared/noisy.allium", "Money"), "entity UnusedLocal { a: String }"),
);
assert("findings in the edited file still reported (exit 1)", ownFinding.status, 1);
assert("report names the edited file's finding", ownFinding.stderr.includes("UnusedLocal"), true);
assert("report leaves out the imported file's finding", ownFinding.stderr.includes("UnusedImport"), false);

// first -> second -> third -> first. Only third uses first's Money, so without
// the whole chain the checker would call it unused.
const cycleStart = writeSpec("cycle/first.allium", 'use "./second.allium" as second', "value Money { cents: Integer }");
writeSpec("cycle/second.allium", 'use "./third.allium" as third');
writeSpec("cycle/third.allium", ...importing("./first.allium", "Money"));
const cycleResult = edit(cycleStart);
assert("imports are followed transitively through a cycle (exit 0)", cycleResult.status, 0);
assert("cycle emits nothing", cycleResult.stderr, "");

const missingImport = edit(
  writeSpec("specs/missing.allium", 'use "../shared/money.allium" as money', 'use "./gone.allium" as gone'),
);
assert("use path to a missing file still reported (exit 1)", missingImport.status, 1);
assert("report names the missing file", missingImport.stderr.includes("./gone.allium"), true);
assert("report leaves out the path that resolves", missingImport.stderr.includes("money.allium"), false);

symlinkSync(outsideFile, path.join(importRoot, "specs", "linked.allium"));
for (const [name, usePath] of [
  ["outside the project", outsideFile],
  ["to a symlink escaping the project", "./linked.allium"],
]) {
  assert(
    `use path ${name} is not followed`,
    edit(writeSpec("specs/escape.allium", `use "${usePath}" as outside`)).stderr.includes("allium.use.unresolvedPath"),
    true,
  );
}

// --- CLI missing: one-time install notice ---
// Force the "binary not found" path by running with a PATH that contains no
// allium, and an isolated XDG_CACHE_HOME so the per-machine marker is hermetic.
// process.execPath is used so node itself resolves without relying on PATH.

console.log("\nCLI missing — one-time install notice:");

const emptyPathDir = mkdtempSync(path.join(tmpdir(), "allium-hook-nopath-"));

function runNoCli(input, extraEnv = {}) {
  try {
    execFileSync(process.execPath, [hook], {
      input: JSON.stringify(input),
      encoding: "utf-8",
      stdio: ["pipe", "pipe", "pipe"],
      env: { ...process.env, PATH: emptyPathDir, ...extraEnv },
    });
    return { status: 0, stderr: "" };
  } catch (e) {
    return { status: e.status, stderr: e.stderr || "" };
  }
}

const noticeCache = mkdtempSync(path.join(tmpdir(), "allium-hook-cache-"));
const noticeEnv = { CLAUDE_PROJECT_ROOT: projectRoot, XDG_CACHE_HOME: noticeCache };

const firstNotice = runNoCli({ tool_input: { file_path: validFile } }, noticeEnv);
assert("first edit with no CLI surfaces notice (exit 1)", firstNotice.status, 1);
assert("notice tells the model to install the CLI", /install/i.test(firstNotice.stderr), true);
assert(
  "notice carries a concrete install command",
  /cargo install allium-cli/.test(firstNotice.stderr),
  true,
);
assert(
  "persisted notice promises it fires only once",
  /only once per machine/.test(firstNotice.stderr),
  true,
);

const secondNotice = runNoCli({ tool_input: { file_path: validFile } }, noticeEnv);
assert("notice fires only once (subsequent edits exit 0)", secondNotice.status, 0);
assert("subsequent edit emits nothing", secondNotice.stderr, "");

// A fresh cache (e.g. another machine) shows the notice again.
const freshCache = mkdtempSync(path.join(tmpdir(), "allium-hook-cache-"));
const freshNotice = runNoCli(
  { tool_input: { file_path: validFile } },
  { CLAUDE_PROJECT_ROOT: projectRoot, XDG_CACHE_HOME: freshCache },
);
assert("notice shows again under a fresh cache (exit 1)", freshNotice.status, 1);

// Scope: the notice must NOT leak onto non-spec edits even when the CLI is
// absent — those exit early, before the checker is ever invoked.
const scopeCache = mkdtempSync(path.join(tmpdir(), "allium-hook-cache-"));

const mdEdit = runNoCli(
  { tool_input: { file_path: path.join(projectRoot, "notes.md") } },
  { CLAUDE_PROJECT_ROOT: projectRoot, XDG_CACHE_HOME: scopeCache },
);
assert("no notice on non-.allium edit when CLI absent (exit 0)", mdEdit.status, 0);
assert("non-.allium edit emits nothing", mdEdit.stderr, "");

const outOfRootEdit = runNoCli(
  { tool_input: { file_path: outsideFile } },
  { CLAUDE_PROJECT_ROOT: projectRoot, XDG_CACHE_HOME: scopeCache },
);
assert("no notice on out-of-root .allium edit when CLI absent (exit 0)", outOfRootEdit.status, 0);
assert("out-of-root edit emits nothing", outOfRootEdit.stderr, "");

// A blocked cache: XDG_CACHE_HOME points at a file, so the per-machine marker
// can't be written. Shared by the fallback and both-unwritable scenarios.
const blockedRoot = mkdtempSync(path.join(tmpdir(), "allium-hook-blocked-"));
const blockedCache = path.join(blockedRoot, "not-a-dir");
writeFileSync(blockedCache, "x\n");

// Fallback: cache unwritable but project root writable → the marker falls back
// to .allium-cli-notice-shown in the project root, so the notice still fires
// only once (per project) and doesn't crash.
const fallbackProject = mkdtempSync(path.join(tmpdir(), "allium-hook-fallback-"));
const fallbackFile = path.join(fallbackProject, "spec.allium");
writeFileSync(fallbackFile, "-- allium: 3\n");
const fallbackEnv = { CLAUDE_PROJECT_ROOT: fallbackProject, XDG_CACHE_HOME: blockedCache };

const fb1 = runNoCli({ tool_input: { file_path: fallbackFile } }, fallbackEnv);
assert("notice shown when cache unwritable, via project fallback (exit 1)", fb1.status, 1);
assert(
  "fallback notice names the project marker file",
  /\.allium-cli-notice-shown/.test(fb1.stderr),
  true,
);
assert(
  "fallback notice does not claim per-machine once-only",
  /only once per machine/.test(fb1.stderr),
  false,
);
assert(
  "project fallback marker file is actually created",
  existsSync(path.join(fallbackProject, ".allium-cli-notice-shown")),
  true,
);
const fb2 = runNoCli({ tool_input: { file_path: fallbackFile } }, fallbackEnv);
assert("project fallback marker suppresses re-firing (exit 0)", fb2.status, 0);
assert("suppressed fallback edit emits nothing", fb2.stderr, "");

// Both unwritable: cache blocked AND project root read-only → no marker can be
// persisted, so the hook hands off to manual install and keeps re-firing.
// (Skipped under root, which bypasses directory permissions.)
const roProject = mkdtempSync(path.join(tmpdir(), "allium-hook-roproj-"));
const roFile = path.join(roProject, "spec.allium");
writeFileSync(roFile, "-- allium: 3\n");
chmodSync(roProject, 0o500);
const runningAsRoot = typeof process.getuid === "function" && process.getuid() === 0;
if (!runningAsRoot) {
  const roEnv = { CLAUDE_PROJECT_ROOT: roProject, XDG_CACHE_HOME: blockedCache };
  const ro1 = runNoCli({ tool_input: { file_path: roFile } }, roEnv);
  assert("notice shown when neither marker can be saved (exit 1)", ro1.status, 1);
  assert(
    "both-unwritable notice tells the user it couldn't be saved",
    /could NOT be saved/.test(ro1.stderr),
    true,
  );
  assert(
    "both-unwritable notice asks the user to confirm self-install",
    /confirm they're happy/.test(ro1.stderr),
    true,
  );
  const ro2 = runNoCli({ tool_input: { file_path: roFile } }, roEnv);
  assert("both-unwritable notice re-fires (exit 1)", ro2.status, 1);
}
chmodSync(roProject, 0o700);

// --- CLI older than the skills expect: one-time update notice ---
// A fake `allium` on PATH reports a chosen version and passes or fails `check`.

console.log("\nCLI older than the skills expect — one-time update notice:");

const minimumVersion = /const MINIMUM_CLI_VERSION = "([^"]+)"/.exec(
  readFileSync(hook, "utf-8"),
)[1];

function fakeCli(version, checkExit = 0) {
  const dir = mkdtempSync(path.join(tmpdir(), "allium-hook-fakecli-"));
  const bin = path.join(dir, "allium");
  writeFileSync(
    bin,
    [
      "#!/bin/sh",
      `if [ "$1" = "--version" ]; then echo "allium ${version} (language versions: 1, 2, 3)"; exit 0; fi`,
      checkExit === 0 ? "exit 0" : `echo '{"diagnostics":["fake finding"]}'; exit ${checkExit}`,
      "",
    ].join("\n"),
  );
  chmodSync(bin, 0o755);
  return dir;
}

function runWithCli(cliDir, cache) {
  try {
    execFileSync(process.execPath, [hook], {
      input: JSON.stringify({ tool_input: { file_path: validFile } }),
      encoding: "utf-8",
      stdio: ["pipe", "pipe", "pipe"],
      env: { ...process.env, PATH: `${cliDir}:/bin:/usr/bin`, CLAUDE_PROJECT_ROOT: projectRoot, XDG_CACHE_HOME: cache },
    });
    return { status: 0, stderr: "" };
  } catch (e) {
    return { status: e.status, stderr: e.stderr || "" };
  }
}

const oldCli = fakeCli("3.5.3");
const oldCache = mkdtempSync(path.join(tmpdir(), "allium-hook-cache-"));
const old1 = runWithCli(oldCli, oldCache);
assert("older CLI surfaces the update notice (exit 1)", old1.status, 1);
assert("notice names the installed version", old1.stderr.includes("version 3.5.3"), true);
assert("notice names the version the skills expect", old1.stderr.includes(`expect ${minimumVersion} or later`), true);
assert("notice carries an update command", /brew upgrade allium|cargo install allium-cli/.test(old1.stderr), true);
assert("notice says not to bend specs to the older CLI", /do not change specs to suit the older CLI/.test(old1.stderr), true);
const old2 = runWithCli(oldCli, oldCache);
assert("update notice fires only once (exit 0)", old2.status, 0);
assert("later edit emits nothing", old2.stderr, "");

const failingOldCli = fakeCli("3.5.3", 1);
const failingCache = mkdtempSync(path.join(tmpdir(), "allium-hook-cache-"));
const fail1 = runWithCli(failingOldCli, failingCache);
assert("older CLI with findings exits 1", fail1.status, 1);
assert("findings are still reported", fail1.stderr.includes("fake finding"), true);
assert("update notice follows the findings", fail1.stderr.indexOf("fake finding") < fail1.stderr.indexOf("expect "), true);

const currentCli = fakeCli(minimumVersion);
const currentCache = mkdtempSync(path.join(tmpdir(), "allium-hook-cache-"));
const current = runWithCli(currentCli, currentCache);
assert("CLI at the minimum version draws no notice (exit 0)", current.status, 0);
assert("CLI at the minimum version emits nothing", current.stderr, "");

const newerCli = fakeCli("99.0.0");
const newer = runWithCli(newerCli, currentCache);
assert("newer CLI draws no notice (exit 0)", newer.status, 0);

const blockedUpdate = runWithCli(oldCli, blockedCache);
assert("unsaveable marker suppresses the update notice (exit 0)", blockedUpdate.status, 0);

for (const dir of [oldCli, oldCache, failingOldCli, failingCache, currentCli, currentCache, newerCli]) {
  rmSync(dir, { recursive: true });
}

// Clean up
rmSync(hermeticCache, { recursive: true });
rmSync(emptyPathDir, { recursive: true });
rmSync(noticeCache, { recursive: true });
rmSync(freshCache, { recursive: true });
rmSync(scopeCache, { recursive: true });
rmSync(blockedRoot, { recursive: true });
rmSync(fallbackProject, { recursive: true });
rmSync(roProject, { recursive: true });
rmSync(projectRoot, { recursive: true });
rmSync(outsideDir, { recursive: true });
rmSync(secondRoot, { recursive: true });
rmSync(prefixBase, { recursive: true });
rmSync(prefixExtended, { recursive: true });
rmSync(spacesDir, { recursive: true });
rmSync(unicodeDir, { recursive: true });
rmSync(rootAsFile, { recursive: true });
rmSync(importRoot, { recursive: true });

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
