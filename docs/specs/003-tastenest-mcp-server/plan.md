# TasteNest MCP strežnik – tehnični načrt

## Izhodišče in odločitev o SDK

Načrt izvaja [specifikacijo](spec.md) kot samostojen paket `mcp-server/`, ki kliče obstoječi REST API. Backend, frontend, Prisma shema, migracije in CI/CD ostanejo nedotaknjeni. V kodi je preverjeno: `POST /api/auth/login` vrne `{ token, user }`; `GET /api/recipes` in `GET /api/recipes/favorites` vrneta `{ recipes }`; `POST /api/recipes/:id/favorite` vrne `201` ali `200` in `{ isFavorite: true }`; `DELETE` iste poti vrne `204` brez telesa. Backend vloge in lastništvo priljubljenih določa iz JWT.

Uradni [repozitorij SDK](https://github.com/modelcontextprotocol/typescript-sdk) označuje v2 kot stabilno vejo. [Seznam izdaj](https://github.com/modelcontextprotocol/typescript-sdk/releases) na dan priprave načrta kaže **2.4.0** kot zadnjo stabilno izdajo za `@modelcontextprotocol/server` in `@modelcontextprotocol/client`. Načrt uporablja dokumentirane API v2: `McpServer`, `registerTool`, `registerResource`, `serveStdio`, `Client` in `StdioClientTransport`; API v1 `@modelcontextprotocol/sdk` se ne uporabi. Ob dejanski namestitvi se preverita uspešen uvoz obeh paketov in zaklenjena različica v `package-lock.json`. Viri: [prvi strežnik](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/get-started/first-server.md), [prvi odjemalec](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/get-started/first-client.md), [viri](https://ts.sdk.modelcontextprotocol.io/v2/servers/resources.html), [testiranje](https://ts.sdk.modelcontextprotocol.io/v2/testing.html).

## Predvidene datoteke in odgovornosti

```text
mcp-server/
├── package.json              # Samostojen paket, odvisnosti in skripte
├── package-lock.json         # Zaklenjene različice za npm ci
├── tsconfig.json             # Stroga kompilacija TypeScript v dist/
├── eslint.config.mjs         # ESLint za TypeScript in Node.js
├── .env.example              # Samo imena nastavitev in nenevarni zgledi
├── README.md                 # Namestitev, Codex MCP, uporaba in varnost
├── src/
│   ├── index.ts              # Zagon procesa in serveStdio
│   ├── config.ts             # Branje in preverjanje process.env
│   ├── api.ts                # fetch, prijava, JWT v pomnilniku, REST napake
│   ├── server.ts             # McpServer, štiri orodja, en resource
│   └── data-model.ts         # Statična varna vsebina resource
├── tests/
│   ├── api.test.ts           # Odjemalec REST in avtentikacija
│   └── server.test.ts        # MCP orodja, Zod, resource in napake
└── scripts/
    └── smoke-client.ts       # Dejanski stdio MCP odjemalec za preverjanje
```

`dist/` in `node_modules/` ostaneta generirana in prezrta po obstoječem korenskem `.gitignore`. Dodatnih ogrodij, razredov, vmesnikov, baze ali zunanjih storitev ne uvajamo. `api.ts` izvozi preprosto tovarniško funkcijo z zaprtim stanjem žetona; `server.ts` dobi API funkcije kot argument, da je testiranje mogoče brez žive baze.

**Točen obseg prihodnjih sprememb:** dodajo se samo zgoraj navedene datoteke v `mcp-server/`; obstoječe datoteke se ne spreminjajo. V tem koraku se doda samo ta `plan.md`.

## Odvisnosti, namestitev in ukazi

`package.json`: `private: true`, `type: "module"`, `engines.node: ">=22"`. Vrednosti odvisnosti so brez `^` ali `~`, ob implementaciji pa `npm install` ustvari `package-lock.json`; nadaljnje namestitve uporabljajo `npm ci` v `mcp-server/`.

| Vrsta | Paket | Načrtovana različica | Raba |
|---|---|---:|---|
| runtime | `@modelcontextprotocol/server` | `2.4.0` | Strežnik in stdio |
| runtime | `zod` | `4.6.7` | Vhodne in konfiguracijske sheme; enaka izdaja kot v backend paketu |
| dev | `@modelcontextprotocol/client` | `2.4.0` | Dejanski MCP testni odjemalec |
| dev | `typescript` | `5.9.3` | Prevajanje in preverjanje tipov |
| dev | `@types/node` | `22.20.7` | Tipi Node.js 22 |
| dev | `tsx` | `4.23.15` | Razvojni zagon in smoke odjemalec |
| dev | `vitest` | `5.1.0` | Testi; enaka različica kot v obstoječih paketih |
| dev | `eslint` | `10.15.0` | Lint; enaka različica kot v obstoječih paketih |
| dev | `typescript-eslint` | `8.75.0` | ESLint pravila in razčlenjevalnik TypeScript |
| dev | `globals` | `17.14.0` | Node.js globalna imena v ESLint |

`typescript-eslint` podpira TypeScript pod `6.1` in ESLint 10, zato je načrtovani par z `typescript@5.9.3` skladen z njegovimi [objavljenimi mejami](https://typescript-eslint.io/users/dependency-versions/). Odjemalec SDK je razvojna odvisnost, saj ga produkcijski stdio strežnik ne uvaža. `fetch`, `URL` in `AbortSignal.timeout` so vgrajeni v Node.js; `dotenv`, `axios` in HTTP ogrodje niso potrebni.

`tsconfig.json`: `target: ES2022`, `module` in `moduleResolution: NodeNext`, `rootDir: src`, `outDir: dist`, `strict: true`, `esModuleInterop: true`, `skipLibCheck: true`, `types: ["node"]`, `include: ["src/**/*.ts"]`. Relativni uvozi TypeScript uporabljajo končnico `.js`, da prevedeni ESM deluje v Node. Teste izvaja Vitest neposredno iz `tests/` in se ne vključijo v `dist/`.

| Skripta | Ukaz v `mcp-server/` | Namen |
|---|---|---|
| `dev` | `tsx watch src/index.ts` | Lokalni razvojni stdio proces |
| `build` | `tsc -p tsconfig.json` | Prevod v `dist/` |
| `start` | `node dist/index.js` | Zagon za MCP gostitelja |
| `lint` | `eslint . && tsc -p tsconfig.json --noEmit` | Slog in tipi |
| `test` | `vitest run` | Enotski testi brez baze |
| `smoke` | `tsx scripts/smoke-client.ts` | Dejanski stdio MCP klici po gradnji |

`eslint.config.mjs` uporabi priporočena pravila `typescript-eslint` in Node globalna imena ter izključi `dist/`. `npm run smoke` potrebuje delujoč lokalni API in namenske poverilnice; `npm test` ne.

## Inicializacija in resource

`src/index.ts` prebere konfiguracijo, ustvari `api` in pokliče `serveStdio(() => createServer(api))` iz `@modelcontextprotocol/server/stdio`. `createServer` v `server.ts` ustvari `new McpServer({ name: 'tastenest', version: '1.0.0' })`, registrira štiri orodja in statični resource ter vrne strežnik. Zagon ne kliče REST API, dokler orodje ne potrebuje podatkov. `stdout` se uporablja samo za MCP; morebitna kratka diagnostika gre na `stderr` in ne vsebuje nastavitev ali odgovorov API.

`registerResource('data-model', 'tastenest://data-model', { title, description, mimeType: 'text/markdown' }, async uri => ({ contents: [{ uri: uri.href, mimeType: 'text/markdown', text: DATA_MODEL }] }))`. `DATA_MODEL` v `data-model.ts` povzame `User`, `Recipe`, `Category`, `Ingredient`, `Favorite`, par `(userId, recipeId)`, statusa `PUBLISHED`/`HIDDEN`, filtre ter pravilo, da `USER` vidi in spreminja le svoje priljubljene. Ne vsebuje živih vrstic baze, e-naslovov ali skrivnosti.

## Orodja in validacija

Vsako orodje dobi opis v naravnem jeziku in `inputSchema` kot `z.strictObject(...)` iz `zod/v4`. SDK preveri argumente pred handlerjem. Pri napaki API handler vrne `{ content: [{ type: 'text', text: varnoSporocilo }], isError: true }`; pri uspehu en besedilni blok z razumljivim povzetkom in `structuredContent` z navedenimi podatki. Neznana polja, napačni tipi ali neveljavni UUID ne povzročijo HTTP klica.

| Orodje | Namen in Zod argumenti | API klic | Uspešen MCP rezultat | Napake |
|---|---|---|---|---|
| `search_recipes` | Poišče objavljene recepte. `q?: string` z `trim`, največ 100 znakov; `ingredientId?: uuid`, `categoryId?: uuid`, `maxPrepMinutes?: int >= 0`. Prazni/nepodani filtri se izpustijo. | `GET /api/recipes` s `URLSearchParams` | `structuredContent: { recipes }`, besedilo s številom in kratkim seznamom naslovov/ID; prazen seznam je uspeh. | `400` ali nepričakovan odgovor → `isError`. |
| `list_favorites` | Prebere objavljene priljubljene agentnega računa. Strogo prazen objekt. | `GET /api/recipes/favorites` z Bearer JWT | `structuredContent: { recipes }`, besedilo s številom in naslovi/ID. | `401` → ena ponovna prijava; `403` → zavrnjena vloga; druge API/omrežne napake → `isError`. |
| `add_favorite` | Doda objavljen recept. `recipeId: uuid`. | `POST /api/recipes/:id/favorite` z Bearer JWT, brez telesa | `200` ali `201`, `structuredContent: { isFavorite: true }`; besedilo pove, ali je recept med priljubljenimi. | `404` pomeni neobstoječ/skrit recept; `409` konflikt; `401/403` in omrežne napake kot zgoraj. |
| `remove_favorite` | Odstrani svojo povezavo. `recipeId: uuid`. | `DELETE /api/recipes/:id/favorite` z Bearer JWT, brez telesa | `204` se ne razčlenjuje kot JSON; `structuredContent: { isFavorite: false }`, besedilo potrdi odstranitev tudi pri ponovitvi. | `401/403` in omrežne napake kot zgoraj; pri nejasnem izidu brez trditve o uspehu. |

`structuredContent` je preprost objekt, enak ali neposredno izpeljan iz preverjenega API odgovora. `list_favorites`, `add_favorite` in `remove_favorite` nikjer ne sprejmejo `userId`. `recipeId` se kodira z `encodeURIComponent` kot en segment poti. Besedilni povzetek ostane kratek, tudi če API vrne veliko receptov; celotni seznam je v strukturiranem rezultatu.

## REST odjemalec in avtentikacija

`config.ts` iz `process.env` z Zod prebere `TASTENEST_API_URL`, `TASTENEST_AGENT_EMAIL` in `TASTENEST_AGENT_PASSWORD`. URL mora imeti protokol `https:` ali lokalni `http:`, pot `/api`, brez uporabniškega imena, gesla, query ali fragmenta. Manjkajoče/napačne nastavitve povzročijo napako z imenom polja, brez izpisa vrednosti. Dejanske poverilnice se posredujejo prek okolja gostiteljskega procesa; `src/index.ts` ne bere `.env`. Prihodnja `.env.example` vsebuje samo nenevarni lokalni URL in prazni vrednosti za e-naslov ter geslo; korenski `.gitignore` že izključuje dejanske `.env` datoteke.

`api.ts` uporablja vgrajeni `fetch` z omejitvijo časa prek `AbortSignal.timeout`, fiksnimi potmi in `Accept: application/json`. `POST /api/auth/login` pošlje `{ email, password }` kot JSON; pred uporabo preveri, da ima odgovor neprazen `token` in `user.role === 'USER'`. JWT je zasebna spremenljivka zaprtja v procesu, nikoli konfiguracijska datoteka. Za zaščitene zahteve doda `Authorization: Bearer <JWT>`. Po `401` pobriše žeton, se enkrat ponovno prijavi in ponovi zahtevo; nadaljnji `401` vrne napako. Backend na vsaki zahtevi preverja aktivnost in trenutno vlogo. Na `403` ni ponovnega poskusa. Omrežne prekinitve po pisalni zahtevi se ne ponavljajo samodejno, saj je izid lahko neznan; sporočilo priporoči preverjanje stanja prek obstoječega `GET /api/recipes/:id/favorite`, če je recept še objavljen.

Odjemalec obravnava `204` brez branja telesa. Pri drugih uspehih varno razčleni JSON in preveri pričakovani vrhnji objekt (`recipes`, `isFavorite` ali prijavni `token`/`user`); neveljaven JSON ali nepričakovana oblika je razumljiva napaka. Za `400`, `401`, `403`, `404`, `409` uporabi HTTP status in varno sporočilo iz `{ error: { message, details? } }`; pri `5xx`, neveljavnem telesu ali omrežni napaki uporabi generično sporočilo. Nikoli ne vrne ali izpiše gesla, JWT, glave Authorization, celotne zahteve ali surovega telesa napake.

## Testiranje in preverjanje

- `tests/api.test.ts`: nadomestni `fetch` preveri prijavni JSON, `Bearer` glavo brez izpisa žetona, pravilne poti in query parametre, `200/201/204`, enkratno ponovno prijavo po `401`, zavrnjeno vlogo, `400/403/404/409/5xx`, neveljaven JSON, prekinitev/časovno omejitev ter prepoved samodejnega ponavljanja pisanja po omrežni napaki. Nobena enota ne potrebuje baze.
- `tests/server.test.ts`: `createServer` z nadomestnim API odjemalcem in uradnim MCP `Client` prek `InMemoryTransport.createLinkedPair()` preveri odkritje štirih orodij, branje resource, uspešne bralne in pisalne rezultate, `isError` pri API napaki ter Zod zavrnitev neveljavnih in dodatnih argumentov **pred** klicem API. Povezavo se po testu zapre. Ta način je opisan v uradni [dokumentaciji testiranja](https://ts.sdk.modelcontextprotocol.io/v2/testing.html).
- `scripts/smoke-client.ts`: po `npm run build` uporabi `Client` in `StdioClientTransport` iz `@modelcontextprotocol/client`, zažene `node dist/index.js`, opravi inicializacijo, `listTools`, `listResources` in `readResource`, nato dejansko pokliče vsaj eno bralno (`search_recipes` ali `list_favorites`) in eno pisalno orodje (`add_favorite`, nato `remove_favorite`). Klici tečejo skozi MCP, ne neposredno v HTTP ali funkcije. Skripta preveri `isError`, ID znanega objavljenega recepta in spremembo seznama priljubljenih; po koncu zapre odjemalca. ID testnega recepta je vhodni argument skripte, ne vrednost v kodi.
- Pisalni smoke se izvaja samo z namenskim lokalnim/testnim računom `USER` in znanim receptom. Pred dodajanjem se prebere začetno stanje; če je recept že priljubljen, se pisalni smoke ustavi brez spreminjanja obstoječe povezave. Po dodajanju se preveri seznam, po odstranitvi pa vrnitev v začetno stanje. Ker gre za dejanski zapis, se uporablja izolirana testna baza ali namenski razvojni račun, nikoli produkcijski račun. Pri samostojnih backend testih se posebej upošteva preverjanje `TEST_DATABASE_URL` iz `AGENTS.md` in projektnega skilla `write-tests`.
- Po implementaciji: `npm ci`, `npm run lint`, `npm run build`, `npm test` v `mcp-server/`; v skladu z `AGENTS.md` tudi `npm run lint` in `npm test` v `frontend/` in `backend/` (backend teste le po varni potrditvi namenske lokalne testne baze). Frontend build je potreben samo ob spremembi frontenda, ki je ta načrt ne predvideva. Neuspešen ukaz in razlog se zabeležita.

## Dokumentacija za uporabnika

`mcp-server/README.md` bo vseboval zahteve (Node.js 22+, delujoč TasteNest API), `npm ci`, `npm run build`, `npm start`/`npm run dev`, pomen treh okoljskih spremenljivk in pripravo ločenega `USER` računa brez objave gesla. Vključeval bo primer konfiguracije Codex MCP s `command: node`, absolutno potjo do `dist/index.js` in posredovanimi spremenljivkami okolja, seznam štirih orodij in argumentov, URI resource, primer iskanja in dodajanja priljubljenega, ukaze za lint/test/smoke ter omejitve: lokalni stdio, samo agentni priljubljeni, `stdout` za protokol, skrivnosti samo v okolju, HTTPS za oddaljeni API.

## Odprta preverjanja ob implementaciji

Pred namestitvijo se ponovno potrdi, da je `2.4.0` še zadnja stabilna izdaja uradnega SDK; če se izda novejša stabilna v2, se v `package.json` zapiše takratna izdaja in preveri API ter združljivost. Dejanski smoke zahteva dosegljiv lokalni API, ločen račun `USER` in znan objavljen recept; njihove vrednosti niso del tega načrta ali repozitorija.
