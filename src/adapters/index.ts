import type { AgentId } from '../types.js';
import { claudeAdapter } from './claude.js';
import { codexAdapter } from './codex.js';
import { opencodeAdapter } from './opencode.js';
import type { AgentAdapter } from './types.js';

export const allAdapters: AgentAdapter[] = [claudeAdapter, codexAdapter, opencodeAdapter];

export function getAdapters(filter: AgentId[] | undefined = undefined): AgentAdapter[] {
  if (!filter || filter.length === 0) {
    return allAdapters;
  }
  return allAdapters.filter((adapter) => filter.includes(adapter.id));
}
