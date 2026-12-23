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
.agents/skills/codex-jobs/scripts/codex-job.sh dispatch --write "<prompt>"   # gpt-6.1-terra, medium
```

Pass `--model` or `--effort` only when a row below says so.

## Models

| Model | Default effort | Levels | Use for |
|---|---|---|---|
| `gpt-6-luna` | medium | low → max | High-volume, well-specified or mechanical work: renames, boilerplate, simple test fixes, running checks and summarising them, parallel fan-out lanes. |
| `gpt-6.1-terra` | low (the config raises it to medium) | low → ultra | Implementation, debugging, research docs and code review. The default. |
| `gpt-6.2-sol` | **low** | low → ultra | Work where a miss is expensive: root causes, cross-file refactors, migrations. Pass `--effort high`. |
| `gpt-6.2-astra` | **low** | low → ultra | The last resort: a slice sol already failed. |

Pass the full slug to `--model`: the companion's only shortcut is `spark`, and
any other name goes to Codex unchanged. The levels come from `scripts/models.sh`
(below); rerun it when a newer model appears.

## Effort

- **Raise effort before switching to a bigger model** when the task needs
  deeper reasoning but no more capability. `high` or `xhigh` for hard debugging
  and redteam gates; lower for quick lookups.
- The companion caps `--effort` at `none|minimal|low|medium|high|xhigh`; the
  models' `max` and `ultra` levels are not reachable through it.
- A `high`-effort implementation job can spend a Plus account's 5h window in
  about 20 minutes and die mid-slice with "You've hit your usage limit" in the
  job log (`status` shows `failed`; `result` returns its last note, which reads
  like a hand-back). Check limits **right before** dispatching:

  ```
  codex-acct usage
  ```

  Continue a limit-killed run on another account from the diff it left,
  never from scratch (`/delegated-orchestrator` → Drain every account).

## Accounts and sandbox

- Each account has its own home folder, passed as `CODEX_HOME=<account home>`;
  unset, Codex uses `~/.codex`. `codex-acct list` shows the accounts on this
  machine. Their real names and folders are in `local/codex-accounts.md` in the
  main checkout, which is gitignored: never write them in a committed file.
- Every home needs the same `[sandbox_workspace_write]` table, with
  `network_access = true` and the bead worktrees under a writable root; without
  the table a `--write` task runs with no network and cannot `pnpm install`.
  `codex-acct doctor` reports a home that differs.
- A long-lived broker pins the account per cwd and reads `config.toml` only
  when it starts. An inline `CODEX_HOME=` on dispatch does **not** override a
  live broker. Check which home the broker carries and restart it only when no
  task is running on that cwd:

  ```
  ps -eo pid,args | grep '[a]pp-server-broker.mjs serve' | grep -- "--cwd $PWD "
  tr '\0' '\n' < /proc/<broker pid>/environ | grep CODEX_HOME
  codex-acct restart "$PWD"
  ```

- `scripts/models.sh` prints what each model in a home's models cache
  supports (default level, level range). The cache is what the CLI last
  fetched, **not** the entitlement list. When a slug is in doubt, probe it
  (read-only, seconds) before editing this table or a config default:

  ```
  CODEX_HOME=<account home> codex exec --skip-git-repo-check -s read-only -m gpt-6.1-terra "Reply with the single word ok"
  ```
