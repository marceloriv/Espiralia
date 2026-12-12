import js from '@eslint/js'
import globals from 'globals'
import eslintReact from '@eslint-react/eslint-plugin'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import jsxA11y from 'eslint-plugin-jsx-a11y'
import sonarjs from 'eslint-plugin-sonarjs'
import oxlint from 'eslint-plugin-oxlint'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist', 'coverage', '.agents']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommendedTypeChecked,
      eslintReact.configs['recommended-typescript'],
      reactHooks.configs.flat.recommended,
      eslintReact.configs['disable-conflict-eslint-plugin-react-hooks'],
      reactRefresh.configs.vite,
      jsxA11y.flatConfigs.recommended,
      sonarjs.configs.recommended,
    ],
    languageOptions: {
      globals: globals.browser,
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      // Cubierto por Oxlint (evita falsos positivos en patrones de sincronización de día).
      'react-hooks/set-state-in-effect': 'off',
      // Preferencia estilística (String.match vs RegExp.exec) sin impacto en corrección.
      'sonarjs/prefer-regexp-exec': 'off',
      // Reglas explícitas que no vienen activadas por defecto en los presets.
      '@typescript-eslint/no-deprecated': 'error',
      'jsx-a11y/prefer-tag-over-role': 'error',
      '@eslint-react/no-unused-props': 'error',
    },
  },
  {
    files: ['**/*.{ts,tsx}'],
    ignores: ['src/tests/**/*.{ts,tsx}'],
    rules: {
      // Regla específica de pruebas; fuera de src/tests no aplica.
      'sonarjs/no-fixed-wait-in-tests': 'off',
    },
  },
  {
    files: ['src/tests/**/*.{ts,tsx}'],
    rules: {
      // Helpers de prueba (setup.ts, confirmacion.ts) no son suites; la regla se reactiva abajo solo en *.test.*.
      'sonarjs/no-empty-test-file': 'off',
      // Fixtures y mocks de JSON.parse en pruebas no requieren tipado estricto de fronteras externas.
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-unsafe-call': 'off',
      '@typescript-eslint/no-unsafe-return': 'off',
      '@typescript-eslint/no-unsafe-argument': 'off',
      // Aserciones de tipos y mocks async/spies en pruebas de Testing Library / Vitest.
      '@typescript-eslint/no-unnecessary-type-assertion': 'off',
      '@typescript-eslint/require-await': 'off',
      '@typescript-eslint/unbound-method': 'off',
      // Regexes de auditoría interna sobre CSS/TSX locales del repo en Vitest (sin entrada no confiable).
      'sonarjs/super-linear-regex': 'off',
      'sonarjs/regex-complexity': 'off',
      // Callbacks anidados naturales en describe/it + transacciones IndexedDB de fileStore.test.ts.
      'sonarjs/no-nested-functions': 'off',
      // Fixtures de prueba que verifican normalización de URLs http:// hacia https://.
      'sonarjs/no-clear-text-protocols': 'off',
    },
  },
  {
    files: ['src/tests/**/*.test.{ts,tsx}'],
    rules: {
      // Garantiza que cada suite *.test.* contenga al menos una prueba real.
      'sonarjs/no-empty-test-file': 'error',
    },
  },
  // Al final: desactiva en ESLint todas las reglas ya cubiertas por .oxlintrc.json
  // (en .oxlintrc.json se apagaron vitest/require-mock-type-parameters por ruido en vi.fn(),
  // vitest/valid-expect por falso positivo con expect(v, msg) de Vitest 5, y jsx-a11y/prefer-tag-over-role
  // para mantener su propiedad exclusiva en ESLint).
  ...oxlint.buildFromOxlintConfigFile('./.oxlintrc.json'),
])
