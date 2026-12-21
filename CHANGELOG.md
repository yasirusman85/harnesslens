# Changelog

## Unreleased

- `HOOK_TARGET_MISSING`: hook commands are tokenised; redirects, operators, flags and inline scripts are ignored, `bash -c` is unwrapped, and `$CLAUDE_PROJECT_DIR` / `$CLAUDE_PLUGIN_ROOT` expand to the repo root.
- `CONFLICT_PACKAGE_MANAGER`: honours `packageManager` and lockfiles, ignores link text and file names, and always reports a file and line.
- `MCP_MISSING_COMMAND`: accepts OpenCode's array `command`.
- `DEAD_FILE_REFERENCE` / `SKILL_DEAD_REFERENCE`: stop reporting identifiers, commands, URLs, git refs, globs, placeholders, generated paths and `file:line` citations; resolve sub-package-relative paths by suffix.

## 0.1.0

- Initial release.
- Claude Code, Codex, and OpenCode discovery adapters.
- Normalized cross-agent configuration schema.
- Findings for instruction conflicts, duplicate instructions, dead references, skill frontmatter, broken hook targets, MCP configuration problems, suspicious commands, and context waste.
- Terminal, JSON, HTML, and SARIF reporters.
- Explainable scorecard and dry-run repair proposals.
- Node test suite and GitHub Actions CI.
