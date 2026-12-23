import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { afterEach, describe, expect, it, vi } from 'vitest'
import { parse } from 'yaml'

const parserFailure = vi.hoisted(() => ({ enabled: false }))
vi.mock('yaml', async (importOriginal) => {
  const original = await importOriginal<typeof import('yaml')>()
  return {
    ...original,
    parseDocument: (...args: Parameters<typeof original.parseDocument>) => {
      if (parserFailure.enabled) throw new Error('parser failed')
      return original.parseDocument(...args)
    },
  }
})

import { parseCompareArgs, parseGalleryArgs, parseRunArgs } from '../../src/cli.js'
import {
  applyInitPlan,
  classifyInitOutcome,
  dryRunInitPlan,
  formatInitResult,
  initExitCode,
  mutatePackageJsonScripts,
  parseInitArgs,
  planInit,
  detectPackageManager,
  findGitRoot,
  resolveSkillDestination,
  type InitAction,
  type InitResult,
  type InitPlan,
} from '../../src/init.js'
import { readTemplate, templateUrl } from '../../src/templates.js'
import { shotwrightVersion } from '../../src/version.js'

const tempRoots: string[] = []

afterEach(() => {
  for (const root of tempRoots.splice(0)) fs.rmSync(root, { recursive: true, force: true })
})

describe('parseInitArgs', () => {
  it('accepts the planned surface', () => {
    expect(parseInitArgs([])).toEqual({ dryRun: false })
    expect(parseInitArgs(['--dry-run'])).toEqual({ dryRun: true })
  })

  it('rejects unknown flags including --force', () => {
    expect(() => parseInitArgs(['--force'])).toThrow(/unknown argument: --force/)
    expect(() => parseInitArgs(['--nope'])).toThrow(/Usage: shotwright init/)
  })
})

describe('templates', () => {
  it('resolves init templates adjacent to dist from the module URL', () => {
    expect(templateUrl('init/shots.config.ts').href).toMatch(
      /\/templates\/init\/shots\.config\.ts$/,
    )
    expect(templateUrl('github/shotwright.yml').href).toMatch(
      /\/templates\/github\/shotwright\.yml$/,
    )
    expect(templateUrl('init/shots.config.ts').href).not.toContain('/dist/templates/')
  })

  it('keeps generated command strings parseable by the real parsers', () => {
    expect(parseShotwrightCommand('pnpm shots')).toEqual(parseRunArgs([]))
    expect(parseShotwrightCommand('pnpm shots --only home')).toMatchObject({ only: 'home' })
    expect(parseShotwrightCommand('pnpm shots --video --trace')).toMatchObject({
      video: true,
      trace: true,
      passthrough: [],
    })
    expect(parseShotwrightCommand('pnpm shots -- --workers=1')).toMatchObject({
      passthrough: ['--workers=1'],
    })
    expect(parseShotwrightCommand('pnpm shots --video -- --workers=1')).toMatchObject({
      video: true,
      passthrough: ['--workers=1'],
    })
    expect(parseGalleryCommand('pnpm shots:gallery')).toEqual(parseGalleryArgs([]))
    expect(parseGalleryCommand('pnpm shots:gallery --lan')).toMatchObject({ lan: true })
    expect(() => parseGalleryCommand('pnpm shots:gallery -- --lan')).toThrow(/unknown argument: --/)

    const skill = readTemplate('skills/shots-harness/SKILL.md')
    for (const command of fencedCommands(skill)) {
      if (command.startsWith('pnpm shots ')) parseShotwrightCommand(command)
      if (command.startsWith('pnpm shots:gallery')) parseGalleryCommand(command)
    }
  })
})

describe('InitOutcome output coherence', () => {
  const cases: {
    name: string
    result: () => InitResult
    outcome: ReturnType<typeof classifyInitOutcome>['kind']
    headline: string
    exitCode: number
    sections: string[]
    absent: string[]
    includes?: string[]
    commands: string[]
  }[] = [
    {
      name: 'fresh vite scaffold',
      result: () =>
        applyInitPlan(
          planInit(fixture({ packageJson: { devDependencies: { vite: '~8.1.5' } } }), readTemplate),
        ),
      outcome: 'fresh-vite-scaffold',
      headline:
        'shotwright init: detected vite — wrote an executable webServer default for http://127.0.0.1:5173',
      exitCode: 0,
      sections: ['Created', 'Updated', 'Next steps'],
      absent: ['Edit shots.config.ts', 'Needs your review'],
      includes: ['.gitignore (+3 entries)'],
      commands: ['pnpm shots:install', 'pnpm shots', 'pnpm shots:gallery'],
    },
    {
      name: 'fresh non-vite placeholder scaffold',
      result: () => applyInitPlan(planInit(fixture({ packageJson: {} }), readTemplate)),
      outcome: 'fresh-placeholder-scaffold',
      headline: 'shotwright init: wrote scaffold with a commented webServer placeholder',
      exitCode: 0,
      sections: ['Created', 'Updated', 'Next steps'],
      absent: ['detected vite', 'Needs your review', '.gitignore (+4 entries)'],
      includes: ['.gitignore (+3 entries)'],
      commands: ['pnpm shots:install', 'pnpm shots', 'pnpm shots:gallery'],
    },
    {
      name: 'partial update',
      result: () => applyInitPlan(planInit(partialUpdateFixture({ vite: false }), readTemplate)),
      outcome: 'partial-update',
      headline: 'shotwright init: updated scaffold',
      exitCode: 0,
      sections: ['Updated', 'Up to date', 'Next steps'],
      absent: ['Created', 'Needs your review', 'cannot claim'],
      commands: ['pnpm shots:install', 'pnpm shots', 'pnpm shots:gallery'],
    },
    {
      name: 'nothing changed',
      result: () => {
        const cwd = fixture({ packageJson: {} })
        applyInitPlan(planInit(cwd, readTemplate))
        return applyInitPlan(planInit(cwd, readTemplate))
      },
      outcome: 'nothing-changed',
      headline: 'shotwright init: already set up — nothing to change',
      exitCode: 0,
      sections: ['Up to date'],
      absent: ['Next steps', 'Needs your review', 'updated scaffold'],
      commands: [],
    },
    {
      name: 'nothing changed but review pending',
      result: () => {
        const cwd = fixture({ packageJson: {} })
        applyInitPlan(planInit(cwd, readTemplate))
        const skill = path.join(cwd, '.claude', 'skills', 'shots-harness', 'SKILL.md')
        fs.writeFileSync(skill, 'project skill')
        applyInitPlan(planInit(cwd, readTemplate))
        return applyInitPlan(planInit(cwd, readTemplate))
      },
      outcome: 'nothing-changed-review-pending',
      headline: 'shotwright init: no changes — 1 file needs your review',
      exitCode: 0,
      sections: ['Needs your review', 'Up to date'],
      absent: ['Next steps', 'already set up — nothing to change'],
      commands: [],
    },
    {
      name: 'script conflict',
      result: () =>
        applyInitPlan(
          planInit(
            fixture({ packageJson: { scripts: { shots: 'playwright test' } } }),
            readTemplate,
          ),
        ),
      outcome: 'script-conflict',
      headline: 'shotwright init: cannot claim the `shots` script',
      exitCode: 1,
      sections: ['Created', 'Updated', 'Next steps'],
      absent: ['pnpm shots\n', 'Not attempted', 'already set up'],
      includes: [
        'Skipped (existing command differs): shots',
        'Deferred',
        'scripts: shots:gallery, shots:compare, shots:install',
      ],
      commands: ['pnpm exec shotwright run', 'pnpm shots:install', 'pnpm shots:gallery'],
    },
    {
      name: 'dry run with script conflict',
      result: () =>
        dryRunInitPlan(
          planInit(
            fixture({ packageJson: { scripts: { shots: 'playwright test' } } }),
            readTemplate,
          ),
        ),
      outcome: 'script-conflict',
      headline: 'shotwright init: dry run — cannot claim the `shots` script',
      exitCode: 1,
      sections: ['Would create', 'Would update', 'Next steps'],
      absent: ['pnpm shots\n', 'Created'],
      includes: [
        'Skipped (existing command differs): shots',
        'Deferred',
        'scripts: shots:gallery, shots:compare, shots:install',
      ],
      commands: ['pnpm exec shotwright run', 'pnpm shots:install', 'pnpm shots:gallery'],
    },
    {
      name: 'partial write failure',
      result: () => {
        const cwd = fixture({ packageJson: {} })
        const plan = planInit(cwd, readTemplate)
        plan.actions[1] = {
          ...plan.actions[1]!,
          write: () => {
            throw new Error("EACCES: permission denied, open 'shots/example.shots.ts'")
          },
        }
        return applyInitPlan(plan)
      },
      outcome: 'partial-write-failure',
      headline: 'shotwright init: failed partway through — the scaffold is incomplete',
      exitCode: 1,
      sections: ['Error', 'Written before the failure', 'Not written'],
      absent: ['Next steps', 'Not attempted', 'already set up'],
      commands: ['pnpm exec shotwright init'],
    },
    {
      name: 'dry run',
      result: () => dryRunInitPlan(planInit(fixture({ packageJson: {} }), readTemplate)),
      outcome: 'dry-run',
      headline: 'shotwright init: dry run',
      exitCode: 0,
      sections: ['Would create', 'Would update', 'Next steps'],
      absent: ['Created', 'Updated', 'Needs your review'],
      commands: ['pnpm shots:install', 'pnpm shots', 'pnpm shots:gallery'],
    },
  ]

  it.each(cases)(
    '$name',
    ({
      result: makeResult,
      outcome,
      headline,
      exitCode,
      sections,
      absent,
      includes = [],
      commands,
    }) => {
      const result = makeResult()
      const output = formatInitResult(result)
      expect(classifyInitOutcome(result).kind).toBe(outcome)
      expect(initExitCode(result)).toBe(exitCode)
      expect(output.split('\n')[0]).toBe(headline)
      for (const section of sections) expect(sectionTitles(output)).toContain(section)
      for (const text of includes) expect(output).toContain(text)
      for (const text of absent) expect(output).not.toContain(text)

      const outputCommands = pnpmCommands(output)
      expect(outputCommands).toEqual(expect.arrayContaining(commands))
      for (const command of outputCommands) assertGeneratedCommandParses(command)
    },
  )
})

describe('workflow pin notices', () => {
  const version = shotwrightVersion()
  const warning = (tag: string, job = 'shotwright', line = 3) =>
    `Warning: .github/workflows/shotwright.yml:${line} job ${job} uses @${tag}, while the shotwright CLI running init is ${version}. For this package, review the workflow release changes, then change that job's uses pin to @v${version}.`
  const call = (tag: string, directory?: string) =>
    `    uses: hestonhamilton/shotwright/.github/workflows/shotwright.yml@${tag}\n${directory === undefined ? '' : `    with:\n      working-directory: ${directory}\n`}`
  const setup = (workflow: string, nested = false) => {
    const root = fixture({ packageJson: {} })
    const cwd = nested ? path.join(root, 'apps', 'web') : root
    if (nested) {
      fs.mkdirSync(cwd, { recursive: true })
      fs.writeFileSync(path.join(cwd, 'package.json'), '{"name":"web"}\n')
    }
    const file = path.join(root, '.github/workflows/shotwright.yml')
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, workflow)
    return { root, cwd, file }
  }

  it('warns in both modes once per job without editing the caller or changing exit status', () => {
    const source = `jobs:\n  shotwright:\n${call('v0.4.0')}`
    const { cwd, file } = setup(source)
    const plan = planInit(cwd, readTemplate)
    expect(plan.notices).toEqual([warning('v0.4.0')])
    expect(plan.actions.map((action) => action.path)).not.toContain(
      '.github/workflows/shotwright.yml',
    )
    const dry = dryRunInitPlan(plan)
    expect(initExitCode(dry)).toBe(0)
    expect(formatInitResult(dry).split(warning('v0.4.0')).length - 1).toBe(1)
    const normal = applyInitPlan(plan)
    expect(initExitCode(normal)).toBe(0)
    expect(formatInitResult(normal).split(warning('v0.4.0')).length - 1).toBe(1)
    expect(fs.readFileSync(file, 'utf8')).toBe(source)
    expect(plan.leftAlone.map((item) => item.path)).toContain('.github/workflows/shotwright.yml')
    const rerun = applyInitPlan(planInit(cwd, readTemplate))
    expect(rerun.written).toEqual([])
    expect(rerun.plan.notices).toEqual([warning('v0.4.0')])
    expect(initExitCode(rerun)).toBe(0)
  })

  it.each([
    ['equal', `jobs:\n  shotwright:\n${call(`v${version}`)}`, 0],
    ['newer', `jobs:\n  shotwright:\n${call('v99.0.0')}`, 1],
    [
      'quoted',
      `jobs:\n  shotwright:\n    uses: 'hestonhamilton/shotwright/.github/workflows/shotwright.yml@v0.4.0' # old\n`,
      1,
    ],
    [
      'fork',
      `jobs:\n  shotwright:\n    uses: other/shotwright/.github/workflows/shotwright.yml@v0.4.0\n`,
      0,
    ],
    ['branch', `jobs:\n  shotwright:\n${call('main')}`, 0],
    ['sha', `jobs:\n  shotwright:\n${call('1234567890abcdef')}`, 0],
    ['invalid semver', `jobs:\n  shotwright:\n${call('v0.4.0-beta.01')}`, 0],
    [
      'step only',
      `jobs:\n  shotwright:\n    steps:\n      - uses: hestonhamilton/shotwright/.github/workflows/shotwright.yml@v0.4.0\n`,
      0,
    ],
    ['expression', `jobs:\n  shotwright:\n${call('v0.4.0', '${{ inputs.path }}')}`, 0],
    ['duplicate uses', `jobs:\n  shotwright:\n${call('v0.4.0')}${call('v0.3.0')}`, 0],
    ['malformed', 'jobs:\n  shotwright: [unterminated\n', 0],
  ])('%s yields %i warning(s)', (_name, source, count) => {
    const { cwd } = setup(source)
    expect(planInit(cwd, readTemplate).notices).toHaveLength(count)
  })

  it('evaluates clear siblings independently of an ambiguous job and preserves tag suffixes', () => {
    const source = `jobs:\n  bad:\n${call('v0.4.0')}${call('v0.3.0')}  good:\n${call('v0.4.0-beta.1+build.2')}  equal:\n${call(`v${version}`)}`
    const { cwd } = setup(source)
    expect(planInit(cwd, readTemplate).notices).toEqual([
      warning('v0.4.0-beta.1+build.2', 'good', 6),
    ])
  })

  it.each([
    ['current nested package', 'apps/web', 1],
    ['normalized path', 'apps/./web', 1],
    ['quoted path', '"apps/web"', 1],
    ['sibling', 'apps/other', 0],
    ['root default', undefined, 0],
    ['traversal', '../../outside', 0],
  ])('%s resolves only the current package', (_name, directory, count) => {
    const { cwd } = setup(`jobs:\n  shotwright:\n${call('v0.4.0', directory)}`, true)
    expect(planInit(cwd, readTemplate).notices).toHaveLength(count)
  })

  it('accepts default root targets and evaluates jobs in source order', () => {
    const source = `jobs:\n  equal:\n    with:\n      working-directory: .\n${call(`v${version}`)}  older:\n    with:\n      working-directory: .\n${call('v0.4.0')}  newer:\n${call('v99.0.0')}`
    const { cwd } = setup(source)
    expect(planInit(cwd, readTemplate).notices).toEqual([
      warning('v0.4.0', 'older', 9),
      warning('v99.0.0', 'newer', 11),
    ])
    const reversed = `jobs:\n  newer:\n${call('v99.0.0')}  older:\n${call('v0.4.0')}`
    fs.writeFileSync(path.join(cwd, '.github/workflows/shotwright.yml'), reversed)
    expect(planInit(cwd, readTemplate).notices).toHaveLength(2)
  })

  it('resolves an internal symlink and ignores a symlink outside the Git root', () => {
    const { root, cwd, file } = setup(`jobs:\n  shotwright:\n${call('v0.4.0', 'alias')}`, true)
    fs.symlinkSync('apps/web', path.join(root, 'alias'))
    expect(planInit(cwd, readTemplate).notices).toHaveLength(1)
    fs.rmSync(path.join(root, 'alias'))
    fs.symlinkSync(path.dirname(root), path.join(root, 'alias'))
    expect(planInit(cwd, readTemplate).notices).toEqual([])
    expect(fs.readFileSync(file, 'utf8')).toContain('working-directory: alias')
  })

  it('treats a thrown parser error as no verdict in normal and dry-run modes', () => {
    const { cwd } = setup(`jobs:\n  shotwright:\n${call('v0.4.0')}`)
    parserFailure.enabled = true
    try {
      const plan = planInit(cwd, readTemplate)
      expect(plan.notices).toEqual([])
      expect(initExitCode(dryRunInitPlan(plan))).toBe(0)
      expect(formatInitResult(dryRunInitPlan(plan))).not.toContain('Warning:')
      const result = applyInitPlan(plan)
      expect(initExitCode(result)).toBe(0)
      expect(formatInitResult(result)).not.toContain('Warning:')
    } finally {
      parserFailure.enabled = false
    }
  })
})

describe('planInit', () => {
  it('renders an executable vite webServer with strictPort and no separator', () => {
    const cwd = fixture({ packageJson: { devDependencies: { vite: '~8.1.5' } } })
    const plan = planInit(cwd, readTemplate)
    applyInitPlan(plan)

    const config = fs.readFileSync(path.join(cwd, 'shots.config.ts'), 'utf8')
    expect(config).toContain("command: 'pnpm exec vite --host 127.0.0.1 --port 5173 --strictPort'")
    expect(config).not.toContain('pnpm dev -- --host')
    expect(config).toContain('webServer: {')
  })

  it('renders a commented placeholder for non-vite projects', () => {
    const cwd = fixture({ packageJson: {} })
    const plan = planInit(cwd, readTemplate)
    applyInitPlan(plan)

    const config = fs.readFileSync(path.join(cwd, 'shots.config.ts'), 'utf8')
    expect(config).toContain('// Point these at the command and URL')
    expect(config).toContain('// webServer: {')
    expect(config).not.toContain('\n  webServer: {\n')
  })

  it('leaves differing config/spec files alone with exit 0', () => {
    const cwd = fixture({ packageJson: {} })
    fs.writeFileSync(path.join(cwd, 'shots.config.ts'), 'custom config')
    fs.mkdirSync(path.join(cwd, 'shots'))
    fs.writeFileSync(path.join(cwd, 'shots', 'example.shots.ts'), 'custom spec')

    const result = applyInitPlan(planInit(cwd, readTemplate))
    const output = formatInitResult(result)
    expect(initExitCode(result)).toBe(0)
    expect(output).toContain('Left alone (yours)')
    expect(output).toContain('shots.config.ts')
    expect(fs.readFileSync(path.join(cwd, 'shots.config.ts'), 'utf8')).toBe('custom config')
  })

  it('creates the GitHub workflow template as a managed file', () => {
    const cwd = fixture({ packageJson: {} })
    const result = applyInitPlan(planInit(cwd, readTemplate))
    const workflow = path.join(cwd, '.github', 'workflows', 'shotwright.yml')

    expect(result.written.map((action) => action.path)).toContain(
      '.github/workflows/shotwright.yml',
    )
    expect(fs.readFileSync(workflow, 'utf8')).toBe(readTemplate('github/shotwright.yml'))
  })

  it('reports the GitHub workflow up to date on rerun when unchanged', () => {
    const cwd = fixture({ packageJson: {} })
    applyInitPlan(planInit(cwd, readTemplate))

    const result = applyInitPlan(planInit(cwd, readTemplate))

    expect(result.written.map((action) => action.path)).not.toContain(
      '.github/workflows/shotwright.yml',
    )
    expect(result.plan.upToDate).toContain('.github/workflows/shotwright.yml')
  })

  it('leaves a consumer-edited GitHub workflow alone with exit 0', () => {
    const cwd = fixture({ packageJson: {} })
    const workflow = path.join(cwd, '.github', 'workflows', 'shotwright.yml')
    fs.mkdirSync(path.dirname(workflow), { recursive: true })
    fs.writeFileSync(workflow, 'name: Custom shots\n')

    const result = applyInitPlan(planInit(cwd, readTemplate))
    const output = formatInitResult(result)

    expect(initExitCode(result)).toBe(0)
    expect(output).toContain('Left alone (yours)')
    expect(output).toContain('.github/workflows/shotwright.yml')
    expect(fs.readFileSync(workflow, 'utf8')).toBe('name: Custom shots\n')
  })

  it('lists the GitHub workflow in dry-run output without writing it', () => {
    const cwd = fixture({ packageJson: {} })
    const result = dryRunInitPlan(planInit(cwd, readTemplate))
    const output = formatInitResult(result)

    expect(output).toContain('Would create')
    expect(output).toContain('.github/workflows/shotwright.yml')
    expect(fs.existsSync(path.join(cwd, '.github', 'workflows', 'shotwright.yml'))).toBe(false)
  })

  it('preserves a taken shots script, adds free scripts, and completes on rerun', () => {
    const cwd = fixture({ packageJson: { scripts: { shots: 'playwright test' } } })
    const result = applyInitPlan(planInit(cwd, readTemplate))
    const output = formatInitResult(result)

    expect(initExitCode(result)).toBe(1)
    expect(output).toContain('cannot claim the `shots` script')
    expect(output).toContain('"shots": "playwright test"')
    expect(output).toContain('Next steps')
    expect(output).not.toMatch(/\d+\. pnpm shots\s*$/m)
    const scripts = JSON.parse(fs.readFileSync(path.join(cwd, 'package.json'), 'utf8')).scripts
    expect(scripts).toEqual({
      shots: 'playwright test',
      'shots:gallery': 'shotwright gallery',
      'shots:compare': 'shotwright compare',
      'shots:install': 'playwright install chromium',
    })
    expect(fs.existsSync(path.join(cwd, '.claude/skills/shots-harness/SKILL.md'))).toBe(false)
    expect(applyInitPlan(planInit(cwd, readTemplate)).written).toEqual([])
    scripts.shots = 'shotwright run'
    fs.writeFileSync(
      path.join(cwd, 'package.json'),
      JSON.stringify({ name: 'app', scripts }, null, 2) + '\n',
    )
    const resolved = applyInitPlan(planInit(cwd, readTemplate))
    expect(initExitCode(resolved)).toBe(0)
    expect(resolved.written.map((action) => action.path)).toEqual([
      '.claude/skills/shots-harness/SKILL.md',
    ])
  })

  it('reports every conflict, exact matches, and a write failure first', () => {
    const cwd = fixture({
      packageJson: {
        scripts: {
          shots: 'consumer capture',
          'shots:gallery': 'consumer gallery',
          'shots:compare': 'shotwright compare',
        },
      },
    })
    const plan = planInit(cwd, readTemplate)
    expect(plan.addedScripts).toEqual(['shots:install'])
    expect(plan.matchedScripts).toEqual(['shots:compare'])
    expect(plan.conflicts.map((conflict) => conflict.name)).toEqual(['shots', 'shots:gallery'])
    const dry = dryRunInitPlan(plan)
    expect(initExitCode(dry)).toBe(1)
    const dryOutput = formatInitResult(dry)
    expect(dryOutput).toContain('Skipped (existing command differs): shots')
    expect(dryOutput).toContain('Skipped (existing command differs): shots:gallery')
    expect(dryOutput).not.toMatch(/\d+\. pnpm shots(?::gallery)?\s*$/m)
    plan.actions[0] = {
      ...plan.actions[0]!,
      write: () => {
        throw new Error('injected write failure')
      },
    }
    const failed = applyInitPlan(plan)
    expect(classifyInitOutcome(failed).kind).toBe('partial-write-failure')
    expect(initExitCode(failed)).toBe(1)
    const output = formatInitResult(failed)
    expect(output).toContain('injected write failure')
    expect(output).toContain('Skipped (existing command differs): shots')
    expect(output).toContain('Skipped (existing command differs): shots:gallery')
  })

  it('reports minified package indentation when free scripts are written despite a conflict', () => {
    const cwd = tempDir()
    fs.writeFileSync(
      path.join(cwd, 'package.json'),
      '{"name":"m","scripts":{"shots":"playwright test"}}',
    )
    const result = applyInitPlan(planInit(cwd, readTemplate))
    const output = formatInitResult(result)

    expect(initExitCode(result)).toBe(1)
    expect(output).toContain('cannot claim the `shots` script')
    expect(output).toContain('package.json had no indented property lines')
    expect(JSON.parse(fs.readFileSync(path.join(cwd, 'package.json'), 'utf8')).scripts.shots).toBe(
      'playwright test',
    )
  })

  it('reports minified package indentation when package.json is written', () => {
    const cwd = tempDir()
    fs.writeFileSync(path.join(cwd, 'package.json'), '{"name":"m"}')
    const result = applyInitPlan(planInit(cwd, readTemplate))
    const output = formatInitResult(result)

    expect(result.written.map((action) => action.path)).toContain('package.json')
    expect(output).toContain('package.json had no indented property lines; using 2-space indent')
  })

  it('does not report minified package indentation when an earlier write fails', () => {
    const cwd = tempDir()
    fs.writeFileSync(path.join(cwd, 'package.json'), '{"name":"m"}')
    const plan = planInit(cwd, readTemplate)
    plan.actions[0] = {
      ...plan.actions[0]!,
      write: () => {
        throw new Error('injected write failure')
      },
    }
    const result = applyInitPlan(plan)
    const output = formatInitResult(result)

    expect(result.written.map((action) => action.path)).not.toContain('package.json')
    expect(output).not.toContain('package.json had no indented property lines')
  })

  it('appends only missing gitignore lines and preserves newline boundaries', () => {
    const cwd = fixture({ packageJson: {} })
    fs.writeFileSync(path.join(cwd, '.gitignore'), 'node_modules/')
    applyInitPlan(planInit(cwd, readTemplate))
    expect(fs.readFileSync(path.join(cwd, '.gitignore'), 'utf8')).toBe(
      'node_modules/\n# shotwright review artifacts — regenerated, never committed\nshots-output/\nplaywright-report/\ntest-results/\n',
    )

    const rerun = applyInitPlan(planInit(cwd, readTemplate))
    expect(rerun.written.map((action) => action.path)).not.toContain('.gitignore')
  })

  it('never overwrites a differing skill and writes .new once', () => {
    const cwd = fixture({ packageJson: {} })
    const skill = path.join(cwd, '.claude', 'skills', 'shots-harness', 'SKILL.md')
    fs.mkdirSync(path.dirname(skill), { recursive: true })
    fs.writeFileSync(skill, 'project skill')

    const result = applyInitPlan(planInit(cwd, readTemplate))
    expect(fs.readFileSync(skill, 'utf8')).toBe('project skill')
    expect(fs.readFileSync(skill + '.new', 'utf8')).toBe(markedSkill())
    expect(formatInitResult(result)).toContain('Needs your review')

    const rerun = applyInitPlan(planInit(cwd, readTemplate))
    expect(rerun.written.map((action) => action.path)).not.toContain(
      '.claude/skills/shots-harness/SKILL.md.new',
    )
    expect(formatInitResult(rerun)).toContain('SKILL.md.new')
  })

  it('reports both skill paths when SKILL.md.new differs too', () => {
    const cwd = fixture({ packageJson: {} })
    const skill = path.join(cwd, '.claude', 'skills', 'shots-harness', 'SKILL.md')
    fs.mkdirSync(path.dirname(skill), { recursive: true })
    fs.writeFileSync(skill, 'project skill')
    fs.writeFileSync(skill + '.new', 'other new')

    const result = applyInitPlan(planInit(cwd, readTemplate))
    expect(result.written.map((action) => action.path)).not.toContain(
      '.claude/skills/shots-harness/SKILL.md.new',
    )
    expect(formatInitResult(result)).toContain('both differ from the packaged guidance')
    expect(fs.readFileSync(skill + '.new', 'utf8')).toBe('other new')
  })

  it('stays silent for a customised skill that carries the current marker', () => {
    const cwd = fixture({ packageJson: {} })
    const skill = path.join(cwd, '.claude/skills/shots-harness/SKILL.md')
    applyInitPlan(planInit(cwd, readTemplate))
    fs.writeFileSync(skill, 'project notes\n' + fs.readFileSync(skill, 'utf8'))

    for (const stale of [null, 'other new']) {
      if (stale !== null) fs.writeFileSync(skill + '.new', stale)
      const plan = planInit(cwd, readTemplate)
      expect(plan.actions).toEqual([])
      expect(plan.needsReview).toEqual([])
      expect(plan.upToDate).toContain('.claude/skills/shots-harness/SKILL.md')
    }
  })

  it('proposes .new when the shipped template is newer than the marker', () => {
    const cwd = fixture({ packageJson: {} })
    applyInitPlan(planInit(cwd, readTemplate))

    const newer = (rel: string) =>
      readTemplate(rel) + (rel.endsWith('SKILL.md') ? 'new guidance\n' : '')
    const result = applyInitPlan(planInit(cwd, newer))
    expect(result.written.map((action) => action.path)).toEqual([
      '.claude/skills/shots-harness/SKILL.md.new',
    ])
    expect(formatInitResult(result)).toContain('keeping the shotwright-template line')
  })

  it('refreshes a leftover .new for a newer template unless the consumer edited it', () => {
    const cwd = fixture({ packageJson: {} })
    const skill = path.join(cwd, '.claude/skills/shots-harness/SKILL.md')
    fs.mkdirSync(path.dirname(skill), { recursive: true })
    fs.writeFileSync(skill, 'project skill\n')
    applyInitPlan(planInit(cwd, readTemplate))
    const leftover = fs.readFileSync(skill + '.new', 'utf8')
    fs.writeFileSync(skill, 'project skill\n' + leftover)

    const newer = (rel: string) =>
      readTemplate(rel) + (rel.endsWith('SKILL.md') ? 'new guidance\n' : '')
    applyInitPlan(planInit(cwd, newer))
    expect(fs.readFileSync(skill + '.new', 'utf8')).toContain('new guidance')

    for (const edit of ['my edit\n' + leftover, leftover.replace(' -->', ' my note -->')]) {
      fs.writeFileSync(skill + '.new', edit)
      const edited = applyInitPlan(planInit(cwd, newer))
      expect(edited.written).toEqual([])
      expect(formatInitResult(edited)).toContain('Delete the .new file')
      expect(fs.readFileSync(skill + '.new', 'utf8')).toBe(edit)
    }
  })

  it('refuses a SKILL.md.new that links outside the repository', () => {
    const cwd = fixture({ packageJson: {} })
    const skill = path.join(cwd, '.claude/skills/shots-harness/SKILL.md')
    const outside = path.join(tempDir(), 'outside.md')
    fs.mkdirSync(path.dirname(skill), { recursive: true })
    fs.writeFileSync(skill, 'project skill')
    fs.writeFileSync(outside, readTemplate('skills/shots-harness/SKILL.md'))
    fs.symlinkSync(outside, skill + '.new')

    expect(() => planInit(cwd, readTemplate)).toThrow(/outside the containing Git root/)
  })

  it('treats an unmarked copy of the current template as up to date', () => {
    const cwd = fixture({ packageJson: {} })
    const skill = path.join(cwd, '.claude/skills/shots-harness/SKILL.md')
    fs.mkdirSync(path.dirname(skill), { recursive: true })
    fs.writeFileSync(skill, readTemplate('skills/shots-harness/SKILL.md'))

    applyInitPlan(planInit(cwd, readTemplate))
    expect(fs.existsSync(skill + '.new')).toBe(false)
    expect(planInit(cwd, readTemplate).needsReview).toEqual([])
  })

  it('goes silent once an unmarked consumer merges the marked .new and deletes it', () => {
    const cwd = fixture({ packageJson: {} })
    const skill = path.join(cwd, '.claude/skills/shots-harness/SKILL.md')
    fs.mkdirSync(path.dirname(skill), { recursive: true })
    fs.writeFileSync(skill, 'project skill\n')

    applyInitPlan(planInit(cwd, readTemplate))
    fs.writeFileSync(skill, 'project skill\n' + fs.readFileSync(skill + '.new', 'utf8'))
    fs.rmSync(skill + '.new')

    const plan = planInit(cwd, readTemplate)
    expect(plan.actions).toEqual([])
    expect(plan.needsReview).toEqual([])
  })

  it('rewrites an untouched unmarked .new from an older release', () => {
    const cwd = fixture({ packageJson: {} })
    const skill = path.join(cwd, '.claude/skills/shots-harness/SKILL.md')
    fs.mkdirSync(path.dirname(skill), { recursive: true })
    fs.writeFileSync(skill, 'project skill')
    fs.writeFileSync(skill + '.new', readTemplate('skills/shots-harness/SKILL.md'))

    const result = applyInitPlan(planInit(cwd, readTemplate))
    expect(result.written).toContainEqual(
      expect.objectContaining({
        path: '.claude/skills/shots-harness/SKILL.md.new',
        kind: 'update',
      }),
    )
    expect(result.plan.needsReview).toHaveLength(1)
    expect(fs.readFileSync(skill + '.new', 'utf8')).toBe(markedSkill())
  })

  it('reports symlinked skill destinations before writing through them', () => {
    const cwd = fixture({ packageJson: {} })
    fs.mkdirSync(path.join(cwd, '.agents', 'skills'), { recursive: true })
    fs.mkdirSync(path.join(cwd, '.claude'), { recursive: true })
    fs.symlinkSync('../.agents/skills', path.join(cwd, '.claude', 'skills'))

    const destination = resolveSkillDestination(cwd)
    expect(destination.symlinkNotice).toContain(
      'Note: .claude/skills is a symlink to .agents/skills',
    )
    const result = applyInitPlan(planInit(cwd, readTemplate))
    const output = formatInitResult(result)
    expect(output.indexOf('Note: .claude/skills')).toBeLessThan(output.indexOf('Created'))
    expect(output).toContain('the skill will be written to .agents/skills/shots-harness/SKILL.md')
    expect(fs.existsSync(path.join(cwd, '.agents', 'skills', 'shots-harness', 'SKILL.md'))).toBe(
      true,
    )
  })
})

describe('nested Git root and package manager pins', () => {
  it('writes workflow and skill to the containing Git root while config and scripts stay in package', () => {
    const root = tempDir()
    const pkg = path.join(root, 'apps', 'web')
    fs.mkdirSync(pkg, { recursive: true })
    fs.writeFileSync(
      path.join(pkg, 'package.json'),
      JSON.stringify({ name: 'web', packageManager: 'npm@11.0.0' }),
    )
    fs.writeFileSync(path.join(pkg, 'package-lock.json'), '{}')
    expect(findGitRoot(pkg)).toBe(root)
    applyInitPlan(planInit(pkg, readTemplate))
    expect(fs.existsSync(path.join(pkg, 'shots.config.ts'))).toBe(true)
    expect(fs.existsSync(path.join(pkg, 'shots', 'example.shots.ts'))).toBe(true)
    expect(fs.existsSync(path.join(root, '.claude', 'skills', 'shots-harness', 'SKILL.md'))).toBe(
      true,
    )
    const caller = fs.readFileSync(path.join(root, '.github/workflows/shotwright.yml'), 'utf8')
    expect(caller).toContain('working-directory: "apps/web"')
    expect(caller).toContain('package-manager: npm')
    const skill = fs.readFileSync(path.join(root, '.claude/skills/shots-harness/SKILL.md'), 'utf8')
    expect(skill).toContain('npm run shots -- --only home')
    expect(skill).toContain('npm run shots:gallery -- --lan')
    expect(formatInitResult(applyInitPlan(planInit(pkg, readTemplate)))).not.toContain('pnpm shots')
    expect(fs.existsSync(path.join(pkg, '.github'))).toBe(false)
    expect(formatInitResult(applyInitPlan(planInit(pkg, readTemplate)))).toContain('already set up')
  })

  it('uses the innermost Git root for a nested repository', () => {
    const outer = tempDir()
    const inner = path.join(outer, 'embedded')
    const pkg = path.join(inner, 'apps', 'web')
    fs.mkdirSync(path.join(inner, '.git'), { recursive: true })
    fs.mkdirSync(pkg, { recursive: true })
    fs.writeFileSync(
      path.join(pkg, 'package.json'),
      JSON.stringify({ packageManager: 'pnpm@11.25.0' }),
    )
    fs.writeFileSync(path.join(pkg, 'pnpm-lock.yaml'), '')

    expect(findGitRoot(pkg)).toBe(inner)
    const plan = planInit(pkg, readTemplate)
    expect(plan.root).toBe(inner)
    applyInitPlan(plan)
    expect(fs.existsSync(path.join(outer, '.github'))).toBe(false)
    const caller = fs.readFileSync(path.join(inner, '.github/workflows/shotwright.yml'), 'utf8')
    expect(caller).toContain('working-directory: "apps/web"')
  })

  it('renders a symlinked package cwd using its canonical path inside the Git root', () => {
    const root = tempDir()
    const pkg = path.join(root, 'packages', 'web')
    const alias = path.join(root, 'web-link')
    fs.mkdirSync(pkg, { recursive: true })
    fs.writeFileSync(
      path.join(pkg, 'package.json'),
      JSON.stringify({ packageManager: 'npm@11.0.0' }),
    )
    fs.writeFileSync(path.join(pkg, 'package-lock.json'), '{}')
    fs.symlinkSync('packages/web', alias)

    const plan = planInit(alias, readTemplate)
    expect(plan.root).toBe(root)
    applyInitPlan(plan)
    const caller = fs.readFileSync(path.join(root, '.github/workflows/shotwright.yml'), 'utf8')
    expect(caller).toContain('working-directory: "packages/web"')
    expect(fs.existsSync(path.join(pkg, 'shots.config.ts'))).toBe(true)
    expect(fs.existsSync(path.join(pkg, '.github'))).toBe(false)
  })

  it('refuses a package with no containing Git root before scaffolding', () => {
    const cwd = tempDir()
    fs.rmSync(path.join(cwd, '.git'), { recursive: true })
    fs.writeFileSync(
      path.join(cwd, 'package.json'),
      JSON.stringify({ packageManager: 'npm@11.0.0' }),
    )

    const actualExistsSync = fs.existsSync.bind(fs)
    const existsSync = vi
      .spyOn(fs, 'existsSync')
      .mockImplementation((candidate) =>
        path.basename(String(candidate)) === '.git' ? false : actualExistsSync(candidate),
      )
    try {
      expect(() => findGitRoot(cwd)).toThrow(/no containing Git root found/)
      expect(() => planInit(cwd, readTemplate)).toThrow(/no containing Git root found/)
    } finally {
      existsSync.mockRestore()
    }
    expect(fs.readdirSync(cwd)).toEqual(['package.json'])
  })

  it('honors an explicit manager over packageManager metadata and reports the override', () => {
    const cwd = tempDir()
    fs.writeFileSync(
      path.join(cwd, 'package.json'),
      JSON.stringify({ packageManager: 'pnpm@11.25.0' }),
    )
    fs.writeFileSync(path.join(cwd, 'package-lock.json'), '{}')
    expect(parseInitArgs(['--package-manager', 'npm']).packageManager).toBe('npm')

    const plan = planInit(cwd, readTemplate, 'npm')
    expect(plan.manager).toBe('npm')
    expect(plan.notices).toContain(
      'Note: --package-manager npm overrides package.json packageManager pnpm.',
    )
    const output = formatInitResult(applyInitPlan(plan))
    expect(output).toContain(
      'Note: --package-manager npm overrides package.json packageManager pnpm.',
    )
    const caller = fs.readFileSync(path.join(cwd, '.github/workflows/shotwright.yml'), 'utf8')
    expect(caller).toContain('package-manager: npm')
    expect(detectPackageManager(cwd, { packageManager: 'bun@1.0.0' }, 'npm')).toBe('npm')
  })

  it('detects explicit choice, package-local metadata, npm/pnpm/yarn lockfiles, then user agent', () => {
    const root = tempDir()
    for (const [manager, lock] of [
      ['npm', 'package-lock.json'],
      ['pnpm', 'pnpm-lock.yaml'],
      ['yarn', 'yarn.lock'],
    ] as const) {
      const dir = path.join(root, manager)
      fs.mkdirSync(dir)
      fs.writeFileSync(path.join(dir, lock), '')
      expect(detectPackageManager(dir, {})).toBe(manager)
      expect(detectPackageManager(dir, { packageManager: `${manager}@1.0.0` })).toBe(manager)
      expect(detectPackageManager(dir, {}, manager)).toBe(manager)
    }
    const prior = process.env.npm_config_user_agent
    process.env.npm_config_user_agent = 'yarn/4.0.0 npm/? node/?'
    expect(detectPackageManager(root, {})).toBe('yarn')
    if (prior === undefined) delete process.env.npm_config_user_agent
    else process.env.npm_config_user_agent = prior
    expect(parseInitArgs(['--package-manager', 'npm']).packageManager).toBe('npm')
    delete process.env.npm_config_user_agent
    expect(() => detectPackageManager(root, {})).toThrow(/no package manager found/)
    if (prior !== undefined) process.env.npm_config_user_agent = prior
  })

  it('rejects ambiguous lockfiles and conflicting metadata before planning writes', () => {
    const root = tempDir()
    fs.writeFileSync(path.join(root, 'package.json'), '{}')
    fs.writeFileSync(path.join(root, 'package-lock.json'), '')
    fs.writeFileSync(path.join(root, 'yarn.lock'), '')
    expect(() => planInit(root, readTemplate)).toThrow(/ambiguous package-manager lockfiles/)
    fs.rmSync(path.join(root, 'yarn.lock'))
    fs.writeFileSync(
      path.join(root, 'package.json'),
      JSON.stringify({ packageManager: 'pnpm@11.0.0' }),
    )
    expect(() => planInit(root, readTemplate)).toThrow(/conflicts with lockfile/)
    expect(fs.existsSync(path.join(root, 'shots.config.ts'))).toBe(false)
  })

  it('rejects a skill symlink outside the Git root', () => {
    const root = tempDir()
    const outside = tempDir()
    fs.writeFileSync(path.join(root, 'package.json'), '{}')
    fs.mkdirSync(path.join(root, '.claude'))
    fs.symlinkSync(outside, path.join(root, '.claude', 'skills'))
    expect(() => planInit(root, readTemplate)).toThrow(/outside the containing Git root/)
    expect(fs.readdirSync(outside)).toEqual(['.git'])
  })

  it('preserves an existing root workflow in a nested package', () => {
    const root = tempDir()
    const pkg = path.join(root, 'app')
    fs.mkdirSync(pkg)
    fs.writeFileSync(path.join(pkg, 'package.json'), '{}')
    const workflow = path.join(root, '.github/workflows/shotwright.yml')
    fs.mkdirSync(path.dirname(workflow), { recursive: true })
    fs.writeFileSync(workflow, 'custom workflow')
    const result = applyInitPlan(planInit(pkg, readTemplate))
    expect(fs.readFileSync(workflow, 'utf8')).toBe('custom workflow')
    expect(result.plan.leftAlone.map((item) => item.path)).toContain(
      '.github/workflows/shotwright.yml',
    )
  })
})

describe('mutatePackageJsonScripts', () => {
  // Every subcommand the skill and README tell an agent to run must have a
  // script, and every script must name a subcommand the CLI actually parses.
  // compare was shipped without one (shotwright-746.18.33); an agent reading
  // the installed skill had no way to reach it.
  it('writes one script per documented subcommand, each parseable by the CLI', () => {
    const pkg = JSON.parse(mutatePackageJsonScripts('{\n  "name": "app"\n}\n').raw) as {
      scripts: Record<string, string>
    }
    expect(Object.keys(pkg.scripts)).toEqual([
      'shots',
      'shots:gallery',
      'shots:compare',
      'shots:install',
    ])
    expect(pkg.scripts['shots']).toBe('shotwright run')
    expect(pkg.scripts['shots:gallery']).toBe('shotwright gallery')
    expect(pkg.scripts['shots:compare']).toBe('shotwright compare')
    expect(parseCompareArgs(['latest', '20260101-000000'])).toMatchObject({
      a: 'latest',
      b: '20260101-000000',
    })
  })

  it('creates scripts as the last key when absent', () => {
    const result = mutatePackageJsonScripts('{\n  "name": "app"\n}\n').raw
    expect(Object.keys(JSON.parse(result))).toEqual(['name', 'scripts'])
  })

  it('preserves missing trailing newline', () => {
    expect(mutatePackageJsonScripts('{\n  "name": "app"\n}').raw.endsWith('\n')).toBe(false)
  })

  it('uses 2-space indentation for minified JSON and reports it', () => {
    const result = mutatePackageJsonScripts('{"name":"app"}')
    expect(result.raw).toContain('\n  "scripts": {')
    expect(result.note).toMatch(/2-space indent/)
  })

  it('matches tab and 4-space indentation', () => {
    expect(mutatePackageJsonScripts('{\n\t"name": "app"\n}\n').raw).toContain('\n\t"scripts": {')
    expect(mutatePackageJsonScripts('{\n    "name": "app"\n}\n').raw).toContain(
      '\n    "scripts": {',
    )
  })

  it('rejects malformed or missing package.json before writes are planned', () => {
    const malformed = tempDir()
    fs.writeFileSync(path.join(malformed, 'package.json'), '{"name":')
    expect(() => planInit(malformed, readTemplate)).toThrow(/could not parse package\.json/)
    expect(fs.readdirSync(malformed)).toEqual(['.git', 'package.json'])

    const missing = tempDir()
    expect(() => planInit(missing, readTemplate)).toThrow(/package\.json not found/)
    expect(fs.readdirSync(missing)).toEqual(['.git'])
  })
})

describe('applyInitPlan', () => {
  it('records completed writes before an injected failure and never reports success', () => {
    const actions: InitAction[] = [
      { path: 'one', label: 'one', kind: 'create', write: () => undefined },
      {
        path: 'two',
        label: 'two',
        kind: 'create',
        write: () => {
          throw new Error("EACCES: permission denied, open 'two'")
        },
      },
      { path: 'three', label: 'three', kind: 'create', write: () => undefined },
    ]
    const plan: InitPlan = {
      cwd: tempDir(),
      root: tempDir(),
      manager: 'pnpm',
      vite: false,
      actions,
      leftAlone: [],
      needsReview: [],
      upToDate: [],
      conflicts: [],
      addedScripts: [],
      matchedScripts: [],
      skillDeferred: false,
      notices: [],
    }

    const result = applyInitPlan(plan)
    const output = formatInitResult(result)
    expect(result.written.map((action) => action.path)).toEqual(['one'])
    expect(output).toContain('failed partway through')
    expect(output).toContain('Written before the failure')
    expect(output).toContain('Not written')
    expect(output).not.toContain('Not attempted')
    expect(output).toContain('two')
    expect(output).toContain('three')
    expect(output).not.toContain('Next steps')
  })
})

function fixture(options: { packageJson: Record<string, unknown> }): string {
  const root = tempDir()
  fs.writeFileSync(
    path.join(root, 'package.json'),
    JSON.stringify({ name: 'app', ...options.packageJson }, null, 2) + '\n',
  )
  return root
}

function partialUpdateFixture(options: { vite: boolean }): string {
  const cwd = fixture({
    packageJson: options.vite ? { devDependencies: { vite: '~8.1.5' } } : {},
  })
  const plan = planInit(cwd, readTemplate)
  applyInitPlan(plan)
  const pkg = JSON.parse(fs.readFileSync(path.join(cwd, 'package.json'), 'utf8')) as {
    scripts?: Record<string, string>
  }
  delete pkg.scripts
  fs.writeFileSync(path.join(cwd, 'package.json'), JSON.stringify(pkg, null, 2) + '\n')
  return cwd
}

function markedSkill(): string {
  const template = readTemplate('skills/shots-harness/SKILL.md')
  const hash = createHash('sha256').update(template).digest('hex').slice(0, 12)
  return `${template}<!-- shotwright-template ${hash}: keep this line; init uses it to tell which template you merged -->\n`
}

function tempDir(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'shotwright-init-test-'))
  tempRoots.push(root)
  fs.mkdirSync(path.join(root, '.git'))
  return root
}

function parseShotwrightCommand(command: string): ReturnType<typeof parseRunArgs> {
  const tokens = command.split(/\s+/)
  expect(tokens.slice(0, 2)).toEqual(['pnpm', 'shots'])
  return parseRunArgs(tokens.slice(2))
}

function parseGalleryCommand(command: string): ReturnType<typeof parseGalleryArgs> {
  const tokens = command.split(/\s+/)
  expect(tokens[0]).toBe('pnpm')
  expect(tokens[1]).toBe('shots:gallery')
  return parseGalleryArgs(tokens.slice(2))
}

function parseExecShotwrightCommand(command: string): void {
  const tokens = command.split(/\s+/)
  expect(tokens.slice(0, 3)).toEqual(['pnpm', 'exec', 'shotwright'])
  const [commandName, ...argv] = tokens.slice(3)
  if (commandName === 'run') {
    parseRunArgs(argv)
  } else if (commandName === 'gallery') {
    expect(argv).not.toContain('--')
    parseGalleryArgs(argv)
  } else if (commandName === 'init') {
    parseInitArgs(argv)
  } else {
    throw new Error(`unexpected shotwright command in generated output: ${command}`)
  }
}

function assertGeneratedCommandParses(command: string): void {
  if (command === 'pnpm shots:install') return
  if (command.startsWith('pnpm shots:gallery')) {
    expect(command.split(/\s+/)).not.toContain('--')
    parseGalleryCommand(command)
  } else if (command.startsWith('pnpm shots')) {
    parseShotwrightCommand(command)
  } else if (command.startsWith('pnpm exec shotwright')) {
    parseExecShotwrightCommand(command)
  } else {
    throw new Error(`unexpected generated command: ${command}`)
  }
}

function pnpmCommands(output: string): string[] {
  const commands = new Set<string>()
  for (const match of output.matchAll(/`(pnpm [^`]+)`/g)) commands.add(match[1]!)
  for (const line of output.split('\n')) {
    const match = /^\s*\d+\.\s+(pnpm[^\n#]+)/.exec(line)
    if (match) commands.add(match[1]!.trim())
  }
  return [...commands]
}

function sectionTitles(output: string): string[] {
  const titles = new Set([
    'Created',
    'Updated',
    'Left alone (yours)',
    'Needs your review',
    'Up to date',
    'Would create',
    'Would update',
    'Would leave alone (yours)',
    'Would need your review',
    'Next steps',
    'Error',
    'Written before the failure',
    'Not written',
  ])
  return output.split('\n').filter((line) => titles.has(line))
}

function fencedCommands(markdown: string): string[] {
  const commands: string[] = []
  const pattern = /```bash\n([^`]+?)\n```/g
  let match: RegExpExecArray | null
  while ((match = pattern.exec(markdown)) !== null) {
    commands.push(
      ...match[1]!
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line.length > 0),
    )
  }
  return commands
}

const workflowRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const workflow = fs.readFileSync(
  path.join(workflowRoot, '.github/workflows/shotwright.yml'),
  'utf8',
)
const template = fs.readFileSync(path.join(workflowRoot, 'templates/github/shotwright.yml'), 'utf8')

function runWorkflowArgsEncoder(args: string[]): {
  status: number | null
  stderr: string
  outputFile: string
} {
  const script = workflow.match(
    /^\s*ARGS_FILE="\$args_file" node --input-type=module <<'NODE'\r?\n([\s\S]*?)^\s*NODE$/m,
  )?.[1]
  if (!script) throw new Error('playwright-args Node script not found in workflow')
  const outputFile = path.join(tempDir(), 'args.nul')
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    encoding: 'utf8',
    env: { ...process.env, ARGS_FILE: outputFile, PLAYWRIGHT_ARGS_JSON: JSON.stringify(args) },
  })
  if (result.error) throw result.error
  return { status: result.status, stderr: result.stderr, outputFile }
}

function runWorkflowStep(
  name: string,
  env: Record<string, string>,
  stubs: Record<string, string> = {},
) {
  const steps = parse(workflow).jobs.shots.steps as { name?: string; run?: string }[]
  const script = steps.find((step) => step.name === name)?.run
  if (!script) throw new Error(`step not found in workflow: ${name}`)
  const bin = tempDir()
  for (const [command, body] of Object.entries(stubs)) {
    fs.writeFileSync(path.join(bin, command), `#!/bin/sh\n${body}\n`, { mode: 0o755 })
  }
  const result = spawnSync('bash', ['-c', script], {
    encoding: 'utf8',
    env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, ...env },
  })
  if (result.error) throw result.error
  return { status: result.status, output: result.stdout + result.stderr }
}

describe('consumer workflow contract', () => {
  it('exposes the consumer workflow inputs, including distinct artifact naming', () => {
    const block = workflow.split('    inputs:\n')[1]!.split('\n    secrets:')[0]!
    const names = [...block.matchAll(/^ {6}([\w-]+):$/gm)].map((match) => match[1])
    expect(names).toEqual([
      'mode',
      'config-path',
      'runs-on',
      'working-directory',
      'package-manager',
      'playwright-args',
      'traces',
      'upload',
      'retention-days',
      'artifact-name',
      'install-deps',
    ])
  })
  it('keeps --with-deps by default and lets callers skip it', () => {
    expect(workflow).toMatch(/ {6}install-deps:\n(?:.|\n)*? {8}type: boolean\n {8}default: true/)
    expect(workflow).toContain('INSTALL_DEPS: ${{ inputs.install-deps }}')
    expect(workflow).toContain('deps_flag=(--with-deps)')
    expect(workflow).not.toMatch(/install --with-deps chromium/)
  })
  it('retries a failed deps install after apt-get update, then fails with a rerun error', () => {
    const step = workflow.slice(
      workflow.indexOf('pw_install() {'),
      workflow.indexOf('- name: Run shotwright'),
    )
    expect(step).toMatch(
      /if pw_install "\$\{deps_flag\[@\]\}"; then exit 0; fi\n\s*\[ "\$INSTALL_DEPS" = true \] \|\| exit 1\n/,
    )
    expect(step).toMatch(
      /sudo apt-get update \|\| true\n\s*if pw_install --with-deps; then exit 0; fi\n\s*echo "::error [^\n]*rerun the job[^\n]*"\n\s*exit 1\n\s*$/,
    )
    expect(step).not.toContain('::warning')
  })
  it('decodes runs-on labels and sets package working-directory', () => {
    expect(workflow).toContain('runs-on: ${{ fromJSON(inputs.runs-on) }}')
    expect(workflow).toContain('working-directory: ${{ inputs.working-directory }}')
  })
  it('checks playwright-args in a step before any install, so a rejection skips the shot step', () => {
    const check = workflow.indexOf('- name: Check Playwright arguments')
    expect(check).toBeGreaterThan(0)
    expect(workflow.indexOf('JSON.parse(process.env.PLAYWRIGHT_ARGS_JSON)')).toBeGreaterThan(check)
    expect(workflow.indexOf('fs.writeFileSync(process.env.ARGS_FILE')).toBeLessThan(
      workflow.indexOf('- name: Check package directory and manager'),
    )
    const rejected = runWorkflowStep('Check Playwright arguments', {
      RUNNER_TEMP: tempDir(),
      PLAYWRIGHT_ARGS_JSON: 'not json',
    })
    expect(rejected.status).toBe(1)
    expect(rejected.output).toContain('::error::playwright-args must be a JSON array of strings')
  })
  it('hands the checked playwright-args to the shot step', () => {
    const env = { RUNNER_TEMP: tempDir(), PLAYWRIGHT_ARGS_JSON: '["--grep","x y"]' }
    expect(runWorkflowStep('Check Playwright arguments', env).status).toBe(0)
    const shot = runWorkflowStep(
      'Run shotwright',
      {
        ...env,
        SHOTWRIGHT_RUN_DIR_FILE: path.join(env.RUNNER_TEMP, 'run-dir'),
        SHOTWRIGHT_MODE: 'consumer',
        SHOTWRIGHT_CONFIG_PATH: 'shots.config.ts',
        RECORD_TRACES: 'false',
        MANAGER: 'npm',
      },
      { npm: 'printf "[%s]" "$@"' },
    )
    expect(shot.output).toBe(
      '[exec][--][shotwright][run][--config][shots.config.ts][--][--grep][x y]',
    )
  })
  it.each([
    ['consumer', 'always', 0, ''],
    ['self', 'never', 0, ''],
    ['bogus', 'always', 1, "::error::unsupported shotwright mode 'bogus'"],
    ['consumer', 'bogus', 1, "::error::unsupported shotwright upload policy 'bogus'"],
  ])('checks mode %s and upload %s in the first step', (mode, upload, status, message) => {
    const result = runWorkflowStep('Validate mode and upload policy', {
      SHOTWRIGHT_MODE: mode,
      UPLOAD_POLICY: upload,
    })
    expect(result.status).toBe(status)
    expect(result.output).toContain(message)
  })
  it.each([
    ['consumer', true],
    ['self', false],
  ])('in %s mode, an existing browser cache survives the install: %s', (mode, survives) => {
    const home = tempDir()
    const marker = path.join(home, '.cache/ms-playwright/marker')
    fs.mkdirSync(path.dirname(marker), { recursive: true })
    fs.writeFileSync(marker, '')
    const result = runWorkflowStep(
      'Install default Playwright Chromium',
      { HOME: home, SHOTWRIGHT_MODE: mode, MANAGER: 'npm', INSTALL_DEPS: 'true' },
      { npm: 'exit 0' },
    )
    expect(result.status).toBe(0)
    expect(fs.existsSync(marker)).toBe(survives)
  })
  it('does not name one cause when the Chromium install fails twice', () => {
    const result = runWorkflowStep(
      'Install default Playwright Chromium',
      { HOME: tempDir(), SHOTWRIGHT_MODE: 'consumer', MANAGER: 'npm', INSTALL_DEPS: 'true' },
      { npm: 'echo download failed; exit 1', sudo: 'exit 0' },
    )
    expect(result.status).toBe(1)
    expect(result.output).toContain('::error title=Playwright Chromium install failed twice::')
  })
  it('validates the upload policy before setup and preserves reusable defaults', () => {
    expect(workflow).toMatch(
      / {6}upload:\n {8}description:.*always, on-failure, or never.*\n {8}type: string\n {8}default: always/,
    )
    expect(workflow).toMatch(/ {6}retention-days:\n(?:.|\n)*? {8}default: 7/)
    expect(workflow.indexOf('- name: Validate mode and upload policy')).toBeLessThan(
      workflow.indexOf('- uses: actions/checkout@'),
    )
    expect(workflow).toContain('UPLOAD_POLICY: ${{ inputs.upload }}')
    expect(workflow).toContain('always|on-failure|never) ;;')
    expect(workflow).toContain(
      "::error::unsupported shotwright upload policy '$UPLOAD_POLICY' (expected always, on-failure, or never)",
    )
  })
  it('uploads eligible invocations with strict path handling and manifest-based summaries', () => {
    expect(workflow).toContain('id: shot')
    expect(workflow).toContain(
      "if: ${{ !cancelled() && steps.shot.outcome != 'skipped' && (inputs.upload == 'always' || (inputs.upload == 'on-failure' && steps.shot.outcome == 'failure')) }}",
    )
    expect(workflow).toContain(
      "if: ${{ !cancelled() && steps.resolve.outputs.run-dir != '' && (inputs.upload == 'always' || (inputs.upload == 'on-failure' && steps.shot.outcome == 'failure')) }}",
    )
    expect(workflow).toContain('if-no-files-found: error')
    expect(workflow).toContain('retention-days: ${{ inputs.retention-days }}')
    expect(workflow).toContain(
      "inputs.artifact-name || format('shotwright-{0}-{1}-{2}', github.workflow, github.run_id, github.run_attempt)",
    )
    expect(workflow).toContain('SHOTWRIGHT_RUN_DIR_FILE: ${{ runner.temp }}')
    expect(workflow).toContain('run_dir="$(cat "$SHOTWRIGHT_RUN_DIR_FILE")"')
    expect(workflow).toContain('if [ -f "$run_dir/manifest.json" ]; then echo \'complete=true\'')
    expect(workflow).toContain('else echo \'complete=false\' >> "$GITHUB_OUTPUT"')
    expect(workflow).toContain('COMPLETE: ${{ steps.resolve.outputs.complete }}')
    expect(workflow).toContain('if [ "$COMPLETE" = true ]; then')
    expect(workflow).toContain('Run artifact: %s')
    expect(workflow).toContain(
      'Incomplete run directory — diagnostic evidence only; no published manifest or reviewable run',
    )
    expect(workflow).not.toContain('readlink shots-output/latest')
    const demo = fs.readFileSync(
      path.join(workflowRoot, '.github/workflows/demo-shots.yml'),
      'utf8',
    )
    expect(demo).toContain('upload: always')
    expect(demo).toContain('retention-days: 2')
    expect(demo).not.toMatch(/^ {2}push:/m)
  })
  it('defaults traces off and passes the opt-in to the run flag', () => {
    expect(workflow).toMatch(/ {6}traces:\n(?:.|\n)*? {8}default: false/)
    expect(workflow).toContain('if [ "$RECORD_TRACES" = true ]; then trace_args=(--trace); fi')
  })
  it('parses playwright-args as a JSON array and rejects publication overrides without shell evaluation', () => {
    expect(workflow).toContain('JSON.parse(process.env.PLAYWRIGHT_ARGS_JSON)')
    expect(workflow).toContain('Array.isArray(args)')
    expect(workflow).toContain('mapfile -d \'\' -t args < "$args_file"')
    expect(workflow).not.toContain('eval ')
  })
  it.each([
    ['embedded NUL', ['--trace\u0000on'], 0],
    ['newline', ['--grep', 'x\ny'], 1],
    ['DEL', ['\u007f'], 0],
  ])('rejects %s in playwright-args before NUL serialization', (_case, args, index) => {
    const result = runWorkflowArgsEncoder(args as string[])
    expect(result.status).not.toBe(0)
    expect(result.stderr).toContain(
      '::error::playwright-args[' + index + '] contains a control character',
    )
    expect(fs.existsSync(result.outputFile)).toBe(false)
  })
  it.each([
    [['--trace']],
    [['--reporter=line']],
    [['--output', 'x']],
    [['--config=other.config.ts']],
    [['--config', 'other.config.ts']],
    [['-c', 'other.config.ts']],
    [['-cother.config.ts']],
    [['-xc', 'other.config.ts']],
  ])('rejects the override %j in playwright-args at runtime', (args) => {
    const result = runWorkflowArgsEncoder(args)
    expect(result.status).not.toBe(0)
    expect(result.stderr).toContain(
      '::error::playwright-args cannot override config, trace, reporter or output',
    )
    expect(fs.existsSync(result.outputFile)).toBe(false)
  })
  it('accepts harmless short options in playwright-args', () => {
    const result = runWorkflowArgsEncoder(['-x', '-j1', '-g', 'checkout'])
    expect(result.status).toBe(0)
    expect(fs.readFileSync(result.outputFile, 'utf8')).toBe('-x\0-j1\0-g\0checkout\0')
  })
  it('round-trips three safe playwright-args through the runtime NUL file', () => {
    const result = runWorkflowArgsEncoder(['--workers=1', '--grep', 'x y'])
    expect(result.status).toBe(0)
    const bytes = fs.readFileSync(result.outputFile)
    expect(bytes).toEqual(Buffer.from('--workers=1\0--grep\0x y\0'))
    expect(bytes.toString('utf8').split('\0')).toEqual(['--workers=1', '--grep', 'x y', ''])
  })
  it('uses the shared invocation file in the GitHub lane', () => {
    const selfLane = fs.readFileSync(path.join(workflowRoot, 'scripts/ci/shots.sh'), 'utf8')
    expect(workflow).toContain('scripts/ci/shots.sh "$SHOTWRIGHT_CONFIG_PATH"')
    expect(selfLane).toContain('run_dir="$(cat "$SHOTWRIGHT_RUN_DIR_FILE")"')
    expect(selfLane).not.toContain('readlink shots-output/latest')
  })

  it('maps declared caller secrets to the capture step', () => {
    for (const name of ['SHOTWRIGHT_BASE_URL', 'SHOTWRIGHT_USERNAME', 'SHOTWRIGHT_PASSWORD']) {
      expect(workflow).toContain(`      ${name}:`)
      expect(workflow).toContain(`          ${name}: \${{ secrets.${name} }}`)
    }
    expect(template).toContain('secrets: inherit')
  })

  it('generates a release-pinned caller with working-directory', () => {
    const version = JSON.parse(fs.readFileSync(path.join(workflowRoot, 'package.json'), 'utf8'))
      .version as string
    expect(template).toContain(`shotwright.yml@v${version}`)
    expect(template).toContain('working-directory: .')
    expect(template).toContain('package-manager: pnpm')
    expect(template).toContain(
      "upload: ${{ github.event_name == 'pull_request' && 'on-failure' || 'always' }}",
    )
    expect(template).toContain(
      "retention-days: ${{ github.event_name == 'pull_request' && 2 || 7 }}",
    )
    expect(template).toContain('500 MB on Free or 1 GB on Pro')
    expect(template).toContain('GB-hour')
    expect(template).toContain('never leaves no GitHub run artifact')
    expect(template).toContain('including credentials in traces')
    expect(template).toContain(
      'https://docs.github.com/en/billing/concepts/product-billing/github-actions',
    )
  })
})
