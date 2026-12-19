import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { allAdapters } from '../adapters/index.js';
import type { AgentId } from '../types.js';

export interface InstalledAgent {
  id: AgentId;
  name: string;
  projectDetected: boolean;
  installedGlobally: boolean;
  globalConfigs: string[];
}

const GLOBAL_CONFIGS: Record<AgentId, string[]> = {
  claude: ['.claude/CLAUDE.md', '.claude/settings.json', '.claude/skills'],
  codex: ['.codex/AGENTS.md', '.codex/config.toml'],
  opencode: ['.config/opencode/opencode.json', '.opencode/opencode.json']
};

export function inspectInstalledAgents(root: string): InstalledAgent[] {
  const home = homedir();
  return allAdapters.map((adapter) => {
    const globalConfigs = GLOBAL_CONFIGS[adapter.id]
      .map((relative) => path.join(home, ...relative.split('/')))
      .filter((candidate) => existsSync(candidate))
      .map((candidate) => path.relative(home, candidate).split(path.sep).join('/'));

    return {
      id: adapter.id,
      name: adapter.name,
      projectDetected: adapter.detect(root),
      installedGlobally: globalConfigs.length > 0,
      globalConfigs
    };
  });
}
