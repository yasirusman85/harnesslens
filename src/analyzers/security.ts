import type { AgentSnapshot, ConfigFile, Finding } from '../types.js';
import { finding } from '../rules/finding.js';
import { lineAt } from '../util/files.js';

interface SecurityRule {
  id: string;
  level: 'error' | 'warning';
  label: string;
  pattern: RegExp;
}

const RULES: SecurityRule[] = [
  {
    id: 'SECURITY_DANGEROUS_COMMAND',
    level: 'warning',
    label: 'destructive or privilege-escalating command',
    pattern: /\brm\s+-rf\s+(\/|~|\*)|curl[^\n|]*\|\s*(ba)?sh|wget[^\n|]*\|\s*(ba)?sh|\bsudo\b|\bchmod\s+777\b|\beval\b/gi
  },
  {
    id: 'SECURITY_UNPINNED_INSTALL',
    level: 'warning',
    label: 'unpinned package install',
    pattern: /\b(?:npx\s+-y|npm\s+install\s+-g|pip\s+install|uvx)\s+[A-Za-z0-9@._/-]+/gi
  }
];

function configFiles(agents: AgentSnapshot[]): ConfigFile[] {
  const files = new Map<string, ConfigFile>();
  for (const agent of agents) {
    const candidates: ConfigFile[] = [
      ...agent.instructions,
      ...agent.settings,
      ...agent.subagents.map((subagent) => ({
        path: subagent.path,
        agent: subagent.agent,
        kind: 'other' as const,
        content: subagent.content
      }))
    ];
    for (const skill of agent.skills) {
      candidates.push({
        path: skill.path,
        agent: skill.agent,
        kind: 'skill',
        content: skill.content
      });
    }
    for (const file of candidates) {
      if (!files.has(file.path)) {
        files.set(file.path, file);
      }
    }
  }
  return [...files.values()].sort((a, b) => a.path.localeCompare(b.path));
}

function collectMatches(
  content: string,
  path: string,
  agent: ConfigFile['agent'],
  seen: Set<string>
): Finding[] {
  const findings: Finding[] = [];

  for (const rule of RULES) {
    rule.pattern.lastIndex = 0;
    let match: RegExpExecArray | null;

    while ((match = rule.pattern.exec(content)) !== null) {
      const line = lineAt(content, match.index);
      const key = `${rule.id}:${path}:${line}`;
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);

      findings.push(
        finding({
          id: rule.id,
          level: rule.level,
          category: 'security',
          verification: 'static',
          title: 'Suspicious command in agent configuration',
          detail: `${path}: matched ${rule.label} at line ${line}`,
          path,
          line,
          agent,
          suggestion: 'Review the command, pin versions, and avoid unrestricted shell actions'
        })
      );
    }
  }

  return findings;
}

export function analyzeSecurity(root: string, agents: AgentSnapshot[]): Finding[] {
  void root;
  const findings: Finding[] = [];
  const seen = new Set<string>();

  for (const file of configFiles(agents)) {
    findings.push(...collectMatches(file.content, file.path, file.agent, seen));
  }

  for (const agent of agents) {
    for (const hook of agent.hooks) {
      findings.push(...collectMatches(hook.command, hook.source, agent.id, seen));
    }
    for (const server of agent.mcpServers) {
      const command = [server.command ?? '', ...server.args].filter(Boolean).join(' ');
      if (command) {
        findings.push(...collectMatches(command, server.source, agent.id, seen));
      }
    }
  }

  return findings;
}
