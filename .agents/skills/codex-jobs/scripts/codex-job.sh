#!/usr/bin/env bash
# Sanctioned wrapper for the Codex companion CLI. Contract and rationale: the
# SKILL.md one directory up. Never hand-roll dispatch or polling — every ad-hoc
# variant of this loop has already failed at least once.
set -euo pipefail

usage() {
  cat >&2 <<'EOF'
usage:
  codex-job.sh dispatch [task flags] "<prompt>"   # background dispatch; prints job id on stdout
  codex-job.sh wait <job-id>                      # block until terminal; exit 0 iff completed, 6 if status is unreadable
  codex-job.sh status [<job-id>] [--json]         # passthrough to companion status
  codex-job.sh result <job-id>                    # passthrough to companion result
  codex-job.sh selftest                           # verify companion resolution, status parser and wait
EOF
  exit 2
}

companion_path() {
  # Version directory changes on plugin updates; always resolve the newest.
  ls -d "$HOME"/.claude/plugins/cache/openai-codex/codex/*/scripts/codex-companion.mjs 2>/dev/null \
    | sort -V | tail -1
}

repo_root() {
  # The job registry is keyed by cwd and the sandbox's writable root is
  # inherited from it, so every companion call runs from the primary repo root
  # — this makes wait/status/result work from any worktree.
  #
  # CODEX_JOB_ROOT overrides that: set it to a bead worktree to run a SEPARATE
  # broker (and so a separate account, via CODEX_HOME) whose writable root is
  # just that worktree. The registry is then per worktree, so wait/status/result
  # for that job need the same CODEX_JOB_ROOT.
  if [ -n "${CODEX_JOB_ROOT:-}" ]; then
    [ -d "$CODEX_JOB_ROOT" ] || { echo "codex-job.sh: CODEX_JOB_ROOT is not a directory: $CODEX_JOB_ROOT" >&2; exit 5; }
    printf '%s\n' "$CODEX_JOB_ROOT"
    return
  fi
  dirname "$(git rev-parse --path-format=absolute --git-common-dir)"
}

companion() {
  local p
  p=$(companion_path)
  [ -n "$p" ] || { echo "codex-job.sh: codex-companion.mjs not found" >&2; exit 3; }
  local root
  root=$(repo_root) || exit $?
  (cd "$root" && node "$p" "$@")
}

parse_status() {
  # stdin: `status <id> --json` output. stdout: the job.status value.
  python3 -c "import json,sys; print(json.load(sys.stdin)['job']['status'])"
}

job_status() {
  companion status "$1" --json 2>/dev/null | parse_status 2>/dev/null || echo unknown
}

cmd=${1:-}
case "$cmd" in
  dispatch)
    shift
    [ $# -ge 1 ] || usage
    out=$(companion task --background "$@")
    echo "$out" >&2
    id=$(grep -oE '(task|review|adv)-[a-z0-9]+-[a-z0-9]+' <<<"$out" | head -1)
    [ -n "$id" ] || { echo "codex-job.sh: no job id in dispatch output" >&2; exit 4; }
    echo "$id"
    ;;
  wait)
    id=${2:-}; [ -n "$id" ] || usage
    unread=0
    while :; do
      # --wait exits 0 on timeout AND completion, and can return spuriously
      # mid-run; it is only a cheap block. job.status is the authority.
      companion status "$id" --wait --timeout-ms 590000 >/dev/null 2>&1 || true
      s=$(job_status "$id")
      case "$s" in
        queued|running) unread=0; sleep 5 ;;
        unknown)
          unread=$((unread + 1))
          if [ "$unread" -ge 5 ]; then
            echo "codex-job.sh: $id: status unreadable $unread times in a row; the job may still be running. The companion says:" >&2
            companion status "$id" --json >&2 || true
            exit 6
          fi
          sleep 5
          ;;
        completed) echo "$id: completed"; exit 0 ;;
        *) echo "$id: $s"; exit 1 ;;
      esac
    done
    ;;
  status)
    shift
    companion status "$@"
    ;;
  result)
    id=${2:-}; [ -n "$id" ] || usage
    companion result "$id"
    ;;
  selftest)
    p=$(companion_path)
    [ -n "$p" ] || { echo "FAIL: companion not found"; exit 1; }
    echo "companion: $p"
    got=$(printf '{"job":{"status":"completed"}}' | parse_status)
    [ "$got" = "completed" ] || { echo "FAIL: parser returned '$got'"; exit 1; }
    got=$(printf 'not json' | parse_status 2>/dev/null || echo unknown)
    [ "$got" = "unknown" ] || { echo "FAIL: bad-input path returned '$got'"; exit 1; }
    # `wait` against a stub companion: it must give up on an unreadable status.
    tmp=$(mktemp -d)
    trap 'rm -rf "$tmp"' EXIT
    stub="$tmp/.claude/plugins/cache/openai-codex/codex/0/scripts"
    mkdir -p "$stub"
    echo 'const s = process.env.STUB; if (!s) process.exit(1); console.log(JSON.stringify({ job: { status: s } }))' >"$stub/codex-companion.mjs"
    for want in completed:0 failed:1 :6; do
      rc=0
      HOME=$tmp STUB=${want%:*} timeout 60 bash "$0" wait stub >/dev/null 2>&1 || rc=$?
      [ "$rc" = "${want#*:}" ] || { echo "FAIL: wait on status '${want%:*}' exited $rc"; exit 1; }
    done
    echo "selftest: OK"
    ;;
  *)
    usage
    ;;
esac
