# HarnessLens

The observability and diagnostic CLI for AI coding agents.

**Know what your coding agents see, what they can use, and what is silently broken.**

HarnessLens scans a repository for Claude Code, Codex, and OpenCode configuration, resolves what applies, verifies static references, and reports actionable findings. It is local-first, deterministic, and needs no API key.

## Quick start

```bash
npm install
npm run build
node dist/src/cli.js scan
```

Use `node dist/src/cli.js` directly when passing flags. The npm package is not published yet. Once released, this becomes:

```bash
npx harnesslens scan
```

Example output:

```text
HarnessLens v0.1.0  /path/to/project

Agents        Claude Code, Codex, OpenCode
Config        7 detected
Findings      6  (2 errors, 3 warnings, 1 info)
Score         68/100  Configuration 90 · Instructions 55 · Skills 70 · Hooks 40 · MCP 80 · Security 75 · Context 60

[error]   hooks    Hook target missing
          .claude/settings.json: hook references .claude/hooks/check.sh which does not exist
          Suggestion: create the hook file or remove the hook entry

[warn]    instructions  Conflicting package manager rules
          AGENTS.md, CLAUDE.md: one file says npm, another says pnpm

[info]    context  92 estimated instruction tokens
```

## What it checks

| Stage | Checks |
| --- | --- |
| Discover | Agent config files, skills, subagents, hooks, MCP servers |
| Resolve | Which instruction files apply, duplicates, overrides, effective paths |
| Verify | Missing files, invalid frontmatter, broken hook targets, command references |
| Optimize | Token estimates, duplicate instructions, redundant configuration |

MVP agents:

- Claude Code: `CLAUDE.md`, `.claude/**`, `.mcp.json`
- Codex: `AGENTS.md`, `.codex/**`
- OpenCode: `AGENTS.md`, `opencode.json`, `.opencode/**`

Cursor, Gemini CLI, and GitHub Copilot adapters are planned after the architecture is proven.

## Commands

```bash
harnesslens scan [path]              # hero command: full diagnostic scan
harnesslens agents [path]            # list detected agent environments
harnesslens instructions [path]      # analyze instruction files
harnesslens skills [path]            # validate skills and subagents
harnesslens integrations [path]      # validate hooks and MCP servers
harnesslens context [path]           # estimate context consumption
harnesslens report [path] --html     # write a shareable HTML report
harnesslens scan --json              # machine-readable output
harnesslens scan --sarif             # SARIF output for CI
harnesslens fix [path] --dry-run     # preview safe repair proposals
```

Global flags:

```text
--json              output JSON
--html              output HTML
--sarif             output SARIF 2.1.0
--out <file>        write report to a file
--agent <id>        limit scan to claude, codex, or opencode
--no-color          disable terminal colors
--help              show help
--version           show version
```

## Verification levels

HarnessLens does not pretend static inspection is runtime proof.

| Level | Meaning |
| --- | --- |
| `static` | File/config was found and parsed. No execution claim. |
| `resolved` | Reference was resolved to a concrete path or value. |
| `runtime` | Behavior was actually invoked. Reserved for future agent-specific probes. |

A hook target check is `resolved`: the tool can prove the configured path exists, but not that the agent loaded or executed the hook.

## JSON and CI

```bash
harnesslens scan --json > harnesslens.json
harnesslens scan --sarif > harnesslens.sarif
```

Exit codes:

```text
0  no errors
1  one or more errors
2  CLI/runtime failure
```

GitHub Actions:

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
      - run: npx harnesslens scan --sarif > harnesslens.sarif
```

## Architecture

```text
src/
  cli/          argument parsing and command dispatch
  adapters/     native agent config -> normalized schema
  analyzers/    deterministic diagnostic rules
  reports/      terminal, JSON, HTML, SARIF
  fixes/        reviewable, non-destructive repair proposals
  rules/        finding metadata
  types.ts      normalized configuration schema
```

Every adapter converts native configuration into a common schema. Diagnostic rules operate only on that schema, so adding another agent is a localized change.

## Development

```bash
npm install
npm run build
npm test
npm run typecheck
```

See [docs/DIAGNOSTICS.md](docs/DIAGNOSTICS.md) for the rule catalog and [CONTRIBUTING.md](CONTRIBUTING.md) for contribution guidance.

## License

MIT
