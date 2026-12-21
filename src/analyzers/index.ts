import type { AgentSnapshot, Finding } from '../types.js';
import { analyzeConfig } from './config.js';
import { analyzeContext } from './context.js';
import { analyzeHooks } from './hooks.js';
import { analyzeInstructions } from './instructions.js';
import { analyzeMcp } from './mcp.js';
import { analyzeReferences } from './references.js';
import { analyzeSecurity } from './security.js';
import { analyzeSkills } from './skills.js';

export interface Analyzer {
  name: string;
  analyze(root: string, agents: AgentSnapshot[]): Finding[];
}

export const analyzers: Analyzer[] = [
  { name: 'config', analyze: analyzeConfig },
  { name: 'instructions', analyze: (root, agents) => analyzeInstructions(agents, root) },
  { name: 'references', analyze: analyzeReferences },
  { name: 'skills', analyze: analyzeSkills },
  { name: 'hooks', analyze: analyzeHooks },
  { name: 'mcp', analyze: analyzeMcp },
  { name: 'security', analyze: analyzeSecurity },
  { name: 'context', analyze: (root, agents) => analyzeContext(agents) }
];
