import { access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import * as z from 'zod/v4';
import { loadConfig } from '../src/config.js';
import { modeFromArguments, writeAndRestore } from './smoke-write.js';
import type { Mode } from './smoke-write.js';

const serverPath = fileURLToPath(new URL('../dist/index.js', import.meta.url));
const recipeIdSchema = z.uuid();
const recipesSchema = z.object({ recipes: z.array(z.object({ id: recipeIdSchema })) });

function childEnvironment(mode: Mode): Record<string, string> {
  if (mode.kind === 'metadata') {
    return {
      TASTENEST_API_URL: 'http://localhost:3000/api',
      TASTENEST_AGENT_EMAIL: 'metadata@example.invalid',
      TASTENEST_AGENT_PASSWORD: 'unused-metadata-only',
    };
  }

  const config = loadConfig();
  const host = new URL(config.apiUrl).hostname;
  if (!['localhost', '127.0.0.1', '[::1]'].includes(host)) {
    throw new Error('Smoke z API je dovoljen samo za lokalni naslov.');
  }
  return {
    TASTENEST_API_URL: config.apiUrl,
    TASTENEST_AGENT_EMAIL: config.email,
    TASTENEST_AGENT_PASSWORD: config.password,
  };
}

async function call(client: Client, name: string, args: Record<string, unknown> = {}) {
  const result = await client.callTool({ name, arguments: args });
  if (result.isError) throw new Error(`MCP orodje ${name} je vrnilo napako.`);
  return result.structuredContent;
}

async function main(): Promise<void> {
  const mode = modeFromArguments(process.argv.slice(2));
  await access(serverPath);
  const client = new Client({ name: 'tastenest-smoke-client', version: '0.1.0' });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [serverPath],
    env: childEnvironment(mode),
    stderr: 'inherit',
  });

  try {
    await client.connect(transport);
    const { tools } = await client.listTools();
    const expected = ['search_recipes', 'list_favorites', 'add_favorite', 'remove_favorite'];
    if (!expected.every((name) => tools.some((tool) => tool.name === name))) {
      throw new Error('Seznam MCP orodij ni popoln.');
    }
    console.log('listTools: štiri orodja so na voljo.');

    const { resources } = await client.listResources();
    if (!resources.some((resource) => resource.uri === 'tastenest://data-model')) {
      throw new Error('Resource podatkovnega modela ni na voljo.');
    }
    console.log('listResources: podatkovni model je na voljo.');

    const { contents } = await client.readResource({ uri: 'tastenest://data-model' });
    if (!contents.some((content) => typeof content.text === 'string' && content.text.includes('PUBLISHED'))) {
      throw new Error('Resource podatkovnega modela ima nepričakovano vsebino.');
    }
    console.log('readResource: podatkovni model je berljiv.');

    if (mode.kind === 'metadata') return;
    const search = recipesSchema.safeParse(await call(client, 'search_recipes'));
    if (!search.success) throw new Error('search_recipes je vrnil nepričakovano obliko.');
    console.log(`search_recipes: uspešno (${search.data.recipes.length} receptov).`);

    if (mode.kind === 'write') {
      if (!search.data.recipes.some((recipe) => recipe.id === mode.recipeId)) {
        throw new Error('Testni recept ni v seznamu objavljenih receptov.');
      }
      await writeAndRestore((name, args) => call(client, name, args), mode.recipeId);
      console.log('Pisalni klici so uspeli; začetno stanje je obnovljeno in preverjeno.');
    }
  } finally {
    await client.close();
  }
}

main().catch(() => {
  console.error('Smoke preizkus ni uspel. Če je bil omogočen pisalni način, ročno preverite stanje priljubljenosti testnega računa.');
  process.exitCode = 1;
});
