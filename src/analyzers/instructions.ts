import type { AgentSnapshot, ConfigFile, Finding } from '../types.js';
import { finding } from '../rules/finding.js';
import { normalizeInstructionLine } from '../util/text.js';

interface LocatedLine {
  path: string;
  line: number;
  text: string;
}

function uniqueInstructionFiles(agents: AgentSnapshot[]): ConfigFile[] {
  const files = new Map<string, ConfigFile>();
  for (const agent of agents) {
    for (const file of agent.instructions) {
      if (!files.has(file.path)) {
        files.set(file.path, file);
      }
    }
  }
  return [...files.values()].sort((a, b) => a.path.localeCompare(b.path));
}

function affirmativeLines(files: ConfigFile[]): LocatedLine[] {
  const lines: LocatedLine[] = [];
  for (const file of files) {
    file.content.replace(/\r\n/g, '\n').split('\n').forEach((text, index) => {
      if (/\b(do not|don't|never|avoid)\b/i.test(text)) {
        return;
      }
      lines.push({ path: file.path, line: index + 1, text: text.trim() });
    });
  }
  return lines;
}

function packageManagerFromLine(line: string): string | undefined {
  const value = line.toLowerCase();
  if (!/\b(use|using|prefer|preferred|package manager)\b/.test(value)) {
    return undefined;
  }
  for (const manager of ['npm', 'pnpm', 'yarn', 'bun']) {
    if (new RegExp(`\\b${manager}\\b`).test(value)) {
      return manager;
    }
  }
  return undefined;
}

function truncate(text: string, length = 90): string {
  return text.length > length ? `${text.slice(0, length - 1)}…` : text;
}

export function analyzeInstructions(agents: AgentSnapshot[]): Finding[] {
  const findings: Finding[] = [];
  const files = uniqueInstructionFiles(agents);
  const lines = affirmativeLines(files);

  const duplicates = new Map<string, LocatedLine[]>();
  for (const file of files) {
    file.content.replace(/\r\n/g, '\n').split('\n').forEach((raw, index) => {
      const normalized = normalizeInstructionLine(raw);
      if (normalized.length < 14 || normalized.startsWith('#') || normalized.startsWith('<!--')) {
        return;
      }
      const entries = duplicates.get(normalized) ?? [];
      entries.push({ path: file.path, line: index + 1, text: normalized });
      duplicates.set(normalized, entries);
    });
  }

  for (const [text, entries] of duplicates) {
    const paths = new Set(entries.map((entry) => entry.path));
    if (paths.size <= 1 && entries.length <= 2) {
      continue;
    }

    findings.push(
      finding({
        id: 'INSTRUCTION_DUPLICATE',
        level: 'warning',
        category: 'instructions',
        verification: 'resolved',
        title: 'Duplicate instruction',
        detail: `Repeated ${entries.length} times in ${[...paths].join(', ')}: "${truncate(text)}"`,
        path: entries[0]?.path,
        line: entries[0]?.line,
        suggestion: 'Keep one canonical instruction and reference it from other files'
      })
    );
  }

  const packageManagers = new Map<string, LocatedLine>();
  for (const line of lines) {
    const manager = packageManagerFromLine(line.text);
    if (manager && !packageManagers.has(manager)) {
      packageManagers.set(manager, line);
    }
  }
  if (packageManagers.size > 1) {
    findings.push(
      finding({
        id: 'CONFLICT_PACKAGE_MANAGER',
        level: 'error',
        category: 'instructions',
        verification: 'resolved',
        title: 'Conflicting package manager rules',
        detail: `Instructions mandate ${[...packageManagers.keys()].join(', ')} in ${[...new Set([...packageManagers.values()].map((line) => line.path))].join(', ')}`,
        suggestion: 'Choose one package manager and remove or qualify the conflicting rules'
      })
    );
  }

  const allText = files.map((file) => file.content).join('\n');
  const requiresTests = /\b(always run tests|run tests before|tests must pass|run the test suite|verify with tests)\b/i.test(allText);
  const discouragesTests = /\b(do not run tests|don't run tests|never run tests|skip tests|skip the test suite)\b/i.test(allText) &&
    !/\b(do not|don't|never)\s+(skip|avoid)\s+(tests|testing)/i.test(allText);

  if (requiresTests && discouragesTests) {
    findings.push(
      finding({
        id: 'CONFLICT_TEST_POLICY',
        level: 'error',
        category: 'instructions',
        verification: 'resolved',
        title: 'Conflicting test policy',
        detail: 'One instruction requires running tests while another discourages or skips them.',
        suggestion: 'Define one test policy and document exceptions explicitly'
      })
    );
  }

  const autoCommit = /\b(auto-?commit|commit automatically|always commit)\b/i.test(allText);
  const noCommit = /\b(do not commit|don't commit|never commit|ask before commit)\b/i.test(allText);
  if (autoCommit && noCommit) {
    findings.push(
      finding({
        id: 'CONFLICT_COMMIT_POLICY',
        level: 'warning',
        category: 'instructions',
        verification: 'resolved',
        title: 'Conflicting commit policy',
        detail: 'Instructions both allow automatic commits and forbid committing.',
        suggestion: 'State whether the agent may commit and under what conditions'
      })
    );
  }

  const tabs = lines.some((line) => /\b(tabs|tab indentation)\b/i.test(line.text));
  const spaces = lines.some((line) => /\b(spaces|space indentation|2-space|4-space)\b/i.test(line.text));
  if (tabs && spaces) {
    findings.push(
      finding({
        id: 'CONFLICT_FORMATTING',
        level: 'warning',
        category: 'instructions',
        verification: 'resolved',
        title: 'Conflicting formatting rules',
        detail: 'Instructions mandate both tabs and spaces for indentation.',
        suggestion: 'Keep a single indentation rule in AGENTS.md and let formatters enforce it'
      })
    );
  }

  return findings;
}
