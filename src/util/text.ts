export interface FrontmatterResult {
  frontmatter: Record<string, string>;
  body: string;
  hasFrontmatter: boolean;
}

export function parseFrontmatter(content: string): FrontmatterResult {
  const normalized = content.replace(/\r\n/g, '\n');
  const match = normalized.match(/^---\n([\s\S]*?)\n---(?:\n|$)/);

  if (!match) {
    return { frontmatter: {}, body: normalized, hasFrontmatter: false };
  }

  const frontmatter: Record<string, string> = {};
  for (const line of (match[1] ?? '').split('\n')) {
    const separator = line.indexOf(':');
    if (separator <= 0) {
      continue;
    }

    const key = line.slice(0, separator).trim();
    const value = line
      .slice(separator + 1)
      .trim()
      .replace(/^['"]|['"]$/g, '');

    if (key && value) {
      frontmatter[key] = value;
    }
  }

  return {
    frontmatter,
    body: normalized.slice(match[0].length),
    hasFrontmatter: true
  };
}

export function parseJsonObject(text: string): Record<string, unknown> | undefined {
  try {
    const value: unknown = JSON.parse(text);
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      return value as Record<string, unknown>;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export function extractCommandTarget(command: string): string | undefined {
  const cleaned = command.trim().replace(/^(?:sudo\s+)/i, '');
  const match = cleaned.match(
    /(?<![\w:-])((?:\.\/|\.\.\/)[^\s"'|;]+|[A-Za-z0-9_.-]+\/[A-Za-z0-9_.\/-]+|[A-Za-z0-9_.-]+\.(?:js|mjs|cjs|ts|py|sh|bash|ps1|bat|cmd))/
  );
  const target = match?.[1];
  if (!target || !looksLikePath(target)) {
    return undefined;
  }
  if (cleaned.slice(0, match?.index ?? 0).includes('://')) {
    return undefined;
  }
  return target;
}

export function looksLikePath(token: string): boolean {
  const value = token.trim().replace(/^[`"']|[`"']$/g, '');
  if (!value || value.length > 180) {
    return false;
  }
  if (/^(https?:\/\/|mailto:|git@|#|\$\{|npm|pnpm|yarn|bun|pip|uv|node|python|bash|sh|pwsh|sudo|rm|curl|wget|git|echo)/i.test(value)) {
    return false;
  }
  if (/[*?[\]<>]/.test(value)) {
    return false;
  }
  return value.includes('/') || /\.[A-Za-z0-9]{1,8}$/.test(value);
}

export function normalizeInstructionLine(line: string): string {
  return line.trim().replace(/\s+/g, ' ');
}
