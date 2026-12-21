import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { scanProject } from '../src/engine.js';
import type { Finding } from '../src/types.js';

/** Writes files (relative path -> content) to a temp project and scans it. */
export function scanFiles(files: Record<string, string>): Finding[] {
  const root = mkdtempSync(path.join(tmpdir(), 'harnesslens-test-'));
  try {
    for (const [relative, content] of Object.entries(files)) {
      const absolute = path.join(root, relative);
      mkdirSync(path.dirname(absolute), { recursive: true });
      writeFileSync(absolute, content, 'utf8');
    }
    return scanProject(root).findings;
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

export function ids(findings: Finding[]): string[] {
  return findings.map((item) => item.id);
}
