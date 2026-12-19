export type AgentId = 'claude' | 'codex' | 'opencode';

export type FindingLevel = 'error' | 'warning' | 'info';

export type FindingCategory =
  | 'config'
  | 'instructions'
  | 'skills'
  | 'hooks'
  | 'mcp'
  | 'security'
  | 'context';

export type VerificationLevel = 'static' | 'resolved' | 'runtime';

export type ConfigKind = 'instruction' | 'settings' | 'skill' | 'other';

export interface ConfigFile {
  path: string;
  agent: AgentId | 'shared';
  kind: ConfigKind;
  content: string;
}

export interface SkillConfig {
  name: string;
  path: string;
  agent: AgentId;
  content: string;
  frontmatter: Record<string, string>;
  valid: boolean;
  errors: string[];
}

export interface HookConfig {
  id: string;
  event: string;
  command: string;
  source: string;
  agent: AgentId;
}

export interface McpServerConfig {
  name: string;
  command: string | undefined;
  args: string[];
  url: string | undefined;
  source: string;
  agent: AgentId;
  valid: boolean;
  errors: string[];
  environmentReferences: string[];
}

export interface SubagentConfig {
  name: string;
  path: string;
  agent: AgentId;
  content: string;
}

export interface AgentSnapshot {
  id: AgentId;
  name: string;
  detected: boolean;
  configPaths: string[];
  instructions: ConfigFile[];
  settings: ConfigFile[];
  skills: SkillConfig[];
  hooks: HookConfig[];
  mcpServers: McpServerConfig[];
  subagents: SubagentConfig[];
  parseErrors: string[];
}

export interface Finding {
  id: string;
  level: FindingLevel;
  category: FindingCategory;
  verification: VerificationLevel;
  title: string;
  detail: string;
  path: string | undefined;
  line: number | undefined;
  agent: AgentId | 'shared' | undefined;
  suggestion: string | undefined;
}

export interface FindingCounts {
  error: number;
  warning: number;
  info: number;
  total: number;
}

export interface CategoryScore {
  category: FindingCategory;
  score: number;
  deductions: number;
}

export interface Scorecard {
  overall: number;
  categories: CategoryScore[];
}

export interface ScanStats {
  agentsDetected: number;
  configFiles: number;
  instructionFiles: number;
  skillFiles: number;
  hookCount: number;
  mcpServerCount: number;
  subagentCount: number;
  estimatedInstructionTokens: number;
}

export interface ScanResult {
  version: string;
  root: string;
  generatedAt: string;
  agents: AgentSnapshot[];
  findings: Finding[];
  stats: ScanStats;
  scorecard: Scorecard;
  counts: FindingCounts;
}

export interface ScanOptions {
  agents: AgentId[] | undefined;
}

export interface CommandOptions {
  json: boolean;
  html: boolean;
  sarif: boolean;
  out: string | undefined;
  agent: AgentId | undefined;
  noColor: boolean;
  dryRun: boolean;
}

export interface FixProposal {
  id: string;
  findingId: string;
  title: string;
  detail: string;
  path: string;
  patch: string;
}
