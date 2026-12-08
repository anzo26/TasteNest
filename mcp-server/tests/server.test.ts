import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { createServer } from '../src/server.js';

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

const api = {
  searchRecipes: vi.fn(async () => [recipe]),
  listFavorites: vi.fn(async () => [recipe]),
  addFavorite: vi.fn(async () => true),
  removeFavorite: vi.fn(async () => undefined),
};

let client: Client;
let server: ReturnType<typeof createServer>;

beforeEach(async () => {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  server = createServer(api);
  client = new Client({ name: 'tastenest-test', version: '1.0.0' });
  await server.connect(serverTransport);
  await client.connect(clientTransport);
});

afterEach(async () => {
  await client.close();
  await server.close();
  vi.clearAllMocks();
});

describe('TasteNest MCP server', () => {
  it('advertises four documented tools', async () => {
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name).sort()).toEqual([
      'add_favorite', 'list_favorites', 'remove_favorite', 'search_recipes',
    ]);
    expect(tools.find((tool) => tool.name === 'add_favorite')?.description).toContain('agentnega računa');
    expect(tools.find((tool) => tool.name === 'remove_favorite')?.description).toContain('agentnega računa');
  });

  it('searches published recipes with validated filters', async () => {
    const result = await client.callTool({
      name: 'search_recipes',
      arguments: { q: ' Juha ', maxPrepMinutes: 20 },
    });

    expect(result.isError).not.toBe(true);
    expect(result.structuredContent).toEqual({ recipes: [recipe] });
    expect(result.content).toEqual([{ type: 'text', text: expect.stringContaining(recipeId) }]);
    expect(api.searchRecipes).toHaveBeenCalledWith({ q: 'Juha', maxPrepMinutes: 20 });
  });

  it('lists only favorites supplied by the authenticated REST client', async () => {
    const result = await client.callTool({ name: 'list_favorites', arguments: {} });

    expect(result.isError).not.toBe(true);
    expect(result.structuredContent).toEqual({ recipes: [recipe] });
    expect(api.listFavorites).toHaveBeenCalledOnce();
  });

  it('adds and removes a favorite through the existing API client', async () => {
    const added = await client.callTool({ name: 'add_favorite', arguments: { recipeId } });
    const removed = await client.callTool({ name: 'remove_favorite', arguments: { recipeId } });

    expect(added.isError).not.toBe(true);
    expect(added.structuredContent).toEqual({ isFavorite: true });
    expect(removed.isError).not.toBe(true);
    expect(removed.structuredContent).toEqual({ isFavorite: false });
    expect(api.addFavorite).toHaveBeenCalledWith(recipeId);
    expect(api.removeFavorite).toHaveBeenCalledWith(recipeId);
  });

  it.each([
    ['search_recipes', { q: 'x'.repeat(101) }],
    ['search_recipes', { categoryId: 'not-a-uuid' }],
    ['search_recipes', { maxPrepMinutes: -1 }],
    ['search_recipes', { maxPrepMinutes: 1.5 }],
    ['search_recipes', { extra: true }],
    ['list_favorites', { userId: recipeId }],
    ['add_favorite', { recipeId: 'not-a-uuid' }],
    ['add_favorite', { recipeId, userId: recipeId }],
    ['remove_favorite', {}],
  ])('rejects invalid %s arguments before any API call', async (name, args) => {
    const result = await client.callTool({ name, arguments: args });
    expect(result.isError).toBe(true);
    expect(api.searchRecipes).not.toHaveBeenCalled();
    expect(api.listFavorites).not.toHaveBeenCalled();
    expect(api.addFavorite).not.toHaveBeenCalled();
    expect(api.removeFavorite).not.toHaveBeenCalled();
  });

  it('returns a safe MCP error for REST failures', async () => {
    api.searchRecipes.mockRejectedValueOnce(new Error('Recept ne obstaja (HTTP 404).'));
    api.listFavorites.mockRejectedValueOnce(new Error('Prijava je zavrnjena (HTTP 401).'));
    api.addFavorite.mockRejectedValueOnce(new Error('private-test-jwt'));
    api.removeFavorite.mockRejectedValueOnce(new Error('private-test-password'));

    const read = await client.callTool({ name: 'search_recipes', arguments: {} });
    const favorites = await client.callTool({ name: 'list_favorites', arguments: {} });
    const write = await client.callTool({ name: 'add_favorite', arguments: { recipeId } });
    const remove = await client.callTool({ name: 'remove_favorite', arguments: { recipeId } });

    expect(read.isError).toBe(true);
    expect(read.content).toEqual([{ type: 'text', text: expect.stringContaining('HTTP 404') }]);
    expect(favorites.isError).toBe(true);
    expect(favorites.content).toEqual([{ type: 'text', text: expect.stringContaining('HTTP 401') }]);
    expect(write.isError).toBe(true);
    expect(JSON.stringify(write.content)).not.toContain('private-test-jwt');
    expect(remove.isError).toBe(true);
    expect(JSON.stringify(remove.content)).not.toContain('private-test-password');
  });

  it('advertises and reads the data model resource', async () => {
    const { resources } = await client.listResources();
    expect(resources.map((resource) => resource.uri)).toContain('tastenest://data-model');

    const { contents } = await client.readResource({ uri: 'tastenest://data-model' });
    expect(contents[0].mimeType).toBe('text/markdown');
    expect(contents[0].text).toContain('(userId, recipeId)');
    expect(contents[0].text).toContain('PUBLISHED');
    expect(contents[0].text).toContain('USER');
  });
});
