import type { Finding, FindingLevel, ScanResult } from '../types.js';
import { countFindings } from '../scorecard.js';

export interface TerminalRenderOptions {
  noColor: boolean;
  title: string;
  findings: Finding[] | undefined;
  showScorecard: boolean;
}

const RESET = '\u001b[0m';
const BOLD = '\u001b[1m';
const DIM = '\u001b[2m';
const RED = '\u001b[31m';
const YELLOW = '\u001b[33m';
const GREEN = '\u001b[32m';
const CYAN = '\u001b[36m';

function color(text: string, code: string, enabled: boolean): string {
  return enabled ? `${code}${text}${RESET}` : text;
}

function levelTag(level: FindingLevel, enabled: boolean): string {
  if (level === 'error') {
    return color('[error]', RED, enabled);
  }
  if (level === 'warning') {
    return color('[warn] ', YELLOW, enabled);
  }
  return color('[info] ', CYAN, enabled);
}

export function renderTerminal(result: ScanResult, options: TerminalRenderOptions): string {
  const enabled =
    !options.noColor && Boolean(process.stdout.isTTY) && process.env['NO_COLOR'] === undefined;
  const findings = options.findings ?? result.findings;
  const counts = countFindings(findings);
  const lines: string[] = [];

  lines.push(
    `${color('HarnessLens', BOLD, enabled)} ${color(`v${result.version}`, DIM, enabled)}  ${color(result.root, DIM, enabled)}`
  );
  if (options.title !== 'scan') {
    lines.push(color(`Command: ${options.title}`, CYAN, enabled));
  }
  lines.push('');

  lines.push(
    `${color('Agents', BOLD, enabled)}       ${result.agents.filter((agent) => agent.detected).map((agent) => agent.name).join(', ') || 'none detected'}`
  );
  lines.push(
    `${color('Config', BOLD, enabled)}        ${result.stats.configFiles} detected · ${result.stats.instructionFiles} instruction files`
  );
  lines.push(
    `${color('Findings', BOLD, enabled)}      ${counts.total}  (${counts.error} errors, ${counts.warning} warnings, ${counts.info} info)`
  );

  if (options.showScorecard) {
    lines.push(`${color('Score', BOLD, enabled)}         ${result.scorecard.overall}/100`);
  }

  lines.push('');
  lines.push(color('Categories', BOLD, enabled));
  for (const category of result.scorecard.categories) {
    const relevant = findings.filter((item) => item.category === category.category);
    if (relevant.length === 0 && category.category !== 'config' && category.category !== 'instructions') {
      continue;
    }
    const label = category.category.padEnd(12);
    lines.push(`  ${label} ${category.score}/100  ${color(`${relevant.length} findings`, DIM, enabled)}`);
  }

  lines.push('');
  lines.push(color('Findings', BOLD, enabled));
  if (findings.length === 0) {
    lines.push(`  ${color('[pass]', GREEN, enabled)} No findings. Configuration looks clean.`);
  }

  for (const item of findings) {
    const location = [item.path, item.line ? `:${item.line}` : ''].join('');
    lines.push(`  ${levelTag(item.level, enabled)} ${item.title}`);
    if (location) {
      lines.push(`          ${color(location, DIM, enabled)}`);
    }
    lines.push(`          ${item.detail}`);
    if (item.suggestion) {
      lines.push(`          ${color(`Fix: ${item.suggestion}`, DIM, enabled)}`);
    }
  }

  lines.push('');
  if (counts.error > 0) {
    lines.push(color(`Result: INCOMPLETE (${counts.error} errors)`, RED, enabled));
  } else {
    lines.push(color('Result: PASS (no errors)', GREEN, enabled));
  }
  lines.push(color('Run harnesslens report --html for a shareable report.', DIM, enabled));

  return `${lines.join('\n')}\n`;
}

export function renderAgentTable(
  agents: Array<{ name: string; projectDetected: boolean; installedGlobally: boolean; globalConfigs: string[] }>,
  noColor: boolean
): string {
  const enabled = !noColor && Boolean(process.stdout.isTTY) && process.env['NO_COLOR'] === undefined;
  const lines = [color('Detected agent environments', BOLD, enabled), ''];

  for (const agent of agents) {
    const project = agent.projectDetected ? color('project', GREEN, enabled) : color('no project config', DIM, enabled);
    const global = agent.installedGlobally ? color('global', GREEN, enabled) : color('not global', DIM, enabled);
    lines.push(`  ${color(agent.name, BOLD, enabled)}  ${project} · ${global}`);
    for (const config of agent.globalConfigs) {
      lines.push(`    ${color(`~/${config}`, DIM, enabled)}`);
    }
  }

  return `${lines.join('\n')}\n`;
}
