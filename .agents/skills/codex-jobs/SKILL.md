---
name: codex-jobs
description: The sanctioned contract for dispatching, awaiting, and collecting Codex companion jobs via scripts/codex-job.sh — use whenever delegating work to Codex; never hand-roll dispatch or polling.
---

# codex-jobs

Every interaction with the Codex companion goes through `scripts/codex-job.sh`,
bundled in this skill's directory (from a checkout:
`.agents/skills/codex-jobs/scripts/codex-job.sh`). Ad-hoc polling has
repeatedly missed completed jobs; each rule below encodes a failure that
actually happened.

## Dispatch

```
id=$(.agents/skills/codex-jobs/scripts/codex-job.sh dispatch --write "<prompt>")
```

- The wrapper runs every companion call from the **primary checkout** (the
  sandbox's writable root is inherited from cwd, and per-worktree registries
  hide jobs), so it is safe to invoke from any worktree. Bead worktrees live
  *beside* the primary checkout (`<repo>-wt/<name>/`), not under that cwd, so run
  a `--write` task from its own worktree: `CODEX_JOB_ROOT=<bead worktree>`.
  `.git` stays read-only and the orchestrator commits.
- **Two accounts at once:** a broker is per cwd and pins one account, so give
  each lane its own cwd: run the wrapper with `CODEX_JOB_ROOT=<bead worktree>
  CODEX_HOME=<account home>` on dispatch. That lane's cwd is that worktree (its
  `.git` is a pointer file, reads fine), and its
  `wait`/`status`/`result` calls need the same `CODEX_JOB_ROOT`. The brief then
  names paths relative to the worktree. The real account folders are in the
  gitignored `local/codex-accounts.md` of the main checkout.
- Model and effort come from the config default (gpt-6.1-terra); pass `--model` /
  `--effort` only when `/codex-dispatch` says the task calls for it.
- Always `--write` for implementation, repair, and anything that must run
  `pnpm` or Playwright: read-only dispatches have no network and cannot
  install or launch browsers, and a read-only brief poisons the session for
  later tasks. Research that only reads may stay read-only, but it then has no
  web access either — say which you chose in the brief.
- The wrapper always backgrounds and prints the bare job id on stdout; the
  human-readable dispatch line goes to stderr.
- Write prompts that survive having no conversation context: bead id, worktree
  directory (the cwd when `CODEX_JOB_ROOT` is set), phase contract, acceptance criteria
  verbatim, `file:line` demanded for every claim, "flag a wrong premise rather
  than build on it", "no git commit / push / bd writes".
- Every implement or repair brief ends with `pnpm run format` (Prettier is the
  repo's formatter; `pnpm run lint` fails on unformatted code, and delegates
  left to themselves emit compressed one-line code).
- Only one Playwright-launching lane at a time across all delegates and the
  orchestrator unless each has its own worktree and output dir.

## Await

```
.agents/skills/codex-jobs/scripts/codex-job.sh wait "$id"   # background Bash; exit 0 iff completed
```

- `wait` loops the companion's `--wait` (cheap block) but trusts only
  `status --json`'s `job.status` — `--wait` exits 0 on timeout as well as
  completion and can return spuriously mid-run. A job that ends any other way
  than `completed` exits 1. Exit 6 means the status could not be read five times
  in a row; it says nothing about the job, so check that before redispatching.
- **Watchers do not survive `/compact` or session restarts.** On every resume,
  first run `codex-job.sh status <id> --json` for every in-flight job before
  waiting on anything — assume armed watchers are gone.
- "No job found" from the registry does not mean the job is dead; check
  `status <id> --json` and the job process before redispatching, or you get two
  writers on one worktree.
- Never watch log mtimes, process counts, or a forwarder subagent's timeout;
  never read a subagent's raw `.output` transcript.

## Collect

```
.agents/skills/codex-jobs/scripts/codex-job.sh result "$id"
```

- Archive substantive reports under `local/` (gitignored) before acting on them.
- A completed job's report is still **reviewed, not accepted**: run the
  verification command yourself and read the diff. Grep every delegated
  document for `/home/` before it lands in `docs/`.

## Maintenance

`codex-job.sh selftest` verifies companion resolution, the status parser and
`wait` against a stub (about 20 seconds, no Codex job).
Run it after any plugin update, and test any change to the parser standalone
before relying on it — a silently broken watcher is indistinguishable from a
still-running job.
