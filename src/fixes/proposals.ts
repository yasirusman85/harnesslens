import type { Finding, FixProposal } from '../types.js';
import { countFindings } from '../scorecard.js';

function patchFor(finding: Finding): string {
  switch (finding.id) {
    case 'INSTRUCTION_DUPLICATE':
      return '- duplicate instruction line\n+ keep one canonical instruction and reference it';
    case 'DEAD_FILE_REFERENCE':
      return '- broken reference path\n+ create the missing file or correct the path';
    case 'HOOK_TARGET_MISSING':
      return '- hook target does not exist\n+ create the script or remove the hook entry';
    case 'MCP_MISSING_COMMAND':
      return '- server definition without command or url\n+ add a command or url';
    case 'CONFLICT_PACKAGE_MANAGER':
      return '- conflicting package manager rule\n+ keep the single approved package manager';
    case 'SKILL_MISSING_FRONTMATTER_FIELD':
      return '- incomplete SKILL.md frontmatter\n+ add name and description fields';
    default:
      return `- ${finding.title}\n+ ${finding.suggestion ?? 'review and correct the configuration'}`;
  }
}

export function buildFixProposals(findings: Finding[]): FixProposal[] {
  return findings
    .filter((item) => item.level !== 'info')
    .map((item, index) => ({
      id: `FIX-${String(index + 1).padStart(3, '0')}`,
      findingId: item.id,
      title: item.title,
      detail: item.detail,
      path: item.path ?? 'project',
      patch: patchFor(item)
    }));
}

export function renderFixProposals(proposals: FixProposal[], noColor: boolean): string {
  const enabled = !noColor && Boolean(process.stdout.isTTY) && process.env['NO_COLOR'] === undefined;
  const counts = proposals.reduce(
    (acc, item) => {
      acc[item.findingId] = (acc[item.findingId] ?? 0) + 1;
      return acc;
    },
    {} as Record<string, number>
  );
  const lines = [`${enabled ? '\u001b[1m' : ''}Dry-run repair proposals${enabled ? '\u001b[0m' : ''}`, ''];

  if (proposals.length === 0) {
    lines.push('No safe repair proposals available.');
    return `${lines.join('\n')}\n`;
  }

  for (const proposal of proposals) {
    lines.push(`  ${proposal.id}  ${proposal.title}`);
    lines.push(`          ${proposal.path}`);
    for (const line of proposal.patch.split('\n')) {
      lines.push(`          ${line}`);
    }
    lines.push('');
  }

  lines.push(
    `${Object.keys(counts).length} rule group(s), ${proposals.length} proposal(s). No files were changed.`
  );

  return `${lines.join('\n')}\n`;
}

export function repairSummary(findings: Finding[]): string {
  const counts = countFindings(findings);
  return `${counts.error} errors and ${counts.warning} warnings are eligible for review.`;
}
