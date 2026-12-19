import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { buildFixProposals } from '../src/fixes/proposals.js';
import { scanProject } from '../src/engine.js';
import { renderJson } from '../src/reports/json.js';
import { renderSarif } from '../src/reports/sarif.js';

const fixture = path.resolve(process.cwd(), 'fixtures', 'sample-project');

test('discovers all supported agents in the sample project', () => {
  const result = scanProject(fixture);

  assert.equal(result.stats.agentsDetected, 3);
  assert.equal(result.agents.length, 3);
  assert.ok(result.stats.configFiles >= 7);
  assert.ok(result.stats.instructionFiles >= 2);
  assert.ok(result.stats.hookCount >= 2);
  assert.ok(result.stats.mcpServerCount >= 3);
});

test('reports expected cross-agent findings', () => {
  const result = scanProject(fixture);
  const ids = new Set(result.findings.map((item) => item.id));
  const expected = [
    'INSTRUCTION_DUPLICATE',
    'CONFLICT_PACKAGE_MANAGER',
    'CONFLICT_FORMATTING',
    'DEAD_FILE_REFERENCE',
    'SKILL_MISSING_FRONTMATTER_FIELD',
    'SKILL_NAME_FORMAT',
    'SKILL_DEAD_REFERENCE',
    'HOOK_TARGET_MISSING',
    'MCP_MISSING_COMMAND',
    'MCP_TARGET_MISSING',
    'MCP_ENV_RUNTIME_CHECK',
    'SECURITY_DANGEROUS_COMMAND',
    'SECURITY_UNPINNED_INSTALL',
    'CONTEXT_SIZE'
  ];

  for (const id of expected) {
    assert.ok(ids.has(id), `missing finding: ${id}`);
  }

  assert.ok(!ids.has('CONFIG_PARSE_ERROR'));
  assert.ok(result.scorecard.overall < 100);
  assert.ok(result.counts.error >= 4);
  assert.ok(result.findings.every((item) => item.verification !== 'runtime'));
});

test('honors agent filters', () => {
  const result = scanProject(fixture, { agents: ['claude'] });

  assert.equal(result.agents.length, 1);
  assert.equal(result.agents[0]?.id, 'claude');
});

test('produces valid JSON and SARIF reports', () => {
  const result = scanProject(fixture);
  const json = JSON.parse(renderJson(result)) as { findings: unknown[] };
  const sarif = JSON.parse(renderSarif(result)) as {
    version: string;
    runs: Array<{ results: unknown[] }>;
  };

  assert.equal(json.findings.length, result.findings.length);
  assert.equal(sarif.version, '2.1.0');
  assert.equal(sarif.runs[0]?.results.length, result.findings.length);
});

test('builds non-destructive fix proposals', () => {
  const result = scanProject(fixture);
  const proposals = buildFixProposals(result.findings);

  assert.ok(proposals.length > 0);
  assert.ok(proposals.every((proposal) => proposal.patch.includes('+')));
  assert.ok(proposals.every((proposal) => proposal.findingId !== 'CONTEXT_SIZE'));
});
