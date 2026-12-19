import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import type { AgentSnapshot, ConfigFile } from '../types.js';
import { collectSkills, collectSubagents, loadConfigFile, mcpFromJson, mcpFromToml } from './base.js';
import type { AgentAdapter } from './types.js';

const INSTRUCTION_FILES = ['AGENTS.md', '.codex/AGENTS.md'];
const SETTINGS_FILES = ['.codex/config.toml'];

export const codexAdapter: AgentAdapter = {
  id: 'codex',
  name: 'OpenAI Codex',

  detect(root: string): boolean {
    const globalConfig = path.join(homedir(), '.codex', 'config.toml');
    return (
      existsSync(path.join(root, '.codex')) ||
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
      const file = loadConfigFile(root, relative, 'codex', 'instruction');
      if (file) {
        instructions.push(file);
        configPaths.push(relative);
      }
    }

    for (const relative of SETTINGS_FILES) {
      const file = loadConfigFile(root, relative, 'codex', 'settings');
      if (file) {
        settings.push(file);
        configPaths.push(relative);
      }
    }

    const mcpFiles = [...SETTINGS_FILES, '.mcp.json'];
    const mcpServers = mcpFiles.flatMap((relative) => {
      const result = relative.endsWith('.toml')
        ? mcpFromToml(root, relative, 'codex')
        : mcpFromJson(root, relative, 'codex');
      parseErrors.push(...result.errors);
      return result.servers;
    });

    const skills = collectSkills(root, ['.codex/skills'], 'codex');
    const subagents = collectSubagents(root, ['.codex/agents'], 'codex');

    for (const skill of skills) {
      configPaths.push(skill.path);
    }
    for (const subagent of subagents) {
      configPaths.push(subagent.path);
    }

    return {
      id: 'codex',
      name: 'OpenAI Codex',
      detected: this.detect(root),
      configPaths: [...new Set(configPaths)].sort(),
      instructions,
      settings,
      skills,
      hooks: [],
      mcpServers,
      subagents,
      parseErrors: [...new Set(parseErrors)].sort()
    };
  }
};
