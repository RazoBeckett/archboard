import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const legacyStylesheet = "src/styles/styles.css";
const base = resolveBase();
// A diff can report additions when many rules with identical declarations are deleted.
// A deletion-only edit preserves the order of all surviving nonblank lines.
const original = git(["show", `${base}:${legacyStylesheet}`]).split(/\r?\n/);
const current = readFileSync(legacyStylesheet, "utf8").split(/\r?\n/);
const violations = [];
let cursor = 0;
for (const [index, line] of current.entries()) {
  if (!line.trim()) {
    continue;
  }
  const match = original.indexOf(line, cursor);
  if (match < 0) {
    violations.push(`${legacyStylesheet}:${index + 1}: ${line.trim()}`);
  } else {
    cursor = match + 1;
  }
}

if (violations.length) {
  process.stderr.write(
    `${legacyStylesheet} is legacy and deletion-only. Style the owning component with Tailwind utilities instead:\n${violations.join("\n")}\n`,
  );
  process.exitCode = 1;
}

function resolveBase() {
  const explicit = process.env.LEGACY_CSS_BASE;
  if (explicit && !/^0+$/.test(explicit) && revExists(explicit)) {
    return explicit;
  }
  for (const ref of ["origin/main", "origin/master", "main", "master"]) {
    const mergeBase = tryGit(["merge-base", "HEAD", ref]);
    if (mergeBase && revExists(mergeBase)) {
      return mergeBase;
    }
  }
  return "HEAD";
}

function revExists(rev) {
  return tryGit(["rev-parse", "--verify", "--quiet", `${rev}^{commit}`]) !== undefined;
}

function tryGit(args) {
  try {
    return execFileSync("git", args, { encoding: "utf8" }).trim();
  } catch {
    return undefined;
  }
}

function git(args) {
  return execFileSync("git", args, { encoding: "utf8" });
}
