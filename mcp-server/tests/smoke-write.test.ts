import { describe, expect, it, vi } from 'vitest';
import { modeFromArguments, writeAndRestore } from '../scripts/smoke-write.js';

const recipeId = 'c0d0fc56-b318-4f4f-9f7b-bf20724caeb1';
const existingFavoriteId = '729701d7-a956-4e31-b45a-fd992404e100';
const writeArgs = ['--write', recipeId, '--confirm-local-user', '--confirm-test-environment', '--confirm-dedicated-user'];

describe('write smoke safeguards', () => {
  it('requires all write confirmations and a UUID', () => {
    expect(modeFromArguments([])).toEqual({ kind: 'metadata' });
    expect(modeFromArguments(['--read', '--confirm-local-user'])).toEqual({ kind: 'read' });
    expect(modeFromArguments(writeArgs)).toEqual({ kind: 'write', recipeId });
    for (const args of [writeArgs.slice(0, -1), writeArgs.filter((arg) => arg !== '--confirm-test-environment'),
      ['--write', 'not-a-uuid', ...writeArgs.slice(2)]]) {
      expect(() => modeFromArguments(args)).toThrow('Neveljavni argumenti');
    }
  });

  it('adds, verifies, removes and verifies the original state', async () => {
    let favorite = false;
    const call = vi.fn(async (name: string) => {
      if (name === 'list_favorites') return {
        recipes: [{ id: existingFavoriteId }, ...(favorite ? [{ id: recipeId }] : [])],
      };
      if (name === 'add_favorite') { favorite = true; return { isFavorite: true }; }
      if (name === 'remove_favorite') { favorite = false; return { isFavorite: false }; }
      throw new Error('Unexpected tool');
    });

    await expect(writeAndRestore(call, recipeId)).resolves.toBeUndefined();
    expect(favorite).toBe(false);
    expect(call.mock.calls.map(([name]) => name)).toEqual([
      'list_favorites', 'add_favorite', 'list_favorites', 'list_favorites',
      'remove_favorite', 'list_favorites',
    ]);
    expect(call).toHaveBeenCalledWith('add_favorite', { recipeId });
    expect(call).toHaveBeenCalledWith('remove_favorite', { recipeId });
  });

  it('does not write when the recipe is already a favorite', async () => {
    const call = vi.fn(async () => ({ recipes: [{ id: recipeId }] }));
    await expect(writeAndRestore(call, recipeId)).rejects.toThrow('že priljubljen');
    expect(call).toHaveBeenCalledTimes(1);
  });

  it('restores state after an uncertain add response', async () => {
    let favorite = false;
    const call = vi.fn(async (name: string) => {
      if (name === 'list_favorites') return { recipes: favorite ? [{ id: recipeId }] : [] };
      if (name === 'add_favorite') { favorite = true; throw new Error('private-test-jwt'); }
      if (name === 'remove_favorite') { favorite = false; return { isFavorite: false }; }
      throw new Error('Unexpected tool');
    });

    await expect(writeAndRestore(call, recipeId)).rejects.toThrow('začetno stanje obnovljeno');
    expect(favorite).toBe(false);
    expect(call.mock.calls.map(([name]) => name)).toEqual([
      'list_favorites', 'add_favorite', 'list_favorites', 'remove_favorite', 'list_favorites',
    ]);
  });

  it('retries removal only after a read confirms the favorite remains', async () => {
    let favorite = false;
    let removals = 0;
    const call = vi.fn(async (name: string) => {
      if (name === 'list_favorites') return { recipes: favorite ? [{ id: recipeId }] : [] };
      if (name === 'add_favorite') { favorite = true; return { isFavorite: true }; }
      if (name === 'remove_favorite') {
        removals += 1;
        if (removals === 1) throw new Error('uncertain network failure');
        favorite = false;
        return { isFavorite: false };
      }
      throw new Error('Unexpected tool');
    });

    await expect(writeAndRestore(call, recipeId)).rejects.toThrow('začetno stanje obnovljeno');
    expect(favorite).toBe(false);
    expect(call.mock.calls.map(([name]) => name)).toEqual([
      'list_favorites', 'add_favorite', 'list_favorites', 'list_favorites',
      'remove_favorite', 'list_favorites', 'remove_favorite', 'list_favorites',
    ]);
  });

  it('does not blindly remove when the state cannot be read after an uncertain add', async () => {
    let lists = 0;
    const call = vi.fn(async (name: string) => {
      if (name === 'list_favorites') {
        lists += 1;
        if (lists > 1) throw new Error('backend unavailable');
        return { recipes: [] };
      }
      if (name === 'add_favorite') throw new Error('uncertain network failure');
      throw new Error('Unexpected write');
    });

    await expect(writeAndRestore(call, recipeId)).rejects.toThrow('potreben je ročni pregled');
    expect(call.mock.calls.map(([name]) => name)).toEqual([
      'list_favorites', 'add_favorite', 'list_favorites', 'list_favorites',
    ]);
  });

  it('recovers after a transient state read failure without repeating the add', async () => {
    let favorite = false;
    let lists = 0;
    const call = vi.fn(async (name: string) => {
      if (name === 'list_favorites') {
        lists += 1;
        if (lists === 3) throw new Error('temporary read failure');
        return { recipes: favorite ? [{ id: recipeId }] : [] };
      }
      if (name === 'add_favorite') { favorite = true; return { isFavorite: true }; }
      if (name === 'remove_favorite') { favorite = false; return { isFavorite: false }; }
      throw new Error('Unexpected tool');
    });

    await expect(writeAndRestore(call, recipeId)).resolves.toBeUndefined();
    expect(favorite).toBe(false);
    expect(call.mock.calls.filter(([name]) => name === 'add_favorite')).toHaveLength(1);
    expect(call.mock.calls.filter(([name]) => name === 'remove_favorite')).toHaveLength(1);
  });
});
