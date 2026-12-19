import { existsSync } from 'node:fs';
import path from 'node:path';
import type { AgentSnapshot, Finding, SkillConfig } from '../types.js';
import { finding } from '../rules/finding.js';
import { fromRelative, lineAt } from '../util/files.js';
import { looksLikePath } from '../util/text.js';

function uniqueSkills(agents: AgentSnapshot[]): SkillConfig[] {
  const skills = new Map<string, SkillConfig>();
  for (const agent of agents) {
    for (const skill of agent.skills) {
      if (!skills.has(skill.path)) {
        skills.set(skill.path, skill);
      }
    }
  }
  return [...skills.values()].sort((a, b) => a.path.localeCompare(b.path));
}

export function analyzeSkills(root: string, agents: AgentSnapshot[]): Finding[] {
  const findings: Finding[] = [];
  const skills = uniqueSkills(agents);

  for (const skill of skills) {
    for (const error of skill.errors) {
      findings.push(
        finding({
          id: 'SKILL_MISSING_FRONTMATTER_FIELD',
          level: 'error',
          category: 'skills',
          verification: 'static',
          title: 'Invalid skill frontmatter',
          detail: `${skill.path}: ${error}`,
          path: skill.path,
          agent: skill.agent,
          suggestion: 'Add name and description to the SKILL.md frontmatter'
        })
      );
    }

    if (skill.frontmatter['name'] && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(skill.frontmatter['name'])) {
      findings.push(
        finding({
          id: 'SKILL_NAME_FORMAT',
          level: 'warning',
          category: 'skills',
          verification: 'static',
          title: 'Skill name is not kebab-case',
          detail: `${skill.path}: name "${skill.frontmatter['name']}" should be lowercase kebab-case`,
          path: skill.path,
          agent: skill.agent,
          suggestion: 'Rename the skill to lowercase words separated by hyphens'
        })
      );
    }

    const skillDirectory = path.dirname(fromRelative(root, skill.path));
    const pattern = /`([^`\n]+)`/g;
    let match: RegExpExecArray | null;
    const reported = new Set<string>();

    while ((match = pattern.exec(skill.content)) !== null) {
      const candidate = match[1]?.trim() ?? '';
      if (!looksLikePath(candidate) || candidate.startsWith('/') || candidate.startsWith('~')) {
        continue;
      }
      if (reported.has(candidate)) {
        continue;
      }

      const exists =
        existsSync(path.resolve(root, candidate)) ||
        existsSync(path.resolve(skillDirectory, candidate));

      if (exists) {
        continue;
      }
      reported.add(candidate);

      findings.push(
        finding({
          id: 'SKILL_DEAD_REFERENCE',
          level: 'warning',
          category: 'skills',
          verification: 'resolved',
          title: 'Skill references a missing path',
          detail: `${skill.path} references ${candidate}, which does not exist`,
          path: skill.path,
          line: lineAt(skill.content, match.index),
          agent: skill.agent,
          suggestion: 'Add the script or remove the reference from SKILL.md'
        })
      );
    }
  }

  const names = new Map<string, SkillConfig[]>();
  for (const skill of skills) {
    const group = names.get(skill.name) ?? [];
    group.push(skill);
    names.set(skill.name, group);
  }

  for (const [name, group] of names) {
    if (group.length < 2) {
      continue;
    }
    findings.push(
      finding({
        id: 'SKILL_DUPLICATE_NAME',
        level: 'warning',
        category: 'skills',
        verification: 'resolved',
        title: 'Duplicate skill name',
        detail: `Skill "${name}" is defined in ${group.map((skill) => skill.path).join(', ')}`,
        path: group[0]?.path,
        suggestion: 'Rename one skill or consolidate the definitions'
      })
    );
  }

  return findings;
}
