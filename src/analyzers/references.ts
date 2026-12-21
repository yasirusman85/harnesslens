import { existsSync } from 'node:fs';
import path from 'node:path';
import type { AgentSnapshot, ConfigFile, Finding } from '../types.js';
import { finding } from '../rules/finding.js';
import { existsBySuffix, fromRelative, lineAt } from '../util/files.js';
import { referenceTarget } from '../util/text.js';

interface LocatedTarget {
  target: string;
  index: number;
}

function allConfigFiles(agents: AgentSnapshot[]): ConfigFile[] {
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

function extractTargets(content: string): LocatedTarget[] {
  const targets: LocatedTarget[] = [];
  const patterns = [/\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, /`([^`\n]+)`/g];

  for (const pattern of patterns) {
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(content)) !== null) {
      const raw = match[1];
      if (!raw) {
        continue;
      }
      const target = referenceTarget(raw);
      if (!target) {
        continue;
      }
      targets.push({ target, index: match.index });
    }
  }

  return targets;
}

export function analyzeReferences(root: string, agents: AgentSnapshot[]): Finding[] {
  const findings: Finding[] = [];
  const seen = new Set<string>();

  for (const file of allConfigFiles(agents)) {
    const absoluteFile = fromRelative(root, file.path);

    for (const { target, index } of extractTargets(file.content)) {
      const candidates = [
        path.resolve(root, target),
        path.resolve(path.dirname(absoluteFile), target),
        path.resolve(root, '.claude', target)
      ];

      if (candidates.some((candidate) => existsSync(candidate)) || existsBySuffix(root, target)) {
        continue;
      }

      const key = `${file.path}:${target}`;
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);

      findings.push(
        finding({
          id: 'DEAD_FILE_REFERENCE',
          level: 'warning',
          category: 'instructions',
          verification: 'resolved',
          title: 'Dead file reference',
          detail: `${file.path} references ${target}, which does not exist`,
          path: file.path,
          line: lineAt(file.content, index),
          suggestion: 'Create the file or update the reference'
        })
      );
    }
  }

  return findings;
}
