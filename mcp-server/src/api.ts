import * as z from 'zod/v4';
import type { Config } from './config.js';

const recipeSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  description: z.string().nullable(),
  prepMinutes: z.number().int(),
  baseServings: z.number().int(),
  createdAt: z.string(),
  author: z.object({ id: z.uuid(), name: z.string() }),
  category: z.object({ id: z.uuid(), name: z.string() }),
});
const recipesSchema = z.object({ recipes: z.array(recipeSchema) });
const loginSchema = z.object({
  token: z.string().min(1),
  user: z.object({ role: z.string() }),
});
const favoriteSchema = z.object({ isFavorite: z.boolean() });

export type RecipeSummary = z.infer<typeof recipeSchema>;
export type SearchFilters = {
  q?: string;
  ingredientId?: string;
  categoryId?: string;
  maxPrepMinutes?: number;
};

function apiError(status: number, login = false): Error {
  if (status === 400) return new Error('API je zavrnil neveljavne podatke (HTTP 400).');
  if (status === 401) return new Error(login
    ? 'Prijava je zavrnjena: napačni podatki ali neaktiven račun (HTTP 401).'
    : 'Prijava je potekla ali je bila zavrnjena (HTTP 401).');
  if (status === 403) return new Error('Agentni račun nima pravic za to dejanje (HTTP 403).');
  if (status === 404) return new Error('Recept ne obstaja ali ni na voljo (HTTP 404).');
  if (status === 409) return new Error('Sprememba je v konfliktu z drugo zahtevo (HTTP 409).');
  if (status >= 500) return new Error(`Napaka strežnika TasteNest (HTTP ${status}).`);
  return new Error(`Zahteva do API ni uspela (HTTP ${status}).`);
}

function unexpectedResponse(): Error {
  return new Error('API je vrnil nepričakovan odgovor.');
}

function recipePath(id: string): string {
  if (!z.uuid().safeParse(id).success) throw new Error('Neveljaven ID recepta.');
  return `recipes/${encodeURIComponent(id)}/favorite`;
}

export function createApiClient(config: Config, fetchImpl: typeof fetch = fetch) {
  let token: string | null = null;

  async function send(method: 'GET' | 'POST' | 'DELETE', path: string, body?: unknown, bearer?: string): Promise<Response> {
    let response: Response;
    try {
      response = await fetchImpl(new URL(path, config.apiUrl), {
        method,
        headers: {
          Accept: 'application/json',
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
          ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
        redirect: 'error',
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new Error(method === 'GET' || path === 'auth/login'
        ? 'API ni dosegljiv ali se ni pravočasno odzval.'
        : 'API ni dosegljiv ali se ni pravočasno odzval; izid spremembe je lahko neznan.');
    }
    return response;
  }

  async function readJson(response: Response): Promise<unknown> {
    try {
      return await response.json();
    } catch {
      throw unexpectedResponse();
    }
  }

  async function login(): Promise<string> {
    const response = await send('POST', 'auth/login', { email: config.email, password: config.password });
    if (response.status !== 200) throw apiError(response.status, true);
    const parsed = loginSchema.safeParse(await readJson(response));
    if (!parsed.success) throw unexpectedResponse();
    if (parsed.data.user.role !== 'USER') {
      throw new Error('Agentni račun mora imeti vlogo USER.');
    }
    token = parsed.data.token;
    return token;
  }

  async function protectedRequest(method: 'GET' | 'POST' | 'DELETE', path: string): Promise<Response> {
    let currentToken = token ?? await login();
    let response = await send(method, path, undefined, currentToken);
    if (response.status === 401) {
      token = null;
      currentToken = await login();
      response = await send(method, path, undefined, currentToken);
      if (response.status === 401) {
        token = null;
        throw apiError(401);
      }
    }
    return response;
  }

  async function parseRecipes(response: Response): Promise<RecipeSummary[]> {
    if (response.status !== 200) throw apiError(response.status);
    const parsed = recipesSchema.safeParse(await readJson(response));
    if (!parsed.success) throw unexpectedResponse();
    return parsed.data.recipes;
  }

  return {
    async searchRecipes(filters: SearchFilters = {}): Promise<RecipeSummary[]> {
      const query = new URLSearchParams();
      if (filters.q) query.set('q', filters.q);
      if (filters.ingredientId) query.set('ingredientId', filters.ingredientId);
      if (filters.categoryId) query.set('categoryId', filters.categoryId);
      if (filters.maxPrepMinutes !== undefined) query.set('maxPrepMinutes', String(filters.maxPrepMinutes));
      const path = `recipes${query.size ? `?${query}` : ''}`;
      return parseRecipes(await send('GET', path));
    },

    async listFavorites(): Promise<RecipeSummary[]> {
      return parseRecipes(await protectedRequest('GET', 'recipes/favorites'));
    },

    async getFavoriteState(recipeId: string): Promise<boolean> {
      const response = await protectedRequest('GET', recipePath(recipeId));
      if (response.status !== 200) throw apiError(response.status);
      const parsed = favoriteSchema.safeParse(await readJson(response));
      if (!parsed.success) throw unexpectedResponse();
      return parsed.data.isFavorite;
    },

    async addFavorite(recipeId: string): Promise<boolean> {
      const response = await protectedRequest('POST', recipePath(recipeId));
      if (response.status !== 200 && response.status !== 201) throw apiError(response.status);
      const parsed = favoriteSchema.safeParse(await readJson(response));
      if (!parsed.success || !parsed.data.isFavorite) throw unexpectedResponse();
      return true;
    },

    async removeFavorite(recipeId: string): Promise<void> {
      const response = await protectedRequest('DELETE', recipePath(recipeId));
      if (response.status !== 204) throw apiError(response.status);
    },
  };
}
