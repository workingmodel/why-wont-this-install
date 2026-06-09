import { existsSync } from "fs";
import { join } from "path";
import type { Finding, ScanContext } from "./types.js";

function parseVersionRange(range: string): { major: number; minor: number; patch: number } | null {
  const clean = range.replace(/^[^0-9]*/, "").split(/[-+]/)[0] ?? "";
  const parts = clean.split(".").map(Number);
  if (parts.some(isNaN)) return null;
  return { major: parts[0] ?? 0, minor: parts[1] ?? 0, patch: parts[2] ?? 0 };
}

function versionSatisfies(actual: string, required: string): boolean {
  if (actual === "unknown") return true;

  const op = required.match(/^(>=|<=|>|<|~|\^|=)/)?.[1] ?? ">=";
  const reqParsed = parseVersionRange(required);
  const actParsed = parseVersionRange(actual);
  if (!reqParsed || !actParsed) return true;

  const cmp =
    actParsed.major !== reqParsed.major
      ? actParsed.major - reqParsed.major
      : actParsed.minor !== reqParsed.minor
        ? actParsed.minor - reqParsed.minor
        : actParsed.patch - reqParsed.patch;

  if (op === ">=" || op === "^" || op === "~") return cmp >= 0;
  if (op === ">") return cmp > 0;
  if (op === "<=") return cmp <= 0;
  if (op === "<") return cmp < 0;
  return cmp === 0;
}

function checkEngines(ctx: ScanContext): Finding[] {
  const findings: Finding[] = [];
  const engines = ctx.packageJson?.engines;
  if (!engines) return findings;

  if (engines.node && ctx.nodeVersion !== "unknown") {
    if (!versionSatisfies(ctx.nodeVersion, engines.node)) {
      findings.push({
        severity: "error",
        category: "Engine mismatch",
        message: `Your Node version (${ctx.nodeVersion}) doesn't satisfy the required range: ${engines.node}`,
        fix: `Install Node ${engines.node} via nvm: \`nvm install ${engines.node.replace(/[^0-9.]/g, "")}\``,
      });
    }
  }

  if (engines.npm && ctx.npmVersion !== "unknown") {
    if (!versionSatisfies(ctx.npmVersion, engines.npm)) {
      findings.push({
        severity: "error",
        category: "Engine mismatch",
        message: `Your npm version (${ctx.npmVersion}) doesn't satisfy the required range: ${engines.npm}`,
        fix: `Update npm: \`npm install -g npm@${engines.npm.replace(/[^0-9.]/g, "")}\``,
      });
    }
  }

  return findings;
}

function checkLockfileConflicts(ctx: ScanContext): Finding[] {
  const findings: Finding[] = [];

  if (ctx.lockFiles.length > 1) {
    const managers = ctx.lockFiles.map((f) => {
      if (f === "package-lock.json") return "npm";
      if (f === "yarn.lock") return "yarn";
      if (f === "pnpm-lock.yaml") return "pnpm";
      if (f === "bun.lockb") return "bun";
      return f;
    });

    findings.push({
      severity: "error",
      category: "Conflicting lock files",
      message: `Multiple lock files found: ${ctx.lockFiles.join(", ")}. This means ${managers.join(" and ")} have both touched this project.`,
      fix: `Pick one package manager and delete the other lock file(s). If using npm: \`rm yarn.lock pnpm-lock.yaml bun.lockb\` then \`npm install\`.`,
    });
  }

  const hasYarnLock = ctx.lockFiles.includes("yarn.lock");
  const hasPnpmLock = ctx.lockFiles.includes("pnpm-lock.yaml");
  const hasNpmLock = ctx.lockFiles.includes("package-lock.json");

  if (hasYarnLock && !existsSync(join(ctx.cwd, "node_modules", ".yarn-integrity"))) {
    if (!ctx.hasNodeModules) {
      findings.push({
        severity: "info",
        category: "Package manager hint",
        message: "yarn.lock found but node_modules is missing.",
        fix: "Run `yarn install` instead of `npm install`.",
      });
    }
  }

  if (hasPnpmLock && !existsSync(join(ctx.cwd, "node_modules", ".modules.yaml"))) {
    if (!ctx.hasNodeModules) {
      findings.push({
        severity: "info",
        category: "Package manager hint",
        message: "pnpm-lock.yaml found but node_modules is missing.",
        fix: "Run `pnpm install` instead of `npm install`.",
      });
    }
  }

  if (hasNpmLock) {
    const lockPath = join(ctx.cwd, "package-lock.json");
    try {
      const lock = JSON.parse(require("fs").readFileSync(lockPath, "utf8"));
      const lockfileVersion: number = lock.lockfileVersion ?? 1;
      const npmMajor = parseInt(ctx.npmVersion.split(".")[0] ?? "0", 10);
      if (lockfileVersion >= 3 && npmMajor < 7) {
        findings.push({
          severity: "error",
          category: "Lock file version mismatch",
          message: `package-lock.json is lockfileVersion ${lockfileVersion} (requires npm 7+) but you're running npm ${ctx.npmVersion}.`,
          fix: "Update npm: `npm install -g npm@latest`",
        });
      }
    } catch {
      // unreadable lock file
      findings.push({
        severity: "warning",
        category: "Corrupted lock file",
        message: "package-lock.json exists but could not be parsed.",
        fix: "Delete it and reinstall: `rm package-lock.json && npm install`",
      });
    }
  }

  return findings;
}

function checkPermissions(ctx: ScanContext): Finding[] {
  const findings: Finding[] = [];

  if (!ctx.nodeModulesWritable) {
    findings.push({
      severity: "error",
      category: "Permission error",
      message: "node_modules exists but is not writable by the current user.",
      fix: "Fix ownership: `sudo chown -R $(whoami) node_modules` — or delete and reinstall.",
    });
  }

  return findings;
}

function checkPlatform(ctx: ScanContext): Finding[] {
  const findings: Finding[] = [];
  const pkg = ctx.packageJson;
  if (!pkg) return findings;

  const currentPlatform = process.platform;
  const currentArch = process.arch;

  if (pkg.os && pkg.os.length > 0) {
    const blocked = pkg.os.filter((o) => o.startsWith("!")).map((o) => o.slice(1));
    const allowed = pkg.os.filter((o) => !o.startsWith("!"));

    if (blocked.includes(currentPlatform)) {
      findings.push({
        severity: "error",
        category: "Platform mismatch",
        message: `This package explicitly blocks installation on ${currentPlatform}.`,
        fix: "This package is not supported on your OS. Check for an alternative or use a compatible environment.",
      });
    } else if (allowed.length > 0 && !allowed.includes(currentPlatform)) {
      findings.push({
        severity: "error",
        category: "Platform mismatch",
        message: `This package only supports ${allowed.join(", ")} but you're on ${currentPlatform}.`,
        fix: "This package is not supported on your OS. Check for an alternative or use a compatible environment.",
      });
    }
  }

  if (pkg.cpu && pkg.cpu.length > 0) {
    const blocked = pkg.cpu.filter((c) => c.startsWith("!")).map((c) => c.slice(1));
    const allowed = pkg.cpu.filter((c) => !c.startsWith("!"));

    if (blocked.includes(currentArch)) {
      findings.push({
        severity: "error",
        category: "CPU architecture mismatch",
        message: `This package explicitly blocks installation on ${currentArch} architecture.`,
        fix: "Check for an architecture-specific version or use Rosetta (macOS) if applicable.",
      });
    } else if (allowed.length > 0 && !allowed.includes(currentArch)) {
      findings.push({
        severity: "error",
        category: "CPU architecture mismatch",
        message: `This package only supports ${allowed.join(", ")} but you're on ${currentArch}.`,
        fix: "Check for an architecture-specific version or use Rosetta (macOS) if applicable.",
      });
    }
  }

  return findings;
}

function checkRegistry(ctx: ScanContext): Finding[] {
  const findings: Finding[] = [];
  const { existsSync, readFileSync } = require("fs");
  const { join } = require("path");

  const npmrcPaths = [join(ctx.cwd, ".npmrc"), join(process.env["HOME"] ?? "", ".npmrc")];

  let registryUrl = "https://registry.npmjs.org/";
  for (const p of npmrcPaths) {
    if (existsSync(p)) {
      const contents: string = readFileSync(p, "utf8");
      const match = contents.match(/^registry\s*=\s*(.+)$/m);
      if (match?.[1]) {
        registryUrl = match[1].trim();
        break;
      }
    }
  }

  if (!registryUrl.startsWith("https://registry.npmjs.org") && !registryUrl.startsWith("https://registry.yarnpkg.com")) {
    findings.push({
      severity: "warning",
      category: "Custom registry",
      message: `npm is pointed at a custom registry: ${registryUrl}`,
      fix: "If this is a private registry, ensure your auth token is set. If unexpected, reset: `npm config set registry https://registry.npmjs.org/`",
    });
  }

  return findings;
}

function checkMissingPackageJson(ctx: ScanContext): Finding[] {
  if (!ctx.packageJson) {
    return [
      {
        severity: "error",
        category: "No package.json",
        message: "No package.json found in this directory.",
        fix: "Run `npm init -y` to create one, or navigate to the correct project folder.",
      },
    ];
  }
  return [];
}

function checkCorruptNodeModules(ctx: ScanContext): Finding[] {
  const findings: Finding[] = [];
  if (!ctx.hasNodeModules) return findings;

  const { existsSync } = require("fs");
  const { join } = require("path");

  const hasNpmMarker = existsSync(join(ctx.cwd, "node_modules", ".package-lock.json")) ||
    existsSync(join(ctx.cwd, "node_modules", ".modules.yaml"));

  if (!hasNpmMarker && ctx.lockFiles.length > 0) {
    findings.push({
      severity: "warning",
      category: "Possibly incomplete install",
      message: "node_modules exists but is missing the internal npm/pnpm install marker. The last install may have been interrupted.",
      fix: "Delete node_modules and reinstall: `rm -rf node_modules && npm install`",
    });
  }

  return findings;
}

export function analyze(ctx: ScanContext): Finding[] {
  return [
    ...checkMissingPackageJson(ctx),
    ...checkEngines(ctx),
    ...checkLockfileConflicts(ctx),
    ...checkPermissions(ctx),
    ...checkPlatform(ctx),
    ...checkRegistry(ctx),
    ...checkCorruptNodeModules(ctx),
  ];
}
