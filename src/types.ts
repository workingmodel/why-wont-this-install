export type Severity = "error" | "warning" | "info";

export interface Finding {
  severity: Severity;
  category: string;
  message: string;
  fix: string;
}

export interface ScanContext {
  cwd: string;
  packageJson: PackageJson | null;
  nodeVersion: string;
  npmVersion: string;
  lockFiles: string[];
  hasNodeModules: boolean;
  nodeModulesWritable: boolean;
}

export interface PackageJson {
  name?: string;
  version?: string;
  engines?: { node?: string; npm?: string };
  os?: string[];
  cpu?: string[];
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  peerDependenciesMeta?: Record<string, { optional?: boolean }>;
  overrides?: Record<string, string>;
  resolutions?: Record<string, string>;
}
