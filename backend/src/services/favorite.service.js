import { Prisma } from '@prisma/client';
import { prisma } from '../db.js';
import { conflict, notFound } from '../utils/httpError.js';

const RECIPE_NOT_FOUND = 'Recept ne obstaja.';

const recipeSummary = {
  id: true,
  title: true,
  description: true,
  prepMinutes: true,
  baseServings: true,
  createdAt: true,
  author: { select: { id: true, name: true } },
  category: { select: { id: true, name: true } },
};

export async function listFavorites(userId) {
  const favorites = await prisma.favorite.findMany({
    where: { userId, recipe: { is: { status: 'PUBLISHED' } } },
    select: { recipe: { select: recipeSummary } },
    orderBy: [{ createdAt: 'desc' }, { recipeId: 'asc' }],
  });
  return favorites.map(({ recipe }) => recipe);
}

export async function getFavoriteState(userId, recipeId) {
  const recipe = await prisma.recipe.findFirst({
    where: { id: recipeId, status: 'PUBLISHED' },
    select: { id: true },
  });
  if (!recipe) throw notFound(RECIPE_NOT_FOUND);

  const favorite = await prisma.favorite.findUnique({
    where: { userId_recipeId: { userId, recipeId } },
    select: { recipeId: true },
  });
  return Boolean(favorite);
}

export async function addFavorite(userId, recipeId) {
  try {
    return await prisma.$transaction(async (tx) => {
      // The lock keeps a concurrent status update or deletion from passing
      // the publication check before this insertion commits.
      const recipes = await tx.$queryRaw`
        SELECT id, status FROM recipes
        WHERE id = CAST(${recipeId} AS uuid)
        FOR UPDATE`;
      if (recipes[0]?.status !== 'PUBLISHED') throw notFound(RECIPE_NOT_FOUND);

      const result = await tx.favorite.createMany({
        data: [{ userId, recipeId }],
        skipDuplicates: true,
      });
      return result.count === 1;
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') {
        const [favorite, recipe] = await Promise.all([
          prisma.favorite.findUnique({
            where: { userId_recipeId: { userId, recipeId } },
            select: { recipeId: true },
          }),
          prisma.recipe.findUnique({ where: { id: recipeId }, select: { status: true } }),
        ]);
        if (recipe?.status !== 'PUBLISHED') throw notFound(RECIPE_NOT_FOUND);
        if (favorite) return false;
      }
      if (error.code === 'P2003') {
        const recipe = await prisma.recipe.findUnique({
          where: { id: recipeId },
          select: { status: true },
        });
        if (recipe?.status !== 'PUBLISHED') throw notFound(RECIPE_NOT_FOUND);
      }
      if (error.code === 'P2034') throw conflict('Dodajanje med priljubljene je trčilo ob drugo spremembo. Poskusite znova.');
    }
    throw error;
  }
}

export async function removeFavorite(userId, recipeId) {
  await prisma.favorite.deleteMany({ where: { userId, recipeId } });
}
