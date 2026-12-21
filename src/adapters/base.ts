import path from 'node:path';
import type {
  AgentId,
  ConfigFile,
  ConfigKind,
  HookConfig,
  McpServerConfig,
  SkillConfig,
  SubagentConfig
} from '../types.js';
import { fromRelative, listFiles, readText, toRelative } from '../util/files.js';
import { parseFrontmatter, parseJsonObject } from '../util/text.js';

export function loadConfigFile(
  root: string,
  relative: string,
  agent: AgentId | 'shared',
  kind: ConfigKind
): ConfigFile | undefined {
  const absolute = fromRelative(root, relative);
  const content = readText(absolute);
  if (content === undefined) {
    return undefined;
  }
  return { path: relative, agent, kind, content };
}

export function collectSkills(
  root: string,
  prefixes: string[],
  agent: AgentId
): SkillConfig[] {
  return listFiles(root)
    .filter((absolute) => path.basename(absolute) === 'SKILL.md')
    .filter((absolute) => {
      const relative = toRelative(root, absolute);
      return prefixes.some(
        (prefix) => relative === prefix || relative.startsWith(`${prefix.replace(/\/$/, '')}/`)
      );
    })
    .map((absolute) => {
      const content = readText(absolute) ?? '';
      const { frontmatter, hasFrontmatter } = parseFrontmatter(content);
      const fallbackName = path.basename(path.dirname(absolute));
      const name = frontmatter['name'] ?? fallbackName;
      const errors: string[] = [];

      if (!hasFrontmatter) {
        errors.push('missing YAML frontmatter');
      }
      if (!frontmatter['name']) {
        errors.push('missing name');
      }
      if (!frontmatter['description']) {
        errors.push('missing description');
      }

      return {
        name,
        path: toRelative(root, absolute),
        agent,
        content,
        frontmatter,
        valid: errors.length === 0,
        errors
      };
    });
}

export function collectSubagents(
  root: string,
  prefixes: string[],
  agent: AgentId
): SubagentConfig[] {
  return listFiles(root)
    .filter((absolute) => absolute.endsWith('.md'))
    .filter((absolute) => {
      const relative = toRelative(root, absolute);
      return prefixes.some(
        (prefix) => relative.startsWith(`${prefix.replace(/\/$/, '')}/`) &&
          relative.slice(prefix.replace(/\/$/, '').length + 1).indexOf('/') === -1
      );
    })
    .map((absolute) => ({
      name: path.basename(absolute, '.md'),
      path: toRelative(root, absolute),
      agent,
      content: readText(absolute) ?? ''
    }));
}

export function hooksFromSettings(
  root: string,
  relative: string,
  agent: AgentId
): { hooks: HookConfig[]; errors: string[] } {
  const absolute = fromRelative(root, relative);
  const content = readText(absolute);
  if (content === undefined) {
    return { hooks: [], errors: [] };
  }

  const settings = parseJsonObject(content);
  if (!settings) {
    return { hooks: [], errors: [`${relative}: invalid JSON`] };
  }

  const hooks: HookConfig[] = [];
  const configured = settings['hooks'];

  if (configured && typeof configured === 'object' && !Array.isArray(configured)) {
    for (const [event, groups] of Object.entries(configured as Record<string, unknown>)) {
      if (!Array.isArray(groups)) {
        continue;
      }

      groups.forEach((group, groupIndex) => {
        if (!group || typeof group !== 'object') {
          return;
        }

        const entries = (group as Record<string, unknown>)['hooks'];
        if (!Array.isArray(entries)) {
          return;
        }

        entries.forEach((entry, hookIndex) => {
          if (!entry || typeof entry !== 'object') {
            return;
          }

          const command = (entry as Record<string, unknown>)['command'];
          hooks.push({
            id: `${relative}:${event}:${groupIndex}:${hookIndex}`,
            event,
            command: typeof command === 'string' ? command : '',
            source: relative,
            agent
          });
        });
      });
    }
  }

  if (Array.isArray(configured)) {
    configured.forEach((entry, hookIndex) => {
      if (!entry || typeof entry !== 'object') {
        return;
      }
      const record = entry as Record<string, unknown>;
      hooks.push({
        id: `${relative}:flat:${hookIndex}`,
        event: typeof record['event'] === 'string' ? record['event'] : 'unknown',
        command: typeof record['command'] === 'string' ? record['command'] : '',
        source: relative,
        agent
      });
    });
  }

  return { hooks, errors: [] };
}

function collectEnvironmentReferences(value: unknown): string[] {
  const references: string[] = [];
  const visit = (item: unknown): void => {
    if (typeof item === 'string') {
      if (item.includes('${')) {
        references.push(item);
      }
      return;
    }
    if (Array.isArray(item)) {
      item.forEach(visit);
      return;
    }
    if (item && typeof item === 'object') {
      Object.values(item as Record<string, unknown>).forEach(visit);
    }
  };
  visit(value);
  return [...new Set(references)];
}

export function mcpFromJson(
  root: string,
  relative: string,
  agent: AgentId
): { servers: McpServerConfig[]; errors: string[] } {
  const absolute = fromRelative(root, relative);
  const content = readText(absolute);
  if (content === undefined) {
    return { servers: [], errors: [] };
  }

  const config = parseJsonObject(content);
  if (!config) {
    return { servers: [], errors: [`${relative}: invalid JSON`] };
  }

  const rawServers = config['mcpServers'] ?? config['mcp'] ?? config['servers'];
  if (!rawServers || typeof rawServers !== 'object' || Array.isArray(rawServers)) {
    return { servers: [], errors: [] };
  }

  const servers: McpServerConfig[] = [];
  for (const [name, value] of Object.entries(rawServers as Record<string, unknown>)) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      servers.push({
        name,
        command: undefined,
        args: [],
        url: undefined,
        source: relative,
        agent,
        valid: false,
        errors: ['entry is not an object'],
        environmentReferences: []
      });
      continue;
    }

    const record = value as Record<string, unknown>;
    const rawCommand = record['command'];
    // OpenCode writes the command as an array: ["npx", "-y", "pkg"]. Keep it as one shell line.
    const command =
      typeof rawCommand === 'string'
        ? rawCommand
        : Array.isArray(rawCommand) && rawCommand.length > 0 && rawCommand.every((item) => typeof item === 'string')
          ? (rawCommand as string[]).map((item) => (/^[\w@%+=:,./-]+$/.test(item) ? item : `'${item.replace(/'/g, `'\\''`)}'`)).join(' ')
          : undefined;
    const url = typeof record['url'] === 'string' ? record['url'] : undefined;
    const args = Array.isArray(record['args'])
      ? record['args'].filter((item): item is string => typeof item === 'string')
      : [];

    servers.push({
      name,
      command,
      args,
      url,
      source: relative,
      agent,
      valid: Boolean(command || url),
      errors: command || url ? [] : ['missing command or url'],
      environmentReferences: collectEnvironmentReferences(record)
    });
  }

  return { servers, errors: [] };
}

export function mcpFromToml(
  root: string,
  relative: string,
  agent: AgentId
): { servers: McpServerConfig[]; errors: string[] } {
  const absolute = fromRelative(root, relative);
  const content = readText(absolute);
  if (content === undefined) {
    return { servers: [], errors: [] };
  }

  const servers: McpServerConfig[] = [];
  let current: McpServerConfig | undefined;
  const sectionPattern = /^\s*\[(?:mcp_servers|mcp)\.(?:"([^"]+)"|'([^']+)'|([^\]]+))\]/;

  for (const line of content.replace(/\r\n/g, '\n').split('\n')) {
    const section = line.match(sectionPattern);
    if (section) {
      current = {
        name: (section[1] ?? section[2] ?? section[3] ?? 'unnamed').trim(),
        command: undefined,
        args: [],
        url: undefined,
        source: relative,
        agent,
        valid: false,
        errors: [],
        environmentReferences: []
      };
      servers.push(current);
      continue;
    }

    if (!current) {
      continue;
    }

    if (line.includes('${')) {
      current.environmentReferences.push(line);
    }

    const command = line.match(/^\s*command\s*=\s*["']([^"']+)["']/);
    if (command?.[1]) {
      current.command = command[1];
      continue;
    }

    const url = line.match(/^\s*url\s*=\s*["']([^"']+)["']/);
    if (url?.[1]) {
      current.url = url[1];
      continue;
    }

    const args = line.match(/^\s*args\s*=\s*\[([^\]]*)\]/);
    if (args?.[1]) {
      current.args = args[1]
        .split(',')
        .map((item) => item.trim().replace(/^['"]|['"]$/g, ''))
        .filter(Boolean);
    }
  }

  for (const server of servers) {
    server.valid = Boolean(server.command || server.url);
    server.environmentReferences = [...new Set(server.environmentReferences)];
    if (!server.valid) {
      server.errors.push('missing command or url');
    }
  }

  return { servers, errors: [] };
}
