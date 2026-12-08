# TasteNest MCP strežnik – naloge za implementacijo

Naloge sledijo [specifikaciji](spec.md) in potrjenemu [tehničnemu načrtu](plan.md). Izvajajo se na razvojni veji. Dovoljeno območje prihodnjih sprememb je `mcp-server/`; backend, frontend, Prisma shema, migracije in CI/CD se ne spreminjajo. V tem koraku je ustvarjen samo ta seznam nalog. Različici uradnega SDK v2 `@modelcontextprotocol/server@2.4.0` in `@modelcontextprotocol/client@2.4.0` sta potrjeni. Pri izvedbi se uporablja [dokumentacija SDK v2](https://github.com/modelcontextprotocol/typescript-sdk), ne primeri v1.

## 1. Inicializacija samostojnega projekta

- **Stanje:** zaključeno; uporabnik je v svojem lokalnem terminalu potrdil uspešne `npm ci`, `npm run lint`, `npm run build` in 44/44 testov. `package-lock.json` je prisoten, neposredne različice se ujemajo s `package.json`, v1 paketa ni med odvisnostmi.
- **Datoteke:** `mcp-server/package.json`, `mcp-server/package-lock.json`, `mcp-server/tsconfig.json`, `mcp-server/eslint.config.mjs`.
- **Implementacija:** ustvari zaseben paket ESM za Node.js 22+ s točnimi različicami odvisnosti iz `plan.md`: runtime `@modelcontextprotocol/server@2.4.0`, `zod@4.6.7`; razvojno `@modelcontextprotocol/client@2.4.0`, `typescript@5.9.3`, `@types/node@22.20.7`, `tsx@4.23.15`, `vitest@5.1.0`, `eslint@10.15.0`, `typescript-eslint@8.75.0`, `globals@17.14.0`. Dodaj skripte `dev`, `build`, `start`, `lint`, `test`, `smoke` iz načrta. TypeScript konfiguriraj za strogi NodeNext ESM, izhod `dist/`; ESLint za TypeScript in Node. Zaklenjeno datoteko ustvari z npm, nadaljnje namestitve izvajaj z `npm ci`.
- **Kriterij zaključka:** projekt se namesti iz lockfile, kompilator razreši uradni SDK v2, `package.json` ne vsebuje v1 paketa `@modelcontextprotocol/sdk` ali nepotrebnih odvisnosti.
- **Preverjanje:** `npm ci`, preverjanje nameščenih različic brez izpisa okoljskih spremenljivk, `npm run build` in `npm run lint`, ko obstaja vhodna koda.
- **Odvisnosti:** nobene.

## 2. Varna konfiguracija

- **Stanje:** zaključeno; konfiguracijski testi so zajeti v uporabnikovem lokalnem rezultatu 44/44. Uporabnik je posebej potrdil, da `.env.example` vsebuje samo vzorčni lokalni URL in prazni vrednosti za e-naslov ter geslo. Agent vsebine zaradi omejitve dostopa ni neodvisno pregledal.
- **Datoteke:** `mcp-server/src/config.ts`, `mcp-server/.env.example`.
- **Implementacija:** iz `process.env` z Zod preveri `TASTENEST_API_URL`, `TASTENEST_AGENT_EMAIL` in `TASTENEST_AGENT_PASSWORD`. URL mora kazati na `/api`, uporabljati HTTPS ali lokalni HTTP in ne sme vsebovati vdelanih poverilnic, query ali fragmenta. Ob napaki sporoči samo ime neveljavne nastavitve in razlog, ne njene vrednosti. `.env.example` naj vsebuje nenevaren lokalni URL in prazni vrednosti za račun; izvajalna koda naj sama ne odpira `.env`.
- **Kriterij zaključka:** manjkajoča ali neveljavna nastavitev ustavi zagon brez razkritja e-naslova, gesla ali URL z morebitnimi poverilnicami; dejanske skrivnosti niso v repozitoriju.
- **Preverjanje:** enotsko preveri veljavne in neveljavne konfiguracije ter preglej vzorčno datoteko za skrivnosti; pri preverjanju ne izpisuj dejanskih vrednosti.
- **Odvisnosti:** naloga 1.

## 3. REST API odjemalec in prijava

- **Stanje:** zaključeno glede na uporabnikovo potrditev uspešnih lint, build in 44/44 enotskih testov v njegovem lokalnem terminalu, ki vključujejo REST odjemalca, prijavo in ponovno prijavo.
- **Datoteke:** `mcp-server/src/api.ts`.
- **Implementacija:** uporabi vgrajeni `fetch`, `URLSearchParams`, fiksne API poti in časovno omejitev. Prijava pošlje `{ email, password }` na `POST /api/auth/login` in preveri odgovor `{ token, user }` z `user.role === 'USER'`. JWT hrani samo v zasebnem stanju procesa in ga za zaščitene klice pošlje v `Authorization: Bearer`. Po `401` ga pobriši, dovoli **največ eno** ponovno prijavo in ponovitev istega klica; po drugem `401` vrni napako. Po omrežni napaki pisalnega klica ne ponavljaj samodejno. `204` obravnavaj brez razčlenjevanja JSON. Preveri pričakovane oblike uspešnih odgovorov in prevedi `400/401/403/404/409/5xx`, neveljaven JSON, časovno omejitev in nedosegljiv API v varne, razumljive napake. Nikoli ne izpisuj ali vračaj gesla, JWT, glave Authorization ali surovega telesa napake.
- **Kriterij zaključka:** odjemalec pravilno kliče obstoječi API; pisalne metode spreminjajo samo povezave računa iz preverjenega JWT in ne sprejemajo `userId` ali poljubnega URL.
- **Preverjanje:** enotski testi iz naloge 8 z nadomestnim `fetch`, vključno s štetjem poskusov prijave in zahteve.
- **Odvisnosti:** nalogi 1 in 2.

## 4. Bralni orodji

- **Stanje:** zaključeno; poleg enotskih testov sta bila prek Codex MCP dejansko poklicana `search_recipes` (3 objavljeni recepti) in `list_favorites` (prazen seznam).
- **Datoteke:** `mcp-server/src/server.ts`.
- **Implementacija:** registriraj `search_recipes` in `list_favorites` z `McpServer.registerTool`, jasnima opisoma in strogima Zod shemama iz `zod/v4`. `search_recipes` sprejme neobvezne `q` (trim, največ 100 znakov), `ingredientId`/`categoryId` (UUID) in `maxPrepMinutes` (celo število ≥ 0), nato kliče `GET /api/recipes`. `list_favorites` sprejme samo prazen objekt in kliče zaščiteni `GET /api/recipes/favorites`. Uspeh vrne kratek besedilni povzetek in `structuredContent: { recipes }`, tudi za prazen seznam. API napako vrni kot MCP rezultat z `isError: true`.
- **Kriterij zaključka:** obe orodji sta odkriti prek MCP, vhodna validacija teče pred HTTP klicem, `list_favorites` bere le agentni račun.
- **Preverjanje:** testi `listTools`/`callTool` iz naloge 8; preveri pošiljanje filtrov, prazen rezultat, neveljavne argumente in API napako.
- **Odvisnosti:** nalogi 1 in 3.

## 5. Pisalni orodji

- **Stanje:** zaključeno glede na uporabnikovo potrditev dejanskega pisalnega smoke preizkusa prek stdio MCP: obe pisalni orodji sta uspeli, začetno stanje priljubljenih pa je bilo obnovljeno in preverjeno.
- **Datoteke:** `mcp-server/src/server.ts`.
- **Implementacija:** registriraj `add_favorite` in `remove_favorite` z obveznim `recipeId: UUID` in strogima Zod shemama. Prvo kliče `POST /api/recipes/:id/favorite`, sprejme `200/201` z `{ isFavorite: true }`; drugo kliče `DELETE /api/recipes/:id/favorite`, sprejme `204` brez telesa. `recipeId` kodiraj kot en segment poti. Uspeh vrne besedilo in `structuredContent` s stanjem, napako pa `isError: true`; pri nedoločenem izidu omrežne napake ne trdi, da je sprememba uspela. Orodji ne sprejemata `userId`, JWT ali drugih ciljnih računov.
- **Kriterij zaključka:** orodji sta odkriti prek MCP, ponovitve sledijo pravilom API, skritega recepta ni mogoče dodati, spremembe so omejene na agentni račun.
- **Preverjanje:** testi iz naloge 8 za `200/201/204`, `404`, `409`, neveljaven UUID, brez podvojenih poskusov pisanja po omrežni napaki; dejanski učinek preveri šele v nalogi 9.
- **Odvisnosti:** naloge 1, 3 in 4.

## 6. Resource podatkovnega modela

- **Stanje:** zaključeno; uporabnik je potrdil uspešen `readResource` prek dejanskega stdio MCP odjemalca in 44/44 lokalnih enotskih testov.
- **Datoteke:** `mcp-server/src/data-model.ts`, `mcp-server/src/server.ts`.
- **Implementacija:** registriraj statični `tastenest://data-model` z `registerResource` in `mimeType: text/markdown`. Vsebina naj pojasni povezave `User`, `Recipe`, `Category`, `Ingredient`, `Favorite`, enoličnost `(userId, recipeId)`, statusa recepta, filtre, povzetek recepta in pravice `USER`. Ne vključuj živih podatkov, e-naslovov ali skrivnosti.
- **Kriterij zaključka:** `resources/list` oglašuje URI, `resources/read` vrne uporaben kontekst pod istim URI.
- **Preverjanje:** preberi resource z MCP odjemalcem v testu iz naloge 8 in preveri ključna pravila ter odsotnost osebnih podatkov.
- **Odvisnosti:** naloga 4; podatkovni model in specifikacija sta že na voljo.

## 7. Zagon prek stdio

- **Stanje:** zaključeno; uporabnik je potrdil dejansko inicializacijo stdio odjemalca, `listTools`, `listResources` in `readResource` ter uspešen build.
- **Datoteke:** `mcp-server/src/index.ts`, `mcp-server/src/server.ts`.
- **Implementacija:** sestavi konfiguracijo, API odjemalca in `McpServer`, nato uporabi uradni `serveStdio` iz `@modelcontextprotocol/server/stdio`. `stdout` rezerviraj izključno za MCP protokol. Kratka diagnostična sporočila in napake zagona gredo na `stderr`, brez poverilnic, JWT, celotnih HTTP zahtev ali odgovorov.
- **Kriterij zaključka:** `npm run build` ustvari `dist/index.js`, MCP odjemalec se poveže in inicializira; diagnostični izpis ne pokvari stdio toka.
- **Preverjanje:** dejanska inicializacija prek `StdioClientTransport` iz naloge 9; preveri uspešen `listTools` in `listResources`.
- **Odvisnosti:** naloge 1–6.

## 8. Enotski testi

- **Stanje:** zaključeno; uporabnik je v svojem lokalnem terminalu potrdil `npm run lint`, `npm run build` in `npm test` (44/44), vključno s testi varne obnove v `tests/smoke-write.test.ts`.
- **Datoteke:** `mcp-server/tests/api.test.ts`, `mcp-server/tests/server.test.ts`, `mcp-server/tests/smoke-write.test.ts`; po potrebi posodobitev testabilnih funkcij v `mcp-server/src/api.ts`, `mcp-server/src/server.ts` in `mcp-server/src/config.ts` brez dodatnih abstrakcij.
- **Implementacija:** v `api.test.ts` nadomesti `fetch` in preveri prijavo, pravilno uporabo JWT, eno ponovno prijavo po `401`, ustavitev po drugem `401`, `403`, `404`, `409`, `5xx`, neveljaven JSON/obliko, nedosegljiv backend, timeout in neponavljanje pisanja ob neznanem izidu. Preveri, da napake in diagnostični izpisi ne vsebujejo gesla ali JWT. V `server.test.ts` uporabi dejanski SDK `Client` in `InMemoryTransport.createLinkedPair()` z nadomestnim API odjemalcem; preveri vsa štiri orodja, njihove rezultate, resource ter zavrnitev neveljavnih/dodatnih argumentov brez klica API. Po testih zapri povezave in očisti nadomestke. Testi ne uporabljajo produkcijskega API ali baze.
- **Kriterij zaključka:** testi pokrijejo zahtevane uspešne in neuspešne poteke ter varovanje skrivnosti, `npm test` je uspešen.
- **Preverjanje:** `npm test` in `npm run lint` v `mcp-server/`; preglej, da testni izpis ne vsebuje skrivnosti.
- **Odvisnosti:** naloge 1–7. Pri pisanju testov upoštevaj projektni skill `write-tests` za preverjanje vedenja in čiščenje nadomestkov.

## 9. Integracijski preizkus z dejanskim MCP odjemalcem

- **Stanje:** zaključeno po uporabnikovem poročilu o dejanskem stdio MCP preizkusu: štiri odkrita orodja, uspešna `listResources`/`readResource`, `search_recipes` (3 recepti), uspešni pisalni orodji ter obnovljeno in preverjeno začetno stanje priljubljenih.
- **Datoteke:** `mcp-server/scripts/smoke-client.ts`, `mcp-server/scripts/smoke-write.ts`; po potrebi razlaga postopka v `mcp-server/README.md`.
- **Implementacija:** z uradnim `@modelcontextprotocol/client` in `StdioClientTransport` zaženi prevedeni `dist/index.js`, inicializiraj povezavo, izvedi `listTools`, `listResources` in `readResource`, nato vsaj en dejanski bralni klic (`search_recipes`/`list_favorites`) in en pisalni klic (`add_favorite`, zatem `remove_favorite`). Izid preveri s ponovnim `list_favorites`. Testni `recipeId` je podan ob zagonu; nič ni vpisano v kodo.
- **Predpogoj za pisalni preizkus:** pred zagonom potrdi lokalni testni API in namensko testno okolje/bazo, aktiven ločen račun `USER` ter objavljen testni recept. Preveri, da konfiguracija ne kaže na produkcijski API. Dokler katerikoli pogoj ni potrjen, se pisalni klici **ne izvedejo**; lahko se opravi samo varno bralno preverjanje. Geslo in JWT se ne izpisujeta.
- **Ohranitev stanja:** pred `POST` preveri začetni seznam. Če je recept že priljubljen, pisalni preizkus ustavi brez spremembe. Sicer ga dodaj, preveri prisotnost, v `finally` poskusi odstranitev in preveri vrnitev v začetno stanje. Če je izid `POST` zaradi omrežja nejasen, pred zaključkom preveri stanje in zabeleži, ali je bila obnova potrjena; ne razglasi uspeha ob nejasnem izidu.
- **Kriterij zaključka:** najmanj eno bralno in eno pisalno orodje delujeta prek dejanskega MCP protokola ter vplivata le na podatke testnega agentnega računa; začetno stanje je obnovljeno ali je izrecno zabeleženo, zakaj ga ni bilo mogoče potrditi.
- **Preverjanje:** `npm run build`, nato `npm run smoke` za metapodatke, `npm run smoke -- --read --confirm-local-user` za lokalni bralni klic in `npm run smoke -- --write <testni-recipeId> --confirm-local-user --confirm-test-environment --confirm-dedicated-user` šele v potrjenem testnem okolju; preveri MCP rezultate in končni seznam brez izpisa skrivnosti.
- **Odvisnosti:** naloge 1–8 in potrjeno testno okolje z namenskim računom ter receptom.

## 10. Uporabniška dokumentacija

- **Stanje:** zaključeno glede dokumentacije in uporabe Codex MCP; Codex je prepoznal strežnik `tastenest` ter dejansko poklical `search_recipes` in `list_favorites`. Uporabnik je potrdil vsebino `.env.example` v okviru naloge 2.
- **Datoteke:** `mcp-server/README.md`, `mcp-server/.env.example` (vsebina iz naloge 2).
- **Implementacija:** opiši Node.js 22+, `npm ci`, konfiguracijo treh okoljskih spremenljivk, `npm run dev`, `npm run build`/`npm start`, primer konfiguracije Codex MCP z ukazom `node`, absolutno potjo do `dist/index.js` in posredovanimi spremenljivkami okolja. Dokumentiraj štiri orodja z argumenti, resource, primer iskanja in dodajanja priljubljenega, `npm test`/`npm run smoke` ter varnostne omejitve. Primeri ne vsebujejo dejanskega gesla ali JWT; za oddaljen API zahtevaj HTTPS.
- **Kriterij zaključka:** nov uporabnik lahko nastavi lokalnega MCP odjemalca in razume, katere podatke orodji za pisanje spreminjata.
- **Preverjanje:** sledi navodilom na lokalnem testnem okolju, preglej ukaze in povezave ter potrdi, da primer Codex MCP ne izpisuje skrivnosti v dnevnik ali stdout.
- **Odvisnosti:** naloge 1–7; primer dejanskega preverjanja dopolni po nalogi 9.

## 11. Končna preverjanja in priprava ločenega PR

- **Stanje:** zaključeno; končni pregled kode, dokumentacije, lockfile in obsega nesledenih datotek je opravljen. Uporabnik je potrdil lokalni `npm ci`, lint, build, 44/44 testov, stdio smoke, bralni klic, pisalni smoke z obnovljenim stanjem in neposredna bralna klica v Codex. Agent ukazov npm v svojem okolju ni mogel izvesti, ker je `npm` blokiran; zato tudi lint in testov frontenda ter backenda ni mogel ponoviti. Git kaže samo dovoljene nove datoteke; `git diff --check` ne zajame nesledenih datotek, ločen pregled 19 dostopnih datotek pa ni našel končnih presledkov ali vzorcev ključev/JWT. Vsebino `.env.example` je potrdil uporabnik, agent pa je zaradi omejitve dostopa ni neodvisno pregledal. Commit, push in PR niso bili izvedeni.

- **Datoteke:** pregled `mcp-server/**` in `docs/specs/003-tastenest-mcp-server/{spec,plan,tasks}.md`; brez drugih sprememb.
- **Implementacija:** preveri skladnost izvedbe s specifikacijo in načrtom, lockfile, preprostost kode, pravice agentnega računa, varnost skrivnosti ter odsotnost sprememb v backendu, frontendu, shemi, migracijah in CI/CD. V `mcp-server/` izvedi `npm ci`, `npm run lint`, `npm run build`, `npm test` in, ob potrjenih predpogojih, smoke iz naloge 9. Po `AGENTS.md` izvedi tudi lint in teste v `frontend/` ter `backend/`; pred backend testi varno potrdi, da efektivni `TEST_DATABASE_URL` v istem procesnem okolju kaže na lokalno `tastenest_test`, brez izpisa URL ali gesla. Če cilja ni mogoče potrditi, backend testov ne zaganjaj. Zapiši rezultate in omejitve ter pripravi povzetek sprememb za **ločeni** Pull Request.
- **Kriterij zaključka:** vse izvedljive preveritve uspejo, neizvedljive so navedene z razlogom, pregled kaže samo dovoljene datoteke in pripravljeno je jasno besedilo za PR.
- **Preverjanje:** pregled seznama spremenjenih datotek in rezultatov ukazov; preveri tudi, da `stdout` strežnika ostaja MCP tok in da v diffu ter dnevnikih ni skrivnosti.
- **Odvisnosti:** naloge 1–10. `git commit`, `git push` in ustvarjanje Pull Requesta se brez nove izrecne potrditve uporabnika ne izvajajo.
