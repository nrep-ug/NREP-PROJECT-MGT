// ESLint 10 flat config (replaces .eslintrc.json, which ESLint 10 no longer reads).
import nextCoreWebVitals from 'eslint-config-next/core-web-vitals';

const config = [
  { ignores: ['.next/**', 'node_modules/**', 'public/**', 'out/**', 'coverage/**'] },
  ...nextCoreWebVitals,
  {
    rules: {
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      'no-unused-vars': ['warn', { argsIgnorePattern: '^_' }],
    },
  },
  {
    // Node scripts and tests (CommonJS): console output is their interface.
    files: ['scripts/**/*.js', 'tests/**/*.cjs', '**/*.cjs'],
    languageOptions: { sourceType: 'commonjs', globals: { require: 'readonly', module: 'writable', process: 'readonly', __dirname: 'readonly', console: 'readonly' } },
    rules: { 'no-console': 'off' },
  },
];

export default config;
