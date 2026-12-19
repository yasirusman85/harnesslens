# Diagnostic catalog

HarnessLens v0.1.0 ships deterministic rules. Each finding has an id, level, category, path, and verification level.

## Configuration

| Rule id | Level | Description |
| --- | --- | --- |
| `CONFIG_PARSE_ERROR` | error | A JSON/TOML configuration file could not be parsed. |
| `NO_AGENT_CONFIG` | info | No supported agent configuration was found. |

## Instructions

| Rule id | Level | Description |
| --- | --- | --- |
| `INSTRUCTION_DUPLICATE` | warning | The same instruction line appears in multiple places. |
| `CONFLICT_PACKAGE_MANAGER` | error | Different files require different package managers. |
| `CONFLICT_TEST_POLICY` | error | One file requires tests and another discourages them. |
| `CONFLICT_COMMIT_POLICY` | warning | One file allows automatic commits and another forbids them. |
| `CONFLICT_FORMATTING` | warning | Tabs and spaces are both mandated. |

## References

| Rule id | Level | Description |
| --- | --- | --- |
| `DEAD_FILE_REFERENCE` | warning | A markdown link or backticked path points to a missing file. |

## Skills

| Rule id | Level | Description |
| --- | --- | --- |
| `SKILL_MISSING_FRONTMATTER_FIELD` | error | `SKILL.md` is missing `name` or `description`. |
| `SKILL_NAME_FORMAT` | warning | Skill name is not lowercase kebab-case. |
| `SKILL_DEAD_REFERENCE` | warning | Skill content references a missing path. |
| `SKILL_DUPLICATE_NAME` | warning | The same skill name is defined more than once. |

## Hooks

| Rule id | Level | Description |
| --- | --- | --- |
| `HOOK_COMMAND_MISSING` | error | A hook command is empty. |
| `HOOK_TARGET_MISSING` | error | A hook command references a file that does not exist. |
| `HOOK_ENV_RUNTIME_CHECK` | info | Hook target depends on an environment variable. |
| `HOOK_NOT_EXECUTABLE` | warning | Hook target lacks an executable bit or script extension. |
| `HOOK_PROVENANCE` | info | Resolved hook source, target, and hash are recorded. |

## MCP

| Rule id | Level | Description |
| --- | --- | --- |
| `MCP_MISSING_COMMAND` | error | An MCP server entry has no command or URL. |
| `MCP_TARGET_MISSING` | error | MCP command references a local file that does not exist. |
| `MCP_ENV_RUNTIME_CHECK` | info | MCP configuration depends on an environment variable. |

## Security

| Rule id | Level | Description |
| --- | --- | --- |
| `SECURITY_DANGEROUS_COMMAND` | warning | A suspicious shell pattern was found in a hook or skill. |
| `SECURITY_UNPINNED_INSTALL` | warning | A package install command is unpinned. |

## Context

| Rule id | Level | Description |
| --- | --- | --- |
| `CONTEXT_DUPLICATE_BLOCK` | info | The same multi-line block appears in more than one file. |
| `CONTEXT_SIZE` | info | Estimated instruction token count. |

## Scorecard

Scores start at 100 and subtract points by category:

- error: 12 points
- warning: 5 points
- info: 0 points

Category scores are clamped to 0-100. The overall score is the rounded average of category scores. Every deduction comes from a reported finding, so the score is explainable.
