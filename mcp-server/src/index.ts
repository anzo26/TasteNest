import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { createApiClient } from './api.js';
import { loadConfig } from './config.js';
import { createServer } from './server.js';

try {
  const api = createApiClient(loadConfig());
  serveStdio(() => createServer(api), {
    onerror: () => console.error('Napaka povezave MCP stdio.'),
  });
} catch {
  console.error('Neveljavna konfiguracija ali zagon MCP strežnika. Preverite okoljske nastavitve.');
  process.exitCode = 1;
}
