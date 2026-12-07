# Naloge – US-07 Priljubljeni recepti

Naloge sledijo [specifikaciji](spec.md) in [tehničnemu načrtu](plan.md). Izvedejo se brez novih knjižnic, sprememb Prisma sheme, migracij, produkcijske konfiguracije ali CI/CD. Projektna skilla sta [`add-api-endpoint`](../../../.agents/skills/add-api-endpoint/SKILL.md) za API in [`write-tests`](../../../.agents/skills/write-tests/SKILL.md) za teste.

## Preverjanje razvojnega in testnega okolja

### N1 – Preveri izhodišče in podatkovni model

- **Stanje:** zaključeno – veja, shema, začetna migracija, različici in obstoječe poti so statično preverjeni.
- **Datoteke:** `AGENTS.md`, `docs/specs/002-priljubljeni-recepti/spec.md`, `docs/specs/002-priljubljeni-recepti/plan.md`, `backend/prisma/schema.prisma`, `backend/prisma/migrations/20261104135057_init/migration.sql`, `backend/package.json`, `docker-compose.yml` (samo branje).
- **Izvedba:** preveri razvojno vejo, obstoječi model `Favorite`, sestavljeni ključ in indeks, različici Prisma/PostgreSQL ter da trenutne poti ne spreminjajo `Recipe.status`. Ne odpiraj okoljskih datotek ali skrivnosti. Ne izvajaj migracij ročno.
- **Zaključeno, ko:** je potrjeno, da so zahtevane strukture že v shemi in začetni migraciji ter da izvedba ne potrebuje nove migracije.
- **Projektni skill:** `add-api-endpoint` za pregled zgodbe in obstoječih poti; za pregled okolja ni posebnega skilla.

### N2 – Varno pripravi preverjanje testov

- **Stanje:** zaključeno – `TEST_DATABASE_URL` je bil izrecno nastavljen na lokalno bazo `tastenest_test`, nato je uspešno steklo vseh 112 backend testov.
- **Datoteke:** `backend/vitest.config.js`, `backend/tests/globalSetup.js`, `backend/tests/helpers/db.js` (samo branje).
- **Izvedba:** pred backend testi brez izpisa URL-ja ali gesla potrdi, da efektivni `TEST_DATABASE_URL` kaže na namensko lokalno bazo `tastenest_test`. Upoštevaj, da `globalSetup` uveljavi obstoječe migracije in testi praznijo to bazo. Če pogoj ni izpolnjen, backend testov ne zaganjaj.
- **Zaključeno, ko:** je testna baza varno prepoznana ali je zabeležen konkreten razlog, zakaj backend testov ni mogoče izvesti.
- **Projektni skill:** `write-tests`.

## Backend REST API in poslovna logika

### N3 – Dodaj zaščitene poti in HTTP kontrolerje

- **Stanje:** zaključeno – statični pregled poti in kontrolerjev ter podani rezultat 112/112 backend testov potrjujejo zahtevano pogodbo.
- **Datoteke:** `backend/src/routes/recipes.routes.js`, `backend/src/controllers/recipes.controller.js`.
- **Izvedba:** dodaj `GET /favorites` pred `GET /:id` ter `GET`, `POST` in `DELETE /:id/favorite`. Za vse uporabi `authenticate` in `requireRole('USER', 'AUTHOR')`; ID preveri z obstoječim `isUuid`, Zod in `validate`, razčlenjen ID preberi iz `req.valid.params`. Kontrolerji vrnejo pogodbo `200` za seznam/stanje, `201` za novo povezavo, `200` za obstoječo in `204` za odstranitev. Ne sprejemajo `userId` od odjemalca.
- **Zaključeno, ko:** so poti pravilno razvrščene, gost dobi `401`, `ADMIN` `403`, neveljaven ID `400` s poljem `params.id`, kontrolerji pa ne vsebujejo Prisma poizvedb.
- **Projektni skill:** `add-api-endpoint`.

### N4 – Izvedi branje zasebnega seznama in stanja

- **Stanje:** zaključeno – pregled servisa in uspešni backend integracijski testi potrjujejo zaseben seznam, stanje in filtriranje skritih receptov.
- **Datoteke:** `backend/src/services/favorite.service.js` (nova), po potrebi samo uvoz v `backend/src/controllers/recipes.controller.js`.
- **Izvedba:** seznam omeji na `userId`, ki ga kontroler posreduje iz `req.user.id`, in `Recipe.status = PUBLISHED`; vrni le povzetke za obstoječe kartice v vrstnem redu `Favorite.createdAt DESC, recipeId ASC`. Stanje preberi po sestavljenem ključu `userId_recipeId` šele po preverjanju, da je recept objavljen. Skrit in izbrisan recept pri stanju vrneta isti `404`.
- **Zaključeno, ko:** seznam in stanje ne razkrijeta povezav drugega uporabnika ali zasebnih polj, skriti recept pa ni dostopen prek teh dveh operacij.
- **Projektni skill:** `add-api-endpoint`.

### N5 – Izvedi dodajanje in odstranjevanje s sočasnimi zahtevami

- **Stanje:** zaključeno – uspešni integracijski testi potrjujejo ponovljeni in sočasni POST ter ponovljiv DELETE; servis uporablja sestavljeni ključ in vrstični zaklep.
- **Datoteke:** `backend/src/services/favorite.service.js`.
- **Izvedba:** za `POST` v kratki transakciji preveri `PUBLISHED` z varno parametriziranim `SELECT ... FOR UPDATE`, nato uporabi `tx.favorite.createMany({ data: [{ userId, recipeId }], skipDuplicates: true })`. Sestavljeni primarni ključ je končna zaščita pred dvojnikom. `count = 1` pomeni novo povezavo/`201`, `count = 0` obstoječo/`200`. Pri Prisma `P2002` potrdi lastno povezavo in objavljenost recepta, pri `P2003` preveri izginuli recept, `P2034` pretvori v `409`; ponavljanje transakcij dodaj le, če ga upravičijo testi. Za `DELETE` uporabi `deleteMany({ where: { userId, recipeId } })` in vedno vrni `204` za veljaven ID, tudi ob manjkajoči povezavi ali skritem/izbrisanem receptu.
- **Zaključeno, ko:** dve sočasni zahtevi `POST` ustvarita največ eno povezavo in vrneta `201` ter `200`; odstranjevanje ne spremeni tuje povezave. Preverjanje objavljenosti je znotraj iste zaklenjene transakcije kot vstavljanje, brez trditve o trajnem statusu po uspešnem `POST`.
- **Projektni skill:** `add-api-endpoint`.

## Backend integracijski testi

### N6 – Pokrij pogodbo vseh štirih operacij

- **Stanje:** zaključeno – uporabnik je potrdil 112/112 uspešnih backend testov, vključno s 15 integracijskimi testi za US-07.
- **Datoteke:** `backend/tests/recipes/favorites.test.js` (nova); uporabljeni, vendar nespremenjeni `backend/tests/helpers/auth.js`, `backend/tests/helpers/db.js`, `backend/tests/helpers/fixtures.js`.
- **Izvedba:** z `createApp()`, Supertest in testno bazo preveri `USER`/`AUTHOR`, gosta, `ADMIN`, neaktiven račun, potekel JWT, spremembo vloge po izdaji žetona, `400`/`401`/`403`/`404`, natančno obliko odgovorov in učinke v bazi. Pokrij zasebnost med dvema uporabnikoma, filtriranje `HIDDEN`, izbrisan recept, ponovljiv `DELETE`, odsotnost zasebnih polj v javnem API in obstoječe vedenje brisanja recepta s povezavo `Favorite`.
- **Zaključeno, ko:** vseh pet izvornih meril US-07 in dopolnila iz specifikacije preverjajo odzivi ter stanje v bazi, ne zgolj implementacijski detajli.
- **Projektni skill:** `write-tests`.

### N7 – Preveri dvojni POST in sočasni umik

- **Stanje:** zaključeno – uspešni integracijski testi potrjujejo `201` + `200` in en zapis pri dveh POST zahtevah; usmerjena testa preverjata čakanje POST na umik ter čakanje umika na isti vrstični zaklep.
- **Datoteke:** `backend/tests/recipes/favorites.test.js`.
- **Izvedba:** z dvema vzporednima zahtevama preveri `201` + `200`, `Favorite.count() === 1` in eno kartico na seznamu. Z ločenima povezavama/transakcijama na namenski testni bazi nadzoruj vrstni red med zaklepom pri `POST` in `UPDATE Recipe.status` v `HIDDEN`; preveri oba določena vrstna reda ter končno stanje. Test ne sme zahtevati določenega vrstnega reda dveh nenadzorovano sproženih zahtev. Potrdi vedenje projektne Prisma 6.19.3 za `createMany({ skipDuplicates: true })`.
- **Zaključeno, ko:** test pokaže, da po že zaključenem umiku `POST` vrne `404`, umik med zaklenjenim dodajanjem pa počaka na zaključek transakcije; noben primer ne ustvari dvojnika. Če zaklep ali Prisma vrneta drugačno vedenje, popravi izvedbo in načrt pred zaključkom.
- **Projektni skill:** `write-tests` (za zasnovo poti tudi `add-api-endpoint`).

## Frontend gumb, navigacija in seznam priljubljenih

### N8 – Dodaj gumb na podrobnosti recepta

- **Stanje:** zaključeno – uporabnik je potrdil 116/116 frontend testov, uspešna lint in build; Playwright je potrdil gumb, spremembo stanja in odjavo.
- **Datoteke:** `frontend/src/pages/RecipeDetailPage.jsx`, `frontend/src/styles.css`.
- **Izvedba:** za `USER` in `AUTHOR` pri `PUBLISHED` naloži `GET /recipes/:id/favorite`, prikaži stanje in gumb. Za gosta, `ADMIN` ali `HIDDEN` gumba in zasebne zahteve ni. `POST`/`DELETE` sproži le enkrat, med čakanjem onemogoči gumb. Po omrežni napaki ponovno preberi stanje; ob neuspešnem preverjanju prikaži napako in ponovni poskus brez ugibanja o izidu. Prezri zastarele odgovore po menjavi recepta, uporabnika ali odjavi.
- **Zaključeno, ko:** gumb kaže stanje trenutnega uporabnika, ne pošilja dvojnih zahtev, omogoči popravek po napaki in je dostopen s tipkovnico ter vidnim fokusom.
- **Projektni skill:** ni posebnega skilla za implementacijo React strani; upoštevaj `AGENTS.md`, [WF-02](../../06-wireframes.md) in [vizualno podobo](../../07-vizualna-podoba.md).

### N9 – Dodaj zasebno stran in navigacijo

- **Stanje:** zaključeno – uporabnik je potrdil 116/116 frontend testov, uspešna lint in build; Playwright je potrdil seznam, prazno stanje in zaščito gosta.
- **Datoteke:** `frontend/src/pages/FavoriteRecipesPage.jsx` (nova), `frontend/src/App.jsx`, `frontend/src/components/Layout.jsx`, `frontend/src/styles.css`.
- **Izvedba:** pot `/priljubljeni` zaščiti z `RequireAuth roles={['USER', 'AUTHOR']}`; navigacijsko povezavo pokaži le tema vlogama. Stran kliče `GET /recipes/favorites` in uporabi obstoječi `RecipeCard`. Ločeno prikaži nalaganje, prazen odgovor in napako API; ob napaki omogoči ponovni poskus. Ob spremembi prijave ne prikazuj podatkov prejšnjega uporabnika.
- **Zaključeno, ko:** uporabnik vidi samo svoje objavljene priljubljene recepte, prazen seznam ni zamenjan z napako, gost je usmerjen na prijavo, `ADMIN` pa ne vidi strani.
- **Projektni skill:** ni posebnega skilla za implementacijo React strani; upoštevaj `AGENTS.md`, [WF-02](../../06-wireframes.md) in [vizualno podobo](../../07-vizualna-podoba.md).

## Frontend testi

### N10 – Testiraj podrobnosti in neznan izid zahteve

- **Stanje:** zaključeno – testi za stanje, spremembe, napake, podvojene zahteve in navigacijo so del potrjenega rezultata 116/116.
- **Datoteke:** `frontend/src/pages/RecipeDetailPage.test.jsx`; uporabljeni `frontend/src/test/utils.jsx`.
- **Izvedba:** z RTL in `user-event` preveri začetni `true`/`false`, `POST`/`DELETE`, en klic ob čakanju, gosta, `ADMIN`, `HIDDEN`, `401`, `404` in napake. Pri omrežni napaki simuliraj tako uspešno kot neuspešno spremembo na strežniku in preveri, da naslednji `GET` določi prikaz. Pokrij tudi napako tega `GET` in ponovni poskus ter odstranitev zastarelega zasebnega stanja ob odjavi/menjavi recepta.
- **Zaključeno, ko:** testi preverjajo vidno stanje in število zahtev, nadomestki `fetch` pa se po vsakem testu očistijo.
- **Projektni skill:** `write-tests`.

### N11 – Testiraj stran, navigacijo in ponovni poskus

- **Stanje:** zaključeno – testi za seznam, ponovni poskus, vloge in navigacijo so del potrjenega rezultata 116/116.
- **Datoteke:** `frontend/src/pages/FavoriteRecipesPage.test.jsx` (nova; vključuje preverjanje poti in navigacije); uporabljeni, vendar nespremenjeni `frontend/src/test/utils.jsx`.
- **Izvedba:** preveri kartice in povezave do receptov, prazen seznam, napako API kot ločeno stanje, uspešen in neuspešen ponovni poskus, zaščito poti in vidnost navigacije za `USER`/`AUTHOR` ter odsotnost za gosta/`ADMIN`.
- **Zaključeno, ko:** uporabniku vidna merila iz specifikacije uspejo, brez testov, ki zgolj ponavljajo notranje stanje komponent.
- **Projektni skill:** `write-tests`.

## Končna preverjanja in pregled sprememb

### N12 – Izvedi projektna preverjanja

- **Stanje:** zaključeno – potrjeni so backend ESLint in 112/112 testov ter frontend ESLint, 116/116 testov in Vite build; Playwright MCP je potrdil ključne uporabniške poteke.
- **Datoteke:** spremenjene datoteke iz N3–N11; `backend/vitest.config.js` in `backend/tests/globalSetup.js` samo za varno preverjanje pogojev.
- **Izvedba:** po potrditvi namenske testne baze v `backend/` zaženi `npm run lint` in `npm test`; v `frontend/` zaženi `npm run lint`, `npm test` in `npm run build`. Če ukaz odpove zaradi zunanje odvisnosti, zabeleži ukaz in razlog. Ne usmerjaj testov v produkcijsko bazo.
- **Zaključeno, ko:** vsa izvedljiva preverjanja uspejo, neuspešna pa so jasno pojasnjena.
- **Projektni skill:** `write-tests`.

### N13 – Preglej obseg in pripravi predajo za prihodnji MCP

- **Stanje:** zaključeno – pregled obsega, API pogodbe, zasebnosti, nesledenih datotek in predvidene uporabe JWT za ločen račun agenta je opravljen; vsa projektna preverjanja iz N12 so potrjena.
- **Datoteke:** `docs/specs/002-priljubljeni-recepti/spec.md`, `docs/specs/002-priljubljeni-recepti/plan.md` (samo primerjava), vse spremenjene datoteke iz N3–N11 (pregled).
- **Izvedba:** preglej, da so statusi `200`/`201`/`204`/`400`/`401`/`403`/`404`, filtriranje skritih receptov in zasebnost skladni s specifikacijo; preveri, da niso nastale spremembe sheme, migracij, CI/CD ali produkcijske konfiguracije. Za prihodnji MCP zabeleži uporabo ločenega računa agenta `USER`, obstoječega `POST /api/auth/login` in JWT, brez izvajanja MCP ali shranjevanja prijavnih podatkov v repo.
- **Zaključeno, ko:** pregled ne pokaže nedokončanih meril US-07 ali nenamernih sprememb izven obsega; implementacija je pripravljena za uporabnikov pregled brez commita ali pusha.
- **Projektni skill:** `add-api-endpoint` za pregled pogodbe API in `write-tests` za pregled pokritosti; za dokumentacijski pregled ni posebnega skilla.
