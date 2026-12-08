# TasteNest MCP strežnik

Lokalni MCP strežnik poveže MCP odjemalca z obstoječim REST API TasteNest. Uporablja uradni TypeScript SDK v2 in stdio transport. Štirje MCP klici uporabljajo enoten REST odjemalec; ta prijavi namenski račun `USER` in hrani JWT samo v pomnilniku procesa. Backend določa pravice in lastništvo priljubljenih povezav.

## Namestitev in konfiguracija

Potrebujete Node.js 22 ali novejši in zgrajen ter dosegljiv TasteNest backend. V mapi `mcp-server/` izvedite:

```sh
npm ci
npm run build
```

V okolju procesa nastavite naslednje spremenljivke. Vzorčna `mcp-server/.env.example` je samo predloga. Strežnik pri običajnem zagonu (`npm start`, `npm run dev`, Codex) `.env` ne nalaga samodejno. Razvojni ukaz `npm run smoke` pa z vgrajeno možnostjo Node.js naloži lokalno `mcp-server/.env`, če ta obstaja. Za ta ukaz potrebujete Node.js 22.9 ali novejši.

| Spremenljivka | Pomen |
| --- | --- |
| `TASTENEST_API_URL` | Osnovni naslov API, ki se konča z `/api`, npr. `http://localhost:3000/api`; za oddaljen API je zahtevan HTTPS. |
| `TASTENEST_AGENT_EMAIL` | E-naslov ločenega, aktivnega računa z vlogo `USER`. |
| `TASTENEST_AGENT_PASSWORD` | Geslo tega računa. |

Vrednosti nastavite v svojem lokalnem okolju ali upravljalniku skrivnosti. Ne vpisujte jih v repozitorij, ukazno zgodovino ali Codex konfiguracijo. Strežnik ob prijavi preveri vlogo `USER`, pri zaščitenih zahtevah pošilja `Authorization: Bearer` in po `401` poskusi največ eno ponovno prijavo. Omrežna napaka pri pisanju lahko pomeni neznan izid; pred ponovitvijo preverite priljubljene.

## Zagon in Codex

Za ročni zagon uporabite `npm start` po gradnji. Za razvoj je na voljo `npm run dev`. `stdout` je rezerviran izključno za MCP protokol; diagnostika gre na `stderr` brez poverilnic ali žetona.

Za registracijo v Codex CLI najprej v `mcp-server/` preverite obstoječe vnose in gradnjo. Če vnos `tastenest` še ne obstaja, ga dodajte z lokalno `.env` (ukaz shrani samo absolutni poti, ne vrednosti spremenljivk):

```sh
codex mcp list
npm run build
codex mcp add tastenest -- node --env-file="$PWD/.env" "$PWD/dist/index.js"
codex mcp list
```

Če `tastenest` že obstaja, pred spremembo preglejte njegov obstoječi vnos v svoji `~/.codex/config.toml`; ne ustvarite podvojenega vnosa. Node.js pri zagonu prebere lokalno `.env` in spremenljivke posreduje strežniku. Datoteka `.env` mora ostati lokalna in zunaj Gita. Če Codex ne najde `node`, v lokalnem vnosu uporabite absolutno pot, ki jo vrne `command -v node`.

Alternativno lahko v svoji `~/.codex/config.toml` nastavite stdio strežnik, če tri spremenljivke že obstajajo v okolju procesa Codex. Pot zamenjajte z absolutno potjo do tega projekta:

```toml
[mcp_servers.tastenest]
command = "node"
args = ["/absolutna/pot/do/TasteNest/mcp-server/dist/index.js"]
env_vars = ["TASTENEST_API_URL", "TASTENEST_AGENT_EMAIL", "TASTENEST_AGENT_PASSWORD"]
```

Codex nastavitvi `command`, `args` in `env_vars` ter ukaz `codex mcp add` za stdio opisuje [uradna dokumentacija](https://learn.chatgpt.com/docs/extend/mcp?surface=cli). Po spremembi konfiguracije ponovno zaženite Codex. V interaktivnem CLI preverite `/mcp` in prisotnost `search_recipes`, `list_favorites`, `add_favorite` ter `remove_favorite`. Nato zahtevajte samo klica `search_recipes` in `list_favorites`. Ne dodajajte dejanskih gesel v razdelek `env` konfiguracijske datoteke in za preverjanje povezave ne kličite pisalnih orodij.

## Orodja in resource

| Orodje | Argumenti | Učinek |
| --- | --- | --- |
| `search_recipes` | Neobvezni `q` (do 100 znakov), `ingredientId`/`categoryId` (UUID), `maxPrepMinutes` (celo število ≥ 0) | Bere objavljene recepte prek `GET /api/recipes`. |
| `list_favorites` | Prazen objekt `{}` | Bere objavljene priljubljene recepte prijavljenega računa prek `GET /api/recipes/favorites`. |
| `add_favorite` | `recipeId` (UUID) | **Piše:** doda objavljen recept med priljubljene prijavljenega agentnega računa prek `POST /api/recipes/:id/favorite`. |
| `remove_favorite` | `recipeId` (UUID) | **Piše:** odstrani priljubljeno povezavo prijavljenega agentnega računa prek `DELETE /api/recipes/:id/favorite`. |

Vsi argumenti so validirani z Zod pred REST klicem. Uspešen klic vrne besedilo in strukturiran rezultat; napaka vrne `isError: true` in varno sporočilo. Pisalni orodji ne sprejemata `userId`, zato ne moreta ciljati drugega računa.

Resource `tastenest://data-model` (`text/markdown`) opisuje `User`, `Recipe`, `Category`, `Ingredient`, `RecipeIngredient` in `Favorite`, statusa `PUBLISHED`/`HIDDEN`, filtre iskanja ter pravice agentnega računa. Gre za statičen opis brez živih osebnih podatkov.

Primer uporabe v MCP odjemalcu: pokličite `search_recipes` z `{ "q": "juha" }`, izberite objavljen recept in preberite njegov `id`. Klic `add_favorite` z `{ "recipeId": "<UUID objavljenega recepta>" }` spremeni priljubljene namenskega agentnega računa. Nato lahko stanje preverite z `list_favorites`. Dodajanje in odstranjevanje sta dejanski pisalni operaciji.

## Testi in dejanski MCP preizkus

Enotski testi uporabljajo nadomestni `fetch` oziroma SDK `InMemoryTransport` in ne potrebujejo baze:

```sh
npm run lint
npm run build
npm test
```

Smoke odjemalec uporablja uradni `Client` in `StdioClientTransport`; kot ločen proces zažene zgrajeni `dist/index.js`. `npm run smoke` naloži `.env`, če obstaja, vendar privzeti način vseeno uporabi samo nenevarne nadomestne nastavitve in preveri `listTools`, `listResources` ter `readResource` **brez prijave ali klicev API**:

```sh
npm run build
npm run smoke
```

Po potrditvi, da `TASTENEST_API_URL` kaže na lokalni razvojni API in da so poverilnice ločenega testnega računa `USER` nastavljene v lokalni `.env` ali že v okolju procesa, lahko preizkusite bralno orodje `search_recipes`. Node.js da prednost že nastavljenim okoljskim spremenljivkam pred vrednostmi iz `.env`; preverite, da ne kažejo na drug API.

```sh
npm run smoke -- --read --confirm-local-user
```

Pisalni preizkus zaženite **šele**, ko ste dodatno potrdili, da lokalni API uporablja namensko razvojno/testno bazo (in ni posrednik do produkcije), da poverilnice pripadajo ločenemu testnemu računu `USER` ter da imate UUID znanega objavljenega testnega recepta. Računa med preizkusom ne uporabljajte v drugi seji. Nikoli ga ne zaganjajte nad produkcijskim API ali produkcijskim računom:

```sh
npm run smoke -- --write <UUID-testnega-recepta> --confirm-local-user --confirm-test-environment --confirm-dedicated-user
```

Skripta pred pisanjem preveri, da je URL lokalen, da prijava vrne vlogo `USER`, da je recept v seznamu objavljenih in da še ni med priljubljenimi. Nato prek MCP izvede `add_favorite`, potrdi stanje z `list_favorites`, izvede `remove_favorite` in preveri, da je celoten seznam objavljenih priljubljenih spet enak začetnemu. Če je bil recept že priljubljen, pisalni preizkus ustavi brez spremembe. Ob nejasnem izidu najprej prebere stanje; pri kratki napaki branje enkrat ponovi. Odstranitev poskusi samo, če je recept potrjeno med priljubljenimi. Po neuspešni odstranitvi dovoli največ en popravljalni poskus, šele ko ponovno branje potrdi, da je povezava še prisotna. Če stanja ni mogoče prebrati ali obnoviti, preizkus ni uspešen in je potreben ročni pregled priljubljenih testnega računa. Ob prisilni prekinitvi procesa, nedosegljivem API ali spremembi statusa testnega recepta med preizkusom avtomatska obnova ni zagotovljena.

Lokalni naslov in potrditvene zastavice so varovalke skripte. Brez posebnega backend endpointa skripta ne more sama dokazati, katero bazo uporablja lokalni API ali ali je račun res namenski; to preverite pred pisalnim zagonom. Skripta ne izpisuje poverilnic ali JWT in ne spreminja drugih uporabniških podatkov.

## Potrjena preverjanja

- **Enotski testi:** uporabnik je v svojem lokalnem terminalu potrdil `npm run lint`, `npm run build` in `npm test` (44/44). Ti testi uporabljajo nadomestni `fetch` oziroma MCP povezavo v pomnilniku.
- **Smoke preizkus:** uporabnik je potrdil dejansko stdio povezavo, odkritje štirih orodij, branje resource in bralni klic. Pisalni smoke je uspešno izvedel obe pisalni orodji ter preveril obnovitev začetnega seznama priljubljenih.
- **Neposredna uporaba v Codex:** Codex je prepoznal MCP strežnik `tastenest` in dejansko poklical `search_recipes` (trije objavljeni recepti) ter `list_favorites` (prazen seznam). V tej seji Codex ni klical pisalnih orodij.
