import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { PNG } from 'pngjs'
import { expect, it } from 'vitest'
import { buildCompareModel, isGatedPair } from '../../src/gallery/compare-model.js'
import { loadGalleryModel } from '../../src/gallery/model.js'
import { generateCompareGallery } from '../../src/gallery/generate-compare.js'
import { renderCompare, renderCompareHeader } from '../../src/gallery/render-compare.js'
import { makeManifest, makeShot } from '../fixtures/manifest.js'

function withTextChunk(source: Buffer): Buffer {
  const payload = Buffer.from('tEXtcomment\0same pixels')
  let crc = 0xffffffff
  for (const byte of payload) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
  }
  const chunk = Buffer.alloc(payload.length + 8)
  chunk.writeUInt32BE(payload.length - 4, 0)
  payload.copy(chunk, 4)
  chunk.writeUInt32BE((crc ^ 0xffffffff) >>> 0, chunk.length - 4)
  return Buffer.concat([source.subarray(0, -12), chunk, source.subarray(-12)])
}

it('shares only byte-equal A/B PNGs while preserving decoded-pixel verdicts and full diffs', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'shotwright-shared-compare-'))
  try {
    const png = (color: number, width = 8): Buffer => {
      const image = new PNG({ width, height: 8 })
      image.data.fill(255)
      for (let index = 0; index < image.data.length; index += 4) image.data[index] = color
      return PNG.sync.write(image)
    }
    const same = png(30)
    const changed = png(255)
    const shots = {
      a: [same, same, same, same],
      b: [same, withTextChunk(same), changed, png(30, 9)],
    }
    const names = ['byte-equal', 'pixel-equal', 'changed', 'size-changed']
    for (const side of ['a', 'b'] as const) {
      const dir = path.join(root, side)
      fs.mkdirSync(path.join(dir, 'shots'), { recursive: true })
      for (const [index, name] of names.entries())
        fs.writeFileSync(path.join(dir, 'shots', `${name}.png`), shots[side][index]!)
      fs.writeFileSync(
        path.join(dir, 'manifest.json'),
        JSON.stringify(
          makeManifest({
            runId: side,
            shots: names.map((name) => makeShot({ name, file: `shots/${name}.png` })),
          }),
        ),
      )
    }
    const a = path.join(root, 'a')
    const b = path.join(root, 'b')
    const model = buildCompareModel(loadGalleryModel(a), loadGalleryModel(b), {
      aRunDir: a,
      bRunDir: b,
    })
    expect(Object.fromEntries(model.pairs.map((pair) => [pair.name, pair.state]))).toEqual({
      changed: 'changed',
      'size-changed': 'size-changed',
      'byte-equal': 'identical',
      'pixel-equal': 'identical',
    })
    const file = generateCompareGallery(a, b).outputFile
    const html = fs.readFileSync(file, 'utf8')
    const cards = [...html.matchAll(/<article class="pair [\s\S]*?<\/article>/g)]
    const byName = (name: string): string =>
      cards.find((card) =>
        new RegExp(` / ${name}(</h2>|<span class="change-label">)`).test(card[0]),
      )![0]
    const sources = (card: string): string[] =>
      [...card.matchAll(/<img\b[^>]*src="(data:image\/png;base64,[^"]+)"/g)].map(
        (match) => match[1]!,
      )
    expect(sources(byName('byte-equal'))).toHaveLength(1)
    expect(byName('byte-equal')).toContain('A and B identical (same file)')
    expect(byName('byte-equal')).toContain(
      'data-viewer-pair-a="pair-2-a" data-viewer-pair-b="pair-2-a"',
    )
    expect(sources(byName('pixel-equal'))).toHaveLength(2)
    expect(sources(byName('pixel-equal'))[0]).not.toBe(sources(byName('pixel-equal'))[1])
    expect(sources(byName('changed'))).toHaveLength(3)
    expect(sources(byName('size-changed'))).toHaveLength(2)
    expect(byName('byte-equal')).toContain('Download A</a> · <a')
    expect(byName('byte-equal')).toContain('Download B</a>')
    expect(html).toContain("default-src 'none'; img-src data:; style-src 'unsafe-inline'")
    expect(html).not.toContain('<svg')
    const report = JSON.parse(
      fs.readFileSync(file.replace(/\.html$/, '.compare.json'), 'utf8'),
    ) as { counts: Record<string, number>; pairs: { name: string; state: string }[] }
    expect(report.counts.identical).toBe(2)
    expect(report.pairs.map(({ name, state }) => [name, state])).toEqual(
      model.pairs.map(({ name, state }) => [name, state]),
    )
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

it('labels each compare side with its logical viewport and scale without changing verdicts', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'shotwright-scale-compare-'))
  try {
    for (const id of ['a', 'b']) {
      const dir = path.join(root, id)
      fs.mkdirSync(path.join(dir, 'shots'), { recursive: true })
      fs.writeFileSync(
        path.join(dir, 'shots/same.png'),
        PNG.sync.write(new PNG({ width: 2, height: 2 })),
      )
      fs.writeFileSync(
        path.join(dir, 'shots/unknown.png'),
        PNG.sync.write(new PNG({ width: 2, height: 2 })),
      )
      fs.writeFileSync(
        path.join(dir, 'manifest.json'),
        JSON.stringify(
          makeManifest({
            runId: id,
            shots: [
              makeShot({
                name: 'same',
                file: 'shots/same.png',
                viewport: { width: 320, height: 240 },
                deviceScaleFactor: id === 'a' ? 1 : 2,
              }),
              makeShot({
                name: 'unknown',
                file: 'shots/unknown.png',
                viewport: null,
                deviceScaleFactor: null,
              }),
            ],
          }),
        ),
      )
    }
    const model = buildCompareModel(
      loadGalleryModel(path.join(root, 'a')),
      loadGalleryModel(path.join(root, 'b')),
      { aRunDir: path.join(root, 'a'), bRunDir: path.join(root, 'b') },
    )
    expect(model.pairs).toHaveLength(2)
    expect(model.pairs.map((pair) => pair.state)).toEqual(['identical', 'identical'])
    const html = renderCompare(model)
    expect(html).toContain(
      'A and B identical (same file) · 2×2 pixels · A: Logical viewport 320×240 · Device scale factor 1 · B: Logical viewport 320×240 · Device scale factor 2',
    )
    expect(html).toContain(
      'A: Logical viewport unavailable · Device scale factor unavailable · B: Logical viewport unavailable · Device scale factor unavailable',
    )
    expect(html.match(/<img id="pair-\d+-a"/g)).toHaveLength(2)
    expect(html).not.toContain('<img id="pair-0-b"')
    expect(html).toContain('data-viewer-pair-a="pair-0-a" data-viewer-pair-b="pair-0-a"')
    expect(html).toContain('2 of 2 pairs')
    expect(html).not.toContain('<article class="pair state-changed"')
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

it('keeps tiny and near-complete changes truthful in cards and jump links', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'shotwright-percent-'))
  try {
    for (const side of ['a', 'b']) {
      const dir = path.join(root, side)
      fs.mkdirSync(path.join(dir, 'shots'), { recursive: true })
      const image = new PNG({ width: 100, height: 100 })
      for (let i = 3; i < image.data.length; i += 4) image.data[i] = 255
      if (side === 'b') image.data[0] = 255
      fs.writeFileSync(path.join(dir, 'shots/one.png'), PNG.sync.write(image))
      fs.writeFileSync(
        path.join(dir, 'manifest.json'),
        JSON.stringify(
          makeManifest({ runId: side, shots: [makeShot({ name: 'one', file: 'shots/one.png' })] }),
        ),
      )
    }
    const a = path.join(root, 'a'),
      b = path.join(root, 'b')
    const model = buildCompareModel(loadGalleryModel(a), loadGalleryModel(b), {
      aRunDir: a,
      bRunDir: b,
    })
    expect(model.pairs[0]?.state).toBe('changed')
    expect(model.pairs[0]?.verdict?.differentPixels).toBe(1)
    const tiny = renderCompare(model)
    expect(tiny.match(/&lt;0\.1% pixels changed/g)).toHaveLength(2)
    expect(tiny).toContain('1 / 10000 different pixels · ratio 0.0001')
    model.pairs[0]!.verdict!.ratio = 0.9999
    const near = renderCompare(model)
    expect(near.match(/&gt;99\.9% pixels changed/g)).toHaveLength(2)
    expect(near).not.toContain('100.0% pixels changed')
    model.pairs[0]!.verdict!.ratio = 1
    expect(renderCompare(model).match(/100\.0% pixels changed/g)).toHaveLength(2)
    model.pairs[0]!.verdict!.ratio = null
    expect(renderCompare(model).match(/Pixel fraction unavailable/g)).toHaveLength(2)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

it('renders all seven verdict labels, gate summary, diff image, and run status', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'shotwright-compare-render-'))
  try {
    const write = (id: string, statuses: string[]): string => {
      const dir = path.join(root, id)
      fs.mkdirSync(path.join(dir, 'shots'), { recursive: true })
      fs.mkdirSync(path.join(dir, 'data'))
      fs.writeFileSync(path.join(dir, 'data', 'note.txt'), id === 'a' ? 'before' : 'after')
      const shots = statuses.map((name, index) => {
        const file = `shots/${name}.png`,
          image = new PNG({ width: name === 'size-changed' && id === 'b' ? 3 : 2, height: 2 })
        image.data.fill(
          index +
            (id === 'b' && name === 'changed' ? 200 : id === 'b' && name === 'similar' ? 1 : 0),
        )
        fs.writeFileSync(
          path.join(dir, file),
          name === 'unreadable' && id === 'a' ? Buffer.from('bad') : PNG.sync.write(image),
        )
        return makeShot({ name, spec: 'example.shots.ts', file })
      })
      fs.writeFileSync(
        path.join(dir, 'manifest.json'),
        JSON.stringify(
          makeManifest({
            runId: id,
            status: id === 'a' ? 'failed' : 'passed',
            shots,
            artifacts: [
              {
                spec: 'example.shots.ts',
                name: 'note',
                file: 'data/note.txt',
                contentType: 'text/plain',
                bytes: id === 'a' ? 6 : 5,
                testId: 'test-note',
              },
            ],
          }),
        ),
      )
      return dir
    }
    const a = write('a', [
      'identical',
      'similar',
      'changed',
      'size-changed',
      'removed',
      'unreadable',
    ])
    const b = write('b', ['identical', 'similar', 'changed', 'size-changed', 'added', 'unreadable'])
    const model = buildCompareModel(loadGalleryModel(a), loadGalleryModel(b), {
      aRunDir: a,
      bRunDir: b,
    })
    const html = renderCompare(model, true)
    const generated = generateCompareGallery(a, b, { failOnChange: true })
    let page = fs.readFileSync(generated.outputFile, 'utf8')
    expect(page).toBe(html)
    const summary = JSON.parse(
      fs.readFileSync(generated.outputFile.replace(/\.html$/, '.compare.json'), 'utf8'),
    ) as {
      version: string
      comparator: { name: string; version: string }
      runs: { a: { pathDigest: string }; b: { pathDigest: string } }
      provenance: { unavailable: string[] }
    }
    summary.runs.a.pathDigest = 'PATH'
    summary.runs.b.pathDigest = 'PATH'
    // The sidecar records the package and comparator versions; pin them by
    // shape, not by value, so a release bump cannot change the hash below.
    const packageVersion = (
      JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as {
        version: string
      }
    ).version
    expect(summary.version).toBe(packageVersion)
    expect(summary.comparator.name).toBe('pixelmatch')
    expect(summary.comparator.version).toMatch(/^\d+\.\d+\.\d+$/)
    summary.version = 'VERSION'
    summary.comparator.version = 'VERSION'
    const sha256 = (value: string): string => createHash('sha256').update(value).digest('hex')
    // The footer carries the package version too; assert it, then pin the page
    // with the version masked, for the same release-bump reason.
    expect(page).toContain(`<p class="source">Generated by shotwright ${packageVersion} · `)
    page = page.replace(
      `<p class="source">Generated by shotwright ${packageVersion} · `,
      '<p class="source">Generated by shotwright VERSION · ',
    )
    // Fixture runs record no provenance; the advisory banner says so and the
    // compare.json provenance carries the same strings.
    expect(page).toContain(
      `<p class="provenance">Render environment provenance incomplete: ${summary.provenance.unavailable.join('; ')}</p>`,
    )
    expect(page).toContain('<p class="provenance-status">Render environment details incomplete</p>')
    expect(sha256(page)).toMatchInlineSnapshot(
      `"5bc504f56c7320e4783d334cb2c2f409d110beb985f5903715b0dab29f6e6e9b"`,
    )
    expect(sha256(JSON.stringify(summary, null, 2) + '\n')).toMatchInlineSnapshot(
      `"25921cb2341aa0cab3aef4ce30ad07ac37f01a467bbc20b4d45110ed6f0edcb8"`,
    )
    for (const state of [
      'identical',
      'similar',
      'changed',
      'size-changed',
      'added',
      'removed',
      'unreadable',
    ])
      expect(html).toContain(`state-${state}`)
    expect(model.pairs[0]?.state).toBe('changed')
    expect(html).toContain('Gate:')
    expect(html).toContain('@media (prefers-color-scheme: dark)')
    expect(html).toContain('.pair.state-similar.gated{border-left-color:var(--state-gated)}')
    expect(html).toContain('A run: failed · B run: passed')
    expect(html).toContain('data:image/png;base64,')
    expect(html).toContain(
      "style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'",
    )
    expect(html.match(/<script\b/gi)).toHaveLength(1)
    expect(html).not.toContain('<script src=')
    expect(html.match(/data-viewer-open="pair-\d+-(?:a|b|diff)"/g)?.length).toBeGreaterThan(0)
    expect(html.match(/data:image\/png;base64,/g)).toHaveLength(
      (html.match(/<img\b[^>]*src="data:image\/png;base64,/gi) ?? []).length,
    )
    const inspectActions = [
      ...html.matchAll(/<button\b[^>]*data-viewer-pair-a="pair-(\d+)-a"[^>]*>/gi),
    ]
    expect(inspectActions).toHaveLength(4)
    expect(inspectActions.every((match) => match[0].includes(' disabled '))).toBe(true)
    expect(inspectActions.map((match) => Number(match[1]))).toEqual(
      model.pairs.flatMap((pair, index) =>
        pair.kind === 'shot' && !['added', 'removed', 'unreadable'].includes(pair.state)
          ? [index]
          : [],
      ),
    )
    expect(html).toContain('data-pair-name="identical"')
    expect(html).toContain('fail-on-change on')
    expect(html).toMatch(
      /<p class="compare-summary">Changed [^<]*<\/p><p class="compare-gate">\d+ pairs counted by gate<\/p>/,
    )
    expect(html).toContain('aria-pressed="true" disabled>All 8</button>')
    expect(html).toContain('data-compare-filter="gated"')
    expect(html).toMatch(
      /data-compare-filter="gated" aria-pressed="false" disabled>Gated \d+<\/button>/,
    )
    expect(html).toContain('<p id="compare-result-count" role="status">')
    expect(html).not.toContain('class="counts"')
    expect(html.match(/<li\b data-compare-jump>/gi)).toHaveLength(model.pairs.length)
    const hrefs = [
      ...html.matchAll(/<li\b data-compare-jump><a\b href="#(pair-\d+)">([^<]+)<\/a\b><\/li\b>/gi),
    ]
    expect(hrefs.map((match) => match[1])).toEqual(model.pairs.map((_, index) => `pair-${index}`))
    expect(new Set(hrefs.map((match) => match[1])).size).toBe(model.pairs.length)
    expect(hrefs.map((match) => match[2])).toEqual(
      model.pairs.map(
        (pair) =>
          `${pair.spec} / ${pair.name} · ${pair.state === 'size-changed' ? 'Size changed' : pair.state[0]!.toUpperCase() + pair.state.slice(1)}${pair.state === 'changed' ? ` · ${pair.kind === 'artifact' ? 'Pixel fraction unavailable' : '100.0% pixels changed'}` : ''}`,
      ),
    )
    expect(html).toContain('100.0% pixels changed</span>')
    expect(html).toContain('Pixel fraction unavailable</span>')
    expect(html).toContain('4 / 4 different pixels · ratio 1')
    expect(html.match(/<span\b class="badge">[^<]+: 0<\/span\b>/gi)).toBeNull()
    expect(html).toContain(
      '<a href="../a/shots/identical.png" download="identical.png">Download A</a>',
    )
    expect(html).toContain(
      '<a href="../b/shots/identical.png" download="identical.png">Download B</a>',
    )
    expect(html.match(/File location:/g)).toHaveLength(model.pairs.length)
    const custom = renderCompare(model, true, { aBase: '../run a', bBase: '../run b' })
    expect(custom).toContain(
      '<a href="../run%20a/shots/identical.png" download="identical.png">Download A</a>',
    )
    expect(custom).toContain(
      '<a href="../run%20b/shots/identical.png" download="identical.png">Download B</a>',
    )
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

it('links Download A / Download B to the sibling files for text, JSON and binary artifact pairs', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'shotwright-compare-links-'))
  try {
    const files = {
      'page.html': ['text/html', '<p>a</p>', '<p>b</p>'],
      'reading.json': ['application/json', '{"a":1}', '{"a":2}'],
      'book of sheets.xlsx': ['application/octet-stream', 'PK-a', 'PK-b'],
    } as const
    const write = (id: string, side: 1 | 2): string => {
      const dir = path.join(root, id)
      fs.mkdirSync(path.join(dir, 'data'), { recursive: true })
      const artifacts = Object.entries(files).map(([name, row]) => {
        fs.writeFileSync(path.join(dir, 'data', name), row[side])
        return {
          spec: 'data.shots.ts',
          name,
          file: `data/${name}`,
          contentType: row[0],
          bytes: row[side].length,
          testId: 'test-data',
        }
      })
      fs.writeFileSync(
        path.join(dir, 'manifest.json'),
        JSON.stringify(makeManifest({ runId: id, artifacts })),
      )
      return dir
    }
    const a = write('run-a', 1),
      b = write('run-b', 2)
    const model = buildCompareModel(loadGalleryModel(a), loadGalleryModel(b), {
      aRunDir: a,
      bRunDir: b,
    })
    expect(model.pairs.map((pair) => pair.state)).toEqual(['changed', 'changed', 'changed'])
    const links = (html: string): string[] =>
      [
        ...html.matchAll(/<a\b class="download" href="([^"]+)" download>(Download [AB])<\/a\b>/gi),
      ].map((match) => `${match[2]} ${match[1]}`)
    // Default layout: the page lives in <outputDir>/compare/ beside the run directories.
    const html = renderCompare(model)
    expect(links(html)).toEqual([
      'Download A ../run-a/data/page.html',
      'Download B ../run-b/data/page.html',
      'Download A ../run-a/data/reading.json',
      'Download B ../run-b/data/reading.json',
      'Download A ../run-a/data/book%20of%20sheets.xlsx',
      'Download B ../run-b/data/book%20of%20sheets.xlsx',
    ])
    expect(html.match(/File location:/g)).toHaveLength(3)
    expect(html).toContain(
      'Keep this comparison page in the same position relative to the run folders it links to, so the download links work.',
    )
    // A caller-chosen output file gets paths relative to where it was written.
    fs.mkdirSync(path.join(root, 'review'))
    const generated = generateCompareGallery(a, b, {
      outputFile: path.join(root, 'review', 'compare.html'),
    })
    expect(links(fs.readFileSync(generated.outputFile, 'utf8')).slice(0, 2)).toEqual([
      'Download A ../run-a/data/page.html',
      'Download B ../run-b/data/page.html',
    ])
    expect(fs.readFileSync(generated.outputFile, 'utf8')).toContain(
      'Keep this comparison page in the same position relative to the run folders it links to, so the download links work.',
    )
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

it('keeps the location warning accurate for a one-sided pair at a custom output location', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'shotwright-compare-one-side-'))
  try {
    const a = path.join(root, 'run-a')
    const b = path.join(root, 'run-b')
    fs.mkdirSync(path.join(a, 'shots'), { recursive: true })
    fs.mkdirSync(b)
    const image = new PNG({ width: 2, height: 2 })
    image.data.fill(100)
    fs.writeFileSync(path.join(a, 'shots', 'only.png'), PNG.sync.write(image))
    fs.writeFileSync(
      path.join(a, 'manifest.json'),
      JSON.stringify(
        makeManifest({
          runId: 'run-a',
          shots: [makeShot({ name: 'only', spec: 'one.shots.ts', file: 'shots/only.png' })],
        }),
      ),
    )
    fs.writeFileSync(
      path.join(b, 'manifest.json'),
      JSON.stringify(makeManifest({ runId: 'run-b', shots: [] })),
    )
    const outputFile = path.join(root, 'review', 'compare.html')
    fs.mkdirSync(path.dirname(outputFile))
    const generated = generateCompareGallery(a, b, { outputFile })
    const html = fs.readFileSync(generated.outputFile, 'utf8')
    const pair = html.match(
      /<article\b[^>]*data-compare-state="removed"[^>]*>[\s\S]*?<\/article\b>/i,
    )?.[0]
    expect(pair).toBeDefined()
    expect(pair).toContain('Download A')
    expect(pair).toContain('href="../run-a/shots/only.png"')
    expect(pair).not.toContain('Download B')
    expect(pair).toContain(
      'File location:</strong> Keep this comparison page in the same position relative to the run folders it links to, so the download links work.',
    )
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

it('marks exactly the cards the gate counts, derived from the same predicate as the header', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'shotwright-compare-gated-'))
  try {
    const write = (id: string): string => {
      const dir = path.join(root, id)
      fs.mkdirSync(path.join(dir, 'shots'), { recursive: true })
      fs.mkdirSync(path.join(dir, 'data'))
      const shots = ['same', 'tint'].map((name) => {
        const image = new PNG({ width: 2, height: 2 })
        image.data.fill(name === 'tint' && id === 'b' ? 1 : 0)
        fs.writeFileSync(path.join(dir, `shots/${name}.png`), PNG.sync.write(image))
        return makeShot({ name, spec: 'example.shots.ts', file: `shots/${name}.png` })
      })
      const artifacts = ['kept', 'noisy'].map((name) => {
        fs.writeFileSync(path.join(dir, 'data', `${name}.txt`), `${name}-${id}`)
        return {
          spec: 'example.shots.ts',
          name,
          file: `data/${name}.txt`,
          contentType: 'text/plain',
          bytes: name.length + 2,
          testId: 'test-note',
        }
      })
      fs.writeFileSync(
        path.join(dir, 'manifest.json'),
        JSON.stringify(makeManifest({ runId: id, shots, artifacts })),
      )
      return dir
    }
    const a = write('a'),
      b = write('b')
    const cards = (html: string): string[] =>
      html
        .split('<article ')
        .slice(1)
        .map((card) => card.slice(0, card.indexOf('</header>')))
    const marked = (html: string, label: string): number =>
      (html.match(new RegExp(` · ${label}</span>`, 'g')) ?? []).length
    const gatedCount = (html: string): number =>
      Number(/(?:gated pairs|pairs that would count toward the gate) (\d+)/.exec(html)?.[1])
    const find = (html: string, name: string): string =>
      cards(html).find((card) => card.includes(`/ ${name}<`))!

    const strictResult = generateCompareGallery(a, b, {
      strict: true,
      failOnChange: true,
      ignore: ['example.shots.ts/noisy'],
      outputFile: path.join(root, 'strict.html'),
    })
    const strict = fs.readFileSync(strictResult.outputFile, 'utf8')
    expect(find(strict, 'tint')).toContain('shot · similar · counted by gate')
    expect(find(strict, 'tint')).toContain('state-similar gated')
    expect(find(strict, 'kept')).toContain('artifact · changed · counted by gate')
    expect(find(strict, 'noisy')).toContain('artifact · changed · ignored for gate')
    expect(find(strict, 'noisy')).not.toContain('counted by gate')
    expect(find(strict, 'same')).not.toContain('counted by gate')
    expect(marked(strict, 'counted by gate')).toBe(gatedCount(strict))
    expect(strict).toContain(
      'data-compare-filter="gated" aria-pressed="false" disabled>Gated 2</button>',
    )
    expect(gatedCount(strict)).toBe(2)

    const lenientResult = generateCompareGallery(a, b, {
      ignore: ['example.shots.ts/noisy'],
      outputFile: path.join(root, 'lenient.html'),
    })
    const lenient = fs.readFileSync(lenientResult.outputFile, 'utf8')
    expect(find(lenient, 'kept')).toContain('artifact · changed</span>')
    expect(find(lenient, 'noisy')).toContain('artifact · changed · ignored</span>')
    expect(lenient).not.toContain('data-compare-filter="gated"')
    expect(strict).toContain('Strict mode: similar pairs count toward the gate unless ignored.')
    expect(strict).toContain('ignored non-parity 1 · gated pairs 2 · fail-on-change on')
    expect(lenient).toContain('Non-parity: measured 2 · ignored 1 · fail-on-change off')

    // The in-memory renderer takes the same flag and agrees with the generator.
    const model = buildCompareModel(loadGalleryModel(a), loadGalleryModel(b), {
      aRunDir: a,
      bRunDir: b,
    })
    const strictOnly = renderCompare(model, false, {}, true)
    expect(marked(strictOnly, 'would count toward gate')).toBe(gatedCount(strictOnly))
    expect(strictOnly).toContain(
      'Strict mode: similar pairs would count toward the gate unless ignored.',
    )
    for (const [result, html, strictFlag] of [
      [lenientResult, lenient, false],
      [strictResult, strict, true],
    ] as const) {
      const predicateCount = result.model.pairs.filter((pair) =>
        isGatedPair(pair, strictFlag),
      ).length
      expect(result.model.pairs.some((pair) => pair.ignored)).toBe(true)
      expect(result.gate.nonParity).toBe(predicateCount)
      if (strictFlag) expect(gatedCount(html)).toBe(predicateCount)
      expect((html.match(/data-compare-gated="true"/g) ?? []).length).toBe(predicateCount)
    }
    expect(
      renderCompareHeader(strictResult.model, true, { ...strictResult.gate, nonParity: 99 }, true),
    ).toContain('Gated 2</button>')
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

it('words the gate only when strict or fail-on-change asks for one', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'shotwright-gate-wording-'))
  try {
    const [a, b] = ['a', 'b'].map((id) => {
      const dir = path.join(root, id)
      fs.mkdirSync(path.join(dir, 'data'), { recursive: true })
      const artifacts = ['kept', 'noisy'].map((name) => {
        fs.writeFileSync(path.join(dir, 'data', `${name}.txt`), `${name}-${id}`)
        return {
          spec: 'example.shots.ts',
          name,
          file: `data/${name}.txt`,
          contentType: 'text/plain',
          bytes: name.length + 2,
          testId: 'test-note',
        }
      })
      fs.writeFileSync(
        path.join(dir, 'manifest.json'),
        JSON.stringify(makeManifest({ runId: id, artifacts })),
      )
      return dir
    }) as [string, string]
    const model = buildCompareModel(loadGalleryModel(a), loadGalleryModel(b), {
      aRunDir: a,
      bRunDir: b,
    })
    const html = (failOnChange: boolean, strict: boolean): string =>
      renderCompare(model, failOnChange, {}, strict)
    // gallery-compare-browser.test.ts reads the plain page's whole text for gate wording.
    const plain = html(false, false)
    expect(plain).toContain('<p class="compare-summary">Changed 2</p>')
    expect(plain).not.toContain('class="compare-gate"')
    expect(plain).not.toContain('data-compare-filter="gated"')
    expect(plain.match(/<span class="badge">artifact · changed<\/span>/g)).toHaveLength(2)
    expect(html(false, true)).toContain(
      '<p class="compare-gate">2 pairs would count toward the gate</p>',
    )
    expect(html(true, false)).toContain('<p class="compare-gate">2 pairs counted by gate</p>')
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

it('explains an empty comparison without changing verdict totals', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'shotwright-empty-compare-'))
  try {
    const dirs = ['a', 'b'].map((id) => {
      const dir = path.join(root, id)
      fs.mkdirSync(dir)
      fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(makeManifest({ runId: id })))
      return dir
    })
    const model = buildCompareModel(loadGalleryModel(dirs[0]!), loadGalleryModel(dirs[1]!), {
      aRunDir: dirs[0]!,
      bRunDir: dirs[1]!,
    })
    const html = renderCompare(model)
    expect(html).toContain('No pairs to compare')
    expect(html).toContain('<p class="compare-summary">No pairs</p>')
    expect(html).toContain('Non-parity: measured 0 · ignored 0 · fail-on-change off')
    expect(html).not.toContain('data-compare-filter="gated"')
    expect(html).not.toContain('<li data-compare-jump>')
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})
