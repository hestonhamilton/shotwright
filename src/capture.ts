// SPDX-License-Identifier: AGPL-3.0-or-later
// In-spec capture API — public as 'shotwright/capture'.
//
// shot() writes the PNG into the run layout and records a manifest sidecar; the
// shotwright reporter assembles sidecars into manifest.json at run end. Requires
// SHOTWRIGHT_RUN_DIR (set by `shotwright run` via the config factory) — bare
// `playwright test` runs are unsupported in v1.

import fs from 'node:fs'
import path from 'node:path'
import { constants } from 'node:fs'

import { test } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'

import { parseOnly, shouldCapture } from './filter.js'
import { readSidecars, writeSidecar } from './manifest.js'
import { observeBrowser } from './provenance.js'

export { parseOnly, shouldCapture }

/** Alias of the consumer's `test` — specs read as walkthroughs, not assertions. */
export const walkthrough = test

type PageScreenshotOptions = NonNullable<Parameters<Page['screenshot']>[0]>

export interface ShotOptions extends Pick<
  PageScreenshotOptions,
  'animations' | 'caret' | 'mask' | 'style'
> {
  /** Full-page capture. Default: true, unless `clip` or `locator` is given. */
  fullPage?: boolean
  clip?: { x: number; y: number; width: number; height: number }
  /** Capture this element instead of the page. */
  locator?: Locator
  check?: () => void | Promise<void>
  /** Descriptive context for this shot in the gallery. */
  note?: string
}

function unsafePathReason(value: string): string | null {
  if (value === '') return 'is empty'
  if (value.includes('\0')) return 'contains a NUL byte'
  if (value.includes('\\')) return 'contains a backslash'
  return null
}

/** The file suite is the loaded spec; TestInfo.file is only the declaration site. */
function loadedSpec(info: ReturnType<typeof test.info>): string {
  const loaded = info.titlePath[0]
  if (!loaded) throw new Error('shotwright: loaded spec is unavailable')
  const spec = path
    .relative(info.project.testDir, path.resolve(info.project.testDir, loaded))
    .split(path.sep)
    .join('/')
  validateSpecPath(spec)
  return spec
}

export function validateArtifactName(name: string): void {
  const reason =
    unsafePathReason(name) ??
    (path.isAbsolute(name) || name.split('/').some((part) => /^[a-z][a-z0-9+.-]*:/i.test(part))
      ? 'is absolute or drive-like'
      : null) ??
    (name.split('/').some((part) => !part || part === '.' || part === '..')
      ? 'has an empty or dot path segment'
      : null)
  if (reason)
    throw new Error(`shotwright: invalid artifact name ${JSON.stringify(name)} — it ${reason}`)
}

function safeParent(runDir: string, relativeFile: string): string {
  validateArtifactName(relativeFile)
  let current = runDir
  if (!fs.lstatSync(current).isDirectory())
    throw new Error('shotwright: artifact parent is not a directory or is a symlink')
  for (const segment of relativeFile.split('/').slice(0, -1)) {
    current = path.join(current, segment)
    try {
      fs.mkdirSync(current)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
    }
    if (!fs.lstatSync(current).isDirectory())
      throw new Error('shotwright: artifact parent is not a directory or is a symlink')
  }
  return current
}

/** Check every parent immediately before opening a final file. */
function openWrite(runDir: string, file: string): number {
  safeParent(runDir, file)
  return fs.openSync(
    path.join(runDir, file),
    constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | (constants.O_NOFOLLOW ?? 0),
    0o600,
  )
}

function claimShot(
  runDir: string,
  file: string,
  spec: string,
  name: string,
  testId: string,
  retry: number,
): number {
  const abs = path.join(runDir, file)
  try {
    return openWrite(runDir, file)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error
  }
  const previous = readSidecars(runDir).filter(
    (s) => s.kind === 'shot' && s.spec === spec && s.name === name,
  )
  if (
    retry > 0 &&
    previous.length > 0 &&
    previous.every((s) => s.testId === testId && s.retry < retry) &&
    Math.max(...previous.map((s) => s.retry)) === retry - 1
  ) {
    const before = fs.lstatSync(abs)
    if (!before.isFile() || before.isSymbolicLink())
      throw new Error(`shotwright: unsafe prior shot claim in ${spec}`)
    fs.unlinkSync(abs)
    return openWrite(runDir, file)
  }
  throw new Error(`shotwright: duplicate shot name "${name}" in ${spec}`)
}

/** A shot name is one file-name segment: no separators, no `.`/`..`, no NUL. */
export function validateShotName(name: string): void {
  const reason =
    unsafePathReason(name) ??
    (name.includes('/') ? 'contains a slash' : null) ??
    (name === '.' || name === '..' ? 'is a relative path segment' : null)
  if (reason !== null) {
    throw new Error(`shotwright: invalid shot name ${JSON.stringify(name)} — it ${reason}`)
  }
}

/** A spec path is relative to testDir and must stay inside it once joined under `shots/`. */
export function validateSpecPath(spec: string): void {
  const reason =
    unsafePathReason(spec) ??
    (spec.startsWith('/') ? 'is absolute' : null) ??
    (spec.split('/').some((segment) => segment === '' || segment === '.' || segment === '..')
      ? 'has an empty, "." or ".." path segment'
      : null)
  if (reason !== null) {
    throw new Error(`shotwright: invalid spec path ${JSON.stringify(spec)} — it ${reason}`)
  }
}

/** Capture `<runDir>/shots/<spec>/<name>.png` and record its manifest sidecar. */
export async function shot(page: Page, name: string, opts: ShotOptions = {}): Promise<void> {
  const runDir = process.env.SHOTWRIGHT_RUN_DIR
  if (!runDir) {
    throw new Error(
      'shotwright: SHOTWRIGHT_RUN_DIR is not set — run specs via `shotwright run` ' +
        '(bare `playwright test` runs are not supported)',
    )
  }
  validateShotName(name)
  if (opts.check) await opts.check()
  if (!shouldCapture(name, parseOnly(process.env.SHOTWRIGHT_ONLY))) return

  const info = test.info()
  const spec = loadedSpec(info)
  const file = `shots/${storageSpec(spec)}/${name}.png`
  const abs = path.join(runDir, file)
  const fullPage = opts.fullPage ?? (opts.clip === undefined && opts.locator === undefined)
  const started = Date.now()
  const fd = claimShot(runDir, file, spec, name, info.testId, info.retry)
  const claimed = fs.fstatSync(fd)
  let completed = false
  try {
    const capturePage = opts.locator ? opts.locator.page() : page
    const viewport = capturePage.viewportSize()
    const deviceScaleFactor: number = await capturePage.evaluate('window.devicePixelRatio')
    if (!Number.isFinite(deviceScaleFactor) || deviceScaleFactor <= 0) {
      throw new Error(
        'shotwright: captured page device scale factor must be a finite positive number',
      )
    }
    const bytes = opts.locator
      ? await opts.locator.screenshot({
          type: 'png',
          ...(opts.animations !== undefined && { animations: opts.animations }),
          ...(opts.caret !== undefined && { caret: opts.caret }),
          ...(opts.mask !== undefined && { mask: opts.mask }),
          ...(opts.style !== undefined && { style: opts.style }),
        })
      : await page.screenshot({
          type: 'png',
          fullPage,
          ...(opts.clip ? { clip: opts.clip } : {}),
          ...(opts.animations !== undefined && { animations: opts.animations }),
          ...(opts.caret !== undefined && { caret: opts.caret }),
          ...(opts.mask !== undefined && { mask: opts.mask }),
          ...(opts.style !== undefined && { style: opts.style }),
        })
    fs.writeFileSync(fd, bytes)
    const browser = await observeBrowser(
      page.context().browser(),
      info.project.use.launchOptions?.channel ?? info.project.use.channel,
    )
    let videoSource: string | undefined
    try {
      videoSource = await capturePage.video()?.path()
    } catch {
      // A remotely connected browser has no local recording path.
    }
    writeSidecar(runDir, {
      kind: 'shot',
      name,
      spec,
      file,
      viewport,
      deviceScaleFactor,
      fullPage,
      capturedAt: new Date(started).toISOString(),
      durationMs: Date.now() - started,
      testId: info.testId,
      checked: opts.check !== undefined,
      ...(opts.note !== undefined && { note: opts.note }),
      retry: info.retry,
      browser,
      ...(videoSource && { videoSource }),
    })
    completed = true
  } finally {
    fs.closeSync(fd)
    if (!completed) {
      try {
        const current = fs.lstatSync(abs)
        if (current.isFile() && current.ino === claimed.ino && current.dev === claimed.dev)
          fs.unlinkSync(abs)
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT')
          console.error('shotwright: failed to remove incomplete screenshot claim')
      }
    }
  }

  console.log(`shot ${name}`)
}

/** Strip only the final matched suffix; the manifest retains the canonical spec. */
export function storageSpec(spec: string): string {
  validateSpecPath(spec)
  if (!spec.endsWith('.shots.ts')) throw new Error(`shotwright: unsupported spec match ${spec}`)
  return spec.slice(0, -'.shots.ts'.length)
}
export type ArtifactOptions =
  | { body: string | Buffer; path?: never; contentType: string }
  | { path: string; body?: never; contentType: string }
export async function artifact(name: string, opts: ArtifactOptions): Promise<void> {
  const runDir = process.env.SHOTWRIGHT_RUN_DIR
  if (!runDir) throw new Error('shotwright: SHOTWRIGHT_RUN_DIR is not set — use `shotwright run`')
  validateArtifactName(name)
  if (!opts || !opts.contentType || !/^[^\s/]+\/[^\s/]+$/.test(opts.contentType))
    throw new Error('shotwright: artifact contentType must be a MIME type')
  if ('body' in opts === 'path' in opts)
    throw new Error('shotwright: artifact needs exactly one body or path')
  const info = test.info()
  const spec = loadedSpec(info)
  const file = `data/${storageSpec(spec)}/${name}`
  const dest = path.join(runDir, file)
  const body =
    'body' in opts
      ? typeof opts.body === 'string'
        ? Buffer.from(opts.body)
        : opts.body
      : undefined
  if ('body' in opts && !body) throw new Error('shotwright: artifact body is missing')
  let reader: fs.ReadStream | undefined
  let fd: number | undefined
  let claimed: fs.Stats | undefined
  let completed = false
  let byteCount = 0
  try {
    if ('path' in opts) {
      reader = fs.createReadStream(opts.path!)
      let sourceFd: number | undefined
      await new Promise<void>((resolve, reject) => {
        reader!.once('open', (openedFd) => {
          sourceFd = openedFd
          resolve()
        })
        reader!.once('error', reject)
      })
      if (!fs.fstatSync(sourceFd!).isFile())
        throw new Error('shotwright: artifact source is not a regular file')
    }
    safeParent(runDir, file)
    if (fs.existsSync(dest)) {
      const previous = readSidecars(runDir).filter(
        (s) => s.kind === 'artifact' && s.spec === spec && s.name === name,
      )
      if (
        !previous.length ||
        previous.some((s) => s.testId !== info.testId || s.retry >= info.retry)
      )
        throw new Error(`shotwright: duplicate artifact name "${name}" in ${spec}`)
      safeParent(runDir, file)
      const prior = fs.lstatSync(dest)
      if (!prior.isFile() || prior.isSymbolicLink())
        throw new Error('shotwright: unsafe prior artifact claim')
      fs.unlinkSync(dest)
    }
    fd = openWrite(runDir, file)
    if (body) {
      fs.writeFileSync(fd, body)
      byteCount = body.length
    } else {
      claimed = fs.fstatSync(fd)
      for await (const chunk of reader!) {
        let offset = 0
        while (offset < chunk.length) {
          const written = fs.writeSync(fd, chunk, offset, chunk.length - offset)
          if (written === 0) throw new Error('shotwright: artifact copy made no progress')
          offset += written
          byteCount += written
        }
      }
    }
    completed = true
  } finally {
    reader?.destroy()
    try {
      if (fd !== undefined) fs.closeSync(fd)
    } finally {
      if (!completed && claimed) {
        try {
          const current = fs.lstatSync(dest)
          if (current.isFile() && current.dev === claimed.dev && current.ino === claimed.ino)
            fs.unlinkSync(dest)
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code !== 'ENOENT')
            console.error('shotwright: failed to remove incomplete artifact claim')
        }
      }
    }
  }
  writeSidecar(runDir, {
    kind: 'artifact',
    name,
    spec,
    file,
    contentType: opts.contentType,
    bytes: byteCount,
    testId: info.testId,
    retry: info.retry,
  })
}
