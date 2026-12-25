import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
      parserOptions: {
        ecmaVersion: 'latest',
        ecmaFeatures: { jsx: true },
        sourceType: 'module',
      },
    },
    rules: {
      'no-unused-vars': ['error', { varsIgnorePattern: '^[A-Z_]' }],
      // One line, one idea
      'max-statements-per-line': ['error', { max: 2 }],
      'object-property-newline': ['error', { allowAllPropertiesOnSameLine: true }],
      'no-nested-ternary': 'error',
      'no-restricted-syntax': ['error', {
        selector: "LogicalExpression[operator='&&'] LogicalExpression[operator='&&']",
        message: 'Use only one && in an expression. Give the conditions a name.',
      }],
    },
  },
])
