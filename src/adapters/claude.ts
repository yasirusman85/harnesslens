import { existsSync } from 'node:fs';
import path from 'node:path';
import type { AgentSnapshot, ConfigFile } from '../types.js';
import { collectSkills, collectSubagents, hooksFromSettings, loadConfigFile, mcpFromJson } from './base.js';
import type { AgentAdapter } from './types.js';

const SETTINGS_FILES = ['.claude/settings.json', '.claude/settings.local.json', '.mcp.json'];
const INSTRUCTION_FILES = ['CLAUDE.md', '.claude/CLAUDE.md'];

export const claudeAdapter: AgentAdapter = {
  id: 'claude',
  name: 'Claude Code',

  detect(root: string): boolean {
    return (
      existsSync(path.join(root, '.claude')) ||
      INSTRUCTION_FILES.some((file) => existsSync(path.join(root, file))) ||
      SETTINGS_FILES.some((file) => existsSync(path.join(root, file)))
    );
  },

  collect(root: string): AgentSnapshot {
    const configPaths: string[] = [];
    const instructions: ConfigFile[] = [];
    const settings: ConfigFile[] = [];
    const parseErrors: string[] = [];

    for (const relative of INSTRUCTION_FILES) {
      const file = loadConfigFile(root, relative, 'claude', 'instruction');
      if (file) {
        instructions.push(file);
        configPaths.push(relative);
      }
    }

    for (const relative of SETTINGS_FILES) {
      const file = loadConfigFile(root, relative, 'claude', 'settings');
      if (file) {
        settings.push(file);
        configPaths.push(relative);
      }
    }

    const hooks = SETTINGS_FILES.flatMap((relative) => {
      const result = hooksFromSettings(root, relative, 'claude');
      parseErrors.push(...result.errors);
      return result.hooks;
    });

    const mcpServers = SETTINGS_FILES.flatMap((relative) => {
      const result = mcpFromJson(root, relative, 'claude');
      parseErrors.push(...result.errors);
      return result.servers;
    });

    const skills = collectSkills(root, ['.claude/skills'], 'claude');
    const subagents = collectSubagents(root, ['.claude/agents'], 'claude');

    for (const skill of skills) {
      configPaths.push(skill.path);
    }
    for (const subagent of subagents) {
      configPaths.push(subagent.path);
    }

    return {
      id: 'claude',
      name: 'Claude Code',
      detected: this.detect(root),
      configPaths: [...new Set(configPaths)].sort(),
      instructions,
      settings,
      skills,
      hooks,
      mcpServers,
      subagents,
      parseErrors: [...new Set(parseErrors)].sort()
    };
  }
};
