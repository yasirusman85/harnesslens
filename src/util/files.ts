import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const IGNORED_DIRECTORIES = new Set([
  'node_modules',
  '.git',
  'dist',
  'coverage',
  '.next',
  '.cache',
  'vendor',
  '.turbo'
]);

const IGNORED_FILES = new Set(['.DS_Store', 'Thumbs.db']);

export function pathExists(target: string): boolean {
  return existsSync(target);
}

export function readText(target: string): string | undefined {
  try {
    return readFileSync(target, 'utf8');
  } catch {
    return undefined;
  }
}

export function toRelative(root: string, target: string): string {
  const relative = path.relative(root, target);
  return relative.split(path.sep).join('/') || '.';
}

export function fromRelative(root: string, relative: string): string {
  return path.resolve(root, relative.split('/').join(path.sep));
}

export function listFiles(root: string, subdirectory: string | undefined = undefined): string[] {
  const start = subdirectory ? path.resolve(root, subdirectory) : root;
  if (!existsSync(start)) {
    return [];
  }

  const files: string[] = [];
  const pending: string[] = [start];

  while (pending.length > 0) {
    const directory = pending.pop();
    if (!directory) {
      continue;
    }

    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (IGNORED_DIRECTORIES.has(entry.name) || IGNORED_FILES.has(entry.name)) {
        continue;
      }

      const fullPath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        pending.push(fullPath);
      } else if (entry.isFile()) {
        files.push(fullPath);
      }
    }
  }

  return files.sort();
}

export function sha256(text: string): string {
  return createHash('sha256').update(text).digest('hex').slice(0, 12);
}

export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

export function lineAt(content: string, index: number): number {
  return content.slice(0, index).split('\n').length;
}
