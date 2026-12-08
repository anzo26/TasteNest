import { describe, expect, it, vi } from 'vitest';
import { createApiClient } from '../src/api.js';
import type { Config } from '../src/config.js';

const config: Config = {
  apiUrl: 'http://localhost:3000/api/',
  email: 'agent@example.test',
  password: 'private-test-password',
};
const recipeId = 'c0d0fc56-b318-4f4f-9f7b-bf20724caeb1';
const recipe = {
  id: recipeId,
  title: 'Juha',
  description: null,
  prepMinutes: 20,
  baseServings: 2,
  createdAt: '2026-12-01T10:00:00.000Z',
  author: { id: '729701d7-a956-4e31-b45a-fd992404e100', name: 'Avtor' },
  category: { id: 'f0693771-d30d-45d2-8e95-3245ec3d8a09', name: 'Juhe' },
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function mockFetch(...steps: Array<Response | Error>) {
  let index = 0;
  return vi.fn<typeof fetch>(async (): Promise<Response> => {
    const step = steps[index++];
    if (step instanceof Error) throw step;
    if (!step) throw new Error('Unexpected fetch call');
    return step;
  });
}

describe('TasteNest REST client', () => {
  it('searches with the supported filters without a login', async () => {
    const fetchMock = mockFetch(json({ recipes: [recipe] }));
    const result = await createApiClient(config, fetchMock).searchRecipes({ q: 'juha', maxPrepMinutes: 20 });

    expect(result).toEqual([recipe]);
    const [url, options] = fetchMock.mock.calls[0];
    expect(String(url)).toBe('http://localhost:3000/api/recipes?q=juha&maxPrepMinutes=20');
    expect(options?.headers).not.toHaveProperty('Authorization');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('logs in with a USER account, keeps the token in memory and sends Bearer', async () => {
    const fetchMock = mockFetch(
      json({ token: 'private-test-jwt', user: { role: 'USER' } }),
      json({ recipes: [recipe] }),
      json({ recipes: [] }),
    );
    const api = createApiClient(config, fetchMock);

    expect(await api.listFavorites()).toEqual([recipe]);
    expect(await api.listFavorites()).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    const [loginUrl, loginOptions] = fetchMock.mock.calls[0];
    expect(String(loginUrl)).toBe('http://localhost:3000/api/auth/login');
    expect(JSON.parse(String(loginOptions?.body))).toEqual({ email: config.email, password: config.password });
    expect(fetchMock.mock.calls[1][1]?.headers).toHaveProperty('Authorization', 'Bearer private-test-jwt');
    expect(fetchMock.mock.calls[2][1]?.headers).toHaveProperty('Authorization', 'Bearer private-test-jwt');
  });

  it('re-logs in once after 401 and uses the new token', async () => {
    const fetchMock = mockFetch(
      json({ token: 'old-token', user: { role: 'USER' } }),
      json({ error: { message: 'expired' } }, 401),
      json({ token: 'new-token', user: { role: 'USER' } }),
      json({ recipes: [] }),
    );

    expect(await createApiClient(config, fetchMock).listFavorites()).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(fetchMock.mock.calls[3][1]?.headers).toHaveProperty('Authorization', 'Bearer new-token');
  });

  it('stops after the second protected 401', async () => {
    const fetchMock = mockFetch(
      json({ token: 'old-token', user: { role: 'USER' } }),
      json({}, 401),
      json({ token: 'new-token', user: { role: 'USER' } }),
      json({}, 401),
    );

    await expect(createApiClient(config, fetchMock).listFavorites()).rejects.toThrow('HTTP 401');
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('rejects failed login, ADMIN and malformed login responses without leaking secrets', async () => {
    for (const response of [
      json({ error: { message: 'private-test-password' } }, 401),
      json({ token: 'private-test-jwt', user: { role: 'ADMIN' } }),
      json({ token: 'private-test-jwt' }),
    ]) {
      const fetchMock = mockFetch(response);
      try {
        await createApiClient(config, fetchMock).listFavorites();
        throw new Error('Expected login failure');
      } catch (error) {
        const message = (error as Error).message;
        expect(message).not.toContain(config.password);
        expect(message).not.toContain('private-test-jwt');
        expect(message).not.toContain(config.email);
      }
      expect(fetchMock).toHaveBeenCalledTimes(1);
    }
  });

  it('handles expected write responses and validates the recipe ID', async () => {
    const fetchMock = mockFetch(
      json({ token: 'token', user: { role: 'USER' } }),
      json({ isFavorite: true }, 201),
      new Response(null, { status: 204 }),
    );
    const api = createApiClient(config, fetchMock);

    await expect(api.addFavorite('not-an-id')).rejects.toThrow('Neveljaven ID');
    expect(fetchMock).toHaveBeenCalledTimes(0);
    expect(await api.addFavorite(recipeId)).toBe(true);
    await expect(api.removeFavorite(recipeId)).resolves.toBeUndefined();
    expect(String(fetchMock.mock.calls[1][0])).toContain(`/recipes/${recipeId}/favorite`);
    expect(fetchMock.mock.calls[2][1]?.method).toBe('DELETE');
  });

  it.each([400, 403, 404, 409, 500])('reports HTTP %i without echoing the API body', async (status) => {
    const fetchMock = mockFetch(json({ error: { message: 'private-test-jwt' } }, status));
    await expect(createApiClient(config, fetchMock).searchRecipes()).rejects.toThrow(`HTTP ${status}`);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('rejects invalid JSON and unexpected successful shapes', async () => {
    for (const response of [
      new Response('not json', { status: 200 }),
      json({ recipes: 'wrong shape' }),
    ]) {
      await expect(createApiClient(config, mockFetch(response)).searchRecipes())
        .rejects.toThrow('nepričakovan odgovor');
    }
  });

  it('reports an unreachable backend without exposing the URL', async () => {
    const fetchMock = mockFetch(new Error('http://localhost:3000/api?token=private-test-jwt'));
    try {
      await createApiClient(config, fetchMock).searchRecipes();
      throw new Error('Expected network failure');
    } catch (error) {
      const message = (error as Error).message;
      expect(message).toContain('ni dosegljiv');
      expect(message).not.toContain('private-test-jwt');
      expect(message).not.toContain('localhost:3000');
    }
  });

  it('reports a timed out request without exposing the underlying error', async () => {
    const fetchMock = mockFetch(new Error('AbortError: private-test-jwt'));
    await expect(createApiClient(config, fetchMock).searchRecipes())
      .rejects.toThrow('ni dosegljiv ali se ni pravočasno odzval');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('does not retry a write after an uncertain network failure', async () => {
    const fetchMock = mockFetch(
      json({ token: 'token', user: { role: 'USER' } }),
      new Error('connection lost'),
    );

    await expect(createApiClient(config, fetchMock).addFavorite(recipeId))
      .rejects.toThrow('izid spremembe je lahko neznan');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
