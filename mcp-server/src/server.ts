import { McpServer } from '@modelcontextprotocol/server';
import * as z from 'zod/v4';
import type { createApiClient } from './api.js';
import { DATA_MODEL } from './data-model.js';

type Api = Pick<ReturnType<typeof createApiClient>,
  'searchRecipes' | 'listFavorites' | 'addFavorite' | 'removeFavorite'>;

const searchInput = z.strictObject({
  q: z.string().trim().max(100).optional().describe('Del naslova recepta, največ 100 znakov.'),
  ingredientId: z.uuid().optional().describe('UUID sestavine za filtriranje.'),
  categoryId: z.uuid().optional().describe('UUID kategorije za filtriranje.'),
  maxPrepMinutes: z.number().int().min(0).optional().describe('Najdaljši čas priprave v minutah.'),
});
const emptyInput = z.strictObject({});
const favoriteInput = z.strictObject({
  recipeId: z.uuid().describe('UUID objavljenega recepta.'),
});

function errorText(error: unknown, writing = false): string {
  const message = error instanceof Error ? error.message : '';
  const status = /^.*\(HTTP (\d{3})\)\.$/.exec(message)?.[1];
  if (status) return `TasteNest API je vrnil HTTP ${status}. Preverite izbrani recept, prijavo ali pravice računa.`;
  if (message.includes('vlogo USER')) return 'Namenski agentni račun mora imeti vlogo USER.';
  if (message.includes('nepričakovan odgovor')) return 'TasteNest API je vrnil nepričakovan odgovor.';
  if (message.includes('ni dosegljiv')) return writing
    ? 'TasteNest API ni dosegljiv; izid spremembe je lahko neznan. Pred ponovitvijo preverite stanje priljubljenosti.'
    : 'TasteNest API ni dosegljiv ali se ni pravočasno odzval.';
  return 'Zahteva do TasteNest API ni uspela.';
}

function failure(error: unknown, writing = false) {
  return { content: [{ type: 'text' as const, text: errorText(error, writing) }], isError: true };
}

function recipeText(recipes: Awaited<ReturnType<Api['searchRecipes']>>): string {
  if (recipes.length === 0) return 'Ni najdenih receptov.';
  const shown = recipes.slice(0, 10).map((recipe) => `${recipe.title} (${recipe.id})`).join('\n');
  return `${recipes.length} receptov:\n${shown}${recipes.length > 10 ? '\n…' : ''}`;
}

export function createServer(api: Api): McpServer {
  const server = new McpServer({ name: 'tastenest', version: '0.1.0' });

  server.registerTool('search_recipes', {
    title: 'Poišči recepte',
    description: 'Poišče objavljene recepte TasteNest po naslovu, sestavini, kategoriji in najdaljšem času priprave.',
    inputSchema: searchInput,
  }, async (filters) => {
    try {
      const recipes = await api.searchRecipes(filters);
      return { content: [{ type: 'text', text: recipeText(recipes) }], structuredContent: { recipes } };
    } catch (error) {
      return failure(error);
    }
  });

  server.registerTool('list_favorites', {
    title: 'Moji priljubljeni recepti',
    description: 'Vrne objavljene priljubljene recepte prijavljenega namenskega agentnega računa USER.',
    inputSchema: emptyInput,
  }, async () => {
    try {
      const recipes = await api.listFavorites();
      return { content: [{ type: 'text', text: recipeText(recipes) }], structuredContent: { recipes } };
    } catch (error) {
      return failure(error);
    }
  });

  server.registerTool('add_favorite', {
    title: 'Dodaj med moje priljubljene',
    description: 'Doda objavljen recept med priljubljene prijavljenega namenskega agentnega računa USER. Spremeni samo njegove podatke.',
    inputSchema: favoriteInput,
  }, async ({ recipeId }) => {
    try {
      await api.addFavorite(recipeId);
      return {
        content: [{ type: 'text', text: `Recept ${recipeId} je med priljubljenimi agentnega računa.` }],
        structuredContent: { isFavorite: true },
      };
    } catch (error) {
      return failure(error, true);
    }
  });

  server.registerTool('remove_favorite', {
    title: 'Odstrani iz mojih priljubljenih',
    description: 'Odstrani povezavo do recepta iz priljubljenih prijavljenega namenskega agentnega računa USER. Spremeni samo njegove podatke.',
    inputSchema: favoriteInput,
  }, async ({ recipeId }) => {
    try {
      await api.removeFavorite(recipeId);
      return {
        content: [{ type: 'text', text: `Recept ${recipeId} ni več med priljubljenimi agentnega računa.` }],
        structuredContent: { isFavorite: false },
      };
    } catch (error) {
      return failure(error, true);
    }
  });

  server.registerResource('data-model', 'tastenest://data-model', {
    title: 'TasteNest podatkovni model',
    description: 'Entitete receptov, statusi, filtri in pravice agentnega računa.',
    mimeType: 'text/markdown',
  }, async (uri) => ({
    contents: [{ uri: uri.href, mimeType: 'text/markdown', text: DATA_MODEL }],
  }));

  return server;
}
