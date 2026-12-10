---
"shotwright": patch
---

Make the reusable workflow's Chromium install survive GitHub's `ubuntu-26.04` runners, which sometimes reach no Ubuntu package archive. When `playwright install --with-deps` fails, the workflow refreshes apt and retries once. If that fails too on a GitHub-hosted runner, it installs Chromium without the system packages and logs a warning, so the job no longer fails on the font packages.
