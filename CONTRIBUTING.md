# Contributing to markdown-auto-gallery

Thanks for your interest in improving `markdown-auto-gallery`! This repository follows a lightweight **Issue → Branch → PR → CI → Merge** workflow.

## Workflow

1. **Issue** — Open (or pick) an issue using the Task / Enhancement template. Describe the `## Goal` and `## Acceptance Criteria` before writing code.
2. **Branch** — Create a branch from `main` using one of these prefixes:
   - `feat/...` — new features or enhancements
   - `fix/...` — bug fixes
   - `docs/...` — documentation-only changes
   - `chore/...` — maintenance, tooling, or CI changes

   ```bash
   git checkout main
   git pull
   git checkout -b feat/short-description
   ```
3. **Commit** — Use [Conventional Commits](https://www.conventionalcommits.org/) messages such as `feat: ...`, `fix: ...`, `docs: ...`, `chore: ...`, `test: ...`, or `refactor: ...`. Reference the related issue in the pull request description with `Closes #<number>`.
4. **Pull Request** — Open a PR against `main` and fill in the PR template: summary, `Closes #<number>`, and the verification checklist.
5. **CI** — Wait for the GitHub Actions CI workflow to pass (`npm run check`, `npm test`, `npm run build` on Node.js 22). Do not merge while checks are failing.
6. **Merge** — Once CI is green and the PR is approved, **squash merge** into `main` and delete the branch.

## Local Verification

Requirements: Node.js `^22.12.0 || >=24.0.0`.

```bash
npm install
npm run check
npm test
npm run build
```

Or with pnpm:

```bash
pnpm install
pnpm run check
pnpm test
pnpm run build
```

- `npm run check` / `pnpm run check` — TypeScript type-check (`tsc --noEmit`)
- `npm test` / `pnpm test` — runs the 23 `node:test` tests (`node --test src/markdown-auto-gallery.test.ts`)
- `npm run build` / `pnpm run build` — builds the Vite demo and library output (`dist/lib`)

To try the interactive playground locally:

```bash
npm run dev
```

## Guidelines

- Keep the library zero-runtime-dependency and compatible with both Node.js and browsers.
- Add or update tests for behavior changes.
- Keep public API changes reflected in `README.md`, `README.zh-CN.md`, and `CHANGELOG.md`.
- Do not commit secrets or generated build output.
