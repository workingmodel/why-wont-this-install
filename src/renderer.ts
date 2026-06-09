import chalk from "chalk";
import type { Finding, ScanContext } from "./types.js";

const icons = {
  error: chalk.red("✖"),
  warning: chalk.yellow("⚠"),
  info: chalk.blue("ℹ"),
};

const labels = {
  error: chalk.red.bold("ERROR"),
  warning: chalk.yellow.bold("WARN"),
  info: chalk.blue.bold("INFO"),
};

export function renderHeader(ctx: ScanContext): void {
  const name = ctx.packageJson?.name ?? "(no package.json)";
  console.log("");
  console.log(chalk.bold("why-wont-this-install") + chalk.dim(" — scanning " + ctx.cwd));
  console.log(chalk.dim(`  Node ${ctx.nodeVersion}  ·  npm ${ctx.npmVersion}  ·  package: ${name}`));
  console.log("");
}

export function renderFindings(findings: Finding[]): void {
  if (findings.length === 0) {
    console.log(chalk.green("✔ No obvious install blockers found."));
    console.log(chalk.dim("  Try running npm install with --verbose for more detail."));
    console.log("");
    return;
  }

  const errors = findings.filter((f) => f.severity === "error");
  const warnings = findings.filter((f) => f.severity === "warning");
  const infos = findings.filter((f) => f.severity === "info");

  for (const finding of [...errors, ...warnings, ...infos]) {
    console.log(`${icons[finding.severity]} ${labels[finding.severity]}  ${chalk.bold(finding.category)}`);
    console.log(`  ${finding.message}`);
    console.log(`  ${chalk.dim("Fix:")} ${chalk.cyan(finding.fix)}`);
    console.log("");
  }
}

export function renderSummary(findings: Finding[]): void {
  const errors = findings.filter((f) => f.severity === "error").length;
  const warnings = findings.filter((f) => f.severity === "warning").length;

  if (errors > 0) {
    console.log(chalk.red.bold(`${errors} error${errors > 1 ? "s" : ""} found.`) + (warnings > 0 ? chalk.yellow(` ${warnings} warning${warnings > 1 ? "s" : ""}.`) : ""));
  } else if (warnings > 0) {
    console.log(chalk.yellow.bold(`${warnings} warning${warnings > 1 ? "s" : ""} found.`));
  } else {
    console.log(chalk.green.bold("All clear."));
  }
  console.log("");
}
