import type { AgentId, AgentSnapshot } from '../types.js';

export interface AgentAdapter {
  id: AgentId;
  name: string;
  detect(root: string): boolean;
  collect(root: string): AgentSnapshot;
}
