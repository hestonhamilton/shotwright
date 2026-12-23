---
'shotwright': minor
---

The reusable workflow now rejects `--config` and `-c` in `playwright-args`, because they silently replaced the config named by `config-path`. If you pass one there, move the path to `config-path`.
