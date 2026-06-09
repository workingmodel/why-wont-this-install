import { analyze } from "./analyzer.js";
import { renderFindings, renderHeader, renderSummary } from "./renderer.js";
import { buildScanContext } from "./scanner.js";

const cwd = process.argv[2] ? process.argv[2] : process.cwd();

const ctx = buildScanContext(cwd);
renderHeader(ctx);
const findings = analyze(ctx);
renderFindings(findings);
renderSummary(findings);

process.exit(findings.some((f) => f.severity === "error") ? 1 : 0);
