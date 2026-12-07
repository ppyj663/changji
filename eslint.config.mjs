import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig(
  globalIgnores(['**/dist/**', '**/coverage/**', '**/exports/**']),
  {
    files: ['packages/*/src/**/*.ts'],
    extends: [tseslint.configs.recommended],
  },
);
