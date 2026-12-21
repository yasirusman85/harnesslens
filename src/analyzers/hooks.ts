import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import type { AgentSnapshot, Finding } from '../types.js';
import { finding } from '../rules/finding.js';
import { fromRelative, sha256, toRelative } from '../util/files.js';
import { extractCommandTarget } from '../util/text.js';

function isExecutable(target: string): boolean {
  if (process.platform === 'win32') {
    return /\.(exe|bat|cmd|ps1|js|mjs|cjs|py|sh)$/i.test(target);
  }
  try {
    return (statSync(target).mode & 0o111) !== 0;
  } catch {
    return false;
  }
}

/** Variables the agent host sets for hooks, expanded to the scanned repository root. */
function hostVariables(root: string): Record<string, string> {
  const directory = root.split(path.sep).join('/');
  return { CLAUDE_PROJECT_DIR: directory, CLAUDE_PLUGIN_ROOT: directory, PLUGIN_ROOT: directory };
}

function resolveTarget(root: string, source: string, target: string): string | undefined {
  const sourceDirectory = path.dirname(fromRelative(root, source));
  const candidates = [
    path.resolve(root, target),
    path.resolve(sourceDirectory, target),
    path.resolve(root, '.claude', target)
  ];
  return candidates.find((candidate) => existsSync(candidate));
}

export function analyzeHooks(root: string, agents: AgentSnapshot[]): Finding[] {
  const findings: Finding[] = [];

  for (const agent of agents) {
    for (const hook of agent.hooks) {
      if (!hook.command.trim()) {
        findings.push(
          finding({
            id: 'HOOK_COMMAND_MISSING',
            level: 'error',
            category: 'hooks',
            verification: 'static',
            title: 'Hook command is empty',
            detail: `${hook.source}: hook ${hook.id} has no command`,
            path: hook.source,
            agent: agent.id,
            suggestion: 'Add a command or remove the hook entry'
          })
        );
        continue;
      }

      const target = extractCommandTarget(hook.command, hostVariables(root));
      if (!target) {
        findings.push(
          finding({
            id: 'HOOK_PROVENANCE',
            level: 'info',
            category: 'hooks',
            verification: 'static',
            title: 'Hook command recorded',
            detail: `${hook.source}: ${hook.event} hook resolved from ${hook.id}`,
            path: hook.source,
            agent: agent.id
          })
        );
        continue;
      }

      if (target.includes('${') || target.startsWith('$')) {
        findings.push(
          finding({
            id: 'HOOK_ENV_RUNTIME_CHECK',
            level: 'info',
            category: 'hooks',
            verification: 'static',
            title: 'Hook target depends on an environment variable',
            detail: `${hook.source}: target ${target} can only be resolved at runtime`,
            path: hook.source,
            agent: agent.id,
            suggestion: 'Verify this hook inside a real agent session'
          })
        );
        continue;
      }

      const resolved = resolveTarget(root, hook.source, target);
      if (!resolved) {
        findings.push(
          finding({
            id: 'HOOK_TARGET_MISSING',
            level: 'error',
            category: 'hooks',
            verification: 'resolved',
            title: 'Hook target is missing',
            detail: `${hook.source}: hook references ${target}, which does not exist`,
            path: hook.source,
            agent: agent.id,
            suggestion: 'Create the hook file or remove the hook entry'
          })
        );
        continue;
      }

      const hash = sha256(readFileSync(resolved, 'utf8'));
      const relativeTarget = toRelative(root, resolved);
      findings.push(
        finding({
          id: 'HOOK_PROVENANCE',
          level: 'info',
          category: 'hooks',
          verification: 'resolved',
          title: 'Hook target resolved',
          detail: `${hook.source}: ${hook.event} -> ${relativeTarget} (sha256:${hash})`,
          path: hook.source,
          agent: agent.id
        })
      );

      if (!isExecutable(resolved)) {
        findings.push(
          finding({
            id: 'HOOK_NOT_EXECUTABLE',
            level: 'warning',
            category: 'hooks',
            verification: 'resolved',
            title: 'Hook target is not executable',
            detail: `${relativeTarget} does not have an executable bit or recognized script extension`,
            path: relativeTarget,
            agent: agent.id,
            suggestion: 'Mark the script executable or invoke it through an explicit interpreter'
          })
        );
      }
    }
  }

  return findings;
}
