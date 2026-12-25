import eslint from '@eslint/js'
import globals from 'globals'
import tseslint from 'typescript-eslint'
import prettier from 'eslint-config-prettier'

export default tseslint.config(
  // Keep in sync with .gitignore's generated/scratch paths: eslint does not read
  // .gitignore, so anything generated there gets linted and fails the gate.
  {
    ignores: [
      'dist/',
      'demo/dist/',
      'node_modules/',
      'shots-output/',
      'demo/shots-output/',
      'local/',
      'worktrees/',
      'screenshots/',
      'playwright-report/',
      'test-results/',
    ],
  },
  eslint.configs.recommended,
  tseslint.configs.recommended,
  { languageOptions: { globals: globals.node } },
  {
    files: ['demo/**/*.js'],
    languageOptions: { globals: globals.browser },
  },
  {
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
  // Type-aware, so src/ only. The browser script in src/gallery/viewer.ts is a string,
  // which ESLint does not read.
  {
    files: ['src/**/*.ts'],
    ignores: ['**/*.d.ts'],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': 'error',
    },
  },
  // Must be last: turns off every ESLint rule that conflicts with Prettier.
  prettier,
)
