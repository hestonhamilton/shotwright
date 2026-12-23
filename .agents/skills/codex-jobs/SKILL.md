---
name: codex-jobs
description: The sanctioned contract for running Codex jobs — write jobs directly with codex-acct run-next --write, read-only companion jobs via scripts/codex-job.sh — use whenever delegating work to Codex; never hand-roll dispatch or polling.
---

# codex-jobs

Two routes, chosen by whether the job may change files:

| Job | Route |
|---|---|
| Writes files, needs the network, or must run `pnpm` or Playwright | `codex-acct run-next --write` |
| Only reads the repo | `scripts/codex-job.sh`, the wrapper round the Codex plugin's companion |

**Never send a write job through the companion.** Its write sandbox cannot block
reads of credentials while the network is on. `codex-job.sh` refuses `--write`.

## Write jobs

Write the brief to a file, then run this as a background Bash command from the
primary checkout:

```
codex-acct run-next --write -- -C worktrees/<bead-id> -o local/<bead-id>-report.md - < local/<bead-id>-brief.md
```

- The lone `-` makes Codex read the brief from stdin. `-o` saves its final answer.
- It runs in the foreground of that command, so the command ending is the signal:
  there is no job id and nothing to poll.
- It picks the account. When one hits its usage limit mid-run, the next account
  gets the **whole brief again in the same tree**, so write briefs that are safe
  to repeat. Exit 75 means every account is spent.
- Exit 0 is not proof of work: it warns on stderr when nothing changed or a TODO
  was added. Read the diff either way.
- **The orchestrator commits.** The sandbox does let Codex commit (only
  `.git/config` and `.git/hooks` are read-only), so every brief must say not to.
- If it says the write sandbox does not work, or `pnpm install` cannot write its
  store, run `codex-acct doctor`.
- `--dry-run` before the `--` prints the command and runs nothing.
- Every implement or repair brief ends with `pnpm run format` (Prettier is the
  repo's formatter; `pnpm run lint` fails on unformatted code, and delegates
  left to themselves emit compressed one-line code).
- Only one Playwright-launching lane at a time across all delegates and the
  orchestrator unless each has its own worktree and output dir.

## Read-only jobs

Bundled in this skill's directory (from a checkout:
`.agents/skills/codex-jobs/scripts/codex-job.sh`). Ad-hoc polling has repeatedly
missed completed jobs; each rule below encodes a failure that actually happened.

```
id=$(.agents/skills/codex-jobs/scripts/codex-job.sh dispatch "<prompt>")
.agents/skills/codex-jobs/scripts/codex-job.sh wait "$id"     # background Bash; exit 0 iff completed
.agents/skills/codex-jobs/scripts/codex-job.sh result "$id"
```

- The wrapper runs every companion call from the **primary checkout**, because
  per-worktree registries hide jobs, so it is safe to invoke from any worktree.
- A read-only job has no network, so no web access: say so in the brief.
- The wrapper always backgrounds and prints the bare job id on stdout; the
  human-readable dispatch line goes to stderr.
- The companion stays on one account. If that one is spent, run the same brief
  with `codex-acct run-next -- - < brief.md`, which is read-only without
  `--write` and picks an account.
- `wait` loops the companion's `--wait` (cheap block) but trusts only
  `status --json`'s `job.status` — `--wait` exits 0 on timeout as well as
  completion and can return spuriously mid-run. A job that ends any other way
  than `completed` exits 1. Exit 6 means the status could not be read five times
  in a row; it says nothing about the job, so check that before redispatching.
- **Watchers do not survive `/compact` or session restarts.** On every resume,
  first run `codex-job.sh status <id> --json` for every in-flight job before
  waiting on anything — assume armed watchers are gone.
- Never watch log mtimes, process counts, or a forwarder subagent's timeout;
  never read a subagent's raw `.output` transcript.

## Briefs and reports

- Write prompts that survive having no conversation context: bead id, worktree
  directory, phase contract, acceptance criteria verbatim, `file:line` demanded
  for every claim, "flag a wrong premise rather than build on it", "no git commit
  / push / bd writes".
- Model and effort come from the config default (gpt-6.1-terra); change them only
  when `/codex-dispatch` says the task calls for it.
- Archive substantive reports under `local/` (gitignored) before acting on them.
- A finished job's report is still **reviewed, not accepted**: run the
  verification command yourself and read the diff. Grep every delegated
  document for `/home/` before it lands in `docs/`.

## Maintenance

`codex-job.sh selftest` verifies companion resolution, the status parser, the
`--write` refusal and `wait` against a stub (about 20 seconds, no Codex job).
Run it after any plugin update, and test any change to the parser standalone
before relying on it — a silently broken watcher is indistinguishable from a
still-running job.
