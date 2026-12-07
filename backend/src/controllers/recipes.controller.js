import * as recipeService from '../services/recipe.service.js';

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
