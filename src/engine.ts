import path from 'node:path';
import { getAdapters } from './adapters/index.js';
import { analyzers } from './analyzers/index.js';
import { computeScorecard, countFindings } from './scorecard.js';
import type { Finding, FindingLevel, ScanOptions, ScanResult, ScanStats } from './types.js';
import { estimateTokens } from './util/files.js';

const VERSION = '0.1.0';
const LEVEL_RANK: Record<FindingLevel, number> = { error: 0, warning: 1, info: 2 };

function dedupeFindings(findings: Finding[]): Finding[] {
  const seen = new Set<string>();
  return findings.filter((item) => {
    const key = [item.id, item.path ?? '', item.line ?? '', item.detail].join('|');
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

function sortFindings(findings: Finding[]): Finding[] {
  return findings.sort((a, b) => {
    const level = LEVEL_RANK[a.level] - LEVEL_RANK[b.level];
    if (level !== 0) {
      return level;
    }
    const category = a.category.localeCompare(b.category);
    if (category !== 0) {
      return category;
    }
    return (a.path ?? '').localeCompare(b.path ?? '') || a.id.localeCompare(b.id);
  });
}

function computeStats(root: string, result: ScanResult): ScanStats {
  void root;
  const configPaths = new Set<string>();
  const instructionFiles = new Set<string>();
  const skillFiles = new Set<string>();
  const hookIds = new Set<string>();
  const mcpIds = new Set<string>();
  const subagentPaths = new Set<string>();

  for (const agent of result.agents) {
    for (const item of agent.configPaths) {
      configPaths.add(item);
    }
    for (const item of agent.instructions) {
      instructionFiles.add(item.path);
    }
    for (const item of agent.skills) {
      skillFiles.add(item.path);
    }
    for (const item of agent.hooks) {
      hookIds.add(item.id);
    }
    for (const item of agent.mcpServers) {
      mcpIds.add(`${item.source}:${item.name}`);
    }
    for (const item of agent.subagents) {
      subagentPaths.add(item.path);
    }
  }

  const tokenInstructionFiles = new Map<string, string>();
  for (const agent of result.agents) {
    for (const file of agent.instructions) {
      if (!tokenInstructionFiles.has(file.path)) {
        tokenInstructionFiles.set(file.path, file.content);
      }
    }
  }
  const estimatedInstructionTokens = [...tokenInstructionFiles.values()].reduce(
    (total, content) => total + estimateTokens(content),
    0
  );

  return {
    agentsDetected: result.agents.filter((agent) => agent.detected).length,
    configFiles: configPaths.size,
    instructionFiles: instructionFiles.size,
    skillFiles: skillFiles.size,
    hookCount: hookIds.size,
    mcpServerCount: mcpIds.size,
    subagentCount: subagentPaths.size,
    estimatedInstructionTokens
  };
}

export function scanProject(
  rootInput: string | undefined = undefined,
  options: ScanOptions = { agents: undefined }
): ScanResult {
  const root = path.resolve(rootInput ?? process.cwd());
  const agents = getAdapters(options.agents).map((adapter) => adapter.collect(root));
  const rawFindings = analyzers.flatMap((analyzer) => analyzer.analyze(root, agents));
  const findings = sortFindings(dedupeFindings(rawFindings));

  const result: ScanResult = {
    version: VERSION,
    root,
    generatedAt: new Date().toISOString(),
    agents,
    findings,
    stats: {
      agentsDetected: 0,
      configFiles: 0,
      instructionFiles: 0,
      skillFiles: 0,
      hookCount: 0,
      mcpServerCount: 0,
      subagentCount: 0,
      estimatedInstructionTokens: 0
    },
    scorecard: computeScorecard(findings),
    counts: countFindings(findings)
  };

  result.stats = computeStats(root, result);
  return result;
}
