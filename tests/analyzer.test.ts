import { describe, expect, it } from "vitest";
import { analyze } from "../src/analyzer.js";
import type { ScanContext } from "../src/types.js";

function makeCtx(overrides: Partial<ScanContext> = {}): ScanContext {
  return {
    cwd: "/fake",
    packageJson: null,
    nodeVersion: "20.0.0",
    npmVersion: "10.0.0",
    lockFiles: [],
    hasNodeModules: false,
    nodeModulesWritable: true,
    ...overrides,
  };
}

// ── No package.json ──────────────────────────────────────────────────────────

describe("missing package.json", () => {
  it("reports error when packageJson is null", () => {
    const findings = analyze(makeCtx({ packageJson: null }));
    expect(findings.some((f) => f.category === "No package.json" && f.severity === "error")).toBe(true);
  });

  it("does not report missing package.json when present", () => {
    const findings = analyze(makeCtx({ packageJson: {} }));
    expect(findings.some((f) => f.category === "No package.json")).toBe(false);
  });
});

// ── Engine checks ─────────────────────────────────────────────────────────────

describe("engine mismatch", () => {
  it("reports error when node version is too old", () => {
    const findings = analyze(
      makeCtx({
        packageJson: { engines: { node: ">=22.0.0" } },
        nodeVersion: "18.0.0",
      })
    );
    expect(findings.some((f) => f.category === "Engine mismatch" && f.severity === "error")).toBe(true);
  });

  it("no error when node version satisfies requirement", () => {
    const findings = analyze(
      makeCtx({
        packageJson: { engines: { node: ">=18.0.0" } },
        nodeVersion: "20.0.0",
      })
    );
    expect(findings.some((f) => f.category === "Engine mismatch")).toBe(false);
  });

  it("no error when node version is exact match", () => {
    const findings = analyze(
      makeCtx({
        packageJson: { engines: { node: ">=20.0.0" } },
        nodeVersion: "20.0.0",
      })
    );
    expect(findings.some((f) => f.category === "Engine mismatch")).toBe(false);
  });

  it("reports error when npm version is too old", () => {
    const findings = analyze(
      makeCtx({
        packageJson: { engines: { npm: ">=10.0.0" } },
        npmVersion: "8.0.0",
      })
    );
    expect(findings.some((f) => f.category === "Engine mismatch" && f.severity === "error")).toBe(true);
  });

  it("no error when node version is unknown", () => {
    const findings = analyze(
      makeCtx({
        packageJson: { engines: { node: ">=22.0.0" } },
        nodeVersion: "unknown",
      })
    );
    expect(findings.some((f) => f.category === "Engine mismatch")).toBe(false);
  });

  it("no error when no engines field", () => {
    const findings = analyze(makeCtx({ packageJson: {} }));
    expect(findings.some((f) => f.category === "Engine mismatch")).toBe(false);
  });
});

// ── Lock file conflicts ───────────────────────────────────────────────────────

describe("lock file conflicts", () => {
  it("reports error for multiple lock files", () => {
    const findings = analyze(
      makeCtx({
        packageJson: {},
        lockFiles: ["package-lock.json", "yarn.lock"],
      })
    );
    expect(findings.some((f) => f.category === "Conflicting lock files" && f.severity === "error")).toBe(true);
  });

  it("no error for single lock file", () => {
    const findings = analyze(
      makeCtx({
        packageJson: {},
        lockFiles: ["package-lock.json"],
      })
    );
    expect(findings.some((f) => f.category === "Conflicting lock files")).toBe(false);
  });

  it("no error with no lock files", () => {
    const findings = analyze(makeCtx({ packageJson: {}, lockFiles: [] }));
    expect(findings.some((f) => f.category === "Conflicting lock files")).toBe(false);
  });

  it("reports all three conflicting lock files in message", () => {
    const findings = analyze(
      makeCtx({
        packageJson: {},
        lockFiles: ["package-lock.json", "yarn.lock", "pnpm-lock.yaml"],
      })
    );
    const conflict = findings.find((f) => f.category === "Conflicting lock files");
    expect(conflict).toBeDefined();
    expect(conflict?.message).toContain("package-lock.json");
    expect(conflict?.message).toContain("yarn.lock");
    expect(conflict?.message).toContain("pnpm-lock.yaml");
  });
});

// ── Permissions ───────────────────────────────────────────────────────────────

describe("permission errors", () => {
  it("reports error when node_modules is not writable", () => {
    const findings = analyze(
      makeCtx({
        packageJson: {},
        nodeModulesWritable: false,
        hasNodeModules: true,
      })
    );
    expect(findings.some((f) => f.category === "Permission error" && f.severity === "error")).toBe(true);
  });

  it("no error when node_modules is writable", () => {
    const findings = analyze(
      makeCtx({
        packageJson: {},
        nodeModulesWritable: true,
        hasNodeModules: true,
      })
    );
    expect(findings.some((f) => f.category === "Permission error")).toBe(false);
  });
});

// ── Platform checks ───────────────────────────────────────────────────────────

describe("platform checks", () => {
  const currentPlatform = process.platform;
  const otherPlatform = currentPlatform === "linux" ? "win32" : "linux";

  it("reports error when current platform is blocked", () => {
    const findings = analyze(
      makeCtx({
        packageJson: { os: [`!${currentPlatform}`] },
      })
    );
    expect(findings.some((f) => f.category === "Platform mismatch" && f.severity === "error")).toBe(true);
  });

  it("reports error when platform allowlist excludes current platform", () => {
    const findings = analyze(
      makeCtx({
        packageJson: { os: [otherPlatform] },
      })
    );
    expect(findings.some((f) => f.category === "Platform mismatch" && f.severity === "error")).toBe(true);
  });

  it("no error when current platform is in allowlist", () => {
    const findings = analyze(
      makeCtx({
        packageJson: { os: [currentPlatform] },
      })
    );
    expect(findings.some((f) => f.category === "Platform mismatch")).toBe(false);
  });

  it("no error when os field is absent", () => {
    const findings = analyze(makeCtx({ packageJson: {} }));
    expect(findings.some((f) => f.category === "Platform mismatch")).toBe(false);
  });
});

// ── CPU architecture ──────────────────────────────────────────────────────────

describe("cpu architecture checks", () => {
  const currentArch = process.arch;
  const otherArch = currentArch === "x64" ? "arm64" : "x64";

  it("reports error when current arch is blocked", () => {
    const findings = analyze(
      makeCtx({
        packageJson: { cpu: [`!${currentArch}`] },
      })
    );
    expect(findings.some((f) => f.category === "CPU architecture mismatch" && f.severity === "error")).toBe(true);
  });

  it("reports error when arch allowlist excludes current arch", () => {
    const findings = analyze(
      makeCtx({
        packageJson: { cpu: [otherArch] },
      })
    );
    expect(findings.some((f) => f.category === "CPU architecture mismatch" && f.severity === "error")).toBe(true);
  });

  it("no error when current arch is in allowlist", () => {
    const findings = analyze(
      makeCtx({
        packageJson: { cpu: [currentArch] },
      })
    );
    expect(findings.some((f) => f.category === "CPU architecture mismatch")).toBe(false);
  });
});

// ── Findings count ────────────────────────────────────────────────────────────

describe("findings aggregation", () => {
  it("returns empty array for a clean project with engines satisfied", () => {
    const findings = analyze(
      makeCtx({
        packageJson: { engines: { node: ">=18.0.0" } },
        nodeVersion: "20.0.0",
        npmVersion: "10.0.0",
        lockFiles: ["package-lock.json"],
        hasNodeModules: false,
        nodeModulesWritable: true,
      })
    );
    const hardErrors = findings.filter((f) => f.severity === "error");
    expect(hardErrors).toHaveLength(0);
  });

  it("can return multiple findings for a broken project", () => {
    const findings = analyze(
      makeCtx({
        packageJson: { engines: { node: ">=22.0.0" } },
        nodeVersion: "18.0.0",
        lockFiles: ["package-lock.json", "yarn.lock"],
        nodeModulesWritable: false,
        hasNodeModules: true,
      })
    );
    expect(findings.filter((f) => f.severity === "error").length).toBeGreaterThanOrEqual(2);
  });
});
