---
'shotwright': patch
---

With `--video`, a shot now links the recording of the page it was taken on. When
a test records several pages, every recording is kept instead of the last one
overwriting the others. Shots of pages from `browser.newContext()` lose the wrong
video link they had: those pages are not recorded, so their shots show no video.
