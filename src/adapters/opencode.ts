import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import type { AgentSnapshot, ConfigFile } from '../types.js';
import { collectSkills, collectSubagents, hooksFromSettings, loadConfigFile, mcpFromJson } from './base.js';
import type { AgentAdapter } from './types.js';

const INSTRUCTION_FILES = ['AGENTS.md', '.opencode/AGENTS.md'];
const SETTINGS_FILES = ['opencode.json', '.opencode/opencode.json'];

export const opencodeAdapter: AgentAdapter = {
  id: 'opencode',
  name: 'OpenCode',

  detect(root: string): boolean {
    const globalConfig = path.join(homedir(), '.config', 'opencode', 'opencode.json');
    return (
      existsSync(path.join(root, '.opencode')) ||
      existsSync(globalConfig) ||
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
      const file = loadConfigFile(root, relative, 'opencode', 'instruction');
      if (file) {
        instructions.push(file);
        configPaths.push(relative);
      }
    }

    const allSettings = [...SETTINGS_FILES, '.mcp.json'];
    for (const relative of allSettings) {
      const file = loadConfigFile(root, relative, 'opencode', 'settings');
      if (file) {
        settings.push(file);
        configPaths.push(relative);
      }
    }

    const hooks = allSettings.flatMap((relative) => {
      const result = hooksFromSettings(root, relative, 'opencode');
      parseErrors.push(...result.errors);
      return result.hooks;
    });

    const mcpServers = allSettings.flatMap((relative) => {
      const result = mcpFromJson(root, relative, 'opencode');
      parseErrors.push(...result.errors);
      return result.servers;
    });

    const skills = collectSkills(root, ['.opencode/skills'], 'opencode');
    const subagents = collectSubagents(root, ['.opencode/agents'], 'opencode');

    for (const skill of skills) {
      configPaths.push(skill.path);
    }
    for (const subagent of subagents) {
      configPaths.push(subagent.path);
    }

    return {
      id: 'opencode',
      name: 'OpenCode',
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
