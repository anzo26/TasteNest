# Navodila za agente – TasteNest

## Projekt

TasteNest je aplikacija za recepte. `frontend/` vsebuje React 19, Vite, React Router, lasten CSS in teste z Vitest ter Testing Library. `backend/` vsebuje Node.js, Express 5, REST API pod `/api`, Zod validacijo, Prisma ORM, PostgreSQL ter teste z Vitest in Supertest. Oba paketa uporabljata JavaScript module ES in zahtevata Node.js 22 ali novejši.

- `frontend/src/pages/`: strani; `components/`: komponente; `services/`: klici API in pomožna logika; `context/`: stanje prijave.
- `backend/src/routes/`: poti in vhodna validacija; `controllers/`: HTTP odzivi; `services/`: poslovna logika; `middleware/`: avtentikacija, validacija in napake.
- `backend/prisma/schema.prisma`: podatkovna shema; `backend/prisma/migrations/`: migracije; `backend/tests/`: testi API in njihovi pripomočki.
- `docker-compose.yml` zažene lokalni PostgreSQL. `.github/workflows/ci-cd.yml` določa lint, build, teste in produkcijsko objavo.

## Veja in objava sprememb

- Delaj samo na razvojni veji. Ne spreminjaj veje `main` neposredno.
- Brez predhodne potrditve uporabnika ne izvajaj `git commit` ali `git push` in ne ustvarjaj Pull Requestov.

## Ukazi

Ukaze izvajaj v navedeni mapi. Za namestitev uporabi zaklenjene različice iz `package-lock.json`.

| Namen | Mapa | Ukaz |
|---|---|---|
| Namestitev frontenda | `frontend/` | `npm ci` |
| Razvojni zagon frontenda | `frontend/` | `npm run dev` |
| Lint frontenda | `frontend/` | `npm run lint` |
| Gradnja frontenda | `frontend/` | `npm run build` |
| Testi frontenda | `frontend/` | `npm test` |
| Namestitev backenda in ustvarjanje Prisma Clienta | `backend/` | `npm ci` |
| Razvojni zagon backenda | `backend/` | `npm run dev` |
| Lint backenda | `backend/` | `npm run lint` |
| Testi backenda | `backend/` | `npm test` |
| Uveljavitev obstoječih migracij na lokalni bazi | `backend/` | `npm run db:deploy` |
| Zagon lokalne baze | koren | `docker compose up -d` |

Backend nima skripte `build` v `package.json`. CI preveri skladnjo datotek v `backend/src/`, zapakira `src/`, `prisma/` in paketni datoteki ter zgradi sliko iz `backend/Dockerfile`. Lokalni ukaz za gradnjo slike iz korena je `docker build --platform linux/amd64 -t tastenest-api ./backend`.

Backend testi potrebujejo dosegljivo testno bazo PostgreSQL. `backend/vitest.config.js` uporablja `TEST_DATABASE_URL`, `backend/tests/globalSetup.js` pa pred testi nanjo uveljavi migracije. Testov ne usmerjaj v produkcijsko bazo.

## Dokumentacija pred spremembami

- Najprej preveri `README.md` in dejansko kodo ter konfiguracijo. Del opisa strukture in poti do workflowa v README je zastarel.
- Pred funkcionalno spremembo preberi ustrezno zgodbo in merila sprejemljivosti v `docs/05-uporabniske-zgodbe.md` ter obseg in poslovna pravila v `docs/02-funkcionalnosti-in-obseg.md`.
- Pred spremembo podatkov ali API preberi `docs/03-podatkovni-model.md`, `docs/04-arhitektura-in-tehnoloski-sklad.md` in ustrezni zapis v `docs/adr/`.
- Pred spremembo uporabniškega vmesnika preberi `docs/06-wireframes.md` in `docs/07-vizualna-podoba.md`.
- `docs/01-zasnova-resitve.md` opisuje namen in meje prve različice; `docs/07-pregled-projekta.md` beleži pregled stanja implementacije. ADR-ji so v `docs/adr/0001-*.md` do `0006-*.md`; `docs/adr/adr-template.md` je predloga za nove odločitve. Dokumentacija ponekod opisuje načrtovane funkcije, zato njihovo dejansko stanje preveri v kodi.

## Projektni skills

- Pred dodajanjem ali spremembo končne točke API preberi in upoštevaj `.agents/skills/add-api-endpoint/SKILL.md`.
- Pred pisanjem ali spreminjanjem testov preberi in upoštevaj `.agents/skills/write-tests/SKILL.md`.
- Ko uporabnik zahteva pregled skladnosti izbranega združenega PR-ja, uporabi [review-spec-adr](.agents/skills/review-spec-adr/SKILL.md) za primerjavo dejanskih sprememb s specifikacijami in ADR-ji ob združitvi. Komentar in morebitni issue pripravi kot osnutka, za objavo pa pridobi izrecno potrditev uporabnika.

## Konvencije iz obstoječe kode

- Ohrani module ES (`import`/`export`) in obstoječo razdelitev odgovornosti med potmi, kontrolerji in servisi.
- React komponente in strani imajo imena `PascalCase` ter datoteke `.jsx`; funkcije, spremenljivke in API polja uporabljajo `camelCase`. Konstante, kot so `UNITS` in `SEARCH_FILTERS`, uporabljajo velike črke s podčrtaji.
- Backend datoteke za posamezno plast uporabljajo imena, kot so `recipes.routes.js`, `recipes.controller.js` in `recipe.service.js`. Testi imajo pripono `.test.js` ali `.test.jsx`.
- V backend poteh se vhod preverja z Zod in `validate`; razčlenjeni podatki so na `req.valid`. Avtentikacijo, vloge in lastništvo preverjaj na backendu.
- Frontend kliče REST API prek `frontend/src/services/api.js`. Pri dodajanju funkcij sledi obstoječim vzorcem strani, storitev in testov. Ne uvajaj enotnega pravila za narekovaje, ker obstoječa konfiguracija in koda nista povsem enotni.

## Preverjanje pred zaključkom

Po vsaki spremembi izvedi `npm run lint` in `npm test` v `frontend/` in `backend/`. Če preverjanje zaradi manjkajoče testne baze ali druge zunanje odvisnosti ni izvedljivo, jasno navedi, kateri ukaz ni uspel in zakaj. Pri spremembah frontenda izvedi tudi `npm run build`.

## Omejitve in varnost

- Brez predhodne potrditve uporabnika ne spreminjaj `backend/prisma/migrations/`, `.github/workflows/`, produkcijske konfiguracije (zlasti `backend/Dockerfile`, `backend/src/config.js`, `frontend/public/_redirects`) ali okoljskih datotek.
- Ne odpiraj, beri, spreminjaj ali izpisuj datotek `.env`, zasebnih ključev in tokenov. Skrivnosti ne dodajaj v kodo, dokumentacijo ali izpis ukazov.
- Brez izrecne potrditve ne izvajaj migracij, seed skript ali drugih operacij nad produkcijsko podatkovno bazo.
- Pred izvedbo `prisma migrate reset` ali `prisma db push` pridobi potrditev uporabnika, tudi če gre za lokalno bazo.
- Pred zagonom backend testov preveri, da je `TEST_DATABASE_URL` usmerjen v namensko testno bazo, ne da bi izpisal povezovalni URL ali geslo.
- Ne izvajaj `rm -rf`, `git push --force` ali drugih destruktivnih ukazov.

## Varnostni pregled konfiguracije agenta

Ob spremembah projektnih skillov, navodil ali konfiguracije Codex
izvedi lokalni varnostni pregled z orodjem Aguara.

Ukaz iz korena projekta:

`aguara scan .agents/skills .codex/config.toml AGENTS.md --fail-on high --no-color`

Pregled se samodejno izvede tudi v GitHub Actions.
Med varnostnim pregledom ne zaganjaj strežnikov MCP.
