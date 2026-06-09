import { execSync } from "child_process";
import { accessSync, constants, existsSync, readFileSync } from "fs";
import { join } from "path";
import type { PackageJson, ScanContext } from "./types.js";

function getCommandVersion(cmd: string): string {
  try {
    return execSync(`${cmd} --version`, { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }).trim().replace(/^v/, "");
  } catch {
    return "unknown";
  }
}

function readPackageJson(cwd: string): PackageJson | null {
  const pkgPath = join(cwd, "package.json");
  if (!existsSync(pkgPath)) return null;
  try {
    return JSON.parse(readFileSync(pkgPath, "utf8")) as PackageJson;
  } catch {
    return null;
  }
}

function detectLockFiles(cwd: string): string[] {
  const candidates = ["package-lock.json", "yarn.lock", "pnpm-lock.yaml", "bun.lockb"];
  return candidates.filter((f) => existsSync(join(cwd, f)));
}

function isNodeModulesWritable(cwd: string): boolean {
  const nmPath = join(cwd, "node_modules");
  if (!existsSync(nmPath)) return true;
  try {
    accessSync(nmPath, constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

export function buildScanContext(cwd: string): ScanContext {
  return {
    cwd,
    packageJson: readPackageJson(cwd),
    nodeVersion: getCommandVersion("node"),
    npmVersion: getCommandVersion("npm"),
    lockFiles: detectLockFiles(cwd),
    hasNodeModules: existsSync(join(cwd, "node_modules")),
    nodeModulesWritable: isNodeModulesWritable(cwd),
  };
}
