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

const SCRIPT_EXTENSION = /\.(?:js|mjs|cjs|ts|py|sh|bash|ps1|bat|cmd|rb|pl)$/i;
const SHELL_WRAPPERS = new Set(['bash', 'sh', 'zsh', 'dash', 'ksh']);
const SEPARATORS = new Set(['|', '||', '&&', ';', '&', '(', ')', '{', '}', '!', 'then', 'do', 'else', 'fi', 'done', 'if']);

/** Splits a shell command into words, honouring quotes and separating operators and redirects. */
export function shellTokens(command: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let started = false;
  let quote: '"' | "'" | undefined;
  const flush = (): void => {
    if (started) {
      tokens.push(current);
    }
    current = '';
    started = false;
  };
  for (let index = 0; index < command.length; index += 1) {
    const char = command[index] ?? '';
    if (quote) {
      if (char === quote) {
        quote = undefined;
      } else if (char === '\\' && quote === '"' && index + 1 < command.length) {
        index += 1;
        current += command[index];
      } else {
        current += char;
      }
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      started = true;
    } else if (char === '\\' && index + 1 < command.length) {
      index += 1;
      current += command[index];
      started = true;
    } else if (/\s/.test(char)) {
      flush();
    } else if (char === ';' || char === '|' || char === '&' || char === '(' || char === ')') {
      // A redirect such as 2>&1 or &> keeps its & with the redirect token.
      if (char === '&' && (/[<>]$/.test(current) || command[index + 1] === '>')) {
        current += char;
        started = true;
        continue;
      }
      flush();
      let operator = char;
      while ((char === '|' || char === '&') && command[index + 1] === char && operator.length < 2) {
        operator += char;
        index += 1;
      }
      tokens.push(operator);
    } else if ((char === '>' || char === '<') && !/\$\{?$/.test(current)) {
      // Redirect: emit what we have if it is only a file descriptor, then the operator.
      if (started && !/^\d+$/.test(current)) {
        flush();
      } else {
        current = '';
        started = false;
      }
      let operator = char;
      while (command[index + 1] === char || command[index + 1] === '&' || command[index + 1] === '|') {
        index += 1;
        operator += command[index];
        if (operator.length >= 3) {
          break;
        }
      }
      tokens.push(`\u0000${operator}`);
    } else {
      current += char;
      started = true;
    }
  }
  flush();
  return tokens;
}

function isRedirect(token: string): boolean {
  return token.startsWith('\u0000');
}

function scriptCandidate(token: string): boolean {
  if (!token || token.startsWith('-') || token.includes('://') || /^[A-Za-z_][A-Za-z0-9_]*=/.test(token)) {
    return false;
  }
  if (token.startsWith('$') && !token.includes('/')) {
    return false;
  }
  if (token.startsWith('/dev/') || token === '/dev/null') {
    return false;
  }
  return token.startsWith('./') || token.startsWith('../') || token.startsWith('/') || token.startsWith('~/') ||
    /^\$\{?[A-Za-z_]\w*\}?\//.test(token) || SCRIPT_EXTENSION.test(token) || (token.includes('/') && looksLikePath(token));
}

/**
 * The script a hook or MCP command runs, ignoring redirects, operators, flags and
 * inline scripts. Variables in `variables` (name -> value) are expanded first.
 */
export function extractCommandTarget(command: string, variables: Record<string, string> = {}, depth = 0): string | undefined {
  let text = command.trim();
  for (const [name, value] of Object.entries(variables)) {
    text = text.replace(new RegExp(`\\$\\{${name}\\}|\\$${name}(?![A-Za-z0-9_])`, 'g'), value);
  }
  const tokens = shellTokens(text);
  let commandStart = true;
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index] ?? '';
    if (isRedirect(token)) {
      index += 1; // skip the redirect target (2>/dev/null, > out.log)
      continue;
    }
    if (SEPARATORS.has(token)) {
      commandStart = true;
      continue;
    }
    if (commandStart) {
      commandStart = false;
      const name = token.split('/').pop() ?? token;
      if (name === 'sudo' || name === 'env' || name === 'exec' || name === 'time' || name === 'command') {
        commandStart = true;
        continue;
      }
      if (SHELL_WRAPPERS.has(name) && depth < 3) {
        const flag = tokens.findIndex((item, at) => at > index && /^-[a-z]*c$/.test(item));
        const inner = flag >= 0 ? tokens[flag + 1] : undefined;
        if (inner !== undefined) {
          const found = extractCommandTarget(inner, {}, depth + 1);
          if (found) {
            return found;
          }
          // Skip the rest of the wrapper: its argument was the script text.
          index = flag + 1;
          continue;
        }
      }
      if (scriptCandidate(token) && (token.startsWith('./') || token.startsWith('../') || token.startsWith('/') || token.startsWith('~/') || token.includes('/') || SCRIPT_EXTENSION.test(token))) {
        return finalizeTarget(token);
      }
      continue;
    }
    // Interpreter inline-code flags: the next word is code, not a path.
    if (/^(?:-e|-c|-p|--eval|--print|-r|--require|--import|--loader|--input-type=.*)$/.test(token) && token !== '-r' && token !== '--require' && token !== '--import' && token !== '--loader') {
      if (!token.startsWith('--input-type')) {
        index += 1;
      }
      continue;
    }
    if (token.startsWith('-')) {
      continue;
    }
    if (scriptCandidate(token)) {
      return finalizeTarget(token);
    }
  }
  return undefined;
}

function finalizeTarget(token: string): string | undefined {
  return looksLikePath(token.replace(/^\$\{?[A-Za-z_]\w*\}?/, 'x')) || SCRIPT_EXTENSION.test(token) ? token : undefined;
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

const KNOWN_EXTENSIONS = new Set([
  'md', 'mdx', 'markdown', 'txt', 'json', 'jsonc', 'json5', 'yml', 'yaml', 'toml', 'ini', 'cfg', 'conf', 'xml', 'csv', 'tsv',
  'ts', 'tsx', 'mts', 'cts', 'js', 'jsx', 'mjs', 'cjs', 'py', 'rb', 'go', 'rs', 'java', 'kt', 'swift', 'c', 'h', 'cpp', 'hpp',
  'cs', 'php', 'lua', 'sh', 'bash', 'zsh', 'ps1', 'bat', 'cmd', 'sql', 'graphql', 'gql', 'proto', 'html', 'htm', 'css', 'scss',
  'less', 'svg', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'ico', 'pdf', 'lock', 'gradle', 'tf', 'vue', 'svelte', 'astro', 'dart', 'ex', 'exs'
]);
const GENERATED_ROOTS = /^(?:\.\/)?(?:node_modules|dist|build|out|coverage|target|\.git|\.next|\.cache|\.turbo|tmp|temp|\.venv|venv|__pycache__)(?:\/|$)/;
const PLACEHOLDER_PATH = /(?:^|\/)(?:path\/to|your[-_]|my[-_]|<|YYYY|NNN|XXX)|\/to\/(?:file|your)|example\.(?:com|org)/i;
const GENERATED_SEGMENT = /(?:^|\/)(?:node_modules|dist|build|__generated__|generated|\.next|coverage|__pycache__)(?:\/|$)/;
const NAME_PLACEHOLDER = /[a-z]Name(?:[./]|$)|^Name\b/;
const MIME_PREFIX = /^(?:application|text|image|audio|video|multipart)\//i;
const DOMAIN_PREFIX = /^[\w-]+(?:\.[\w-]+)*\.(?:com|org|net|io|dev|ai|app|co|sh|so|cloud)(?:[:/]|$)/i;

/**
 * Turns a markdown link target or code span into a repo-relative path to check,
 * or undefined when it is not a file reference (a URL, command, identifier, glob,
 * placeholder, mime type, generated or git-ignored output).
 */
export function referenceTarget(raw: string): string | undefined {
  let value = raw.trim().replace(/^[`"']|[`"']$/g, '').split('#')[0]?.split('?')[0]?.trim() ?? '';
  // file.ts:144 and file.ts:13-14 point into a file; check the file.
  value = value.replace(/:(?:L?\d+)(?:[-:]L?\d+)*$/, '');
  if (!value || !looksLikePath(value)) {
    return undefined;
  }
  if (/[\s(){}|,;"'`=$<>*?%\\]|^\.{3}|\.\.\./.test(value) || /\[|\]/.test(value)) {
    return undefined;
  }
  if (value.startsWith('/') || value.startsWith('~') || value.startsWith('@') || value.startsWith('//')) {
    return undefined;
  }
  if (MIME_PREFIX.test(value) || DOMAIN_PREFIX.test(value) || PLACEHOLDER_PATH.test(value) || GENERATED_ROOTS.test(value) || GENERATED_SEGMENT.test(value) || NAME_PLACEHOLDER.test(value)) {
    return undefined;
  }
  const segments = value.split('/').filter(Boolean);
  if (segments.length === 0 || !segments.some((segment) => /[A-Za-z]{3}/.test(segment)) || segments.includes('..') && segments.every((segment) => segment === '..')) {
    return undefined;
  }
  const last = segments[segments.length - 1] ?? '';
  const extension = /\.([A-Za-z0-9]+)$/.exec(last)?.[1]?.toLowerCase();
  if (extension) {
    if (!KNOWN_EXTENSIONS.has(extension)) {
      return undefined; // Promise.all, agent.updated, process.stdout.columns
    }
    if (last === `.${extension}` && extension !== 'md') {
      return undefined; // .env, .json: names, not files
    }
  } else if (!(/^\.{1,2}\//.test(value) || /^\.[\w-]+\//.test(value) || (value.endsWith('/') && segments.length > 1))) {
    // An extensionless a/b is as likely a git ref (origin/dev), owner/repo or a module as a directory.
    return undefined;
  }
  if (/^(?:origin|upstream|refs|remotes)\//.test(value) || (extension && /^(?:png|jpe?g|gif|webp|svg|ico)$/.test(extension) && segments.filter((segment) => segment !== '.').length === 1)) {
    return undefined; // git refs; image names with no directory are usually generated at run time
  }
  if (/\.(?:log|tmp|bak|swp|map|min\.js)$/i.test(value) || /(?:^|\/)\.env(?:\.|$)/.test(value)) {
    return undefined;
  }
  return value;
}
