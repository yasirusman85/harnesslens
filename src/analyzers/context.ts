import type { AgentSnapshot, ConfigFile, Finding } from '../types.js';
import { finding } from '../rules/finding.js';
import { estimateTokens } from '../util/files.js';
import { normalizeInstructionLine } from '../util/text.js';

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

export function analyzeContext(agents: AgentSnapshot[]): Finding[] {
  const findings: Finding[] = [];
  const files = uniqueInstructionFiles(agents);
  const totalTokens = files.reduce((total, file) => total + estimateTokens(file.content), 0);

  if (totalTokens > 0) {
    findings.push(
      finding({
        id: 'CONTEXT_SIZE',
        level: 'info',
        category: 'context',
        verification: 'static',
        title: 'Instruction context estimate',
        detail: `${totalTokens} estimated tokens across ${files.length} instruction file${files.length === 1 ? '' : 's'}`,
        suggestion: 'Move duplicated policy into one canonical file and reference it'
      })
    );
  }

  const blocks = new Map<string, string[]>();
  for (const file of files) {
    const paragraphs = file.content
      .replace(/\r\n/g, '\n')
      .split(/\n\s*\n/)
      .map((paragraph) => normalizeInstructionLine(paragraph))
      .filter((paragraph) => paragraph.length > 80);

    for (const paragraph of paragraphs) {
      const paths = blocks.get(paragraph) ?? [];
      paths.push(file.path);
      blocks.set(paragraph, paths);
    }
  }

  for (const [block, paths] of blocks) {
    const uniquePaths = [...new Set(paths)];
    if (uniquePaths.length < 2) {
      continue;
    }
    findings.push(
      finding({
        id: 'CONTEXT_DUPLICATE_BLOCK',
        level: 'info',
        category: 'context',
        verification: 'resolved',
        title: 'Duplicated instruction block',
        detail: `A ${estimateTokens(block)}-token block appears in ${uniquePaths.join(', ')}`,
        suggestion: 'Keep one canonical copy and replace the others with a short reference'
      })
    );
  }

  return findings;
}
