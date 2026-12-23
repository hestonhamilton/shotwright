---
name: codex-dispatch
description: Which Codex model and effort to dispatch with — the default is gpt-6.1-terra at medium effort, set in the config, so omit --model/--effort unless the task calls for luna, sol, astra or a different effort; read before any codex-jobs dispatch that is about to pass those flags.
---

# codex-dispatch

`/codex-jobs` is *how* to dispatch; this skill is *what* to dispatch with. The
table below is the only copy of these facts in the repo — do not restate it in
briefs or other skills.

## Default

Every Codex home sets `model = "gpt-6.1-terra"` and
`model_reasoning_effort = "medium"`, so a plain dispatch is already the everyday
choice:

```
codex-acct run-next --write -- -C <worktree> - < brief.md   # gpt-6.1-terra, medium
```

Pass another model or effort only when a row below says so.

## Models

| Model | `run-next` flag | Default effort | Levels | Use for |
|---|---|---|---|---|
| `gpt-6-luna` | `--cheap` (high effort) | medium | low → max | High-volume, well-specified or mechanical work: renames, boilerplate, simple test fixes, running checks and summarising them, parallel fan-out lanes. |
| `gpt-6.1-terra` | none | low (the config raises it to medium) | low → ultra | Implementation, debugging, research docs and code review. The default. |
| `gpt-6.2-sol` | `--high` (high effort) | **low** | low → ultra | Work where a miss is expensive: root causes, cross-file refactors, migrations. |
| `gpt-6.2-astra` | `--max` (medium effort) | **low** | low → ultra | The last resort: a slice sol already failed. |

A read-only companion job takes `--model <full slug>` and `--effort` instead of
the flags; its only model shortcut is `spark`. The levels come from `scripts/models.sh`
(below); rerun it when a newer model appears.

## Effort

- **Raise effort before switching to a bigger model** when the task needs
  deeper reasoning but no more capability. `high` or `xhigh` for hard debugging
  and redteam gates; lower for quick lookups. On a direct run, put
  `-c model_reasoning_effort="high"` after the `--`.
- The companion (read-only jobs) caps `--effort` at `none|minimal|low|medium|high|xhigh`; the
  models' `max` and `ultra` levels are not reachable through it.
- A `--high` implementation run can spend a Plus account's 5h window in about 20
  minutes. `codex-acct usage` shows what is left.

## Accounts

- `run-next` picks the account itself. `codex-acct list` shows the accounts on
  this machine; their real names and folders are in the gitignored
  `local/codex-accounts.md` of the main checkout: never write them in a
  committed file.
- `scripts/models.sh` prints what each model in a home's models cache
  supports (default level, level range). The cache is what the CLI last
  fetched, **not** the entitlement list. When a slug is in doubt, probe it
  (read-only, seconds) before editing this table or a config default:

  ```
  CODEX_HOME=<account home> codex exec --skip-git-repo-check -s read-only -m gpt-6.1-terra "Reply with the single word ok"
  ```
