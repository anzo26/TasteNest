# Tehnični načrt: brisanje lastnega recepta

## Izhodišče in obseg

Načrt je nastal pred implementacijo; spodaj so odločitve usklajene z izvedenim stanjem. Izvedba sledi [specifikaciji](spec.md), obstoječim plastem Express → kontroler → servis → Prisma in obstoječemu `request` v Reactovem `AuthContext`. Ne dodajamo knjižnic, modelov, migracij ali novega statusa recepta. `HIDDEN` ostane ločen od fizičnega brisanja. Dejanje **Izbriši** je samo na strani **Moji recepti**, saj prikazuje samo avtorjeve recepte in omogoča takojšnjo odstranitev vrstice. Stran podrobnosti ne sproža brisanja; pogojni del specifikacije o preusmeritvi zato ni potreben.

## Datoteke izvedbe

| Datoteka | Sprememba |
|---|---|
| `backend/src/routes/recipes.routes.js` | Doda `DELETE /:id` z `authenticate`, `requireRole('AUTHOR')` in Zod validacijo parametra. |
| `backend/src/controllers/recipes.controller.js` | Pokliče servis in ob uspehu vrne `204` brez telesa. |
| `backend/src/services/recipe.service.js` | Preveri lastništvo in povezave, izvede pogojni fizični izbris ter prevede pričakovane napake baze. |
| `backend/tests/recipes/delete.test.js` (nova) | Integracijski testi API in učinkov v testni bazi. |
| `frontend/src/pages/MyRecipesPage.jsx` | Gumb, potrditveno okno, stanje zahteve, uspeh in napake. |
| `frontend/src/pages/LoginPage.jsx` | Ob preusmeritvi po `401` pojasni, da se je treba znova prijaviti. |
| `frontend/src/styles.css` | Slog gumba in okna z obstoječimi barvnimi spremenljivkami ter odzivno postavitvijo. |
| `frontend/src/pages/MyRecipesPage.test.jsx` (nova) | Testi uporabniku vidnega poteka in klica API. |

`frontend/src/services/api.js` in `AuthContext.jsx` že podpirata `request(path, { method: 'DELETE' })`, žeton, `204` in napake `ApiError`; sprememba ni potrebna. Obstoječih testov za obrazec in podrobnosti ni treba preurejati.

## Backend

1. V usmerjevalniku dodamo `recipesRouter.delete('/:id', ...author, validate({ params: ... }), recipes.remove)`. Za `id` uporabimo Zod preverjanje UUID; neveljaven UUID mora po [specifikaciji](spec.md) vrniti `404`, zato ga je treba preslikati v `notFound` namesto običajnega Zod `400`. Telo in poizvedbeni parametri niso potrebni. Konkretna pot `/mine` ostane pred `/:id`.
2. `authenticate` pri vsaki zahtevi iz baze pridobi trenutno aktivnost in vlogo; `requireRole('AUTHOR')` zavrne `USER` in `ADMIN`. Servis prejme `req.user` in validirani `req.valid.params.id`. Kontroler vsebuje le klic servisa in `res.status(204).end()`.
3. Servis v kratki interaktivni transakciji Prisma prebere recept (`authorId`); manjkajočega vrne kot `404`, tujega kot `403` brez podatkov recepta. Nato z `findFirst` oziroma `count` preveri obstoj `Comment`, `Rating`, `Favorite` in `PlannedMeal`. Vsaka povezava pomeni `409`, brez brisanja. `HIDDEN` recept se obravnava enako kot objavljen.
4. Če povezav ni, servis izbriše samo recept, z dodatnim pogojem `authorId` v pogoju za izbris, da predhodno branje ni edina zaščita lastništva. Baza kaskadno odstrani `RecipeIngredient`; servis ne briše komentarjev, ocen, priljubljenih, načrtovanih obrokov ali nakupovalnih podatkov. Če pogojni izbris ne najde vrstice zaradi sočasnega izbrisa, vrne `404`; če se je medtem spremenilo avtorstvo, vrne `403`.
5. Napako tujega ključa Prisma `P2003` pri izbrisu preslikamo v `409` z istim razumljivim sporočilom kot pri predhodno najdenih povezavah. `P2025` (vrstica medtem ne obstaja) preslikamo v `404`; če vrstica še obstaja z drugim avtorjem, vrnemo `403`. `P2034` vrne razumljiv `409` brez samodejnega ponavljanja. Neuspela transakcija se razveljavi, zato ponovitev ni potrebna za varnost ali odsotnost delnih sprememb; uporabnik lahko dejanje poskusi znova. Samodejna ponovitev bi bila smiselna le ob dokazani zahtevi po uspehu kljub prehodnemu konfliktu, ki je tukaj ni. Drugih napak ne maskiramo kot konflikt: obstoječi `errorHandler` vrne splošni `500` brez razkritja baze.

### Sočasnost in atomarnost brez migracije

Pregled [dejanske migracije](../../../backend/prisma/migrations/20261104135057_init/migration.sql) potrjuje, da imajo `comments.recipe_id`, `ratings.recipe_id`, `favorites.recipe_id` in `planned_meals.recipe_id` tuje ključe na `recipes.id` z `ON DELETE RESTRICT`; `recipe_ingredients.recipe_id` ima `ON DELETE CASCADE`. V pregledanih migracijah ni poznejše spremembe teh dejanj. Predhodni `findFirst` ni sinhronizacijska zaščita: po njem lahko druga transakcija doda sklic. Končni `DELETE` in omejitve PostgreSQL odločijo, katera od sočasnih operacij uspe. Če sklic pred izbrisom obstaja ali se pravočasno potrdi, `RESTRICT` prepreči izbris; če izbris uspe prvi, kasnejši vstavek sklica ne more uspeti. Uspešno brisanje recepta in kaskadno brisanje sestavin sta del istega stavka/transakcije; zavrnjen izbris ne sme pustiti delnih sprememb. Transakcija poveže preverjanja in izbris, **sama pa ne odpravi dirke med preverjanjem in izbrisom**. Varnost temelji na veljavnih tujih ključih, pogojnem izbrisu in obravnavi napak. Ni mogoče obljubiti `409` za vsako sočasno *poskušano* vstavljanje: če izbris uspe prvi, bo zavrnjen vstavek, ne izbris.

To je skladno z [dokumentacijo PostgreSQL o `RESTRICT` in `CASCADE`](https://www.postgresql.org/docs/current/ddl-constraints.html) ter [Prisma v6 o referenčnih dejanjih in `P2003`](https://www.prisma.io/docs/orm/v6/prisma-schema/data-model/relations/referential-actions). Integracijski test preverja omejitve v namenski testni bazi; samo deklaracije v `schema.prisma` brez uveljavljene migracije ne dokazujejo varnosti v posameznem okolju.

## Frontend

V vsako vrstico strani **Moji recepti** dodamo gumb **Izbriši** z oznako, ki vsebuje naslov recepta. Ker je stran že zaščitena z `RequireAuth roles={['AUTHOR']}` in API vrne samo avtorjeve recepte, je prikaz omejen na lastne recepte; to je pomoč vmesnika, backend ostaja varnostna meja.

Ob kliku shranimo izbrani recept in odpremo preprost native `<dialog>` z naslovom, opozorilom ter gumboma **Prekliči** in **Izbriši**; brez nove knjižnice ali skupne modalne abstrakcije. Uporabimo vgrajeno modalno vedenje `showModal()`, oznako dialoga in upravljanje fokusa: fokus v okno ob odprtju, Escape in zaprtje brez klica API, vrnitev fokusa na sprožilec ob preklicu. Med `request('/recipes/:id', { method: 'DELETE' })` onemogočimo ponovno potrditev in zaprtje, da se ne pošlje druga zahteva. Po `204` odstranimo vrstico iz stanja in prikažemo potrdilo; po `409`, `404`, `401`, drugi napaki ali omrežni napaki vrstico ohranimo in prikažemo razumljivo sporočilo. `AuthContext` pri `401` že počisti sejo; ob tem uporabnika usmerimo v obstoječi tok prijave. Ob `404` vrstica ostane prikazana, sporočilo pove, da recepta ni več, in predlaga ponovno nalaganje seznama; samodejnega osveževanja ni. Enkratno obvestilo po objavi ali ureditvi prevzamemo iz React Router `location.state` v lokalno stanje in navigacijski vnos zamenjamo brez tega stanja, zato ga kasnejši klik ne more prikazati znova.

## Testi

- **Backend, Vitest + Supertest:** `204` in preverba izbrisa recepta ter `RecipeIngredient`; odsotnost v `GET /mine`, javnem seznamu in podrobnostih. `401` brez/ob neveljavnem žetonu ter za neaktiven račun; `403` za `USER`, `ADMIN` in drugega avtorja, tudi za tuj `HIDDEN` recept; `404` za neveljaven/neobstoječ ID ter ponovljen izbris. Preverba `409` posebej za vsako od štirih relacij, skupaj z nedotaknjenimi zapisi. Preverba lastnega `HIDDEN` recepta in odvzete vloge. Usmerjen integracijski preizkus dveh sočasnih zahtev za izbris oziroma vstavljanja odvisnega zapisa med preverjanjem in brisanjem naj preveri dopustna izida ter ohranitev referenčne integritete; ne sme se opirati na krhke časovne zamike.
- **Frontend, Vitest + Testing Library:** gumb na avtorjevem seznamu; potrditveno okno z naslovom; preklic in Escape brez `DELETE`; potrjen klic z žetonom in odstranjena vrstica po `204`; brez dvojnega klica med čakanjem; ohranjena vrstica in razumljivo sporočilo za `409`, `404` ter omrežno napako; osnovno preverjanje fokusa in odsotnosti dejanja za gosta oziroma napačno vlogo na zaščiteni strani.

## Uporaba projektnih skillov in preverjanje

Pri implementaciji uporabimo [add-api-endpoint](../../../.agents/skills/add-api-endpoint/SKILL.md) za vrstni red poti, Zod/`req.valid`, preverjanje pravic, razdelitev poti–kontroler–servis ter obliko napak. Pred pisanjem testov uporabimo [write-tests](../../../.agents/skills/write-tests/SKILL.md): obstoječi fixtureji, Supertest in preverbe baze na backendu, `renderApp`/`mockApi` ter `user-event` na frontendu. Testi se izvajajo samo proti namenski testni bazi. Pred zagonom backend testov preverimo cilj `TEST_DATABASE_URL` brez izpisa URL-ja ali gesla; `globalSetup` nanjo uveljavi migracije in testi jo praznijo.

Končni ukazi (v navedenih mapah):

```text
backend/:  npm run lint
backend/:  npm test
frontend/: npm run lint
frontend/: npm test
frontend/: npm run build
```

## Tveganja, odvisnosti in odprta tehnična vprašanja

- Varna zavrnitev pri sočasnih sklicih je odvisna od dejansko uveljavljenih tujih ključev `RESTRICT`. Brez njih predhodni pregled povezav ne zadošča. Integracijski test mora potrditi resnično vedenje PostgreSQL, ne le nadomestka Prisma.
- `409` zaradi povezav je pričakovana omejitev funkcionalnosti: tak recept ostane shranjen. Fizično brisanje je zavestno odstopanje od prvotnega pravila MVP o `HIDDEN`; uskladitev starejše dokumentacije je ločeno delo.
- **Preveriti med implementacijo:** ali native `<dialog>` v uporabljeni kombinaciji brskalnika in jsdom podpira potrebne metode za testiranje; po potrebi se v testu nadomesti samo brskalniška metoda, brez nove knjižnice. Odločitev o mestu gumba je zaključena: samo **Moji recepti**.
