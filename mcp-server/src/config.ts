import * as z from 'zod/v4';

const environmentSchema = z.object({
  TASTENEST_API_URL: z.string().min(1),
  TASTENEST_AGENT_EMAIL: z.string().trim().toLowerCase().pipe(z.email()),
  TASTENEST_AGENT_PASSWORD: z.string().min(1),
});

export type Config = {
  apiUrl: string;
  email: string;
  password: string;
};

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = environmentSchema.safeParse(env);
  if (!parsed.success) {
    const names = [...new Set(parsed.error.issues.map((issue) => issue.path[0]))].join(', ');
    throw new Error(`Manjkajoča ali neveljavna nastavitev: ${names}.`);
  }

  let url: URL;
  try {
    url = new URL(parsed.data.TASTENEST_API_URL);
  } catch {
    throw new Error('Neveljavna nastavitev: TASTENEST_API_URL.');
  }

  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (
    (url.protocol !== 'https:' && !(url.protocol === 'http:' && local))
    || !['/api', '/api/'].includes(url.pathname)
    || url.username || url.password || url.search || url.hash
  ) {
    throw new Error('Neveljavna nastavitev: TASTENEST_API_URL.');
  }

  return {
    apiUrl: `${url.origin}/api/`,
    email: parsed.data.TASTENEST_AGENT_EMAIL,
    password: parsed.data.TASTENEST_AGENT_PASSWORD,
  };
}
