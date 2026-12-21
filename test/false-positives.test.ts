import assert from 'node:assert/strict';
import test from 'node:test';
import { ids, scanFiles } from './helpers.js';

const settings = (command: string): string =>
  JSON.stringify({ hooks: { SessionStart: [{ hooks: [{ type: 'command', command }] }] } });

// --- HOOK_TARGET_MISSING ---------------------------------------------------------------------

test('hook command with a 2>/dev/null redirect is not a missing file (openclaw)', () => {
  const command =
    "bash -c 'r=\"$(git rev-parse --show-toplevel 2>/dev/null)\"; [ -n \"$r\" ] && cd \"$r\" || exit 0; node scripts/worktree-setup.mjs source'";
  const present = scanFiles({ '.claude/settings.json': settings(command), 'scripts/worktree-setup.mjs': '//' });
  assert.ok(!ids(present).includes('HOOK_TARGET_MISSING'), JSON.stringify(present.filter((f) => f.id === 'HOOK_TARGET_MISSING')));
  const redirectOnly = scanFiles({ '.claude/settings.json': settings('git status 2>/dev/null >> /tmp/out.log') });
  assert.ok(!ids(redirectOnly).includes('HOOK_TARGET_MISSING'));
});

test('hook target missing is still reported, including behind bash -c', () => {
  const command =
    "bash -c 'r=\"$(git rev-parse --show-toplevel 2>/dev/null)\"; cd \"$r\" || exit 0; node scripts/worktree-setup.mjs source'";
  const missing = scanFiles({ '.claude/settings.json': settings(command) });
  const hit = missing.find((item) => item.id === 'HOOK_TARGET_MISSING');
  assert.ok(hit);
  assert.match(hit.detail, /scripts\/worktree-setup\.mjs/);
  assert.ok(ids(scanFiles({ '.claude/settings.json': settings('bash .claude/hooks/check.sh') })).includes('HOOK_TARGET_MISSING'));
});

test('$CLAUDE_PROJECT_DIR is expanded to the repo root (n8n)', () => {
  const command = 'node "$CLAUDE_PROJECT_DIR/.claude/plugins/n8n/scripts/track-skill-usage.mjs"';
  const present = scanFiles({ '.claude/settings.json': settings(command), '.claude/plugins/n8n/scripts/track-skill-usage.mjs': '//' });
  assert.ok(!ids(present).includes('HOOK_TARGET_MISSING'));
  const braces = scanFiles({
    '.claude/settings.json': settings('node "${CLAUDE_PROJECT_DIR}/.claude/hooks/a.mjs"'),
    '.claude/hooks/a.mjs': '//'
  });
  assert.ok(!ids(braces).includes('HOOK_TARGET_MISSING'));
  const missing = scanFiles({ '.claude/settings.json': settings(command) });
  assert.ok(ids(missing).includes('HOOK_TARGET_MISSING'));
});

// --- CONFLICT_PACKAGE_MANAGER ----------------------------------------------------------------

test('package manager inside a link filename is not a mandate; packageManager is honoured (deepseek-harness)', () => {
  const agents = [
    'Use pnpm for all package commands.',
    'See [npm-release-sequences](docs/npm-release-sequences.md) before publishing, and .github/workflows/npm-publish.yml.',
    'Run `npm install -g @anthropic-ai/claude-code` to install the CLI.'
  ].join('\n');
  const findings = scanFiles({ 'AGENTS.md': agents, 'package.json': '{"name":"x","packageManager":"pnpm@9.1.0"}', 'docs/npm-release-sequences.md': '#' });
  assert.ok(!ids(findings).includes('CONFLICT_PACKAGE_MANAGER'), JSON.stringify(findings.filter((f) => f.id === 'CONFLICT_PACKAGE_MANAGER')));
});

test('a conflict between instruction files is still reported, with a file path and line', () => {
  const findings = scanFiles({ 'AGENTS.md': '# a\n\nUse npm for package management.\n', 'CLAUDE.md': '# c\n\nUse pnpm for package management.\n' });
  const hit = findings.find((item) => item.id === 'CONFLICT_PACKAGE_MANAGER');
  assert.ok(hit);
  assert.ok(hit.path);
  assert.equal(hit.line, 3);
});

test('an instruction that disagrees with packageManager is a conflict, and has a path', () => {
  const findings = scanFiles({ 'AGENTS.md': 'Use npm for package management.\n', 'package.json': '{"packageManager":"pnpm@9.1.0"}' });
  const hit = findings.find((item) => item.id === 'CONFLICT_PACKAGE_MANAGER');
  assert.ok(hit);
  assert.equal(hit.path, 'AGENTS.md');
  assert.match(hit.detail, /pnpm/);
});

// --- MCP_MISSING_COMMAND ---------------------------------------------------------------------

test('OpenCode array command form is valid (stablyai/orca opencode.json)', () => {
  const config = JSON.stringify({
    mcp: {
      'orca-component-fixtures': {
        type: 'local',
        command: ['node', '--input-type=module', '-e', "import { existsSync } from 'node:fs'; await import('x');"]
      }
    }
  });
  const findings = scanFiles({ 'opencode.json': config, 'AGENTS.md': '# a' });
  assert.ok(!ids(findings).includes('MCP_MISSING_COMMAND'));
  assert.ok(!ids(findings).includes('MCP_TARGET_MISSING'));
});

test('array command with a missing script, and a server with no command, are still reported', () => {
  const missing = scanFiles({ 'opencode.json': JSON.stringify({ mcp: { s: { type: 'local', command: ['node', './bin/missing-server.js'] } } }), 'AGENTS.md': '# a' });
  assert.ok(ids(missing).includes('MCP_TARGET_MISSING'));
  const none = scanFiles({ 'opencode.json': JSON.stringify({ mcp: { s: { type: 'local' } } }), 'AGENTS.md': '# a' });
  assert.ok(ids(none).includes('MCP_MISSING_COMMAND'));
});

// --- DEAD_FILE_REFERENCE / SKILL_DEAD_REFERENCE -----------------------------------------------

test('references that are not files do not produce dead-reference warnings (opencode, AutoGPT)', () => {
  const body = [
    '`component/dialog-shell-output.test.tsx:144` and `packages/core/script/test.ts:38` are cited by line.',
    '`Promise.all` and `process.stdout.columns` and `agent.updated` and `Effect.sleep` are identifiers.',
    'Use `content-type: application/json` and `origin/dev` and `N/A` and `@kobalte/core/popover` and `owner/repo`.',
    '`cd packages/desktop && pwsh scripts/web.ps1 -NoServe` is a command; `(await import("./module")).value()` is code.',
    'Branches look like `feat/` and `fix/`. Screenshots: `./01-shot.png`, `src/app/api/__generated__/`, `packages/util/dist/retry.test.js`.',
    'Files such as `usePageName.ts` and `ComponentName/ComponentName.tsx` are naming patterns, not paths.'
  ].join('\n');
  const findings = scanFiles({ 'AGENTS.md': body, 'packages/tui/test/component/dialog-shell-output.test.tsx': '//', 'packages/core/script/test.ts': '//' });
  const dead = findings.filter((item) => item.id === 'DEAD_FILE_REFERENCE' || item.id === 'SKILL_DEAD_REFERENCE');
  assert.equal(dead.length, 0, JSON.stringify(dead.map((item) => item.detail)));
});

test('a path relative to a sub-package resolves by suffix; a truly missing file is still reported', () => {
  const body = 'See `component/dialog.test.tsx` and `docs/missing-guide.md` and [setup](./setup.md).';
  const findings = scanFiles({ 'AGENTS.md': body, 'packages/tui/test/component/dialog.test.tsx': '//', 'setup.md': '#' });
  const dead = findings.filter((item) => item.id === 'DEAD_FILE_REFERENCE');
  assert.equal(dead.length, 1);
  assert.match(dead[0]?.detail ?? '', /docs\/missing-guide\.md/);
});

test('skill references resolve relative to the skill and the repo; missing scripts are reported', () => {
  const skill = '---\nname: demo\ndescription: demo\n---\nRun `scripts/run.py` then `scripts/gone.py`.\n';
  const findings = scanFiles({ '.claude/skills/demo/SKILL.md': skill, '.claude/skills/demo/scripts/run.py': '#' });
  const dead = findings.filter((item) => item.id === 'SKILL_DEAD_REFERENCE');
  assert.equal(dead.length, 1);
  assert.match(dead[0]?.detail ?? '', /scripts\/gone\.py/);
});

test('a line that lists several package managers is not a mandate (ECC)', () => {
  const findings = scanFiles({
    'CLAUDE.md': '- Package manager detection: npm, pnpm, yarn, bun (configurable via env var)\n',
    'AGENTS.md': "- **Package-manager aware** - uses the project's configured package manager (npm/pnpm/yarn/bun) instead of hardcoding `pnpm`.\n",
    'package.json': '{"packageManager":"yarn@4.9.2"}'
  });
  assert.ok(!ids(findings).includes('CONFLICT_PACKAGE_MANAGER'));
});
