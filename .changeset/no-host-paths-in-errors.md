---
'shotwright': patch
---

Error text in the published manifest and gallery no longer shows where your home, project, run or temporary folder is on your machine. When an attachment cannot be copied, the gallery cannot be written or a test fails, paths in those folders now start from the run or project, `~` or `<tmp>`. A file system error about a file anywhere else keeps only the file name. The terminal still shows full paths.
