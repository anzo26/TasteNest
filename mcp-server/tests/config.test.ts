import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config.js';

const valid = {
  TASTENEST_API_URL: 'http://localhost:3000/api',
  TASTENEST_AGENT_EMAIL: ' Agent@Example.test ',
  TASTENEST_AGENT_PASSWORD: 'private-test-password',
};

describe('loadConfig', () => {
  it('accepts a local API and normalizes its base URL and email', () => {
    expect(loadConfig(valid)).toEqual({
      apiUrl: 'http://localhost:3000/api/',
      email: 'agent@example.test',
      password: valid.TASTENEST_AGENT_PASSWORD,
    });
  });

  it.each([
    ['missing email', { TASTENEST_AGENT_EMAIL: undefined }],
    ['missing password', { TASTENEST_AGENT_PASSWORD: undefined }],
    ['nonlocal HTTP', { TASTENEST_API_URL: 'http://example.test/api' }],
    ['wrong path', { TASTENEST_API_URL: 'https://example.test/admin' }],
    ['embedded credentials', { TASTENEST_API_URL: 'https://user:secret@example.test/api' }],
    ['query', { TASTENEST_API_URL: 'https://example.test/api?token=secret' }],
  ])('rejects %s without exposing the value', (_case, replacement) => {
    const env = { ...valid, ...replacement };
    try {
      loadConfig(env);
      throw new Error('Expected configuration failure');
    } catch (error) {
      const message = (error as Error).message;
      expect(message).toMatch(/nastavitev/);
      expect(message).not.toContain('private-test-password');
      expect(message).not.toContain('user:secret');
      expect(message).not.toContain('token=secret');
    }
  });
});
