---
"shotwright": patch
---

Stop `shotwright init` from proposing `SKILL.md.new` again after you have merged the current skill template. The skill now ends with a `shotwright-template` marker line; keep it when you merge. A newer template is still proposed, and `SKILL.md` is never overwritten.
