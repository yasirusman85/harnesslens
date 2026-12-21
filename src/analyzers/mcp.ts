import { existsSync } from 'node:fs';
import path from 'node:path';
import type { AgentSnapshot, Finding, McpServerConfig } from '../types.js';
import { finding } from '../rules/finding.js';
import { fromRelative } from '../util/files.js';
import { extractCommandTarget } from '../util/text.js';

function uniqueServers(agents: AgentSnapshot[]): McpServerConfig[] {
  const servers = new Map<string, McpServerConfig>();
  for (const agent of agents) {
    for (const server of agent.mcpServers) {
      const key = `${server.source}:${server.name}`;
      if (!servers.has(key)) {
        servers.set(key, server);
      }
    }
  }
  return [...servers.values()].sort(
    (a, b) => `${a.source}:${a.name}`.localeCompare(`${b.source}:${b.name}`)
  );
}

export function analyzeMcp(root: string, agents: AgentSnapshot[]): Finding[] {
  const findings: Finding[] = [];

  for (const server of uniqueServers(agents)) {
    if (!server.valid) {
      findings.push(
        finding({
          id: 'MCP_MISSING_COMMAND',
          level: 'error',
          category: 'mcp',
          verification: 'static',
          title: 'MCP server has no command or URL',
          detail: `${server.source}: server "${server.name}" ${server.errors.join(', ') || 'is invalid'}`,
          path: server.source,
          agent: server.agent,
          suggestion: 'Add a command or url to the server definition'
        })
      );
      continue;
    }

    const runtimeValue = [
      ...server.environmentReferences,
      server.command ?? '',
      server.url ?? '',
      ...server.args
    ].find((value) => value.includes('${'));

    if (runtimeValue) {
      findings.push(
        finding({
          id: 'MCP_ENV_RUNTIME_CHECK',
          level: 'info',
          category: 'mcp',
          verification: 'static',
          title: 'MCP configuration depends on environment',
          detail: `${server.source}: server "${server.name}" uses ${runtimeValue}; resolution requires a runtime check`,
          path: server.source,
          agent: server.agent,
          suggestion: 'Verify this server inside the agent at runtime'
        })
      );
    }

    if (!server.command) {
      continue;
    }

    const target = extractCommandTarget(server.command, {
      CLAUDE_PROJECT_DIR: root.split(path.sep).join('/'),
      CLAUDE_PLUGIN_ROOT: root.split(path.sep).join('/')
    });
    if (!target || target.includes('${') || target.startsWith('$')) {
      continue;
    }

    const sourceDirectory = path.dirname(fromRelative(root, server.source));
    const candidates = [path.resolve(root, target), path.resolve(sourceDirectory, target)];
    if (candidates.some((candidate) => existsSync(candidate))) {
      continue;
    }

    findings.push(
      finding({
        id: 'MCP_TARGET_MISSING',
        level: 'error',
        category: 'mcp',
        verification: 'resolved',
        title: 'MCP server target is missing',
        detail: `${server.source}: server "${server.name}" references ${target}, which does not exist`,
        path: server.source,
        agent: server.agent,
        suggestion: 'Install the server or update the command path'
      })
    );
  }

  return findings;
}
