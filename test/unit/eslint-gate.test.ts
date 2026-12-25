import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { ESLint } from 'eslint'
import { afterEach, describe, expect, it } from 'vitest'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const script = path.join(repoRoot, 'scripts/ci/eslint.mjs')
const temporary: string[] = []

function run(config: string, files: Record<string, string>) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'shotwright-eslint-gate-'))
  temporary.push(root)
  fs.mkdirSync(path.join(root, 'src'))
  fs.writeFileSync(path.join(root, 'eslint.config.mjs'), `export default ${config}\n`)
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(root, name), text)
  const result = spawnSync(process.execPath, [script], { cwd: root, encoding: 'utf8' })
  return { status: result.status, output: result.stdout + result.stderr }
}

afterEach(() => {
  for (const root of temporary.splice(0)) fs.rmSync(root, { recursive: true, force: true })
})

describe('eslint gate', () => {
  const everything = `[{ files: ['**/*.ts'], rules: { 'no-debugger': 'error' } }]`

  it('passes when every source file was checked', () => {
    const result = run(everything, { 'src/a.ts': 'export const a = 1\n' })
    expect(result.output).toContain('checked 1 of 1 files in src/')
    expect(result.status).toBe(0)
  })

  it('fails on a lint error', () => {
    expect(run(everything, { 'src/a.ts': 'debugger\n' }).status).toBe(1)
  })

  it('fails when the config skips src/', () => {
    const result = run(`[{ ignores: ['src/'] }]`, { 'src/a.ts': 'export const a = 1\n' })
    expect(result.output).toContain('did not check src/a.ts')
    expect(result.status).toBe(1)
  })

  it('fails when src/ has no source files', () => {
    const result = run(everything, {})
    expect(result.output).toContain('checked nothing')
    expect(result.status).toBe(1)
  })
})

describe('unhandled-promise rules', () => {
  // Real repository files with one fault each appended, linted with the real config.
  async function rulesHit(file: string): Promise<(string | null)[]> {
    const filePath = path.join(repoRoot, file)
    const planted = `
async function planted(): Promise<void> {}
export function faults(): void {
  planted()
  ;[1].forEach(async () => planted())
}
`
    const eslint = new ESLint({ cwd: repoRoot })
    const results = await eslint.lintText(fs.readFileSync(filePath, 'utf8') + planted, { filePath })
    return results.flatMap((result) => result.messages.map((message) => message.ruleId))
  }

  it('report faults in src/ and stay off in test/', { timeout: 30_000 }, async () => {
    expect(await rulesHit('src/filter.ts')).toEqual([
      '@typescript-eslint/no-floating-promises',
      '@typescript-eslint/no-misused-promises',
    ])
    expect(await rulesHit('test/unit/filter.test.ts')).toEqual([])
  })
})
