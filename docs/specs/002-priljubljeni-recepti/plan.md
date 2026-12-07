# Tehnični načrt – US-07 Priljubljeni recepti

## Izhodišče in obseg

Načrt izvaja [potrjeno specifikacijo](spec.md) in pet izvornih meril [US-07](../../05-uporabniske-zgodbe.md). Sledi [poslovnim pravilom](../../02-funkcionalnosti-in-obseg.md), [podatkovnemu modelu](../../03-podatkovni-model.md), [arhitekturi](../../04-arhitektura-in-tehnoloski-sklad.md) ter ADR-0003, ADR-0004, ADR-0005 in ADR-0006 v `docs/adr/`. Pri izvedbi se uporabita projektna skilla [`add-api-endpoint`](../../../.agents/skills/add-api-endpoint/SKILL.md) in [`write-tests`](../../../.agents/skills/write-tests/SKILL.md).

Prisma že uporablja UUID za `Recipe.id` ter model `Favorite` s povezavama `userId` in `recipeId`, časom `createdAt`, sestavljenim primarnim ključem `(userId, recipeId)` in indeksom na `recipeId`. V projektu je Prisma 6.19.3 in PostgreSQL 16. [Dokumentacija Prisma v6](https://www.prisma.io/docs/orm/v6/reference/prisma-client-reference#createmany) potrjuje, da `createMany({ skipDuplicates: true })` na PostgreSQL podpira izpuščanje konfliktov unikatnih ključev in vrne `{ count }`; vedenje je treba potrditi tudi v integracijskem testu s projektno različico. Za zgodbo ni potrebna nova knjižnica, sprememba sheme ali migracija. Obstoječi javni odgovori za recepte ostanejo brez zasebnega podatka o priljubljenosti.

## Predvidene datoteke

| Datoteka | Poseg in razlog |
|---|---|
| `backend/src/routes/recipes.routes.js` | Dodati štiri zaščitene poti, validacijo parametra in pravilni vrstni red statičnih ter parametričnih poti. |
| `backend/src/controllers/recipes.controller.js` | Dodati tanke HTTP kontrolerje za seznam, stanje, dodajanje in odstranjevanje ter njihove statuse/oblike odgovorov. |
| `backend/src/services/favorite.service.js` **(nova)** | Združiti poizvedbe Prisma, filtriranje objavljenih receptov, preverjanje lastništva in ponovljivo zapisovanje. |
| `backend/tests/recipes/favorites.test.js` **(nova)** | Integracijski testi Supertest in preverjanje učinka v testni bazi za vsa merila US-07. |
| `frontend/src/pages/RecipeDetailPage.jsx` | Naložiti zasebno stanje, prikazati gumb, preprečiti dvojni klik ter ob napaki uskladiti stanje. |
| `frontend/src/pages/RecipeDetailPage.test.jsx` | Testirati stanje in gumb za gosta, dovoljeni vlogi, `ADMIN`, skriti recept, uspeh in napake. |
| `frontend/src/pages/FavoriteRecipesPage.jsx` **(nova)** | Prikazati zasebni seznam z obstoječimi karticami receptov, ločenimi stanji nalaganja, praznega seznama in napake ter ponovnim poskusom. |
| `frontend/src/pages/FavoriteRecipesPage.test.jsx` **(nova)** | Testirati dostop, seznam, prazno stanje, napako API in ponovni poskus. |
| `frontend/src/App.jsx` | Dodati zaščiteno pot `/priljubljeni` samo za `USER` in `AUTHOR`. |
| `frontend/src/App.test.jsx` | Preveriti novo pot in uporabniško usmerjanje za gosta ter nedovoljeno vlogo. |
| `frontend/src/components/Layout.jsx` | Dodati navigacijsko povezavo »Priljubljeni recepti« za dovoljeni vlogi. |
| `frontend/src/styles.css` | Dodati le potrebne sloge za gumb in stran, z obstoječimi CSS spremenljivkami, vidnim fokusom in odzivnostjo. |

Obstoječi `frontend/src/services/api.js` in `AuthContext.jsx` že podpirata zaščitene zahteve, `204`, napake API in odjavo ob `401`; strani uporabita `request` iz konteksta. `RecipeCard.jsx` že sprejema povzetek recepta. Teh datotek ni treba spreminjati, razen če izvedba pokaže konkretno neskladje. Ne spreminjajo se `backend/prisma/schema.prisma`, migracije, produkcijska konfiguracija, CI/CD in agentna skilla.

## Backend: poti, pravice in odgovori

`apiRouter` že montira `recipesRouter` pod `/api/recipes`. V `recipes.routes.js` dodati `const favoriteUser = [authenticate, requireRole('USER', 'AUTHOR')]`. `authenticate` preveri podpis in veljavnost JWT ter ob vsaki zahtevi iz baze prebere trenutno vlogo in aktivnost računa. Gost ali neveljaven oziroma potekel žeton dobi `401`; aktivni `ADMIN` dobi `403`. Enaka zaščita velja za vse štiri poti, tudi za branje stanja in seznama.

Statični `GET /favorites` registrirati pred `GET /:id` in pred drugimi parametričnimi potmi. `GET /mine` ostane pred `/:id`. Za tri poti `/:id/favorite` uporabiti `validate({ params: z.object({ id: z.string().refine(isUuid, 'Neveljaven ID recepta.') }) })` in v kontrolerju brati `req.valid.params.id`. `isUuid` že sprejme dejansko obliko ID-ja, ki jo ustvari Prisma (`UUID`). Obstoječa pot `DELETE /:id` neveljaven ID obravnava kot `404`; novih poti se to ne dotakne, saj potrjena specifikacija zanje zahteva `400` z napako polja `params.id`. Preverjanje avtentikacije in vloge naj bo pred validacijo parametra.

| Pot | Kontroler in servis | Uspeh | Pričakovana napaka |
|---|---|---|---|
| `GET /api/recipes/favorites` | `listFavorites` → `favoriteService.listFavorites(req.user.id)` | `200`, `{ recipes: [...] }` | `401`/`403` |
| `GET /api/recipes/:id/favorite` | `getFavorite` → `favoriteService.getFavoriteState(req.user.id, id)` | `200`, `{ isFavorite: boolean }` | `400`, `401`, `403`, `404` |
| `POST /api/recipes/:id/favorite` | `addFavorite` → `favoriteService.addFavorite(req.user.id, id)` | `201` za nov zapis, `200` za obstoječega; `{ isFavorite: true }` | `400`, `401`, `403`, `404` |
| `DELETE /api/recipes/:id/favorite` | `removeFavorite` → `favoriteService.removeFavorite(req.user.id, id)` | `204` brez telesa, tudi če povezave ni | `400`, `401`, `403` |

Kontrolerji določajo samo status in odgovor. Servis izvaja pravila in Prisma poizvedbe. Za pričakovani `404` uporabi obstoječi `notFound` iz `httpError.js`; `errorHandler` ohrani enotno obliko napake. Ne vračati podatkov Prisma modela `Favorite` z `userId` ali internih napak baze neposredno odjemalcu.

## Backend: poizvedbe in sočasnost

- **Seznam:** `prisma.favorite.findMany({ where: { userId, recipe: { is: { status: 'PUBLISHED' } } }, select: { recipe: { select: ... } }, orderBy: [{ createdAt: 'desc' }, { recipeId: 'asc' }] })`. Izbrati le polja, ki jih potrebuje obstoječi `RecipeCard` (ID, naslov, opis, čas, porcije, avtor, kategorija in datum recepta). Rezultat preslikati v `{ recipes: [...] }` brez `userId`. Filter `PUBLISHED` mora biti v poizvedbi, ne samo v frontendu.
- **Stanje:** najprej preveriti `Recipe` s statusom `PUBLISHED`; neobstoječ in `HIDDEN` vrneta isti `404`, tudi avtorju skritega recepta. Nato z `findUnique` po sestavljenem ključu `userId_recipeId` prebrati samo lastno povezavo. Odgovor je boolean.
- **Dodajanje:** v kratki Prisma transakciji z `tx.$queryRaw` in varno parametriziranim `SELECT id, status FROM recipes WHERE id = CAST(${id} AS uuid) FOR UPDATE` zakleniti vrstico recepta, preveriti `PUBLISHED` in z istim `tx` izvesti `tx.favorite.createMany({ data: [{ userId, recipeId }], skipDuplicates: true })`. V dejanski kodi je `${id}` parameter označene predloge `$queryRaw`, ne sestavljanje niza SQL. PostgreSQL in sestavljeni primarni ključ odločita o eni sami vstavitvi. `count === 1` pomeni `201`, `count === 0` pa `200`; predhodni `findUnique` sam ne zagotovi pravilnega vedenja pri dveh sočasnih `POST`. `P2003` po morebitni tekmi z brisanjem prevesti v `404` le po ponovnem preverjanju recepta; `P2002` prevesti v `200` le ob potrjeni lastni povezavi in objavljenem receptu. `P2034` se po vzorcu obstoječega brisanja recepta prevede v `409` s pozivom k ponovnemu poskusu. Samodejnega ponavljanja transakcij za zdaj ni; doda se le, če testi pokažejo potrebo. Drugih napak ne prikriti in jih prepustiti obstoječemu `errorHandler`.
- **Odstranjevanje:** `prisma.favorite.deleteMany({ where: { userId, recipeId } })`. Operacija ne preverja statusa ali obstoja recepta in ne uporablja `delete`/`P2025`; `count` ne vpliva na odgovor `204`. Zato odstrani le lastno povezavo, deluje tudi za že skrit recept ter je ponovljiva. Tuja povezava ostane nedotaknjena.

**Sočasni umik:** v trenutnih `recipes.routes.js` ni poti za umik; `PATCH /:id` s trenutno Zod shemo ne spreminja `status`, `deleteRecipe` pa recept fizično izbriše le brez povezav. Testi status `HIDDEN` nastavijo neposredno s Prisma. Preprost neblokirajoč `findUnique` pred `createMany` ne zapre časovnega okna za sočasen `UPDATE`. Zato je za strogo preverjanje ob vstavitvi predviden zgornji kratek zaklep vrstice v transakciji pri privzeti izolaciji PostgreSQL `READ COMMITTED`. Po [pravilih PostgreSQL 16 za vrstične zaklepe](https://www.postgresql.org/docs/16/explicit-locking.html#LOCKING-ROWS) `FOR UPDATE` do konca transakcije blokira sočasni `UPDATE`/`DELETE` iste vrstice; če sprememba že teče, počaka in nato prebere posodobljeno vrstico ali ne najde izbrisane. [Pravila izolacije](https://www.postgresql.org/docs/16/transaction-iso.html#XACT-READ-COMMITTED) pojasnijo ponovno ovrednotenje vrstice po čakanju. Če je umik zaključen pred pridobitvijo zaklepa, `POST` vrne `404`; če se začne pozneje, počaka do zaključka dodajanja. To zagotavlja vrstni red teh dveh operacij ob običajnem SQL `UPDATE`/`DELETE` iste vrstice, ne pa trajne objavljenosti recepta po uspešnem `POST` ali varnosti pred vsemi prihodnjimi sočasnimi postopki. Seznam in preverjanje stanja po naknadnem umiku vedno izključita `HIDDEN`. Nova splošna transakcijska abstrakcija ni predvidena.

## Frontend: prikaz in uskladitev stanja

- **Podrobnosti:** ob prikazu objavljenega recepta in dovoljeni vlogi poslati ločen `GET /recipes/:id/favorite`. Za gosta in `ADMIN` zasebne zahteve ali gumba ni. Za avtorju vidni `HIDDEN` recept gumba ni. Dokler zasebno stanje ni znano, ne pokazati ugibajočega gumba; napaka nalaganja ima sporočilo in ponovni poskus.
- **Sprememba:** glede na potrjeni `isFavorite` poslati `POST` ali `DELETE`. Uporabiti stanje `pending` in takojšnjo zaščito pred drugim klicem po vzorcu `pendingRef` iz `MyRecipesPage`; gumb je med zahtevo onemogočen. Po `201`/`200` nastaviti `true`, po `204` `false`. `400`/`403`/`404` prikazati kot napako; pri `404` ponovno naložiti recept oziroma jasno povedati, da ni več dostopen. `401` že sproži odjavo v `AuthContext`.
- **Neznan izid:** pri `ApiError.status === 0` po `POST` ali `DELETE` vedno poklicati `GET /recipes/:id/favorite`. Dokler preverjanje ne uspe, gumba ne označiti kot dokončno vklopljenega ali izklopljenega. Če tudi preverjanje odpove, prikazati opozorilo in gumb »Poskusi znova« za ponovno preverjanje; ne poslati slepe nasprotne spremembe. Ob menjavi recepta ali prijavljenega uporabnika prezreti stare odgovore ter ne pokazati zasebnega stanja prejšnjega računa.
- **Seznam:** nova pot `/priljubljeni` uporablja `RequireAuth roles={['USER', 'AUTHOR']}`. Stran kliče `GET /recipes/favorites`, prikaže `RecipeCard`, razloči nalaganje, `recipes: []` in napako. Ob napaki ponuditi ponovni poskus istega `GET`; ob začetku ponovnega nalaganja odstraniti staro sporočilo, ob `401` sledi obstoječa prijavna pot. Navigacijsko povezavo prikazati samo dovoljenima vlogama.
- **Slog:** uporabiti obstoječe gumbe, opozorila, kartice in CSS spremenljivke. Gumb mora imeti opisno besedilo, vidno stanje izvajanja in fokus `:focus-visible`; vključiti odzivno postavitev in obstoječe pravilo za zmanjšano gibanje.

## Preverjanje

### Backend integracijski testi

V novi `backend/tests/recipes/favorites.test.js` uporabiti `createApp()`, Supertest ter `createUser`, `bearer`, `createCatalog`, `createRecipe` in `resetDatabase`. Preveriti HTTP status, obliko odgovora in zapise v bazi:

1. `USER` in `AUTHOR` lahko dodata `PUBLISHED`; svoj seznam in stanje vidita pravilno, drugi uporabnik pa ne vidi njune povezave.
2. Ponovljeni `POST` vrne `200`; dve sočasni zahtevi `Promise.all` za isti par vrneta en `201` in en `200`, v bazi pa je natanko en zapis. Ne preverjati samo odzivov brez štetja zapisov.
3. `DELETE` vrne `204` ob prvi in ponovljeni zahtevi ter tudi pri neobstoječem receptu; odstrani le lastno povezavo, recept in priljubljeni drugega uporabnika ostanejo.
4. Seznam vrne samo `PUBLISHED`, brez podvojitev, v določenem vrstnem redu in brez zasebnih polj. Prazni seznam je `200` z `recipes: []`.
5. Za `HIDDEN` in izbrisan recept `GET` za stanje in `POST` vrneta `404`; obstoječa povezava do pozneje skritega recepta ni na seznamu, `DELETE` pa jo lahko odstrani.
6. Vse štiri poti za gosta, neveljaven/potekel JWT in neaktiven račun vrnejo `401`; za `ADMIN` `403`. Preveriti tudi spremembo vloge ali deaktivacijo po izdaji žetona.
7. Neveljaven ID na treh poteh `/:id/favorite` vrne `400` s poljem `params.id`; veljaven, vendar neobstoječ ID ima status po pogodbi posamezne operacije.
8. Javni `GET /api/recipes` in `GET /api/recipes/:id` ne razkrijeta zasebnega priljubljenega stanja. Pri sočasni zahtevi za brisanje recepta upoštevati obstoječo zaščito tujih ključev.
9. Usmerjen test sočasnosti pripravi dve povezavi na testno bazo: ena transakcija spremeni `PUBLISHED` v `HIDDEN`, druga pošlje `POST`. S kontroliranim vrstnim redom preveriti, da `POST` po že zaključenem umiku vrne `404`, ter da umik, ki čaka na zaklenjeni vrstici, lahko nastopi šele po vstavitvi. Test naj preveri dejansko stanje v bazi in naj ne predpostavlja nedeterminističnega vrstnega reda dveh istočasno sproženih zahtev.

Testi ne smejo ciljati produkcijske baze. Pred `npm test` preveriti, da `TEST_DATABASE_URL` kaže na namensko lokalno bazo `tastenest_test`, brez izpisa URL-ja ali gesla. `backend/tests/globalSetup.js` sam uveljavi obstoječe migracije na testni bazi.

### Frontend testi

Uporabiti Vitest, React Testing Library, `user-event`, `renderApp` in `mockApi` iz obstoječih testnih pripomočkov. Preveriti gostov pogled, pravice `USER`/`AUTHOR`/`ADMIN`, začetno stanje `true`/`false`, dodajanje in odstranjevanje, onemogočen gumb med nedokončano zahtevo in natanko eno poslano spremembo. Preveriti `HIDDEN` brez gumba, `404`, `401`, napako API in ločen ponovni poskus branja stanja. Za omrežno napako simulirati oba možna izida prejšnje zahteve: uspešno spremembo na strežniku in nespremenjeno stanje; v obeh primerih mora naslednji `GET` določiti prikaz. Preveriti tudi neuspešen drugi `GET` in ponovni poskus preverjanja. Na strani seznama preveriti kartice, zasebno pot, prazno stanje, napako in uspešen ponovni poskus. Nadomestke `fetch` po testu očistiti.

Obstoječi `mockApi` podpira takojšnje odgovore; za nadzor nedokončane zahteve lahko test neposredno uporabi `vi.stubGlobal('fetch', ...)` po vzorcu testa brisanja recepta. Nove knjižnice niso potrebne.

### Končni ukazi po implementaciji

V `backend/`: `npm run lint`, nato `npm test` po varnem preverjanju testne baze. V `frontend/`: `npm run lint`, `npm test` in `npm run build`. Če zunanja odvisnost prepreči preverjanje, zabeležiti točen neuspešen ukaz in razlog. Pri trenutnem posegu samo v `plan.md` teh ukazov ni treba zagnati.

## Prihodnja uporaba prek MCP in odprta tehnična vprašanja

Lasten MCP strežnik se zdaj ne implementira. Zanj je predviden **ločen račun agenta z vlogo `USER`**, ustvarjen po obstoječem postopku za uporabniške račune. MCP strežnik se prijavi prek obstoječega `POST /api/auth/login`, prejme JWT in kliče iste štiri REST operacije z `Authorization: Bearer`. Priljubljeni agenta so zato ločeni od priljubljenih drugih računov; agent ne dobi pravice delovati v imenu poljubnega uporabnika. Geslo in JWT se ne shranjujeta v repozitorij. Backend še vedno preveri JWT, aktivnost, vlogo, lastništvo in status recepta; API ne sprejema poljubnega `userId`.

Izvedbeno je treba z integracijskim testom potrditi obnašanje zaklepa ob sočasni spremembi statusa ali brisanju recepta ter `count` iz projektne Prisma različice pri dveh vzporednih zahtevah. Prihodnji način varne hrambe prijavnih podatkov agenta je odločitev ob izdelavi MCP strežnika. Javna pogodba API, pravice in podatkovni model so že določeni.
