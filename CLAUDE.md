# CLAUDE.md — shotwright

Instructions for any agent working in this repo or its worktrees. `AGENTS.md` is
a symlink to this file.

## What shotwright is

A centralized Playwright UI-walkthrough harness, distributed as an npm package:
consuming projects install it and keep only thin config plus their own
`*.shots.ts` specs. It produces screenshots, videos and traces for human review,
a self-contained gallery, run comparison and an artifacts-only CI workflow.
`README.md` has the philosophy; `docs/design.md` is the design source of truth.

1. **Review artifacts, not assertions.** Output is throwaway, regenerated,
   gitignored. No golden-diff gating.
2. **Consumers stay thin.** Anything a second project would copy-paste belongs
   in the package (or its `templates/`), not in the consumer.

## Project config

| Key | Value |
|---|---|
| Base branch | `main` |
| Branches | `feat/<bead-id>-<kebab-slug>` |
| Verification | `pnpm run typecheck && pnpm run lint && pnpm run test` |
| Format | Prettier (`pnpm run format`, checked by `pnpm run lint`) |

## Rules

- **Public repo:** no host paths, personal data or private repo names in anything
  committed, including commit messages, PR text and Release notes.
- **Never run `bd dolt push`** or raw `dolt` commands.
- **No AI attribution on commits or PRs.** The commit-msg hook checks
  commit messages, not PR text, so check PR text yourself; do not work around
  the hook.
- **CI runs on GitHub Actions.** The verify, smoke and demo-shots capture
  steps are defined in `scripts/ci/*.sh`; the pre-commit, release and version
  jobs are defined in their workflow files.
- Work in **R/P/I/V** phases. R/P docs are inputs, not gospel: settle a
  contradicting finding by experiment, else raise it at the point of deviation.
  A second defect of the same shape means stop patching and name the cause.
- **Docs are markdown by default** (`docs/<id>-research.md`, `-plan.md`);
  self-contained HTML only where interactivity or visual structure is needed.
- **ADRs at decision time** for binding choices (`docs/adr/`, template
  `0000-template.md`).
- Secrets and `.env` stay out of git; `local/` is the gitignored scratch home.
- **An unviewed UI change does not ship.**
