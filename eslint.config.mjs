import backendConfig from './backend/eslint.config.js';
import frontendConfig from './frontend/eslint.config.js';
import { agentRules } from './eslint-agent-rules.mjs';

export default [
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/build/**',
      '**/coverage/**',
      '**/test-results/**',
      '**/playwright-report/**',
      '**/megalinter-reports/**',
    ],
  },
  ...backendConfig.map((config) => ({ ...config, basePath: 'backend' })),
  ...frontendConfig.map((config) => ({ ...config, basePath: 'frontend' })),
  {
    files: ['e2e/**/*.js'],
    rules: agentRules,
  },
];