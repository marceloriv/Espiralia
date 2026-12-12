import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import sonarjs from 'eslint-plugin-sonarjs'
import react from 'eslint-plugin-react'
import jsxA11y from 'eslint-plugin-jsx-a11y'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist', 'coverage', '.agents']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    plugins: {
      sonarjs,
      react,
      'jsx-a11y': jsxA11y,
    },
    settings: {
      // Versión explícita: `detect` falla en ESLint 10 con eslint-plugin-react@7.x (`getFilename` eliminado).
      react: { version: '19.3' },
    },
    rules: {
      'react-hooks/set-state-in-effect': 'off',
      // Reglas bloqueantes de calidad, deprecations, props y accesibilidad semántica (alineadas con Sonar).
      'sonarjs/cognitive-complexity': ['error', 15],
      'sonarjs/no-nested-conditional': 'error',
      '@typescript-eslint/no-deprecated': 'error',
      '@typescript-eslint/no-floating-promises': 'error',
      'react/no-unused-prop-types': 'error',
      'jsx-a11y/prefer-tag-over-role': 'error',
      // Espaciado ambiguo en JSX: solo advertencia para no chocar con el formato existente.
      'react/jsx-child-element-spacing': 'warn',
    },
  },
])
