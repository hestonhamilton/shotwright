---
"shotwright": patch
---

Make the reusable workflow's Chromium install handle GitHub's `ubuntu-26.04` runners, which sometimes reach no Ubuntu package archive. When `playwright install --with-deps` fails, the workflow refreshes apt and retries once. If the retry also fails, the job stops with an error saying the runner could not reach the Ubuntu archive and should be rerun, instead of apt's bare "Unable to locate package" output.
