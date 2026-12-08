export const DATA_MODEL = `# TasteNest: podatkovni model in dostop

- \`User\` ima vlogo \`USER\`, \`AUTHOR\` ali \`ADMIN\` in lahko ustvari povezave \`Favorite\` do receptov. Agentni MCP strežnik se prijavi z namenskim aktivnim računom \`USER\`.
- \`Recipe\` pripada avtorju (\`User\`) in kategoriji (\`Category\`). Recept vsebuje naslov, opis, postopek, čas priprave, izhodiščne porcije in sestavine prek \`RecipeIngredient\`. Ta povezuje \`Recipe\` z \`Ingredient\` ter hrani količino in enoto.
- Status recepta je \`PUBLISHED\` ali \`HIDDEN\`. Javno iskanje in seznam priljubljenih vrneta samo objavljene recepte. Skritega recepta ni mogoče na novo dodati med priljubljene.
- \`Favorite\` povezuje \`User\` in \`Recipe\`; sestavljeni primarni ključ \`(userId, recipeId)\` preprečuje podvojene povezave. Seznam in spremembe priljubljenih pripadajo izključno računu, ki ga backend prepozna iz JWT. Orodja ne sprejmejo \`userId\`.
- Iskanje podpira naslov (\`q\`, neobčutljivo na velikost črk), \`ingredientId\`, \`categoryId\` in največji čas priprave \`maxPrepMinutes\`. ID kategorij in sestavin so na voljo prek \`GET /api/categories\` in \`GET /api/ingredients\`.
- Povzetek recepta vsebuje \`id\`, \`title\`, \`description\`, \`prepMinutes\`, \`baseServings\`, \`createdAt\` ter \`author\` in \`category\` z \`id\` in \`name\`.

Podatkovni model je dokumentiran v \`docs/03-podatkovni-model.md\` in \`backend/prisma/schema.prisma\`. Vloge in lastništvo preverja TasteNest REST API.
`;
