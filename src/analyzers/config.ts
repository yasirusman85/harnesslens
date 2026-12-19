import type { AgentSnapshot, Finding } from '../types.js';
import { finding } from '../rules/finding.js';

export function analyzeConfig(root: string, agents: AgentSnapshot[]): Finding[] {
  void root;
  const findings: Finding[] = [];

  for (const agent of agents) {
    for (const error of agent.parseErrors) {
      findings.push(
        finding({
          id: 'CONFIG_PARSE_ERROR',
          level: 'error',
          category: 'config',
          verification: 'static',
          title: 'Agent configuration parse error',
          detail: error,
          agent: agent.id,
          suggestion: 'Fix the syntax and run harnesslens scan again'
        })
      );
    }
  }

  const hasConfig = agents.some((agent) => agent.configPaths.length > 0);
  if (!hasConfig) {
    findings.push(
      finding({
        id: 'NO_AGENT_CONFIG',
        level: 'info',
        category: 'config',
        verification: 'static',
        title: 'No supported agent configuration found',
        detail: 'No Claude Code, Codex, or OpenCode configuration files were detected.',
        suggestion: 'Add AGENTS.md or an agent-specific configuration file if you use a coding agent'
      })
    );
  }

  return findings;
}
