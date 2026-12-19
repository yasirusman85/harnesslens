import type { Finding } from '../types.js';

type FindingInput = Omit<Finding, 'path' | 'line' | 'agent' | 'suggestion'> &
  Partial<Pick<Finding, 'path' | 'line' | 'agent' | 'suggestion'>>;

export function finding(input: FindingInput): Finding {
  return {
    path: undefined,
    line: undefined,
    agent: undefined,
    suggestion: undefined,
    ...input
  };
}
