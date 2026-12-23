---
'shotwright': patch
---

The reusable workflow reports failures more clearly and leaves a shared browser cache alone. An unknown `mode` now fails in the first step, before anything is installed. When an install step fails, the job no longer adds a second error about a missing run directory. When Chromium fails to install twice, the error points to the log instead of always blaming the Ubuntu archive. `~/.cache/ms-playwright` is now cleared only in `self` mode, so a run no longer wipes a self-hosted runner's browser cache.
