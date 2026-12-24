# CI reference: the reusable workflow

The source of truth for this page is
[`.github/workflows/shotwright.yml`](../.github/workflows/shotwright.yml).

## What it does

`shotwright init` writes `.github/workflows/shotwright.yml` in your repository.
That file is a caller: it runs on pull requests and manual dispatch and calls
shotwright's reusable workflow. The reusable workflow checks out your repository
(no submodules or Git LFS files, and without keeping Git credentials), sets up
Node and your package manager, installs dependencies, installs Chromium, runs
`shotwright run`, and uploads that run's directory as a GitHub artifact. It has
no build step: if your app needs building, do it in your config's `webServer`
command. It does not compare screenshots or gate a merge on pixels.

A minimal caller:

```yaml
name: Shotwright

on:
  workflow_dispatch:
  pull_request:

permissions:
  contents: read

jobs:
  shotwright:
    uses: hestonhamilton/shotwright/.github/workflows/shotwright.yml@vX.Y.Z
```

Replace `vX.Y.Z` with the tag matching your installed shotwright version
(`pnpm exec shotwright --version`), and update it when you upgrade.

## Inputs

All inputs are optional.

| Name | Type | Accepted values | Default | Effect |
|---|---|---|---|---|
| `mode` | string | `consumer`, `self` | `consumer` | `consumer` runs your installed package and is the one you want. `self` is only for shotwright's own CI. Any other value fails the job at its first step. |
| `config-path` | string | path relative to `working-directory` | `shots.config.ts` | Config passed to `shotwright run --config`. |
| `runs-on` | string | JSON array of runner labels | `'["ubuntu-latest"]'` | Runner for the job. |
| `working-directory` | string | directory relative to the repository root, holding `package.json` and the lockfile | `.` | Where dependencies are installed and shots run. |
| `package-manager` | string | `npm`, `pnpm`, `yarn`, or empty | `''` | Overrides detection (see [Runtime](#runtime)). |
| `playwright-args` | string | JSON array of strings | `'["--workers=1"]'` | Arguments passed after `--` to `shotwright run`. Your value replaces the default. |
| `traces` | boolean | `true`, `false` | `false` | Adds `--trace`. Traces can include credentials. |
| `upload` | string | `always`, `on-failure`, `never` | `always` | When to upload the run directory. Other values fail the job at its first step. |
| `retention-days` | number | a number of days GitHub accepts for the repository | `7` | Artifact retention. |
| `artifact-name` | string | artifact name | `''` | Empty gives `shotwright-<workflow>-<run id>-<attempt>`. Set it when you call the workflow more than once in one run. |
| `install-deps` | boolean | `true`, `false` | `true` | Also install Chromium's system packages (needs `sudo`). |

`playwright-args` is rejected if it is not a JSON array of strings, if any
element contains a control character, or if any element is `--config`, `-c`,
`--trace`, `--reporter` or `--output`, alone or with a value attached. Use the
`config-path` input for the config and the `traces` input for traces. The job
checks this before it installs anything, so a rejected value fails early.
`shotwright run` takes `--only` and `--video` from these arguments itself, with a
warning, so `'["--workers=1","--video"]'` records video.

The generated caller overrides two defaults:

- `upload`: `on-failure` on pull requests, `always` on manual dispatch.
- `retention-days`: `2` on pull requests, `7` on manual dispatch.

It also sets `mode`, `config-path`, `working-directory`, `package-manager` and
`traces`; `init` fills in your directory and package manager.

## Secrets

The workflow declares three optional secrets: `SHOTWRIGHT_BASE_URL`,
`SHOTWRIGHT_USERNAME` and `SHOTWRIGHT_PASSWORD`. It only exports them as
environment variables of the same names to the capture step. shotwright never
reads them: your config, specs or setup code must. An unset secret arrives as an
empty string.

The `env` of your calling workflow does not reach the reusable workflow. Pass
each secret by name, from whatever you call it:

```yaml
name: Shotwright

on:
  workflow_dispatch:
  pull_request:

permissions:
  contents: read

jobs:
  shotwright:
    uses: hestonhamilton/shotwright/.github/workflows/shotwright.yml@vX.Y.Z
    secrets:
      SHOTWRIGHT_BASE_URL: ${{ secrets.STAGING_URL }}
```

`secrets: inherit` is the alternative when your repository's trust boundary
permits it.

This config uses the URL when it is set and starts a server otherwise:

```ts
import { defineShotsConfig } from 'shotwright'

const remote = process.env.SHOTWRIGHT_BASE_URL

export default defineShotsConfig({
  shotsDir: 'shots',
  use: { baseURL: remote || 'http://localhost:3000' },
  webServer: remote
    ? undefined
    : {
        command: 'npm run dev',
        url: 'http://localhost:3000',
        reuseExistingServer: !process.env.CI,
      },
})
```

## Runtime

- **Node** is 24.x. The workflow does not read `.nvmrc` or `engines` to choose it.
- **Package manager:** the `package-manager` input, else the name in
  `package.json`'s `packageManager`, else the lockfile found. More than one
  lockfile is an error unless you set the input. The lockfile for the chosen
  manager must exist.
- **pnpm version:** taken from `packageManager` when it starts with `pnpm@`,
  otherwise 11.25.0.
- **Yarn** is enabled through Corepack. npm and pnpm downloads are cached; Yarn's
  are not.
- Installs are locked: `npm ci`, `pnpm install --frozen-lockfile`, or for Yarn
  `--immutable` (`--frozen-lockfile` on Yarn 1).
- **Browser:** Chromium only, in Playwright's default cache. The job does not
  clear that cache, but Playwright's installer removes browsers that no installed
  Playwright on the runner uses.
- **Workspaces:** the lockfile must be in `working-directory`. A workspace member
  whose lockfile is at the repository root is not supported.

## Apps that need services

A job that calls a reusable workflow
[cannot add](https://docs.github.com/en/actions/reference/workflows-and-actions/reusing-workflow-configurations)
`services`, `env`, `steps` or a `container`, and this workflow has no setup
input. You have two choices.

### a. Start the stack from `webServer`

GitHub's Ubuntu runners include Docker Compose. Keep the minimal caller and let
Playwright start the stack:

```ts
import { defineShotsConfig } from 'shotwright'

export default defineShotsConfig({
  shotsDir: 'shots',
  use: { baseURL: 'http://localhost:3000' },
  webServer: {
    command: 'docker compose up --build',
    url: 'http://localhost:3000',
    // A cold image build counts against this; the default is 60000 ms.
    timeout: process.env.CI ? 600_000 : 60_000,
    reuseExistingServer: !process.env.CI,
    stdout: 'pipe',
    // Lets Compose stop its containers instead of being killed.
    gracefulShutdown: { signal: 'SIGTERM', timeout: 30_000 },
  },
})
```

See Playwright's [web server](https://playwright.dev/docs/test-webserver) page.

### b. Write your own job

Use this when you need setup that `webServer` cannot do. This example uses npm
and expects a `build` script and a Compose file serving port 3000. Give the
service on that port a
[`healthcheck`](https://docs.docker.com/reference/compose-file/services/#healthcheck):
without one, `docker compose up --wait` returns once the container is running,
and the shots can start before your app answers. Pair the job with
the config under [Secrets](#secrets): setting `SHOTWRIGHT_BASE_URL` stops the
config from starting a second server.

```yaml
name: Shotwright

on:
  workflow_dispatch:
  pull_request:

permissions:
  contents: read

jobs:
  shots:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          persist-credentials: false
      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0
        with:
          node-version: 24.x
          cache: npm
      - run: npm ci
      - run: npm run build
      - run: docker compose up --build --wait
      - run: npm exec -- playwright install --with-deps chromium
      - name: Run shotwright
        env:
          SHOTWRIGHT_BASE_URL: http://localhost:3000
        run: npm exec -- shotwright run --run-dir-file "$RUNNER_TEMP/shotwright-run-dir" -- --workers=1
      - name: Find the run directory
        id: run
        if: ${{ !cancelled() }}
        run: |
          file="$RUNNER_TEMP/shotwright-run-dir"
          if [ -s "$file" ]; then echo "dir=$(cat "$file")" >> "$GITHUB_OUTPUT"; fi
      - name: Upload the run
        if: ${{ !cancelled() && steps.run.outputs.dir != '' }}
        uses: actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9 # v7.0.2
        with:
          name: shotwright-${{ github.run_id }}-${{ github.run_attempt }}
          path: ${{ steps.run.outputs.dir }}
          retention-days: 7
```

## Uploads and storage

With `upload: on-failure`, the artifact is uploaded when the shot step fails. A
cancelled job uploads nothing, and `never` produces no artifact. A run directory
left without a `manifest.json` is still uploaded, and the job summary labels it
incomplete. If the shot step ran but created no run directory, for example because the config
failed to load, and an upload is due, the job reports that as an error.

Lower `retention-days` or narrow `upload` to control
[Actions storage costs](https://docs.github.com/en/billing/concepts/product-billing/github-actions).

## `install-deps`

`install-deps: true` runs `playwright install --with-deps chromium`, which calls
`sudo` and `apt`. On a self-hosted runner that refuses sudo (for example one
started with no-new-privileges), set `install-deps: false`: only the browser is
downloaded, so the runner image must already carry Chromium's system libraries.

If the install with system packages fails, the workflow runs `apt-get update`
and retries once. If the retry also fails, the job stops with the error
"Playwright Chromium install failed twice", and the log above it has the cause.
Some `ubuntu-26.04` runners intermittently cannot reach the Ubuntu archive; if
that is the cause, or a browser download failed, rerun the job.

## Security warning

Screenshots, videos, failure context, data and traces can expose authenticated
content. Playwright traces may include credentials, cookies and network bodies;
record them only when needed, review who can access uploaded runs, and choose
retention accordingly.
