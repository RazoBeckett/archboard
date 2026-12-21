import { execFileSync } from "node:child_process";

const legacyStylesheet = "src/styles/styles.css";
const base = resolveBase();
const diff = git(["diff", "--unified=0", "--no-color", base, "--", legacyStylesheet]);

const violations = [];
let newLine = 0;
for (const line of diff.split("\n")) {
  const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
  if (hunk) {
    newLine = Number(hunk[1]);
    continue;
  }
  if (line.startsWith("+++") || line.startsWith("---")) {
    continue;
  }
  if (line.startsWith("+")) {
    const content = line.slice(1);
    if (content.trim()) {
      violations.push(`${legacyStylesheet}:${newLine}: ${content.trim()}`);
    }
    newLine += 1;
  } else if (line.startsWith(" ")) {
    newLine += 1;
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
