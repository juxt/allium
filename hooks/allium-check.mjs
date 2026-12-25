import { execFileSync } from "child_process";
import { realpathSync, statSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { homedir } from "os";
import path from "path";

process.on("uncaughtException", () => process.exit(0));

// Per-machine marker recording that the install notice has been shown once.
// Lives in the user's cache dir so it spans every project and every spec on
// this machine — once installed, the CLI is on PATH for all of them anyway.
function installNoticeMarkerPath() {
  const cacheHome = process.env.XDG_CACHE_HOME || path.join(homedir(), ".cache");
  return path.join(cacheHome, "allium", "cli-install-notice-shown");
}

// Fallback marker in the project root, used when the per-machine cache dir
// isn't writable. Scoped to one project rather than the whole machine, but it
// still stops the notice from re-firing on every edit.
function projectNoticeMarkerPath(projectRoot) {
  return path.join(projectRoot, ".allium-cli-notice-shown");
}

function markerExists(p) {
  try {
    return existsSync(p);
  } catch {
    return false;
  }
}

function persistMarker(p) {
  try {
    mkdirSync(path.dirname(p), { recursive: true });
    writeFileSync(p, "Allium CLI install notice shown.\n");
    return true;
  } catch {
    return false;
  }
}

function installCommandFor(platform) {
  if (platform === "darwin") {
    return "brew tap juxt/allium && brew install allium   (or: cargo install allium-cli)";
  }
  if (platform === "win32") {
    return "cargo install allium-cli";
  }
  return "cargo install allium-cli   (or, with Homebrew: brew tap juxt/allium && brew install allium)";
}

// On the first .allium edit where the CLI is absent, surface a one-time notice
// instructing the model to offer to install it. Returns true if the notice was
// emitted (caller should exit non-zero so the hook framework forwards stderr to
// the model), false if it was already shown before (caller should exit cleanly).
function showInstallNoticeOnce(projectRoot) {
  const cacheMarker = installNoticeMarkerPath();
  const projectMarker = projectNoticeMarkerPath(projectRoot);

  // If either marker is already present, the user has been notified before.
  if (markerExists(cacheMarker) || markerExists(projectMarker)) return false;

  // Persist the per-machine marker first; if its cache dir isn't writable, fall
  // back to a marker in the project root. Knowing which (if any) succeeded lets
  // the notice tell the user, honestly, whether it will recur.
  let savedTo = null;
  if (persistMarker(cacheMarker)) savedTo = "cache";
  else if (persistMarker(projectMarker)) savedTo = "project";

  const command = installCommandFor(process.platform);
  const lines = [
    "Allium CLI not found on PATH — this spec is NOT being formally checked.",
    "",
    "The CLI (`allium check` / `allium analyse`) adds structural verification the",
    "language model can't do reliably alone: tracing data flow across rules, proving",
    "every entity lifecycle can reach a terminal state, and spotting dead ends. With",
    "it installed, every .allium edit is checked and the results feed back into the",
    "conversation, producing more correct and complete specs.",
    "",
    "ACTION: Offer to install it for the user now. If they agree, first check the",
    "relevant package manager exists, then run the command below.",
    "",
    `  Suggested command for this machine (platform: ${process.platform}):`,
    `    ${command}`,
    "  More detail: https://github.com/juxt/allium-tools — make sure the `allium`",
    "  binary ends up on your PATH after installing.",
  ];

  if (savedTo === "cache") {
    lines.push(
      "",
      "This notice fires only once per machine, so do not raise it again afterwards.",
    );
  } else if (savedTo === "project") {
    lines.push(
      "",
      "NOTE: the per-machine marker couldn't be written, so this has been recorded",
      `in the project instead (${projectMarker}). The notice won't fire again for`,
      "this project; let the user know they may want to add that file to .gitignore.",
    );
  } else {
    // Neither marker could be saved, so the hook can't remember it has notified
    // the user. Be upfront about that and hand off to manual install.
    lines.push(
      "",
      "NOTE: the notice marker could NOT be saved — neither the per-machine cache",
      `nor the project root (${projectRoot}) is writable — so this would otherwise`,
      "reappear on every .allium edit. Tell the user this directly, share the manual",
      "install steps above, and ask them to confirm they're happy to install the CLI",
      "themselves. Once they confirm, continue with their task without blocking, and",
      "treat the missing CLI as an acknowledged limitation rather than re-raising it",
      "each edit until the `allium` binary is on PATH.",
    );
  }

  process.stderr.write(lines.join("\n") + "\n");
  return true;
}

// The oldest CLI whose language matches these skills. Raise it when the skills
// start teaching something an older CLI would check differently, and release
// the CLI first.
const MINIMUM_CLI_VERSION = "3.9.0";

function parseVersion(text) {
  const m = /(\d+)\.(\d+)\.(\d+)/.exec(text || "");
  return m ? m.slice(1, 4).map(Number) : null;
}

function isOlder(a, b) {
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] < b[i];
  }
  return false;
}

function updateCommandFor(platform) {
  if (platform === "darwin") {
    return "brew upgrade allium   (or: cargo install allium-cli)";
  }
  return "cargo install allium-cli   (or, with Homebrew: brew upgrade allium)";
}

// Once per machine and minimum version: if the installed CLI is older than the
// skills expect, return a notice telling the model so, otherwise "". Without
// it, the checker and the skills disagree with no explanation: an older CLI
// misses checks the skills rely on, and the skills may teach forms it treats
// differently. If the marker can't be saved, say nothing rather than repeat
// the notice on every edit.
function updateNoticeOnce() {
  const cacheHome = process.env.XDG_CACHE_HOME || path.join(homedir(), ".cache");
  const marker = path.join(cacheHome, "allium", `cli-update-notice-${MINIMUM_CLI_VERSION}`);
  if (markerExists(marker)) return "";
  let installed;
  try {
    installed = execFileSync("allium", ["--version"], { encoding: "utf-8", stdio: "pipe" });
  } catch {
    return "";
  }
  const version = parseVersion(installed);
  const minimum = parseVersion(MINIMUM_CLI_VERSION);
  if (!version || !isOlder(version, minimum)) return "";
  if (!persistMarker(marker)) return "";
  return [
    `The Allium CLI on PATH is version ${version.join(".")}, but these Allium skills`,
    `expect ${MINIMUM_CLI_VERSION} or later. Specs are still checked, but this CLI predates`,
    "recent language changes, so its findings may not match the skills' guidance:",
    "it may miss checks the skills rely on, or treat a newer form differently.",
    "",
    "ACTION: Tell the user once and offer to update it. Carry on with their task",
    "either way, and do not change specs to suit the older CLI.",
    "",
    `  Suggested command for this machine (platform: ${process.platform}):`,
    `    ${updateCommandFor(process.platform)}`,
    "",
    "This notice fires only once per machine, so do not raise it again afterwards.",
  ].join("\n") + "\n";
}

function rootContaining(file, roots) {
  return roots.find((root) => file.startsWith(root + path.sep));
}

// The .allium files that `file` reaches through its `use` lines, directly or
// through other imports. `allium check` resolves a `use` path only against the
// files it is given, so these have to be passed along with the edited file. A
// path that is missing or outside the project is left for the checker to report.
function importsOf(file, roots) {
  const files = new Set([file]);
  // Files added during the loop are visited too, each one once.
  for (const current of files) {
    let source;
    try {
      source = readFileSync(current, "utf-8");
    } catch {
      continue;
    }
    for (const [, usePath] of source.matchAll(/^[ \t]*use\s+"([^"\n]+)"/gm)) {
      if (path.extname(usePath) !== ".allium") continue;
      try {
        const target = realpathSync(path.resolve(path.dirname(current), usePath));
        if (statSync(target).isFile() && rootContaining(target, roots)) files.add(target);
      } catch {
        // Skip missing files.
      }
    }
  }
  files.delete(file);
  return [...files];
}

// Check `file` together with its imports. Throws like execFileSync when `file`
// has findings, with only its own report in stdout. Findings in the imports are
// ignored: they aren't about this edit.
function checkSpec(file, imports) {
  try {
    execFileSync("allium", ["check", file, ...imports], {
      encoding: "utf-8",
      stdio: "pipe",
    });
  } catch (e) {
    // The checker prints one indented JSON report per file.
    for (const text of (e.stdout || "").split(/(?<=^\})\n/m)) {
      let report;
      try {
        report = JSON.parse(text);
      } catch {
        continue;
      }
      if (report.spec_file !== file) continue;
      if (report.diagnostics.every((d) => d.severity === "info")) return;
      e.stdout = text + "\n";
      break;
    }
    throw e;
  }
}

let data = "";
for await (const chunk of process.stdin) {
  data += chunk;
}

let input;
try {
  input = JSON.parse(data);
} catch {
  process.exit(0);
}
// Claude Code sends { tool_input: { file_path } };
// Cursor sends { file_path, workspace_roots };
// Windsurf sends { tool_info: { file_path } }.
const filePath = input.tool_input?.file_path ?? input.file_path ?? input.tool_info?.file_path;

if (typeof filePath !== "string" || path.extname(filePath) !== ".allium") {
  process.exit(0);
}

let resolved;
try {
  resolved = realpathSync(filePath);
  if (!statSync(resolved).isFile()) process.exit(0);
} catch {
  process.exit(0);
}

// Claude Code sets CLAUDE_PROJECT_ROOT; Cursor provides workspace_roots in the payload.
const payloadRoots = Array.isArray(input.workspace_roots) ? input.workspace_roots : [];
const roots = [process.env.CLAUDE_PROJECT_ROOT, ...payloadRoots].filter(Boolean);
if (roots.length === 0) roots.push(process.cwd());

const resolvedRoots = [];
for (const r of roots) {
  try {
    resolvedRoots.push(realpathSync(r));
  } catch {
    // Skip unresolvable roots.
  }
}
const projectRoot = rootContaining(resolved, resolvedRoots);
if (!projectRoot) {
  process.exit(0);
}

const updateNotice = updateNoticeOnce();

try {
  checkSpec(resolved, importsOf(resolved, resolvedRoots));
  if (updateNotice) {
    process.stderr.write(updateNotice);
    process.exit(1);
  }
} catch (e) {
  if (e.code === "ENOENT") {
    // The allium binary isn't installed. Show the install notice once (per
    // machine, or per project if the cache dir isn't writable); exit non-zero
    // only when we actually emitted it so the model sees it.
    process.exit(showInstallNoticeOnce(projectRoot) ? 1 : 0);
  }
  // Write checker diagnostics to stderr — the hook framework
  // surfaces stderr to the model on non-zero exit.
  const output = (e.stderr || "") + (e.stdout || "");
  if (output) {
    process.stderr.write(output);
  }
  if (updateNotice) {
    process.stderr.write((output ? "\n" : "") + updateNotice);
  }
  process.exit(1);
}
