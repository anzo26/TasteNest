import * as z from 'zod/v4';

const recipeIdSchema = z.uuid();
const recipesSchema = z.object({ recipes: z.array(z.object({ id: recipeIdSchema })) });
const favoriteSchema = z.object({ isFavorite: z.boolean() });

export type Mode = { kind: 'metadata' } | { kind: 'read' } | { kind: 'write'; recipeId: string };
type ToolCaller = (name: string, args?: Record<string, unknown>) => Promise<unknown>;

export function modeFromArguments(args: string[]): Mode {
  if (args.length === 0) return { kind: 'metadata' };
  if (args.length === 2 && args[0] === '--read' && args[1] === '--confirm-local-user') {
    return { kind: 'read' };
  }
  if (args.length === 5 && args[0] === '--write' && args[2] === '--confirm-local-user'
    && args[3] === '--confirm-test-environment' && args[4] === '--confirm-dedicated-user') {
    const parsed = recipeIdSchema.safeParse(args[1]);
    if (parsed.success) return { kind: 'write', recipeId: parsed.data };
  }
  throw new Error('Neveljavni argumenti smoke preizkusa.');
}

async function favoriteIds(call: ToolCaller): Promise<Set<string>> {
  const parsed = recipesSchema.safeParse(await call('list_favorites'));
  if (!parsed.success) throw new Error('list_favorites je vrnil nepričakovano obliko.');
  return new Set(parsed.data.recipes.map((recipe) => recipe.id));
}

async function recoveryIds(call: ToolCaller): Promise<Set<string>> {
  try {
    return await favoriteIds(call);
  } catch {
    try {
      return await favoriteIds(call);
    } catch {
      throw new Error('Stanja priljubljenosti ni mogoče preveriti; potreben je ročni pregled.');
    }
  }
}

function sameIds(left: Set<string>, right: Set<string>): boolean {
  return left.size === right.size && [...left].every((id) => right.has(id));
}

export async function writeAndRestore(call: ToolCaller, recipeId: string): Promise<void> {
  const initial = await favoriteIds(call);
  if (initial.has(recipeId)) {
    throw new Error('Testni recept je že priljubljen; pisalni preizkus je ustavljen brez spremembe.');
  }

  let addFailed = false;
  try {
    const added = favoriteSchema.safeParse(await call('add_favorite', { recipeId }));
    if (!added.success || !added.data.isFavorite) throw new Error('add_favorite ni potrdil spremembe.');
    if (!(await favoriteIds(call)).has(recipeId)) throw new Error('Dodani recept ni med priljubljenimi.');
  } catch {
    addFailed = true;
  }

  // Tudi po nejasnem izidu najprej preberemo stanje; brez potrditve ne pišemo na slepo.
  let current = await recoveryIds(call);
  let removeFailed = false;
  if (current.has(recipeId)) {
    try {
      const removed = favoriteSchema.safeParse(await call('remove_favorite', { recipeId }));
      removeFailed = !removed.success || removed.data.isFavorite;
    } catch {
      removeFailed = true;
    }
    current = await recoveryIds(call);
    if (current.has(recipeId)) {
      // En popravljalni poskus je dovoljen šele po potrjenem preostalem stanju.
      removeFailed = true;
      try {
        await call('remove_favorite', { recipeId });
      } catch {
        // Končni sklep temelji samo na ponovnem branju.
      }
      current = await recoveryIds(call);
    }
  }

  if (!sameIds(initial, current)) {
    throw new Error('Začetnega stanja priljubljenosti ni bilo mogoče potrditi.');
  }
  if (addFailed || removeFailed) {
    throw new Error('Pisalni klic ni uspel, čeprav je začetno stanje obnovljeno.');
  }
}
