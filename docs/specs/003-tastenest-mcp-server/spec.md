# TasteNest MCP strežnik – specifikacija

## Cilj in obseg

Lokalni MCP strežnik v prihodnji mapi `mcp-server/` omogoči MCP odjemalcu iskanje objavljenih receptov ter branje in spreminjanje priljubljenih receptov namenskega agentnega računa. Uporablja izključno obstoječi REST API TasteNest. Ta dokument določa zahtevano vedenje; implementacija, tehnični načrt in razčlenitev nalog sledijo pozneje.

Strežnik ne dodaja backend končnih točk, ne uporablja Prisma ali neposredne povezave do baze in ne spreminja frontenda, podatkovne sheme, migracij ali CI/CD. Ustvarjanje in urejanje receptov, upravljanje drugih računov ter dostop do tujih priljubljenih so zunaj obsega.

Podlaga: [podatkovni model](../../03-podatkovni-model.md), [obseg in pravila](../../02-funkcionalnosti-in-obseg.md), [US-07](../002-priljubljeni-recepti/spec.md), [arhitektura](../../04-arhitektura-in-tehnoloski-sklad.md), [ADR-0005](../../adr/0005-jwt-avtentikacija.md) in [ADR-0006](../../adr/0006-rest-api.md). Pred implementacijo se oblike odgovorov ponovno preverijo v kodi.

## Arhitektura in SDK

```text
MCP odjemalec ── lokalni stdio / MCP ──> mcp-server
                                            │ HTTPS ali lokalni HTTP / JSON
                                            ▼
                                       TasteNest REST API ──> PostgreSQL
```

- Strežnik je ločen proces Node.js 22+ z moduli ES. Uporabi trenutno stabilno **uradno različico SDK v2** `@modelcontextprotocol/server` in Zod v4; odvisnosti se ob implementaciji zaklenejo v `package-lock.json`. Ne uporablja v1 paketa `@modelcontextprotocol/sdk` ali njegovih primerov API.
- Orodja se registrirajo z `McpServer.registerTool`, opisom in `inputSchema` na osnovi Zod. Statični resource se registrira z `registerResource`. Lokalno povezavo streže `serveStdio` iz `@modelcontextprotocol/server/stdio` oziroma enakovreden uradni stdio transport v izbrani stabilni izdaji v2.
- `stdout` je namenjen samo protokolu MCP. Diagnostika gre na `stderr`, brez gesel, JWT, glave `Authorization` ali celotnih zahtev in odgovorov. Strežnik posreduje samo zahtevane API operacije; poslovna pravila, vloge in lastništvo uveljavlja backend.
- Osnovni naslov API-ja je konfiguriran prek `TASTENEST_API_URL` in vključuje `/api` (lokalno na primer `http://localhost:3000/api`). Sprejme se lokalni HTTP ali HTTPS. Pot do API je fiksna po posameznem orodju; argumenti nikoli ne določajo poljubnega naslova ali poti.

Uradni viri za izvedbo: [SDK v2 in paketi](https://github.com/modelcontextprotocol/typescript-sdk), [prvi strežnik in stdio](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/get-started/first-server.md), [orodja in resource](https://ts.sdk.modelcontextprotocol.io/v2/servers/resources.html), [prvi odjemalec](https://github.com/modelcontextprotocol/typescript-sdk/blob/main/docs/get-started/first-client.md).

## Orodja in povezave z obstoječim API

Vsi argumenti so objekt MCP in se preverijo z Zod **pred** HTTP klicem. Neznana polja se zavrnejo. Rezultati ohranijo pomen API odgovora; uspeh in napake se vrnejo kot razumljivo besedilo MCP, po potrebi tudi strukturirani podatki, brez skrivnosti.

| Orodje | Argumenti | REST zahteva | Uspešen rezultat |
|---|---|---|---|
| `search_recipes` | Neobvezni `q` (niz do 100 znakov), `ingredientId` (UUID), `categoryId` (UUID), `maxPrepMinutes` (celo število ≥ 0). Vsi filtri se združijo. | `GET /api/recipes` z istoimenskimi query parametri | `200`, `{ "recipes": [...] }`; samo `PUBLISHED` povzetki. Prazen seznam je veljaven rezultat. |
| `list_favorites` | Brez argumentov. | `GET /api/recipes/favorites` z JWT | `200`, `{ "recipes": [...] }`; samo objavljeni priljubljeni recepti agentnega računa. |
| `add_favorite` | Obvezni `recipeId` (UUID). | `POST /api/recipes/:id/favorite` z JWT | `201` za nov zapis ali `200` za že obstoječega; `{ "isFavorite": true }`. |
| `remove_favorite` | Obvezni `recipeId` (UUID). | `DELETE /api/recipes/:id/favorite` z JWT | `204` brez telesa, tudi pri ponovitvi ali če povezava ne obstaja. |

`GET /api/recipes` in `GET /api/recipes/favorites` vračata povzetke s polji `id`, `title`, `description`, `prepMinutes`, `baseServings`, `createdAt`, `author: { id, name }` in `category: { id, name }`. Filtri `ingredientId` in `categoryId` uporabljajo identifikatorje iz `GET /api/ingredients` in `GET /api/categories`; MVP orodje ju sprejme kot UUID, brez dodatnega orodja za katalog. API iskanje ne zahteva prijave, vendar strežnik za zaščitena orodja uporablja namenski račun.

MCP orodja ne sprejmejo `userId`, JWT, gesla ali dodatne HTTP poti. `recipeId` se kodira kot en sam segment poti. Pisalni orodji spreminjata samo povezave `Favorite` računa iz preverjenega JWT; `POST` ne sprejme skritega ali neobstoječega recepta (`404`), `DELETE` pa lahko odstrani tudi staro povezavo do pozneje skritega recepta.

## Resource `tastenest://data-model`

Statični, javno berljivi resource z vrsto `text/markdown` vsebuje kratek, uporaben povzetek za MCP odjemalca:

- entitete `User`, `Recipe`, `Category`, `Ingredient` in `Favorite` ter njihove pomembne povezave;
- `Favorite` je enoličen par `(userId, recipeId)`; priljubljeni pripadajo prijavljenemu računu;
- recept ima status `PUBLISHED` ali `HIDDEN`; iskanje in seznam priljubljenih vračata samo objavljene recepte;
- filtri iskanja, njihovi tipi in načini pridobivanja ID kategorije/sestavine;
- pomen polj povzetka recepta in omejitve `USER` pri priljubljenih.

Vsebina je dokumentacijski kontekst iz modela in API, brez gesel, žetonov, e-naslovov, zasebnih vrstic baze ali živih podatkov. `resources/list` ga oglašuje, `resources/read` vrne vsebino pod istim URI. Posodobitev modela zahteva pregled tega povzetka.

## Avtentikacija in konfiguracija

- Okoljske spremenljivke: `TASTENEST_API_URL`, `TASTENEST_AGENT_EMAIL`, `TASTENEST_AGENT_PASSWORD`. Ob manjkajoči ali neveljavni nastavitvi strežnik vrne jasno konfiguracijsko napako brez vrednosti skrivnosti. V repozitorij ne sodijo dejanske poverilnice ali JWT.
- Namenski, aktiven račun mora imeti vlogo `USER`. Pripravi se prek obstoječe registracije ali upravljanja računov; strežnik računa ne registrira samodejno. Ob prijavi kliče `POST /api/auth/login` s telesom `{ "email", "password" }`. Dejanski odgovor je `{ "token": "<JWT>", "user": { ... } }`; po prijavi preveri obstoj žetona in `user.role === "USER"`.
- JWT se hrani samo v pomnilniku procesa in se pošilja kot `Authorization: Bearer <JWT>` zaščitenim API zahtevam. Po ponovnem zagonu se strežnik prijavi znova. Ob `401` lahko enkrat ponovno pridobi žeton in ponovi zahtevo; nadaljnji `401` konča z napako. Pri nedoločenem izidu pisalne zahteve zaradi omrežja ni slepega ponavljanja; stanje se lahko preveri prek obstoječega `GET /api/recipes/:id/favorite`, kadar je recept še objavljen.
- Backend pri vsaki zaščiteni zahtevi ponovno preveri veljavnost JWT, aktivnost in trenutno vlogo računa. `ADMIN` nima pravice do priljubljenih (`403`). Šifriran prenos je obvezen za oddaljen API; lokalni HTTP je dovoljen le za lokalni razvoj.

## Varnostne omejitve in napake

Zod zavrne neveljavne UUID, predolg iskalni niz, negativne ali neceloštevilske minute in nepričakovane argumente. Neveljavni argumenti ne sprožijo HTTP zahteve. Strežnik ne omogoča poljubnega URL ali splošnega HTTP orodja. Odgovorov API ne vključuje v dnevnike, kadar bi lahko vsebovali občutljive podatke.

Backend vrača napake oblike `{ "error": { "message": "...", "details": [...] } }`. Orodje jo pretvori v MCP rezultat z `isError: true` ter varnim sporočilom in HTTP statusom: `400` neveljavni podatki, `401` neuspešna ali potekla prijava, `403` neustrezna vloga, `404` manjkajoč/skrit recept, `409` konflikt, `5xx` napaka API. Pri nedosegljivem API, časovni omejitvi ali neveljavnem JSON je sporočilo razumljivo in ne razkrije gesla, JWT ali celotnega URL z morebitnimi poverilnicami. `204` se obravnava kot uspeh brez razčlenjevanja JSON. Neuspešna pisalna operacija se ne poroča kot uspešna; pri nejasnem omrežnem izidu se to izrecno pove.

## Merila sprejemljivosti

1. `mcp-server/` uporablja stabilni uradni SDK v2, Zod v4, lokalni stdio in dokumentira namestitev, zagon, konfiguracijo, vsa orodja, resource ter primer uporabe v `mcp-server/README.md`.
2. MCP odjemalec odkrije štiri opisana orodja in `tastenest://data-model`, resource prebere in dobi vsebinski opis modela.
3. Orodji `search_recipes` in `list_favorites` pravilno vrneta oblike obstoječega API; neobjavljeni recepti niso prikazani. Argumente iskanja Zod preveri pred klicem.
4. `add_favorite` in `remove_favorite` spreminjata samo priljubljene namenskega računa `USER`; ponovitev je varna, priljubljeni drugega računa in sam recept ostanejo nespremenjeni.
5. Prijava uporablja dejanski odgovor `{ token, user }`; neveljavna prijava, napačna vloga, neaktiven račun in potek JWT se obravnavajo brez razkritja skrivnosti.
6. API napake, nedosegljiv backend, neveljaven JSON in nejasen izid omrežne napake imajo razumljiv MCP rezultat z označeno napako. `stdout` ostane veljaven MCP tok.
7. Delovanje najmanj dveh orodij je dokazano prek **dejanskega MCP odjemalca** po inicializaciji stdio povezave, ne samo z neposrednimi klici funkcij ali HTTP.

## Način testiranja z MCP odjemalcem

Po implementaciji se lokalno zažene backend z namenskim testnim ali razvojnim računom `USER` in MCP odjemalec v2 (`@modelcontextprotocol/client` s `StdioClientTransport`) ali MCP Inspector. Odjemalec zažene strežnik kot podproces, opravi MCP inicializacijo, pokliče `listTools`, `listResources` in `readResource({ uri: 'tastenest://data-model' })`.

Nato pokliče vsaj `search_recipes` (preveri naslov in ID znanega objavljenega recepta) in `list_favorites` (preveri začetni seznam). Za preverjanje pisanja pokliče `add_favorite` z znanim `recipeId`, ponovno `list_favorites`, nato `remove_favorite` in še enkrat `list_favorites`; preveri status oziroma vsebino MCP rezultatov in učinek samo na agentni račun. Dodatno preveri neveljaven UUID, napačne poverilnice oziroma vlogo, `404` pri skritem receptu in napako ob nedosegljivem API. Testni recept in račun se pripravita v namenskem razvojnem/testnem okolju, brez posegov v produkcijsko bazo. Poverilnice se posredujejo odjemalčevemu podprocesu prek okolja in se ne izpisujejo.
