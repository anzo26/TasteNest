import { defineConfig, devices } from '@playwright/test';
import { randomBytes } from 'node:crypto';

const frontendURL = 'http://127.0.0.1:5174';
const backendURL = 'http://127.0.0.1:3002';

const databaseURL = process.env.E2E_DATABASE_URL;

if (!databaseURL) {
  throw new Error('E2E_DATABASE_URL ni nastavljen.');
}

const database = new URL(databaseURL);

if (
  database.protocol !== 'postgresql:' ||
  database.hostname !== '127.0.0.1' ||
  database.port !== '5434' ||
  database.pathname !== '/tastenest_e2e'
) {
  throw new Error('Napačna E2E podatkovna baza.');
}

export default defineConfig({
  testDir: './tests',

  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,

  timeout: 30000,

  expect: {
    timeout: 5000,
  },

  reporter: [
    ['list'],
    ['html', { open: 'never' }],
    ['json', { outputFile: 'test-results/results.json' }],
  ],

  use: {
    baseURL: frontendURL,
    video: 'retain-on-failure',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },

  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],

  webServer: [
    {
      command: 'node src/server.js',
      cwd: '../backend',
      url: `${backendURL}/api/health`,
      reuseExistingServer: false,
      timeout: 60000,
      env: {
        PORT: '3002',
        DATABASE_URL: databaseURL,
        JWT_SECRET: randomBytes(32).toString('hex'),
        CORS_ORIGIN: frontendURL,
      },
    },
    {
      command: 'npm run dev -- --host 127.0.0.1 --port 5174',
      cwd: '../frontend',
      url: frontendURL,
      reuseExistingServer: false,
      timeout: 60000,
      env: {
        VITE_API_URL: `${backendURL}/api`,
      },
    },
  ],
});