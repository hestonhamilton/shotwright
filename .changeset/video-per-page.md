---
'shotwright': patch
---

With `--video`, a shot now links the recording of the page it was taken on. When
a test records several pages, every recording is kept instead of the last one
overwriting the others.

Some shots lose a link. Shots of pages from `browser.newContext()` lose the wrong
video link they had, because shotwright does not record those pages. With a remotely
connected browser, all shots lose their video link, because Playwright does not say
which recording belongs to which page.
