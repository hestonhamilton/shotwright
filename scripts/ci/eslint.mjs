// Runs ESLint over the current directory and fails if it skipped a file in src/.
// `eslint .` exits 0 when an ignore pattern or a files pattern drops src/ while anything
// else still matches, so a config mistake would pass having checked nothing there.
import fs from 'node:fs'
import path from 'node:path'

import { ESLint } from 'eslint'

const eslint = new ESLint()
const results = await eslint.lintFiles('.')
const formatter = await eslint.loadFormatter('stylish')
process.stdout.write(await formatter.format(results))

const linted = new Set(results.map((result) => result.filePath))
const sources = fs
  .readdirSync('src', { recursive: true })
  .filter((file) => file.endsWith('.ts') && !file.endsWith('.d.ts'))
  .map((file) => path.resolve('src', file))
const skipped = sources.filter((file) => !linted.has(file))

console.log(`eslint: checked ${sources.length - skipped.length} of ${sources.length} files in src/`)
if (sources.length === 0) console.error('eslint: found no .ts files in src/, so it checked nothing')
for (const file of skipped) {
  console.error(`eslint: did not check ${path.relative('.', file)}`)
}

const failed = results.some((result) => result.errorCount > 0)
if (failed || sources.length === 0 || skipped.length > 0) process.exitCode = 1
