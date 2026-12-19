# Contributing

Thanks for helping make AI coding environments observable.

## Development setup

```bash
npm install
npm run build
npm test
npm run typecheck
```

Node 20 or newer is required. The CLI is TypeScript compiled to ESM in `dist/`.

## Project rules

- Keep the CLI deterministic. No network calls and no AI API in core diagnostics.
- Add agent-specific parsing in `src/adapters/<agent>.ts`, not in analyzers.
- Analyzers consume the normalized schema from `src/types.ts`.
- Never log secret values from config files. Report the path, rule, and line instead.
- Distinguish `static`, `resolved`, and `runtime` verification levels honestly.
- Every new finding rule needs a test in `test/`.

## Adding an agent adapter

1. Create `src/adapters/<agent>.ts`.
2. Implement `detect()` and `collect()`.
3. Register the adapter in `src/adapters/index.ts`.
4. Add fixture files under `fixtures/sample-project/`.
5. Add a test asserting discovery and at least one finding.

## Commit style

Use short imperative subjects, for example:

```text
Add OpenCode MCP server validation
Fix hook target resolution on Windows
Document SARIF output
```

## License

By contributing, you agree that your contributions are licensed under the MIT License.
