import { execSync } from 'node:child_process';

export default function setup({ config }) {
  const url = config.env.DATABASE_URL;
  let allowed = false;

  try {
    const database = new URL(url);
    allowed = ['localhost', '127.0.0.1'].includes(database.hostname)
      && database.pathname === '/tastenest_test';
  } catch {
    // An invalid URL must fail the same check without exposing its contents.
  }

  if (!allowed) {
    throw new Error('Refusing to run tests against a non-local or non-test database.');
  }

  execSync('npx prisma migrate deploy', {
    env: { ...process.env, DATABASE_URL: url },
    stdio: 'pipe',
  });
}
