# shotwright-746.50 — README overhaul (Research)

- **Date / external sources read:** 2026-12-22
- **Scope:** Research and a proposed outline only. `README.md` is unchanged. The CI inputs reference is separate work (`shotwright-746.49`).

## External guidance

| Source | What it says | What it changes for us |
|---|---|---|
| [GitHub, About READMEs](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-readmes) | Cover what the project does, why it is useful, how to start, where to get help and who maintains it. Longer documentation belongs elsewhere. GitHub builds a table of contents from the headings. It recommends relative links, for people who read a clone. | Add a help line. No hand-written contents list. Move reference text out. |
| [npm, About package README files](https://docs.npmjs.com/about-package-readme-files) | Cover installing, configuring and using. The npm page changes only when a new version is published. | A README fix needs a release to reach npm. |
| [Open Source Guides](https://opensource.guide/starting-a-project/) | Answer four questions: what it does, why it is useful, how to start, where to get help. | Use them to check the first half of the page. |
| [Make a README](https://www.makeareadme.com/) | Too long beats too short, but move excess into other documentation instead of cutting it. Show screenshots, and examples with expected output. | Move reference text; do not delete it. Show the result. |
| [Standard Readme](https://github.com/RichardLitt/standard-readme/blob/main/spec.md) | Short description under 120 characters, then install, usage, contributing, and license last. | Write a shorter first line. Keep the full license section last. |
| [Microsoft, NuGet READMEs](https://devblogs.microsoft.com/nuget/write-a-high-quality-readme-for-nuget-packages/) (updated July 2026) | Open with a jargon-light description, then short highlights, prerequisites and common examples. Link to reference docs. | The same order suits an npm package. |
| [Diátaxis](https://diataxis.fr/) | Tutorials, how-to guides, reference and explanation serve different needs. | Our README mixes all four. Keep the tutorial and one how-to; link the rest. |
| [DEV: 14-point README checklist](https://dev.to/axiom_agent/what-makes-a-great-readme-the-14-point-checklist-every-developer-needs-5b0l) (March 2026) | Working result in under two minutes; badges as trust signals; show common package managers and typical output. | Weak evidence: one blog post that promotes its own scoring tool. It agrees with the others. |

No source gives a tested ideal length. The word targets below are our judgment.

**Relative links on npm.** npm's README page does not say how it treats relative links or images. A [2024 comment](https://github.com/pastelsky/tsdocs/issues/9) reports that npmjs.com rewrites relative links to the GitHub repository, and an old [npm issue](https://github.com/npm/www/issues/272) reports relative SVG images failing. Neither is official, and npmjs.com refused our automated read. Absolute URLs avoid the question. They also work from `node_modules`, where unshipped files do not exist. This departs from GitHub's advice on purpose.

## Survey of popular READMEs

We read 29 READMEs, downloaded on 2026-12-22. "Words" counts the raw Markdown, including HTML and badge markup, so it overstates the visible text. "Install at" is the number of raw words before the end of the line with the first copyable install command. The last two columns are our judgment.

| Project | Words | First screen | Install at | Works | Fails a first-time reader |
|---|---:|---|---:|---|---|
| [Playwright](https://github.com/microsoft/playwright) | 1209 | Description, table of ways to use it | 92 | Reader picks a path, then install, write, run | Five products on one page |
| [Vitest](https://github.com/vitest-dev/vitest) | 372 | Logo, docs links, features | none | States Vite and Node versions | Only `npx vitest`; no install step |
| [Cypress](https://github.com/cypress-io/cypress) | 582 | Tagline, three-line pitch, badges | 281 | Four package managers in one block | 19 badge references |
| [Puppeteer](https://github.com/puppeteer/puppeteer) | 312 | Description, docs links, install | 70 | Very short path to code | Docs-site markup (`:::note`) in the file |
| [Storybook](https://github.com/storybookjs/storybook) | 1578 | Logo, badges, product GIF | 213 | GIF, then one create command | Heavy badge markup |
| [BackstopJS](https://github.com/garris/BackstopJS) | 6802 | Report screenshot, features | 166 | Shows the report early | Full manual in one file |
| [reg-suit](https://github.com/reg-viz/reg-suit) | 1473 | Three benefits, then commands | 119 | Install, init and run in one place | Plugin and config reference follows |
| [Argos](https://github.com/argos-ci/argos) | 109 | Banner, docs links | none | Clear hand-off to docs | No example or product image |
| [Lost Pixel](https://github.com/lost-pixel/lost-pixel) | 1800 | Notice that the product is ending | none | Honest status; recipes per setup | Install appears only inside CI YAML |
| [WebdriverIO](https://github.com/webdriverio/webdriverio) | 1435 | Tagline, badges, links | none | Good package index | Written for contributors |
| [React Testing Library](https://github.com/testing-library/react-testing-library) | 4069 | Description, badges, contents | 367 | Explains problem, then solution | Old-version notes inside install |
| [MSW](https://github.com/mswjs/msw) | 1376 | Tagline, features, quote | none | Separate browser and Node examples | No install command |
| [VHS](https://github.com/charmbracelet/vhs) | 3040 | One line, output GIF | 273 | Source beside its result | Full command reference follows |
| [bat](https://github.com/sharkdp/bat) | 4730 | Tagline, screenshots | 1147 | Each feature has a picture | Install comes late |
| [ripgrep](https://github.com/BurntSushi/ripgrep) | 2833 | Description, license, doc links | 1707 | Says when not to use it | Install comes late |
| [fzf](https://github.com/junegunn/fzf) | 5428 | Merchandise, then screenshot | 419 | Clear highlights | Merchandise precedes the description |
| [GitHub CLI](https://github.com/cli/cli) | 648 | Description, screenshot | none | Install split by system | Must open another page to install |
| [lazygit](https://github.com/jesseduffield/lazygit) | 3765 | Sponsor, tagline, video | 2538 | Video per feature | Install comes very late |
| [act](https://github.com/nektos/act) | 348 | Two reasons to use it | none | Reasons first, then a GIF | No user install or link labelled as one |
| [HTTPie](https://github.com/httpie/cli) | 379 | Description, animation | none | Short examples | Install is a link |
| [esbuild](https://github.com/evanw/esbuild) | 166 | Docs links, benchmark chart | none | One claim, one picture | No command at all |
| [Zod](https://github.com/colinhacks/zod) | 914 | Tagline, badges, docs link | 214 | One example grows through the page | Little on when to use it |
| [Execa](https://github.com/sindresorhus/execa) | 1243 | Tagline, sponsors | 338 | Topic links to separate docs | Sponsors precede the explanation |
| [zx](https://github.com/google/zx) | 202 | Code example | 115 | Code explains it at once | Usage is only a docs link |
| [Prettier](https://github.com/prettier/prettier) | 236 | Banner, language list | none | Input beside output | No install command |
| [Biome](https://github.com/biomejs/biome) | 725 | Banner, badges, languages | 244 | Install, then commented commands | Long sponsor lists |
| [Changesets](https://github.com/changesets/changesets) | 154 | Version warning, tagline | none | States its audience: monorepos | No commands |
| [pixelmatch](https://github.com/mapbox/pixelmatch) | 876 | Description, one-line example | 857 | Expected, actual and diff images | Install is near the end |
| [Commander.js](https://github.com/tj/commander.js) | 5329 | Badges, long contents list | 193 | Quick start follows install | Contents list precedes any code |

### Patterns, with counts

- **Install position.** 18 of 29 give a copyable install command; 11 do so within 300 raw words. Most of the 11 without one send readers to a docs site, which shotwright does not have. Install must therefore stay in our README.
- **Show the result.** 15 of 29 show real output as an image or recording, 12 of them within 300 raw words. Among the closest tools, BackstopJS, reg-suit, Lost Pixel and VHS do.
- **Length splits by purpose.** 9 are under 400 words and mostly hand off to docs. 8 are over 2,800 and act as manuals. The other 12 sit between, where we should be.
- **Package managers.** Only 2 (Cypress, React Testing Library) show install commands for more than one JavaScript package manager. None covers a pnpm workspace root.
- **License.** Only ripgrep and zx state the license as text within 300 raw words. AGPL affects adoption more than their terms do, so we should follow ripgrep and state it early.
- **Reference elsewhere.** ripgrep, Execa and GitHub CLI link to Markdown files in their own repository. That works without a docs site and is the model for us.

## Our README today

It has 3,297 words by the same count. Words per section, excluding headings:

| Section | Words | | Section | Words |
|---|---:|---|---|---:|
| Introduction | 106 | | Selecting tests and shots | 80 |
| Philosophy | 130 | | Configuration | 533 |
| Install | 404 | | CI | 247 |
| Writing a walkthrough | 779 | | Package surface | 46 |
| Commands | 478 | | Layout | 71 |
| Baselines and assertions | 77 | | License | 314 |

A new consumer reads about 330 words before the install command and 630 before `pnpm shots:gallery`. On the way are the Node 0.4.0 upgrade note, `engine-strict`, CommonJS loading, script conflicts and exit codes. No picture shows what a gallery is.

The early license notice, commented commands and real spec example already match good practice. Reference text inside the tutorial does not.

## Required inputs

Section numbers refer to the proposed outline.

| # | Input | Treatment | Section |
|---:|---|---|---:|
| 1 | pnpm workspace root | Show `pnpm add -D -w`. [pnpm documents `-w`](https://pnpm.io/cli/add). We reproduced `ERR_PNPM_ADDING_TO_ROOT` on pnpm 11.25.0, but only when the workspace file listed more than one package pattern. Say "if pnpm refuses". | 4 |
| 2 | Migration notes | Remove them from the first run. The 0.4.0 changelog entry already covers all of them, so link to it. That file's own link to the 0.2.0 guide is broken (`../docs/`) and needs fixing. Keep only "Node 22.12 or newer". | 4, 11 |
| 3 | Files not shipped | Use absolute GitHub URLs for every file link and image. | All |
| 4 | "Two consequences", then three | Drop the count. | 12 |
| 5 | Re-running `init` | Say it is safe: existing files and scripts are skipped. | 4 |
| 6 | Existing Playwright config | Add the recipe below. | 6 |
| 7 | `walkthrough` is an alias | Say existing `test()` and `test.describe()` code works unchanged. The file must be in `shotsDir` and named `*.shots.ts`. | 5, 6 |
| 8 | pnpm 11 release age | One short note; see below. | 4 |
| 9 | Selling point | "One run per build, then `compare`, replaces hand-made before/after filename prefixes." | 3, 7 |
| 10 | CI | Short section linking to `docs/ci.md`. | 10 |
| 11 | License before adoption | Keep the notice above the install command. | 2 |

**Recipe for input 6:**

```ts
import { defineShotsConfig } from 'shotwright'
import base from './playwright.config'

const { screenshot, video, trace, ...use } = base.use ?? {}

export default defineShotsConfig({
  webServer: base.webServer,
  timeout: base.timeout,
  expect: base.expect,
  use,
})
```

`defineShotsConfig` always sets those three capture options itself. TypeScript rejects them when written directly in `use`, but accepts `use: base.use`, where they are overridden with no message. The recipe must say so. It must also say that `projects` are not carried over, and that the default project's viewport and scale win over `use`.

**Release age for input 8.** pnpm's [`minimumReleaseAge`](https://pnpm.io/settings/dependency-resolution) defaults to 1,440 minutes. Our tests on pnpm 11.25.0 found:

- By default, an unversioned `pnpm add` quietly picks an older release when the newest is under a day old.
- By default, asking for the exact version works, and pnpm adds exclusions to `pnpm-workspace.yaml`.
- If the project sets an age itself, the exact version fails with `ERR_PNPM_NO_MATURE_MATCHING_VERSION`.
- `--config.minimumReleaseAge=0` got past a configured age for one command, as did listing `shotwright` under `minimumReleaseAgeExclude`. pnpm documents the [`--config.` form](https://pnpm.io/pnpm-cli).

## Proposed outline

| # | Section | Content | Words | Displaced text goes to |
|---:|---|---|---:|---|
| 1 | Title and picture | One line under 120 characters, badges, gallery screenshot | 60 | — |
| 2 | License notice | AGPL, what it means for a tool user, link to section 12 | 40 | — |
| 3 | Why shotwright | Review, not assertions; what a run produces; the compare selling point | 110 | Origin story: already in `docs/design.md` |
| 4 | Quick start | Node version, install for pnpm/npm/yarn, `init`, set `webServer`, capture, open gallery; short notes for inputs 1, 5 and 8 | 200 | `init` conflicts and exit codes: `docs/reference.md` |
| 5 | Write a walkthrough | One short spec; alias note | 130 | Shot options, artifacts, manifest, provenance: `docs/reference.md` |
| 6 | Use your existing Playwright config | The recipe and its limits | 130 | Project and `grep` details: `docs/reference.md` |
| 7 | Review and compare | Gallery, phone review over LAN, two-run compare, pointer to `toHaveScreenshot()` | 110 | Verdicts, exit codes, hosted review: `docs/reference.md` |
| 8 | Commands | Usage block and one line per command | 120 | Flag details, `--only` versus `-g`: `docs/reference.md` |
| 9 | Configuration | Small example; which options shotwright owns | 80 | Video, scale and environment variables: `docs/reference.md` |
| 10 | CI | What the generated workflow does; warning that artifacts can expose signed-in content | 60 | Every input: `docs/ci.md` |
| 11 | Docs and help | Links to reference, design, changelog, issues, contributing | 60 | Package entry points: `docs/reference.md`; repository layout: `CONTRIBUTING.md` |
| 12 | License | Plain statement of the terms, `init` output is yours, links | 120 | Longer explanation: `docs/reference.md` |
| | **Total** | About a third of today's length | **1,220** | |

**Gallery screenshot: worth it.** The gallery is the product, and 15 of 29 surveyed projects show their output. Capture it from the demo app, so it holds no private data. Commit it under `docs/` and link it by absolute URL with useful alt text. It needs retaking when the gallery changes noticeably.

**CI limits to state in `docs/ci.md`.** A job that calls a reusable workflow cannot add `services`, `env`, `steps` or a container. The README should not imply otherwise.

**Test constraint.** `test/unit/cli.test.ts` requires the exact `gallery` and `compare` usage lines in `README.md`. Section 8 keeps them, so the test need not change.

## Choices for the owner

| Choice | Recommendation | Why |
|---|---|---|
| Put a gallery screenshot at the top? | **Yes** | Quickest explanation of the product. The cost is an occasional retake. |
| One reference page, or several? | **One, `docs/reference.md`**, beside `docs/ci.md` | About 2,000 words is easy to search on one page. Split it if it grows. |
| Migration notes: changelog, or a new `MIGRATING.md`? | **Changelog** | It already holds the 0.4.0 steps. A second file would repeat them. |
| Shorten the README license section from 314 words to about 120? | **Yes, with your approval of the wording** | The full explanation moves; it is not lost. These are statements about legal terms, so you should approve them. |
| Which badges? | **npm version and CI status only** | Both tell an adopter something. The license gets a sentence instead. |
