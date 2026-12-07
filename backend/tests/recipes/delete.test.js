import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { prisma, resetDatabase } from '../helpers/db.js';
import { bearer, createUser } from '../helpers/auth.js';
import { createCatalog, createRecipe } from '../helpers/fixtures.js';

const app = createApp();
let author;
let catalog;
let recipe;

beforeEach(async () => {
  await resetDatabase();
  author = await createUser({ role: 'AUTHOR' });
  catalog = await createCatalog();
  recipe = await createRecipe(author, catalog.categories.soups, {
    ingredients: [[catalog.ingredients.korenje, 500, 'g']],
  });
});
afterAll(() => prisma.$disconnect());

const remove = (user, id = recipe.id) => request(app).delete(`/api/recipes/${id}`).set(bearer(user));

describe('DELETE /api/recipes/:id', () => {
  it('uses the expected foreign-key actions in the test database', async () => {
    const constraints = await prisma.$queryRaw`
      SELECT conrelid::regclass::text AS table_name, confdeltype AS delete_action
      FROM pg_constraint
      WHERE contype = 'f' AND confrelid = 'recipes'::regclass`;
    const actions = Object.fromEntries(constraints.map((row) => [row.table_name, row.delete_action]));

    expect(actions).toMatchObject({
      recipe_ingredients: 'c',
      comments: 'r',
      ratings: 'r',
      favorites: 'r',
      planned_meals: 'r',
    });
  });

  it('deletes an unreferenced recipe and its ingredients', async () => {
    const res = await remove(author);

    expect(res.status).toBe(204);
    expect(res.text).toBe('');
    expect(await prisma.recipe.findUnique({ where: { id: recipe.id } })).toBeNull();
    expect(await prisma.recipeIngredient.count({ where: { recipeId: recipe.id } })).toBe(0);
    expect((await request(app).get('/api/recipes').query({ q: recipe.title })).body.recipes).toEqual([]);
    expect((await request(app).get('/api/recipes/mine').set(bearer(author))).body.recipes).toEqual([]);
    expect((await request(app).get(`/api/recipes/${recipe.id}`)).status).toBe(404);
    expect((await remove(author)).status).toBe(404);
  });

  it('also deletes the author’s unreferenced hidden recipe', async () => {
    await prisma.recipe.update({ where: { id: recipe.id }, data: { status: 'HIDDEN' } });

    expect((await remove(author)).status).toBe(204);
    expect(await prisma.recipe.findUnique({ where: { id: recipe.id } })).toBeNull();
  });

  it('requires an active, authenticated account', async () => {
    expect((await request(app).delete(`/api/recipes/${recipe.id}`)).status).toBe(401);
    expect((await request(app).delete(`/api/recipes/${recipe.id}`).set('Authorization', 'Bearer invalid')).status).toBe(401);
    await prisma.user.update({ where: { id: author.id }, data: { isActive: false } });
    expect((await remove(author)).status).toBe(401);
    expect(await prisma.recipe.findUnique({ where: { id: recipe.id } })).not.toBeNull();
  });

  it('rejects other roles and another author, including for a hidden recipe', async () => {
    const user = await createUser({ role: 'USER' });
    const admin = await createUser({ role: 'ADMIN' });
    const otherAuthor = await createUser({ role: 'AUTHOR' });

    expect((await remove(user)).status).toBe(403);
    expect((await remove(admin)).status).toBe(403);
    expect((await remove(otherAuthor)).status).toBe(403);
    await prisma.recipe.update({ where: { id: recipe.id }, data: { status: 'HIDDEN' } });
    expect((await remove(otherAuthor)).status).toBe(403);
    expect(await prisma.recipeIngredient.count({ where: { recipeId: recipe.id } })).toBe(1);
  });

  it('uses the current role, even when the token was issued earlier', async () => {
    const headers = bearer(author);
    await prisma.user.update({ where: { id: author.id }, data: { role: 'USER' } });

    expect((await request(app).delete(`/api/recipes/${recipe.id}`).set(headers)).status).toBe(403);
    expect(await prisma.recipe.findUnique({ where: { id: recipe.id } })).not.toBeNull();
  });

  it('returns 404 for invalid and missing ids', async () => {
    expect((await remove(author, 'ni-uuid')).status).toBe(404);
    expect((await remove(author, crypto.randomUUID())).status).toBe(404);
    expect(await prisma.recipe.findUnique({ where: { id: recipe.id } })).not.toBeNull();
  });

  it.each([
    ['comment', async () => prisma.comment.create({ data: { userId: author.id, recipeId: recipe.id, content: 'Dobro.' } })],
    ['rating', async () => prisma.rating.create({ data: { userId: author.id, recipeId: recipe.id, score: 5 } })],
    ['favorite', async () => prisma.favorite.create({ data: { userId: author.id, recipeId: recipe.id } })],
    ['planned meal', async () => {
      const plan = await prisma.mealPlan.create({ data: { userId: author.id, weekStart: new Date('2026-12-07T00:00:00.000Z') } });
      return prisma.plannedMeal.create({ data: {
        mealPlanId: plan.id, recipeId: recipe.id, day: new Date('2026-12-07T00:00:00.000Z'),
        mealType: 'LUNCH', servings: 2,
      } });
    }],
  ])('returns 409 without deleting a recipe with a %s', async (_name, createReference) => {
    await createReference();

    const res = await remove(author);

    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/Recepta ni mogoče izbrisati/);
    expect(await prisma.recipe.findUnique({ where: { id: recipe.id } })).not.toBeNull();
    expect(await prisma.recipeIngredient.count({ where: { recipeId: recipe.id } })).toBe(1);
    const counts = await Promise.all([
      prisma.comment.count({ where: { recipeId: recipe.id } }),
      prisma.rating.count({ where: { recipeId: recipe.id } }),
      prisma.favorite.count({ where: { recipeId: recipe.id } }),
      prisma.plannedMeal.count({ where: { recipeId: recipe.id } }),
    ]);
    expect(counts.reduce((sum, count) => sum + count, 0)).toBe(1);
  });

  it('allows only one of two simultaneous deletes to succeed', async () => {
    const results = await Promise.all([remove(author), remove(author)]);

    expect(results.map((res) => res.status).sort()).toEqual([204, 404]);
    expect(await prisma.recipe.count({ where: { id: recipe.id } })).toBe(0);
    expect(await prisma.recipeIngredient.count({ where: { recipeId: recipe.id } })).toBe(0);
  });

  it('keeps referential integrity when a reference is inserted during deletion', async () => {
    const [deletion, insertion] = await Promise.allSettled([
      remove(author),
      prisma.comment.create({ data: { userId: author.id, recipeId: recipe.id, content: 'Sočasni komentar.' } }),
    ]);

    expect(deletion.status).toBe('fulfilled');
    expect([204, 409]).toContain(deletion.value.status);
    const storedRecipe = await prisma.recipe.findUnique({ where: { id: recipe.id } });
    const comments = await prisma.comment.count({ where: { recipeId: recipe.id } });
    const ingredients = await prisma.recipeIngredient.count({ where: { recipeId: recipe.id } });

    if (deletion.value.status === 204) {
      expect(insertion.status).toBe('rejected');
      expect(storedRecipe).toBeNull();
      expect(comments).toBe(0);
      expect(ingredients).toBe(0);
    } else {
      expect(storedRecipe).not.toBeNull();
      expect(ingredients).toBe(1);
      if (insertion.status === 'fulfilled') expect(comments).toBe(1);
    }
  });
});
