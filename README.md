<h1 align="center">HarnessLens</h1>
<p align="center"><em>Your agent reads a file you forgot existed. This tool tells you which one.</em></p>
<p align="center">
<img src="https://img.shields.io/badge/license-MIT-111111?style=flat-square" alt="MIT license">
<img src="https://img.shields.io/badge/node-%3E%3D20-111111?style=flat-square" alt="Node 20 or newer">
<img src="https://github.com/yasirusman85/harnesslens/actions/workflows/ci.yml/badge.svg" alt="CI">
</p>
<p align="center"><strong>Diagnostics for AI coding agent configuration. Know what your agents see, and what is silently broken.</strong><br><sub>Local-first. No API key. Deterministic rules.</sub></p>

---

Claude Code, Codex and OpenCode all read configuration from the repo. Instructions, skills, hooks and MCP servers pile up in `CLAUDE.md`, `AGENTS.md`, `.claude/`, `.codex/` and `opencode.json`. A hook points at a script that was renamed last month. Two files disagree about the package manager. Nothing fails loudly. The agent just behaves a little worse.

HarnessLens scans the repo, resolves what applies, checks the references, and reports what it found.

## Before / after

Without it, you find out when the agent does the wrong thing. With it, you get this on the same repo (trimmed, from `fixtures/sample-project`):

```text
HarnessLens v0.1.0  /path/to/project

Agents       Claude Code, OpenAI Codex, OpenCode
Config        8 detected · 2 instruction files
Findings      22  (7 errors, 12 warnings, 3 info)
Score         79/100

Categories
  config       100/100  0 findings
  instructions 58/100  7 findings
  skills       78/100  3 findings
  hooks        76/100  3 findings
  mcp          64/100  4 findings
  security     80/100  4 findings
  context      100/100  1 findings

Findings
  [error] Hook target is missing
          .claude/settings.json
          .claude/settings.json: hook references .claude/hooks/check.sh, which does not exist
          Fix: Create the hook file or remove the hook entry

  [error] Conflicting package manager rules
          Instructions mandate npm, pnpm in AGENTS.md, CLAUDE.md
          Fix: Choose one package manager and remove or qualify the conflicting rules

  [warn]  Dead file reference
          CLAUDE.md:13
          CLAUDE.md references scripts/setup.sh, which does not exist
          Fix: Create the file or update the reference

Result: INCOMPLETE (7 errors)
```

The full run lists all 22 findings. The `[info]` lines are real too, like the token estimate for your instruction files.

## How it works

Each scan runs four stages, in order:

1. **Discover.** Finds agent config files, skills, subagents, hooks and MCP servers.
2. **Resolve.** Works out which instruction files apply, and where they duplicate or override each other.
3. **Verify.** Checks that referenced files exist, frontmatter parses, hook targets and MCP commands resolve.
4. **Optimize.** Estimates instruction tokens and flags duplicated or redundant configuration.

Findings come from these rules. The table below lists them by category. The level is the default severity.

| Category | Rule ID | Level | What it flags |
| --- | --- | --- | --- |
| config | `CONFIG_PARSE_ERROR` | error | A JSON or TOML config file does not parse |
| config | `NO_AGENT_CONFIG` | info | No supported agent config was found |
| instructions | `INSTRUCTION_DUPLICATE` | warning | The same instruction line appears in several places |
| instructions | `CONFLICT_PACKAGE_MANAGER` | error | Files require different package managers |
| instructions | `CONFLICT_TEST_POLICY` | error | One file requires tests, another discourages them |
| instructions | `CONFLICT_COMMIT_POLICY` | warning | One file allows automatic commits, another forbids them |
| instructions | `CONFLICT_FORMATTING` | warning | Tabs and spaces are both mandated |
| references | `DEAD_FILE_REFERENCE` | warning | A markdown link or backticked path points to a missing file |
| skills | `SKILL_MISSING_FRONTMATTER_FIELD` | error | `SKILL.md` is missing `name` or `description` |
| skills | `SKILL_NAME_FORMAT` | warning | Skill name is not lowercase kebab-case |
| skills | `SKILL_DEAD_REFERENCE` | warning | Skill content references a missing path |
| skills | `SKILL_DUPLICATE_NAME` | warning | The same skill name is defined more than once |
| hooks | `HOOK_COMMAND_MISSING` | error | A hook command is empty |
| hooks | `HOOK_TARGET_MISSING` | error | A hook command references a file that does not exist |
| hooks | `HOOK_NOT_EXECUTABLE` | warning | Hook target lacks an executable bit or script extension |
| hooks | `HOOK_ENV_RUNTIME_CHECK` | info | Hook target depends on an environment variable |
| hooks | `HOOK_PROVENANCE` | info | Resolved hook source, target and hash are recorded |
| mcp | `MCP_MISSING_COMMAND` | error | An MCP server entry has no command or URL |
| mcp | `MCP_TARGET_MISSING` | error | An MCP command references a local file that does not exist |
| mcp | `MCP_ENV_RUNTIME_CHECK` | info | MCP config depends on an environment variable |
| security | `SECURITY_DANGEROUS_COMMAND` | warning | A suspicious shell pattern in a hook or skill |
| security | `SECURITY_UNPINNED_INSTALL` | warning | A package install command is not pinned |
| context | `CONTEXT_DUPLICATE_BLOCK` | info | The same multi-line block appears in more than one file |
| context | `CONTEXT_SIZE` | info | Estimated instruction token count |

How the reference and conflict rules decide:

- **Hook and MCP commands** are split like a shell would split them. Redirects (`2>/dev/null`), operators (`&&`, `|`, `;`), flags and inline code (`node -e "..."`) are ignored, and `bash -c '...'` is read as the script inside it. `$CLAUDE_PROJECT_DIR`, `${CLAUDE_PROJECT_DIR}`, `$CLAUDE_PLUGIN_ROOT` and `$PLUGIN_ROOT` are expanded to the scanned repo root before the file is looked up. An MCP `command` may be a string or an array (`["npx", "-y", "pkg"]`, as OpenCode writes it).
- **`CONFLICT_PACKAGE_MANAGER`** reads only prose mandates ("Use pnpm") and command text (`npm run`, `pnpm install`), not manager names inside link text, URLs or file names. A line that lists several managers is not a mandate. `npm install -g` and `npx` are ignored. The `packageManager` field in `package.json`, or a single lockfile, sets the project's manager: an instruction that names a different manager is a conflict with it. Findings always carry the file and line.
- **`DEAD_FILE_REFERENCE` and `SKILL_DEAD_REFERENCE`** check a reference against the repo root, the referencing file's folder, and `.claude/`. If none matches, a path also counts as present when some file or folder in the repo ends with it, because docs often cite paths relative to a sub-package. A trailing `:144` or `:13-14` line suffix is dropped. These are not treated as file references: URLs, mime types, git refs (`origin/dev`), identifiers (`Promise.all`), commands, globs, placeholders (`path/to/`, `<name>`), generated output (`dist/`, `node_modules/`, `__generated__/`), and extensionless `a/b` words that are not written as `./a/b` or `a/b/`. Files over 1 MB are not read, but they still count as present.

Each finding carries a verification level. `static` means the file was found and parsed. `resolved` means a reference was resolved to a concrete path or value. `runtime` is reserved for future agent-specific probes and no rule emits it yet. A hook target check is `resolved`. The tool can prove the path exists. It cannot prove the agent loaded the hook.

Scores start at 100 per category. Errors cost 12 points, warnings 5, info nothing. The overall score is the rounded average of the category scores.

Agent support in v0.1.0:

- **Claude Code:** `CLAUDE.md`, `.claude/**`, `.mcp.json`
- **Codex:** `AGENTS.md`, `.codex/**`
- **OpenCode:** `AGENTS.md`, `opencode.json`, `.opencode/**`

Cursor, Gemini CLI and GitHub Copilot are not implemented.

## Install

The npm package is not published. Install from source:

```bash
git clone https://github.com/yasirusman85/harnesslens.git
cd harnesslens
npm install
npm run build
node dist/src/cli.js scan
```

Requires Node 20 or newer. CI runs on Node 22.

Pass flags by calling `node dist/src/cli.js` directly. That was it.

## Commands

| Command | What it does |
| --- | --- |
| `scan [path]` | Full cross-agent diagnostic scan. Default when you want everything. |
| `agents [path]` | List detected agent environments, project and global |
| `instructions [path]` | Run only the instruction findings |
| `skills [path]` | Run only the skill and subagent findings |
| `integrations [path]` | Run only hook and MCP findings |
| `context [path]` | Run only context findings |
| `report [path]` | Write a report. Defaults to HTML. Add `--json` or `--sarif` for those formats. |
| `fix [path]` | Print repair proposals. Use `--dry-run`; see below. |
| `help` | Show help |
| `version` | Show version |

`path` defaults to the current directory.

| Flag | What it does |
| --- | --- |
| `--json` | Machine-readable JSON output |
| `--html` | HTML output |
| `--sarif` | SARIF 2.1.0 output |
| `--out <file>` | Write output to a file instead of stdout |
| `--agent <id>` | Limit the scan to `claude`, `codex` or `opencode` |
| `--dry-run` | Preview fixes without changing files |
| `--no-color` | Disable terminal colors |
| `-h`, `--help` | Show help |
| `-v`, `--version` | Show version |

Examples:

```bash
node dist/src/cli.js scan ../my-app
node dist/src/cli.js scan --json > harnesslens.json
node dist/src/cli.js report --html --out harnesslens.html
node dist/src/cli.js fix --dry-run
```

`fix` does not change files in v0.1.0. Without `--dry-run` it prints the proposals and a note that automatic application is disabled.

## CI

Both formats are for machines. Use `--json` to keep the data, `--sarif` to feed GitHub code scanning.

```bash
node dist/src/cli.js scan --json > harnesslens.json
node dist/src/cli.js scan --sarif > harnesslens.sarif
```

Exit codes:

```text
0  no errors
1  one or more errors
2  CLI or runtime failure
```

A GitHub Actions job that builds from source and uploads the report, the same way this repo's CI does:

```yaml
name: harnesslens
on: [push, pull_request]
jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm ci
      - run: npm run build
      - run: node dist/src/cli.js scan --sarif > harnesslens.sarif
```

## FAQ

**Does it need the network?**
No. It reads files in the repo and runs deterministic rules. It never calls an agent or an API.

**Does it need a config file?**
No. It finds the agent files by path. The fixture in `fixtures/sample-project` shows what it looks for.

**Does a passing scan mean the agent works?**
No. A clean scan means the references resolve and the rules pass. It does not prove the agent loaded a hook or followed an instruction. That would need a runtime probe, and none exists yet.

**Why does `--help` as the first argument fail?**
Flags are only parsed after the command. `scan --help` and `scan -v` work. A bare `--help` or `--version` as the first argument is read as a command name and exits with code 2. Use the `help` or `version` commands instead.

**Why is there a `fixtures/` folder?**
It is a broken project on purpose. Run `scan` on it to see every rule fire.

## License

[MIT](LICENSE). Use it, fork it, and tell it when it is wrong.
