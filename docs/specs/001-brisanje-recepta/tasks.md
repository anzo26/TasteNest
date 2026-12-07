# Naloge: brisanje lastnega recepta

Podlaga: [specifikacija](spec.md) in [tehnični načrt](plan.md). Izvedba ne spreminja podatkovne sheme, migracij, produkcijske konfiguracije ali CI.

## 0. Varnost testnega okolja pred implementacijo

- [x] **0.1 Preveri namensko testno bazo.** Datoteki za pregled: `backend/vitest.config.js`, `backend/tests/globalSetup.js`; preveri tudi dejansko konfiguracijo okolja brez odpiranja `.env` ali izpisa URL-ja in gesla. **Skill:** `write-tests`. **Končano, ko:** je pred implementacijo in pred vsakim zagonom backend testov potrjeno, da učinkoviti `TEST_DATABASE_URL` cilja namensko testno bazo, ločeno od produkcije, in da jo testni postopek sme spreminjati. Če tega ni mogoče potrditi, backend testov ne zaženi.

## 1. Backend API in servisna logika

- [x] **1.1 Preveri podlago za varno brisanje.** Datoteke: `backend/prisma/migrations/20261104135057_init/migration.sql` in morebitne poznejše migracije (samo branje). **Končano, ko:** je potrjeno, da so FK za `comments`, `ratings`, `favorites` in `planned_meals` na receptu `ON DELETE RESTRICT`, FK za `recipe_ingredients` pa `ON DELETE CASCADE`, ter je jasno, da izvedba ne potrebuje migracije. Pri kasnejšem integracijskem preizkusu preveri tudi omejitve v namenski testni bazi.
- [x] **1.2 Dodaj zaščiteno pot in kontroler.** Datoteke: `backend/src/routes/recipes.routes.js`, `backend/src/controllers/recipes.controller.js`. **Skill:** `add-api-endpoint`. **Končano, ko:** `DELETE /api/recipes/:id` uporablja `authenticate`, `requireRole('AUTHOR')`, Zod za `params.id` in `req.valid`; neveljaven ID vrne `404`, kontroler pa po uspehu `204` brez telesa. Ostale poti ostanejo nespremenjene.
- [x] **1.3 Izvedi pogojno fizično brisanje.** Datoteka: `backend/src/services/recipe.service.js`. **Skill:** `add-api-endpoint`. **Končano, ko:** servis vrne `404` za manjkajoč recept, `403` za tujega avtorja, `409` ob katerikoli od štirih povezanih vrst zapisov; lastni `HIDDEN` recept obravnava enako kot objavljenega. Uspešen izbris odstrani samo recept in njegove `RecipeIngredient` prek obstoječega `CASCADE`.
- [x] **1.4 Zaščiti sočasne operacije in prevedi pričakovane napake.** Datoteka: `backend/src/services/recipe.service.js`; uporabi obstoječa pomočnika v `backend/src/utils/httpError.js` brez spremembe njune javne oblike, če zadostujeta. **Skill:** `add-api-endpoint`. **Končano, ko:** najpreprostejša rešitev s Prisma transakcijo, pogojem `authorId` pri izbrisu in obstoječimi PostgreSQL FK prepreči delni izbris; `P2003` postane razumljiv `409`, `P2025` pa `404`. Za `P2034` preveri dejanski način odpovedi: ponavljanje celotne transakcije dodaj samo, če je potrebno za dogovorjeno vedenje, in odločitev utemelji v kodi ali poročilu. Nepričakovane napake ostanejo splošni `500`.

## 2. Backend testi

- [x] **2.1 Preveri pravice, statuse in učinek v bazi.** Datoteka: `backend/tests/recipes/delete.test.js` (nova); uporabi `backend/tests/helpers/fixtures.js` in `backend/tests/helpers/db.js`. **Skill:** `write-tests`. **Končano, ko:** integracijski testi Vitest/Supertest pokrijejo `204` ter izbris recepta in sestavin, odsotnost v seznamih in `GET` podrobnosti; `401` za gosta/neveljaven žeton/neaktiven račun; `403` za `USER`, `ADMIN`, tujega `AUTHOR` (tudi tuj `HIDDEN`) in odvzeto vlogo; `404` za neveljaven/neobstoječ ID ter ponovljen izbris; uspešen izbris lastnega `HIDDEN` recepta.
- [x] **2.2 Preveri povezave in sočasnost.** Datoteka: `backend/tests/recipes/delete.test.js`. **Skill:** `write-tests`. **Končano, ko:** vsaka od relacij `Comment`, `Rating`, `Favorite`, `PlannedMeal` posebej povzroči `409` in ohrani vse zapise; usmerjen test sočasnega brisanja oziroma vstavljanja sklica potrdi dopustne izide in referenčno integriteto brez časovno krhkih premorov. Testi tečejo izključno proti namenski testni bazi.

## 3. Frontend gumb in potrditveno okno

- [x] **3.1 Dodaj dejanje na Moji recepti.** Datoteki: `frontend/src/pages/MyRecipesPage.jsx`, `frontend/src/styles.css`. **Končano, ko:** ima vsaka avtorjeva vrstica ustrezno označen gumb **Izbriši**; drugih strani z gumbom ni; slog sledi obstoječim CSS spremenljivkam in deluje na telefonu.
- [x] **3.2 Dodaj preprost dostopen dialog in rezultat zahteve.** Datoteka: `frontend/src/pages/MyRecipesPage.jsx`; po potrebi slog v `frontend/src/styles.css`. **Končano, ko:** native `<dialog>` po kliku pokaže naslov recepta, opozorilo ter **Prekliči**/**Izbriši**; ob preklicu ali Escape ne pošlje zahteve, fokus se pravilno premakne in vrne. Potrditev pošlje en `DELETE` prek obstoječega `request`; med čakanjem prepreči ponovitev. Po `204` odstrani vrstico in pokaže uspeh, po `409`/`404`/`401`/omrežni ali drugi napaki pa ohrani podatke ter pokaže razumljivo sporočilo. Pri `401` sledi obstoječemu toku ponovne prijave.

## 4. Frontend testi

- [x] **4.1 Pokrij uporabniški potek in napake.** Datoteka: `frontend/src/pages/MyRecipesPage.test.jsx` (nova); uporabi `frontend/src/test/utils.jsx`. **Skill:** `write-tests`. **Končano, ko:** testi Vitest/Testing Library preverijo gumb na avtorjevi strani, dialog in naslov, preklic/Escape brez klica, fokus, en klic z žetonom ob potrditvi, odstranjeno vrstico po `204`, nespremenjen seznam s sporočilom ob `409`, `404` in omrežni napaki ter odsotnost dejanja pri gostu in neustrezni vlogi. Nadomestke brskalniških metod dialoga dodaj le, če jih jsdom potrebuje, in jih po testu počisti.

## 5. Končna preverjanja

- [x] **5.1 Zaženi projektne preverbe.** Datoteke: vsi spremenjeni izvorni in testni moduli. **Skill:** `write-tests`. **Končano, ko:** v `backend/` uspešno tečeta `npm run lint` in `npm test`, v `frontend/` pa `npm run lint`, `npm test` in `npm run build`. Če zunanja odvisnost prepreči ukaz, zabeleži točen ukaz in razlog.
- [x] **5.2 Preglej končni obseg.** Datoteke: `spec.md`, `plan.md`, predvidene izvorne in testne datoteke. **Končano, ko:** se vedenje ujema z merili sprejemljivosti, gumb je samo na **Moji recepti**, migracije in shema niso spremenjene, pričakovane napake ne razkrivajo podrobnosti baze in ni ustvarjenih nepovezanih sprememb.
