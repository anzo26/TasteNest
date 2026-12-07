import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { prisma, resetDatabase } from '../helpers/db.js';
import { bearer, createUser, tokenFor } from '../helpers/auth.js';
import { createCatalog, createRecipe } from '../helpers/fixtures.js';

const app = createApp();
let author;
let user;
let other;
let recipe;
let catalog;

const path = (id = recipe.id) => `/api/recipes/${id}/favorite`;
const list = (account) => request(app).get('/api/recipes/favorites').set(bearer(account));
const state = (account, id) => request(app).get(path(id)).set(bearer(account));
const add = (account, id) => request(app).post(path(id)).set(bearer(account));
const remove = (account, id) => request(app).delete(path(id)).set(bearer(account));

beforeEach(async () => {
  await resetDatabase();
  author = await createUser({ role: 'AUTHOR' });
  user = await createUser();
  other = await createUser();
  catalog = await createCatalog();
  recipe = await createRecipe(author, catalog.categories.soups);
});
afterAll(() => prisma.$disconnect());

describe('recipe favorites (US-07)', () => {
  it('creates a favorite for USER, returns its private state and a card summary', async () => {
    expect((await state(user)).body).toEqual({ isFavorite: false });

    const created = await add(user);
    expect(created.status).toBe(201);
    expect(created.body).toEqual({ isFavorite: true });
    expect((await state(user)).body).toEqual({ isFavorite: true });

    const favorites = await list(user);
    expect(favorites.status).toBe(200);
    expect(favorites.body.recipes).toHaveLength(1);
    expect(favorites.body.recipes[0]).toMatchObject({
      id: recipe.id, title: recipe.title,
      category: { name: catalog.categories.soups.name },
      author: { id: author.id },
    });
    expect(favorites.body.recipes[0]).not.toHaveProperty('userId');
    expect(await prisma.favorite.count({ where: { userId: user.id, recipeId: recipe.id } })).toBe(1);
  });

  it('also allows AUTHOR to favorite a published recipe', async () => {
    expect((await add(author)).status).toBe(201);
    expect((await list(author)).body.recipes.map((r) => r.id)).toEqual([recipe.id]);
  });

  it('keeps favorites private and leaves public recipe responses unchanged', async () => {
    await add(user);
    expect((await state(other)).body).toEqual({ isFavorite: false });
    expect((await list(other)).body).toEqual({ recipes: [] });
    expect((await request(app).get('/api/recipes')).body.recipes[0]).not.toHaveProperty('isFavorite');
    expect((await request(app).get(`/api/recipes/${recipe.id}`)).body.recipe).not.toHaveProperty('isFavorite');
    expect((await request(app).get(`/api/recipes/${recipe.id}`)).body.recipe).not.toHaveProperty('favorites');
  });

  it('does not duplicate a favorite on repeated or concurrent POSTs', async () => {
    const [first, second] = await Promise.all([add(user), add(user)]);
    expect([first.status, second.status].sort()).toEqual([200, 201]);
    expect(first.body).toEqual({ isFavorite: true });
    expect(second.body).toEqual({ isFavorite: true });
    expect((await add(user)).status).toBe(200);
    expect(await prisma.favorite.count({ where: { userId: user.id, recipeId: recipe.id } })).toBe(1);
    expect((await list(user)).body.recipes.map((r) => r.id)).toEqual([recipe.id]);
  });

  it('orders own published favorites by favorite time and omits hidden ones', async () => {
    const later = await createRecipe(author, catalog.categories.desserts, { title: 'Palačinke' });
    const hidden = await createRecipe(author, catalog.categories.soups, { title: 'Skrita', status: 'HIDDEN' });
    await prisma.favorite.createMany({ data: [
      { userId: user.id, recipeId: recipe.id, createdAt: new Date('2026-01-01T00:00:00Z') },
      { userId: user.id, recipeId: later.id, createdAt: new Date('2026-01-02T00:00:00Z') },
      { userId: user.id, recipeId: hidden.id, createdAt: new Date('2026-01-03T00:00:00Z') },
    ] });

    expect((await list(user)).body.recipes.map((r) => r.id)).toEqual([later.id, recipe.id]);
    expect((await state(user, hidden.id)).status).toBe(404);
    expect((await add(user, hidden.id)).status).toBe(404);
  });

  it('removes only the caller’s link and treats repeated DELETE as success', async () => {
    await prisma.favorite.createMany({ data: [
      { userId: user.id, recipeId: recipe.id },
      { userId: other.id, recipeId: recipe.id },
    ] });

    const deleted = await remove(user);
    expect(deleted.status).toBe(204);
    expect(deleted.text).toBe('');
    expect((await remove(user)).status).toBe(204);
    expect((await state(user)).body).toEqual({ isFavorite: false });
    expect((await state(other)).body).toEqual({ isFavorite: true });
    expect(await prisma.recipe.findUnique({ where: { id: recipe.id } })).not.toBeNull();
    expect(await prisma.favorite.count({ where: { recipeId: recipe.id } })).toBe(1);
  });

  it('can remove an old link to a hidden recipe without revealing that recipe', async () => {
    await add(user);
    await prisma.recipe.update({ where: { id: recipe.id }, data: { status: 'HIDDEN' } });

    expect((await list(user)).body).toEqual({ recipes: [] });
    expect((await state(user)).status).toBe(404);
    expect((await add(user)).status).toBe(404);
    expect((await remove(user)).status).toBe(204);
    expect(await prisma.favorite.count({ where: { userId: user.id } })).toBe(0);
  });

  it('returns 404 for a deleted recipe on GET and POST, but 204 on DELETE', async () => {
    await prisma.recipe.delete({ where: { id: recipe.id } });

    expect((await state(user)).status).toBe(404);
    expect((await add(user)).status).toBe(404);
    expect((await remove(user)).status).toBe(204);
    expect(await prisma.favorite.count()).toBe(0);
  });

  it('rejects malformed ids with 400 and a params.id detail', async () => {
    for (const result of [await state(user, 'bad-id'), await add(user, 'bad-id'), await remove(user, 'bad-id')]) {
      expect(result.status).toBe(400);
      expect(result.body.error.details.map((d) => d.field)).toContain('params.id');
    }
    expect(await prisma.favorite.count()).toBe(0);
  });

  it('rejects guests and invalid JWTs on all four operations', async () => {
    const endpoints = [
      ['get', '/api/recipes/favorites'], ['get', path()], ['post', path()], ['delete', path()],
    ];
    for (const [method, endpoint] of endpoints) {
      expect((await request(app)[method](endpoint)).status).toBe(401);
      expect((await request(app)[method](endpoint).set('Authorization', 'Bearer invalid')).status).toBe(401);
      expect((await request(app)[method](endpoint).set('Authorization', `Bearer ${tokenFor(user, { expiresIn: -1 })}`)).status).toBe(401);
    }
    expect(await prisma.favorite.count()).toBe(0);
  });

  it('rejects ADMIN on all operations and a deactivated account', async () => {
    const admin = await createUser({ role: 'ADMIN' });
    const endpoints = [
      ['get', '/api/recipes/favorites'], ['get', path()], ['post', path()], ['delete', path()],
    ];
    for (const [method, endpoint] of endpoints) {
      expect((await request(app)[method](endpoint).set(bearer(admin))).status).toBe(403);
    }

    const headers = bearer(user);
    await prisma.user.update({ where: { id: user.id }, data: { isActive: false } });
    for (const [method, endpoint] of endpoints) {
      expect((await request(app)[method](endpoint).set(headers)).status).toBe(401);
    }
    expect(await prisma.favorite.count()).toBe(0);
  });

  it('uses the current role rather than the role embedded in an old JWT', async () => {
    const headers = bearer(user);
    await prisma.user.update({ where: { id: user.id }, data: { role: 'ADMIN' } });
    expect((await request(app).post(path()).set(headers)).status).toBe(403);
    expect(await prisma.favorite.count()).toBe(0);
  });

  it('keeps the existing recipe deletion guard when a favorite exists', async () => {
    await add(user);
    const deletion = await request(app).delete(`/api/recipes/${recipe.id}`).set(bearer(author));
    expect(deletion.status).toBe(409);
    expect(await prisma.recipe.findUnique({ where: { id: recipe.id } })).not.toBeNull();
  });

  it('waits for a status update and rejects the newly hidden recipe', async () => {
    let releaseUpdate;
    let updateReady;
    const ready = new Promise((resolve) => { updateReady = resolve; });
    const held = new Promise((resolve) => { releaseUpdate = resolve; });
    const updating = prisma.$transaction(async (tx) => {
      await tx.recipe.update({ where: { id: recipe.id }, data: { status: 'HIDDEN' } });
      updateReady();
      await held;
    });
    await ready;

    let addDone = false;
    const adding = add(user).then((response) => {
      addDone = true;
      return response;
    });
    try {
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(addDone).toBe(false);
    } finally {
      releaseUpdate();
      await updating;
    }
    expect((await adding).status).toBe(404);
    expect(await prisma.favorite.count()).toBe(0);
  });

  it('holds a recipe row lock against a concurrent status update', async () => {
    let releaseLock;
    let lockReady;
    const ready = new Promise((resolve) => { lockReady = resolve; });
    const held = new Promise((resolve) => { releaseLock = resolve; });
    const locking = prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM recipes WHERE id = CAST(${recipe.id} AS uuid) FOR UPDATE`;
      lockReady();
      await held;
    });
    await ready;

    let updateDone = false;
    const updating = prisma.recipe.update({ where: { id: recipe.id }, data: { status: 'HIDDEN' } })
      .then(() => { updateDone = true; });
    try {
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(updateDone).toBe(false);
    } finally {
      releaseLock();
      await Promise.all([locking, updating]);
    }
    expect((await prisma.recipe.findUnique({ where: { id: recipe.id } })).status).toBe('HIDDEN');
  });
});
