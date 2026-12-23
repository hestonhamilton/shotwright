# shotwright

Scripted Playwright walkthroughs that give people screenshots, videos and traces to review.

[![npm version](https://img.shields.io/npm/v/shotwright)](https://www.npmjs.com/package/shotwright)
[![CI](https://github.com/hestonhamilton/shotwright/actions/workflows/verify.yml/badge.svg?branch=main)](https://github.com/hestonhamilton/shotwright/actions/workflows/verify.yml)

![The shotwright gallery showing two captures from one walkthrough, a filled-in form and an open dialog, each with its test result and image details](https://raw.githubusercontent.com/hestonhamilton/shotwright/main/docs/images/gallery.png)

> **Licensed AGPL-3.0-or-later.** Works that incorporate or modify shotwright
> carry its copyleft. Using it as a development tool does not by itself change
> your application's license. Read [License](#license) before you adopt it.

## Why shotwright

Tests tell you whether the code passes. They do not tell you whether the page
looks right. shotwright drives your real or mocked app through a scripted flow
and saves what it saw, so a person can check.

- **Review, not assertions.** Each run gets its own directory of screenshots,
  plus videos and traces when you ask for them. You commit the scripts, never
  the output.
- **One file to open.** The gallery is a single self-contained HTML page that
  also works on a phone.
- **Before and after.** One run per build, then `compare`, replaces hand-made
  before/after filename prefixes.
- **Little to maintain.** Your project keeps a small config and its own
  `*.shots.ts` specs.

## Quick start

You need Node 22.12 or newer. Run these in the directory that holds your app's
`package.json`:

```sh
pnpm add -D shotwright @playwright/test
pnpm exec shotwright init
```

| | Install | Set up |
|---|---|---|
| npm | `npm install -D shotwright @playwright/test` | `npm exec -- shotwright init` |
| yarn | `yarn add -D shotwright @playwright/test` | `yarn shotwright init` |

`init` adds a config, an example spec, package scripts, `.gitignore` entries, a
CI workflow and a skill file for AI coding agents. Add `--dry-run` to see the
list first.

Next, open `shots.config.ts`. If `init` found Vite, it has already filled in
`webServer`; check that it is right. Otherwise, uncomment `use` and `webServer`
and set the command and URL that start your app. Then:

```sh
pnpm shots:install    # download Chromium, once
pnpm shots            # capture
pnpm shots:gallery    # serve the gallery; open the address it prints
```

With npm, use `npm run shots:install` and so on. With yarn, use
`yarn shots:install`.

- **pnpm workspace root:** if pnpm refuses to install there, use
  `pnpm add -D -w shotwright @playwright/test`.
- **Running `init` again is safe.** It skips files and scripts that already
  exist. If one of your scripts has a conflicting name, `init` keeps yours and
  [tells you what to fix](https://github.com/hestonhamilton/shotwright/blob/main/docs/reference.md#script-conflicts).
- **Yarn 4:** Playwright does not run under its default Plug'n'Play install. Put
  `nodeLinker: node-modules` in `.yarnrc.yml` first.
- **New releases on pnpm 11:** pnpm may install an older version when the newest
  is under a day old. Ask for the exact version to get it. If your project sets
  its own `minimumReleaseAge`, also list `shotwright` under
  `minimumReleaseAgeExclude`.

## Write a walkthrough

A walkthrough is a Playwright test that takes pictures:

```ts
import { shot, walkthrough } from 'shotwright/capture'

walkthrough('checkout', async ({ page }) => {
  await page.goto('/cart')
  await shot(page, 'cart')

  await page.getByRole('button', { name: 'Check out' }).click()
  await shot(page, 'payment', {
    // Wait for the right state before the picture is taken.
    check: async () => {
      await page.getByText('Payment details').waitFor()
    },
  })

  // Capture one element instead of the full page.
  await shot(page, 'summary', { locator: page.getByTestId('summary') })
})
```

Save it in your `shotsDir` (`shots/` by default) with a name ending in
`.shots.ts`. Shot names must be unique within a spec.

`walkthrough` is another name for Playwright's `test`, so existing `test()` and
`test.describe()` code works unchanged. The reference covers
[every `shot()` option](https://github.com/hestonhamilton/shotwright/blob/main/docs/reference.md#shotpage-name-opts)
and [saving other files](https://github.com/hestonhamilton/shotwright/blob/main/docs/reference.md#artifactname-options)
with `artifact()`.

## Use your existing Playwright config

If you already have a `playwright.config.ts`, reuse its settings in
`shots.config.ts`:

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

- **Capture settings:** shotwright always sets `screenshot`, `video` and `trace`
  itself. The recipe removes yours to make that visible. If you pass
  `use: base.use`, they are overridden without a message.
- **Projects** are not carried over. You get one default project, on desktop
  Chromium.
- **Viewport and scale:** the default project's values win over those in `use`.
  Set `viewport` and `deviceScaleFactor` at the top level of
  `defineShotsConfig` instead.

To keep your projects, see
[Adapting a Playwright base config](https://github.com/hestonhamilton/shotwright/blob/main/docs/reference.md#adapting-a-playwright-base-config).

## Review and compare

`pnpm shots:gallery` opens the last run that passed. To review on a phone on the
same network, add `--lan`. Anyone on that network can then open the gallery.

To see what a change did, capture once on each build, then compare the two runs:

```sh
pnpm exec shotwright runs                      # list run IDs
pnpm exec shotwright compare <run-id> latest   # older run first
```

The result is an HTML page that shows each pair of shots and marks what changed,
appeared or disappeared. A comparison is for review and exits 0 even when shots
differ, unless you add `--fail-on-change`.

shotwright does not manage approved baseline images. For those, use Playwright's
[`toHaveScreenshot()`](https://playwright.dev/docs/test-snapshots).

## Commands

```
shotwright run      [--only a,b] [--video] [--trace] [--run-dir-file <path>] [--config <path>] [-- <playwright test args>]
shotwright runs     [--config <path>] [--json]
shotwright gallery  [run-id|--last] [--config <path>] [--host <host>] [--port <port>] [--lan] [--include-traces]
shotwright compare  <run-a|latest|--last|path> <run-b|latest|--last|path> [--config <path>] [--output <file.html>] [--ignore <spec.shots.ts/name>]... [--threshold <0..1>] [--strict] [--fail-on-change]
shotwright init     [--dry-run] [--package-manager npm|pnpm|yarn]
```

- **`run`** captures. `--only` limits which shots are saved; every walkthrough
  still runs in full. With `--video`, each shot links the video of its own page.
  Pages you open with `browser.newContext()` have no video.
- **`runs`** lists passed, failed and incomplete runs.
- **`gallery`** builds the review page and serves it.
- **`compare`** writes a page comparing two runs.
- **`init`** sets up a project.

`latest` is the last run that passed. `--last` is the newest run, even if it
failed. The reference has
[every flag and exit code](https://github.com/hestonhamilton/shotwright/blob/main/docs/reference.md#commands).

## Configuration

`shots.config.ts` is a Playwright config with a few extra options:

```ts
import { defineShotsConfig } from 'shotwright'

export default defineShotsConfig({
  shotsDir: 'shots', // your specs
  outputDir: 'shots-output', // one directory per run
  viewport: { width: 1440, height: 960 },
  webServer: { command: 'pnpm dev', url: 'http://localhost:5173' },
  use: { baseURL: 'http://localhost:5173' },
})
```

Most Playwright options pass straight through. shotwright sets `testDir`,
`testMatch`, `retries`, `reporter` and the three capture settings itself. See
[Configuration](https://github.com/hestonhamilton/shotwright/blob/main/docs/reference.md#configuration)
for projects, video size and scale.

## CI

`init` writes a GitHub Actions workflow that runs your walkthroughs on pull
requests and on demand, then uploads the run as an artifact. By default, pull
requests upload only failed runs. It never blocks a merge because pixels
changed.

**Screenshots, videos and traces can expose signed-in content, and traces may
include credentials.** Check who can download your artifacts.

The [CI reference](https://github.com/hestonhamilton/shotwright/blob/main/docs/ci.md)
covers every input, secrets, and apps that need a database or other services.

## Docs and help

- [Reference](https://github.com/hestonhamilton/shotwright/blob/main/docs/reference.md):
  every option, command and exit code
- [CI reference](https://github.com/hestonhamilton/shotwright/blob/main/docs/ci.md)
- [Design](https://github.com/hestonhamilton/shotwright/blob/main/docs/design.md):
  how it works and why
- [Changelog](https://github.com/hestonhamilton/shotwright/blob/main/CHANGELOG.md):
  read it before you upgrade
- [Contributing](https://github.com/hestonhamilton/shotwright/blob/main/CONTRIBUTING.md)

Questions and bug reports are welcome in
[GitHub Issues](https://github.com/hestonhamilton/shotwright/issues). shotwright
is maintained by Heston Hamilton.

## License

**AGPL-3.0-or-later.**

- Works that incorporate or modify shotwright carry the copyleft: if you
  distribute such a work, it must be licensed under the AGPL.
- Using shotwright as a development tool against your application does not by
  itself change your application's license.
- If you modify shotwright and let others use it over a network, section 13
  requires you to offer them your modified source. The unmodified package
  carries no such duty.
- The files `init` writes into your project are yours, under any terms you like.

This is not legal advice; take your own. See the
[longer explanation](https://github.com/hestonhamilton/shotwright/blob/main/docs/reference.md#license),
[`LICENSE`](https://github.com/hestonhamilton/shotwright/blob/main/LICENSE) and
[`NOTICE`](https://github.com/hestonhamilton/shotwright/blob/main/NOTICE).
