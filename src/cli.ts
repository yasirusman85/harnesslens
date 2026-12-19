#!/usr/bin/env node
import { writeFileSync } from 'node:fs';
import type { AgentId, CommandOptions, Finding, ScanResult } from './types.js';
import { inspectInstalledAgents } from './discovery/agents.js';
import { scanProject } from './engine.js';
import { buildFixProposals, renderFixProposals } from './fixes/proposals.js';
import { countFindings } from './scorecard.js';
import { renderHtml } from './reports/html.js';
import { renderJson } from './reports/json.js';
import { renderAgentTable, renderTerminal } from './reports/terminal.js';
import { renderSarif } from './reports/sarif.js';

const COMMANDS = ['scan', 'agents', 'instructions', 'skills', 'integrations', 'context', 'report', 'fix', 'help', 'version'];
const AGENT_IDS: AgentId[] = ['claude', 'codex', 'opencode'];

const HELP = `HarnessLens — observability and diagnostics for AI coding agents

Usage:
  harnesslens <command> [path] [options]

Commands:
  scan              Full cross-agent diagnostic scan
  agents            Show detected agent environments
  instructions      Analyze instruction files
  skills            Validate skills and subagents
  integrations      Validate hooks and MCP servers
  context           Estimate instruction context consumption
  report            Generate HTML, JSON, or SARIF report
  fix               Preview safe repair proposals
  help              Show this help
  version           Show version

Options:
  --json            Machine-readable JSON output
  --html            HTML report output
  --sarif           SARIF 2.1.0 output
  --out <file>      Write output to a file
  --agent <id>      Limit scan to claude, codex, or opencode
  --dry-run         Preview fixes without changing files
  --no-color        Disable terminal colors
  -h, --help        Show help
  -v, --version     Show version

Examples:
  harnesslens scan
  harnesslens scan ../my-app --json
  harnesslens report --html --out harnesslens.html
  harnesslens fix --dry-run

Exit codes:
  0  no errors
  1  findings with errors
  2  CLI or runtime failure
`;

function defaultOptions(): CommandOptions {
  return {
    json: false,
    html: false,
    sarif: false,
    out: undefined,
    agent: undefined,
    noColor: false,
    dryRun: false
  };
}

function parseAgent(value: string): AgentId {
  if (!AGENT_IDS.includes(value as AgentId)) {
    throw new Error(`Invalid agent "${value}". Expected one of: ${AGENT_IDS.join(', ')}`);
  }
  return value as AgentId;
}

function parseArgs(argv: string[]): { command: string; target: string | undefined; options: CommandOptions } {
  const command = argv[0] ?? 'help';
  const options = defaultOptions();
  const positional: string[] = [];

  for (let index = 1; index < argv.length; index += 1) {
    const argument = argv[index];
    if (!argument) {
      continue;
    }

    if (argument === '--json') {
      options.json = true;
    } else if (argument === '--html') {
      options.html = true;
    } else if (argument === '--sarif') {
      options.sarif = true;
    } else if (argument === '--no-color') {
      options.noColor = true;
    } else if (argument === '--dry-run') {
      options.dryRun = true;
    } else if (argument === '--help' || argument === '-h') {
      options.json = false;
      return { command: 'help', target: undefined, options };
    } else if (argument === '--version' || argument === '-v') {
      return { command: 'version', target: undefined, options };
    } else if (argument === '--out' || argument === '--agent') {
      const value = argv[index + 1];
      if (!value || value.startsWith('--')) {
        throw new Error(`${argument} requires a value`);
      }
      index += 1;
      if (argument === '--out') {
        options.out = value;
      } else {
        options.agent = parseAgent(value);
      }
    } else if (argument.startsWith('--out=')) {
      options.out = argument.slice('--out='.length);
    } else if (argument.startsWith('--agent=')) {
      options.agent = parseAgent(argument.slice('--agent='.length));
    } else if (argument.startsWith('-')) {
      throw new Error(`Unknown option: ${argument}`);
    } else {
      positional.push(argument);
    }
  }

  return { command, target: positional[0], options };
}

function writeOutput(content: string, options: CommandOptions): void {
  if (options.out) {
    writeFileSync(options.out, content, 'utf8');
    process.stdout.write(`Wrote ${options.out}\n`);
    return;
  }
  process.stdout.write(content);
}

function findingsForCommand(command: string, result: ScanResult): Finding[] {
  if (command === 'instructions') {
    return result.findings.filter((item) => item.category === 'instructions');
  }
  if (command === 'skills') {
    return result.findings.filter((item) => item.category === 'skills');
  }
  if (command === 'integrations') {
    return result.findings.filter((item) => item.category === 'hooks' || item.category === 'mcp');
  }
  if (command === 'context') {
    return result.findings.filter((item) => item.category === 'context');
  }
  return result.findings;
}

function outputResult(result: ScanResult, command: string, options: CommandOptions): number {
  const findings = findingsForCommand(command, result);
  const counts = countFindings(findings);
  const payload: ScanResult = { ...result, findings, counts };

  if (options.json) {
    writeOutput(renderJson(payload), options);
  } else if (options.sarif) {
    writeOutput(renderSarif(result, findings), options);
  } else if (options.html || command === 'report') {
    writeOutput(renderHtml(result, findings), options);
  } else {
    writeOutput(
      renderTerminal(result, {
        noColor: options.noColor,
        title: command,
        findings,
        showScorecard: command === 'scan'
      }),
      options
    );
  }

  return counts.error > 0 ? 1 : 0;
}

export async function main(argv: string[] = process.argv.slice(2)): Promise<number> {
  try {
    const { command, target, options } = parseArgs(argv);

    if (command === 'help') {
      process.stdout.write(HELP);
      return 0;
    }
    if (command === 'version') {
      process.stdout.write('0.1.0\n');
      return 0;
    }
    if (!COMMANDS.includes(command)) {
      process.stderr.write(`Unknown command: ${command}\n\n${HELP}`);
      return 2;
    }

    if (command === 'agents') {
      const agents = inspectInstalledAgents(target ?? process.cwd());
      writeOutput(options.json ? renderJson(agents) : renderAgentTable(agents, options.noColor), options);
      return 0;
    }

    const result = scanProject(target, { agents: options.agent ? [options.agent] : undefined });

    if (command === 'fix') {
      const proposals = buildFixProposals(result.findings);
      let text = renderFixProposals(proposals, options.noColor);
      if (!options.dryRun) {
        text += '\nAutomatic application is disabled in v0.1.0. Use --dry-run to preview proposals.\n';
      }
      writeOutput(text, options);
      return 0;
    }

    return outputResult(result, command, options);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`harnesslens: ${message}\n`);
    return 2;
  }
}

main().then((code) => {
  process.exitCode = code;
});
