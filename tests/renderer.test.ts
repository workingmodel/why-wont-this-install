import { describe, expect, it, vi } from "vitest";
import { renderFindings, renderSummary } from "../src/renderer.js";
import type { Finding } from "../src/types.js";

describe("renderFindings", () => {
  it("prints a clean message when no findings", () => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => undefined);
    renderFindings([]);
    const output = spy.mock.calls.flat().join("\n");
    expect(output).toContain("No obvious install blockers");
    spy.mockRestore();
  });

  it("prints all findings", () => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const findings: Finding[] = [
      { severity: "error", category: "Engine mismatch", message: "Node too old", fix: "Upgrade Node" },
      { severity: "warning", category: "Custom registry", message: "Using private registry", fix: "Check auth" },
    ];
    renderFindings(findings);
    const output = spy.mock.calls.flat().join("\n");
    expect(output).toContain("Engine mismatch");
    expect(output).toContain("Custom registry");
    spy.mockRestore();
  });
});

describe("renderSummary", () => {
  it("prints error count when errors present", () => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const findings: Finding[] = [
      { severity: "error", category: "X", message: "m", fix: "f" },
      { severity: "error", category: "Y", message: "m", fix: "f" },
    ];
    renderSummary(findings);
    const output = spy.mock.calls.flat().join("\n");
    expect(output).toContain("2 errors");
    spy.mockRestore();
  });

  it("prints warning count when only warnings", () => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const findings: Finding[] = [
      { severity: "warning", category: "X", message: "m", fix: "f" },
    ];
    renderSummary(findings);
    const output = spy.mock.calls.flat().join("\n");
    expect(output).toContain("1 warning");
    spy.mockRestore();
  });

  it("prints all clear when no findings", () => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => undefined);
    renderSummary([]);
    const output = spy.mock.calls.flat().join("\n");
    expect(output).toContain("All clear");
    spy.mockRestore();
  });
});
