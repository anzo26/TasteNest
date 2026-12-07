import * as recipeService from '../services/recipe.service.js';
import * as favoriteService from '../services/favorite.service.js';

export async function create(req, res) {
  const recipe = await recipeService.createRecipe(req.user.id, req.valid.body);
  res.status(201).json({ recipe });
}

export async function update(req, res) {
  const recipe = await recipeService.updateRecipe(req.user, req.params.id, req.valid.body);
  res.json({ recipe });
}

export async function remove(req, res) {
  await recipeService.deleteRecipe(req.user, req.valid.params.id);
  res.status(204).end();
}

export async function get(req, res) {
  res.json({ recipe: await recipeService.getRecipe(req.params.id, req.user) });
}

export async function search(req, res) {
  res.json({ recipes: await recipeService.searchRecipes(req.valid.query) });
}

export async function listMine(req, res) {
  res.json({ recipes: await recipeService.listAuthorRecipes(req.user.id) });
}

export async function listFavorites(req, res) {
  res.json({ recipes: await favoriteService.listFavorites(req.user.id) });
}

export async function getFavorite(req, res) {
  res.json({ isFavorite: await favoriteService.getFavoriteState(req.user.id, req.valid.params.id) });
}

export async function addFavorite(req, res) {
  const created = await favoriteService.addFavorite(req.user.id, req.valid.params.id);
  res.status(created ? 201 : 200).json({ isFavorite: true });
}

export async function removeFavorite(req, res) {
  await favoriteService.removeFavorite(req.user.id, req.valid.params.id);
  res.status(204).end();
}
