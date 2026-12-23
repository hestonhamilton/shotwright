# Reference

- [Install and `init`](#install-and-init)
- [Writing a walkthrough](#writing-a-walkthrough)
- [Commands](#commands)
- [Configuration](#configuration)
- [Package entry points](#package-entry-points)
- [License](#license)

The reusable CI workflow has its own page: [CI reference](ci.md).

## Install and `init`

### Requirements

- **Node ≥ 22.12.0.**
- `@playwright/test` is a peer dependency. You install it, so you control the
  version.
- npm warns by default when a dependency's `engines.node` does not match. It
  refuses installation only with
  [`engine-strict`](https://docs.npmjs.com/cli/v11/using-npm/config/#engine-strict)
  enabled.

### Module format

shotwright is an ESM package. Synchronous CommonJS `require()` can load its ESM
exports from Node 22.12.0 when the module graph has no top-level `await`. A
future top-level `await` would prevent that loading.

### Install commands

| Manager | Add the packages                        | Run `init`                  |
| ------- | --------------------------------------- | --------------------------- |
| pnpm    | `pnpm add -D shotwright @playwright/test`    | `pnpm exec shotwright init` |
| npm     | `npm install -D shotwright @playwright/test` | `npm exec -- shotwright init` |
| yarn    | `yarn add -D shotwright @playwright/test`    | `yarn shotwright init`      |

Run `init` from the package directory, including when it is nested in a larger
Git repository.

With Yarn 4, put `nodeLinker: node-modules` in `.yarnrc.yml` before you install.
Under its default Plug'n'Play install, Playwright stops while loading its config
with "Some options passed to require() aren't supported by PnP yet" (seen with
Yarn 4.9.2 and Playwright 1.66.1).

### `init` options

```
shotwright init [--dry-run] [--package-manager npm|pnpm|yarn]
```

- `--dry-run` tells you exactly what `init` will touch, without writing.
- `--package-manager` picks the manager when detection is ambiguous. Detection
  uses the `packageManager` declaration or the lockfile, then the manager that
  invoked `init`.

### What `init` writes

```
shots.config.ts
shots/example.shots.ts
.github/workflows/shotwright.yml
.gitignore (+3 entries)
.claude/skills/shots-harness/SKILL.md
package.json (scripts)
```

- Config, specs and scripts go in the package.
- The workflow and skill go at the containing Git root.
- The skill ends with a `shotwright-template` marker line. Keep it when you merge
  a `SKILL.md.new`, so `init` stops proposing a template you already have.
- Review the generated workflow's release tag before running it.

### Script conflicts

- `init` preserves existing scripts whose commands differ from shotwright's, and
  adds the free script names.
- It lists each conflicting name as skipped.
- If the `shots` name conflicts, the generated skill is deferred, because its
  capture instructions use that name.
- To finish, resolve the conflicting script and run `init` again. Existing
  scaffold files and scripts are skipped safely.
- Next steps list only commands that are already available or were added.

### Exit codes

| Exit | Meaning                                                                                        |
| ---- | ---------------------------------------------------------------------------------------------- |
| 0    | The planned or actual setup has no unresolved script conflicts, even if your files need review. |
| 1    | A known script conflict or an actual error.                                                    |

- With `--dry-run`, exit 1 predicts a known conflict. No write was attempted.
- A real exit 1 may follow successful partial writes. Read the Created, Updated
  and Skipped sections before resolving the conflict and rerunning.
- A dry run cannot predict unforeseen I/O failures during the real run.

### First run

```sh
# 1. edit shots.config.ts — set webServer for your app
pnpm shots:install      # download the browser, once
pnpm shots              # capture
pnpm shots:gallery      # review
pnpm shots:compare latest <run-id>   # once there is a second run to compare against
```

## Writing a walkthrough

A spec is a Playwright test that captures instead of asserting. `walkthrough` is
an alias of the runner's `test`, named so the file reads as what it is.

```ts
import { artifact, shot, walkthrough } from 'shotwright/capture'

walkthrough('checkout', async ({ page }) => {
  await page.goto('/cart')
  await shot(page, 'cart-full')

  await page.getByRole('button', { name: 'Check out' }).click()
  await shot(page, 'payment-step')

  // Capture one element rather than the page.
  await shot(page, 'order-summary', { locator: page.getByTestId('summary') })
  await shot(page, 'confirmed-order', {
    check: async () => {
      await page.getByText('Order confirmed').waitFor()
    },
  })
  await artifact('order.json', {
    body: JSON.stringify({ stage: 'confirmed' }),
    contentType: 'application/json',
  })
})
```

### `shot(page, name, opts?)`

It writes `<runDir>/shots/<spec>/<name>.png` (`<spec>` is the spec path without
`.shots.ts`) and records a manifest entry.

| Option       | Effect                                                                  |
| ------------ | ----------------------------------------------------------------------- |
| `fullPage`   | Default true, unless `clip` or `locator` is given.                      |
| `clip`       | Capture a rectangle of the page.                                        |
| `locator`    | Capture one element.                                                    |
| `animations` | Controls animation handling.                                            |
| `caret`      | Controls text caret visibility.                                         |
| `mask`       | Locators to cover.                                                      |
| `style`      | Screenshot-only CSS.                                                    |
| `check`      | Callback that runs before capture.                                      |
| `note`       | Descriptive context for the shot's gallery card and search.             |

- `shot()` defaults to a full-page image. Playwright's `page.screenshot()`
  defaults to the viewport.
- `animations`, `caret`, `mask` and `style` pass through to Playwright for both
  page and locator captures. Omitted options keep Playwright's own defaults.
- `note` does not affect shot identity or comparison.

### `check`

- A `check` that resolves sets `checked: true`. This records that the callback
  completed, even if it did nothing. It is not proof that an assertion ran.
- A thrown callback saves no shot.
- `check` also runs for shots that `--only` filters out (see
  [`--only` and `-g`](#--only-and--g)).

### `artifact(name, options)`

- Pass `contentType`, an explicit MIME type, and exactly one of `body` or `path`.
- Its gallery preview is escaped and capped at 256 KiB. The full file is
  downloadable.

### Scratch files

For a generated file, use Playwright's per-test scratch path. Generate and
inspect the file at the same path, then publish a copy to the run.

```ts
import { test } from '@playwright/test'
import { artifact } from 'shotwright/capture'

test('exports a report', async () => {
  const source = test.info().outputPath('report.pdf')
  // Generate the PDF at source, then let an external reader inspect source.
  await artifact('report.pdf', { path: source, contentType: 'application/pdf' })
})
```

- The reporter removes the run's `.pw` scratch directory when the run exits
  normally, whether it passes or fails. Inspect and publish before the test ends.
- A hard process kill has no cleanup promise.

### Repeatable captures

For a more repeatable capture, opt in to the settings Playwright's screenshot
assertion uses:

```ts
await shot(page, 'stable-cart', {
  animations: 'disabled',
  caret: 'hide',
})
```

| Method | Animations | Caret |
| --- | --- | --- |
| [`toHaveScreenshot()`](https://playwright.dev/docs/api/class-pageassertions#page-assertions-to-have-screenshot) | disabled by default | hidden by default |
| [`page.screenshot()`](https://playwright.dev/docs/api/class-page#page-screenshot) | allowed by default | already hidden by default |

This recipe changes the animation setting. It does not add screenshot assertion
retries or baselines.

### Names and manifest identity

- The manifest uses the loaded `.shots.ts` file as the spec identity, including
  for tests registered by imported helpers.
- Shot names are single file-name segments and must be unique per spec. A
  duplicate fails its test before a new screenshot is taken.
- Artifact names may contain safe relative subpaths such as `logs/network.json`.
- Artifact and shot writes reject traversal and symlinks present at write time.
- The output directory is trusted against concurrent path changes, as with
  Playwright's `outputDir`.

### Test titles

- Manifest v2 records each test's `titlePath`, from the enclosing
  `test.describe()` titles through its own title.
- Older v2 manifests are read with `[title]` as the path.
- Gallery cards show the full title path, joined with ` › `. Cards without a
  linked test omit it.
- The search box matches describe titles and test titles as well as shot names
  and specs.

### Environment and provenance

Manifest v2 also records these fields. They are diagnostic and do not change
compare verdicts or the gate.

- **Platform:** the run platform and, on Linux, the distribution `ID` and
  `VERSION_ID`.
- **Browsers:** one observed row per project that captured a shot.
- **Name and version:** those of the browser of the actual page.
- **Channel:** the configured project channel (`launchOptions.channel` takes
  precedence over `channel`). Spec-level `test.use()` overrides are not visible
  here.
- **Executable digest:** for a local Linux Chromium process, a SHA-256 digest of
  its running executable image.
- **Managed or overridden:** managed means the binary that ran is in Playwright's
  browser cache, regardless of who selected it, and a cache-relative path is
  stored. A binary outside that cache is overridden and only its basename is
  stored.
- Unavailable or conflicting values are `null`.
- Older v2 runs read with `environment: null` and `browsers: []`.

The gallery header shows the recorded environment and the per-project browser
rows, including the configured channel when set.

Compare adds advisory `provenance` to its JSON summary. Its page header names
known differing fields, or says which side's fields are unavailable. When all
compared fields are present and match, it says "No known render environment
difference (recorded fields only)". This never claims equivalent rendering, and
never changes image verdicts, counts, the gate or the command's exit status.

## Commands

```
shotwright run      [--only a,b] [--video] [--trace] [--run-dir-file <path>] [--config <path>] [-- <playwright test args>]
shotwright runs     [--config <path>] [--json]
shotwright gallery  [run-id|--last] [--config <path>] [--host <host>] [--port <port>] [--lan] [--include-traces]
shotwright compare  <run-a|latest|--last|path> <run-b|latest|--last|path> [--config <path>] [--output <file.html>] [--ignore <spec.shots.ts/name>]... [--threshold <0..1>] [--strict] [--fail-on-change]
shotwright init     [--dry-run] [--package-manager npm|pnpm|yarn]
```

`--config <path>` selects the config file; the default is `shots.config.ts`.
`init` is described under [Install and `init`](#install-and-init).

### `run`

`run` captures.

| Flag                    | Effect                                       |
| ----------------------- | -------------------------------------------- |
| `--only a,b`            | Save only shots whose names match.           |
| `--video`               | Record video.                                |
| `--trace`               | Record traces.                               |
| `--run-dir-file <path>` | Write this invocation's run directory path.  |
| `-- <args>`             | Pass arguments to `playwright test`.         |

- `run` prints `run-dir: <path>` for its own invocation.
- Arguments after `--` go to `playwright test`. The exceptions are `--only`,
  `--video` and a `--trace` with no Playwright trace mode after it: shotwright
  applies these itself and prints a warning.
- With `--video`, each shot links the video of the page it was taken on. A test
  that records several pages keeps every recording.
- Shots of pages from `browser.newContext()` have no video link, because
  shotwright does not record those pages. With a remotely connected browser, no
  shot has one, because Playwright does not say which recording belongs to which
  page.

### `runs`

- Lists passed, failed and incomplete run directories.
- `--json` prints the list as JSON.

### `gallery`

- Builds a single self-contained HTML file and serves it.
- `--host` and `--port` set the bind address.
- `--lan` binds it so another device on the network can open it.
- Trace downloads on a non-loopback bind require `--include-traces`.

### Run selectors

| Selector | Meaning                                                                      |
| -------- | ---------------------------------------------------------------------------- |
| run ID   | A run in the output directory.                                               |
| `latest` | The last passed, fully published run.                                        |
| `--last` | The newest run with a manifest, including a failed run.                      |
| path     | A run directory anywhere, such as a downloaded one (`compare` only).         |

`gallery` with no selector opens `latest`.

`latest` is not simply the most recent run: comparing against a run that failed
halfway is a comparison against nothing. It is a POSIX symlink; Windows support
is not in v1.

### `compare`

`compare` pairs shots and artifacts by spec and name.

**States:** `identical`, `similar`, `changed`, `size-changed`, `added`,
`removed`, `unreadable`.

**Output:** an HTML page, a `<page-stem>.compare.json` summary, and
`<page-stem>.diff-<n>.png` images beside the HTML.

| Flag                             | Effect                                                              |
| -------------------------------- | ------------------------------------------------------------------- |
| `--output <file.html>`           | Choose the HTML path and the sidecar stem.                          |
| `--ignore <spec.shots.ts/name>`  | Remove an exact artifact from the gate. Repeatable.                 |
| `--threshold <0..1>`             | pixelmatch's per-pixel color threshold (default 0.1).               |
| `--strict`                       | Also gate unignored `similar` pairs.                                |
| `--fail-on-change`               | Exit 1 when a gated pair remains.                                   |

#### Ignore

- The measured state and any error of an ignored artifact stay visible.
- Artifact names may contain `/`.
- Only artifacts can be ignored, not screenshots.
- Unmatched and ambiguous keys are rejected.

#### Gate and exit codes

By default a completed comparison exits 0. The terminal, HTML and JSON report
measured and ignored non-parity counts separately, and the gated count too (the
HTML only under `--fail-on-change` or `--strict`).

| Exit | Meaning |
| ---- | ------- |
| 0    | The comparison was written (and, with `--fail-on-change`, no gated pair remains). |
| 1    | A gated pair remains under `--fail-on-change` (only). |
| 2    | Any error. Usage: bad, duplicate or unknown flag, wrong number of run selectors, `--threshold` outside 0..1, an unmatched `--ignore`. Runtime: missing config, an unknown run or one without a readable manifest, both selectors resolving to the same run, an `--output` inside a compared run. |

### Baselines and hosted review

Comparing two runs is for review. Committed golden baselines and approval
management are out of scope.

- For committed visual assertions, use Playwright's
  [`toHaveScreenshot()`](https://playwright.dev/docs/test-snapshots).
- In a walkthrough, prefer
  [`expect.soft`](https://playwright.dev/docs/test-assertions) so a failed
  assertion does not stop later captures. The run still fails and does not
  advance `latest`.
- For hosted review, set `RUN_DIR` to a run directory and `ARGOS_TOKEN` to an
  Argos project token, then upload its `shots/` directory with
  `npx @argos-ci/cli upload "$RUN_DIR/shots"`
  ([Argos CLI](https://www.npmjs.com/package/%40argos-ci/cli)).
- For local review, run `shotwright compare <chosen-run> latest`. The chosen run
  can also be a downloaded run directory path.

### `--only` and `-g`

`--only` selects which shots are written. All tests still run. `-- -g <regex>`
passes a regular expression to Playwright and selects which tests run.

**`--only`**

- Takes comma-separated **substrings** of shot names.
- Filters writes, not execution: the whole walkthrough still runs, and only
  matching shots are saved. This is deliberate: a flow that half-runs produces
  screenshots of a state the app never reaches.
- Every `check` runs before selection, so a failed check fails the test even for
  a filtered shot, which writes no PNG or sidecar.
- A filtered check still does all its work, including slow waits, requests and
  anything that changes page state. Audit expensive or state-changing checks
  before relying on `--only` for speed.
- If a later check reads an earlier shot's PNG, filtering out the earlier shot
  makes that check fail. Keep checks independent of capture files that `--only`
  may omit.

**`-g`**

- Playwright matches it against one string joining the project name, spec file,
  `describe` titles, test title and tags.
- So do not anchor it at the start: `-- -g '^b$'` finds no test named `b`, while
  `-- -g 'b$'` matches it (and any other test whose joined string ends in `b`).

## Configuration

`shots.config.ts` wraps a Playwright config. Playwright options such as
`globalSetup`, `workers`, `expect`, `projects` and `webServer` pass through.

```ts
import { defineShotsConfig } from 'shotwright'

export default defineShotsConfig({
  shotsDir: 'shots', // spec directory
  outputDir: 'shots-output', // run directories
  viewport: { width: 1440, height: 960 },
  deviceScaleFactor: process.env.SHOTWRIGHT_VIDEO === '1' ? 1 : 2,
  videoSize: { width: 1440, height: 960 },
  webServer: { command: 'pnpm dev', url: 'http://localhost:5173' },
  use: { baseURL: 'http://localhost:5173' }, // harness invariants still win
})
```

### Options shotwright owns

- `testDir` (set it with `shotsDir`), `testMatch`, `retries`, `reporter`.
- Playwright's staging `outputDir`. The `outputDir` option above sets the
  shotwright run root.
- The capture settings `use.screenshot`, `use.video` and `use.trace`.
- Do not pass Playwright `--reporter`, which can remove the manifest writer.

### Test order

`fullyParallel` defaults to false, so tests within one spec run in order. Set
`workers: 1` when separate specs must not overlap. Use Playwright serial mode
when later steps should skip after a failure.

### `SHOTWRIGHT_VIDEO` and `SHOTWRIGHT_TRACE`

- While `shotwright run` evaluates the config, each is exactly `'1'` when its
  shotwright flag was requested and `'0'` otherwise. Compare with `'1'`.
- The CLI supplies both values to the config process.
- The manifest's `flags.trace` is separate: it says whether the run holds a trace.
- They describe shotwright CLI flag intent, not whether recording ultimately
  occurs. `shotwright run -- --trace on` leaves `SHOTWRIGHT_TRACE` at `'0'`,
  because that trace mode is passed to Playwright. Conversely,
  `shotwright run --trace -- --trace off` leaves it at `'1'`, although Playwright
  can disable tracing.

### `videoSize`

- Requests one recorded video frame size for all projects when `--video` is on.
- Does not set screenshot dimensions or ensure page content fills the frame.
- Without it, Playwright chooses the recording size: it scales the viewport down
  to fit within 800×800, or uses 800×450 when no viewport is configured.

### Viewport, scale and projects

- The example above chooses device scale factor (DSF) 1 for video runs and DSF 2
  otherwise. Choosing DSF 1 also changes screenshot pixels.
- Leaving `deviceScaleFactor` unset keeps DSF 2 in the default project.
- The settings above apply to the default `shots` project. To use explicit
  `projects`, put `viewport` and `deviceScaleFactor` in each `project.use`.
- Supplying either top-level setting together with `projects` raises a config
  error in `shotwright run` and `--list`. `runs`, `gallery` and `compare` still
  read existing runs from such a config.
- For video-dependent scale in explicit projects, put
  `deviceScaleFactor: process.env.SHOTWRIGHT_VIDEO === '1' ? 1 : 2` in each
  `project.use`.

### Adapting a Playwright base config

- `use: base.use` transfers only the base config's `use` settings.
- Pass `projects: base.projects` to keep project-level `grep`/`grepInvert`, or set
  a deliberate top-level `grep`/`grepInvert` on the shots config.
- The default `shots` project's viewport and scale override `use.viewport` and
  `use.deviceScaleFactor` carried by `use: base.use`. Set the top-level
  `viewport`/`deviceScaleFactor` for the default project, or use explicit
  `project.use` values with `projects`.

## Package entry points

| Entry point           | What it gives you                                                        |
| --------------------- | ------------------------------------------------------------------------ |
| `shotwright`          | `defineShotsConfig`, and the `Manifest` / `ShotEntry` / `Viewport` types |
| `shotwright/capture`  | `walkthrough`, `shot`, `artifact`, and the `--only` filter helpers       |
| `shotwright/reporter` | The Playwright reporter that writes the run manifest                     |

## License

**AGPL-3.0-or-later.** See
[`LICENSE`](https://github.com/hestonhamilton/shotwright/blob/main/LICENSE) (the
verbatim license text) and
[`NOTICE`](https://github.com/hestonhamilton/shotwright/blob/main/NOTICE) (the
copyright notice); both ship in the npm package.

Three consequences worth knowing before you adopt it, all intended:

1. **Works that incorporate or modify shotwright carry the copyleft.** If you
   distribute such a work, it must be licensed under the AGPL. Using shotwright
   as a development tool against your application does not by itself change your
   application's license. This is not legal advice; take your own.
2. **Section 13 reaches network use.** Running a modified shotwright behind a
   network service does not exempt you from sharing the source, which is the gap
   plain GPL leaves open. The unmodified package carries no such duty; if you do
   modify it and serve the gallery to others, the usual way to comply is a
   visible link to your modified source. Both gallery pages end with that link
   (`Generated by shotwright <version> · … · source: <url>`), read at run time from
   the package's `repository` and `version` fields in `package.json`, so a fork
   points it at its own source by updating those fields.
3. **What `init` writes into your project is yours.** The files `shotwright init`
   copies into your repository (`shots.config.ts`, the example spec, the CI
   workflow, the agent skill) are templates for you to edit; you may use, modify
   and distribute them under any terms you like. The AGPL covers shotwright
   itself, not your scaffold.

The source for this package is at
<https://github.com/hestonhamilton/shotwright>. Releases are published from CI
with npm provenance attestations, from a tagged commit; check the package's npm
page for the attestation on the version you install.

If those terms do not work for your project, that is a real answer — open an issue
rather than working around the license. The reasoning is recorded in
[ADR 0018](adr/0018-license-is-agpl-3-0-or-later.md).

Contributions: see
[`CONTRIBUTING.md`](https://github.com/hestonhamilton/shotwright/blob/main/CONTRIBUTING.md)
— contributor terms matter here, because they determine whether the license can
ever change.
