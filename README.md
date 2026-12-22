# TasteNest

TasteNest je odzivna spletna aplikacija za objavljanje in odkrivanje receptov ter načrtovanje obrokov. Povezuje recepte, tedenski načrt in samodejno pripravo nakupovalnega seznama, da uporabniku ni treba ročno prepisovati sestavin in preračunavati količin.

Repozitorij vsebuje zasnovo iz 3. naloge RIRS in implementacijo MVP, ki nastaja v 4. nalogi. Razvoj poteka po Issues in Pull Requestih, napredek pa se spremlja na GitHub Project boardu.

## Glavne funkcionalnosti MVP

- Registracija, prijava ter preverjanje vlog in lastništva podatkov na backendu.
- Objava receptov s postopkom, kategorijo, časom priprave, porcijami in sestavinami s količinami ter urejanje lastnih receptov.
- Iskanje po nazivu in filtriranje po sestavini, kategoriji in najdaljšem času priprave.
- Komentarji, ocene od 1 do 5 in dodajanje ali odstranjevanje priljubljenih receptov.
- Zasebni tedenski načrt z izbiro dneva, vrste obroka in želenega števila porcij.
- Prilagajanje količin glede na porcije ter nakupovalni seznam z združevanjem sestavin in označevanjem kupljenega.
- Skrbniško upravljanje računov in kategorij ter umik neprimernih vsebin.

Nakupovalni seznam je posnetek načrta ob generiranju. Spremembe načrta zahtevajo ponovno generacijo, ki zamenja postavke in ponastavi oznake kupljenega. Sistem pretvori `kg` v `g` in `l` v `ml`; kosov ne pretvarja v maso ali prostornino.

Domača shramba, predlogi glede na zalogo, prehranske oznake in alergeni, osebne zbirke, javni profili, prijave vsebin ter statistika so kasnejše nadgradnje, opisane v [obsegu projekta](docs/02-funkcionalnosti-in-obseg.md).

## Tehnološki sklad

Zasnova uporablja modularni monolit s tremi plastmi: frontend → REST API → podatkovna baza.

| Del | Predvidena tehnologija |
|---|---|
| Uporabniški vmesnik | React + Vite, klici API prek `fetch`; lasten CSS z design tokeni, pisavi Fraunces in Inter (`@fontsource`) |
| Strežniški del | Node.js + Express, REST API z JSON pod `/api` |
| Podatkovna baza | PostgreSQL |
| Dostop do podatkov in migracije | Prisma ORM |
| Avtentikacija | Kratkoživ JWT v pomnilniku aplikacije; zgoščevanje gesel z `bcrypt` |
| Avtorizacija | Preverjanje vlog (RBAC), aktivnosti računa in lastništva podatkov |
| Lokalni razvoj | Node.js, npm in Docker Compose za podatkovno bazo |
| Testiranje | Vitest in Supertest |

## Dokumentacija

| Dokument | Vsebina |
|---|---|
| [01 – Zasnova rešitve](docs/01-zasnova-resitve.md) | Namen, ciljni uporabniki in meje prve različice |
| [02 – Funkcionalnosti in obseg](docs/02-funkcionalnosti-in-obseg.md) | Vloge, MVP, poslovna pravila in kasnejše nadgradnje |
| [03 – Podatkovni model](docs/03-podatkovni-model.md) | Dvanajst povezanih entitet, ER-diagram in omejitve |
| [04 – Arhitektura in tehnološki sklad](docs/04-arhitektura-in-tehnoloski-sklad.md) | Plasti, komunikacija in predvideni lokalni zagon |
| [05 – Uporabniške zgodbe](docs/05-uporabniske-zgodbe.md) | Zgodbe, merila sprejemljivosti in pokritost funkcionalnosti |
| [06 – Žični modeli](docs/06-wireframes.md) | WF-01, WF-02 in WF-03 v PNG ter izvirniki SVG |
| [07 – Vizualna podoba](docs/07-vizualna-podoba.md) | Design tokeni, pisave, zasloni, slike receptov in dostopnost |

### Arhitekturne odločitve (ADR)

Zapisi utemeljujejo že izbrano zasnovo, obravnavane alternative in posledice odločitev.

- [Predloga ADR po minimalni obliki MADR](docs/adr/adr-template.md)
- [ADR-0001 – React + Vite](docs/adr/0001-react-vite.md)
- [ADR-0002 – Node.js + Express](docs/adr/0002-nodejs-express.md)
- [ADR-0003 – PostgreSQL](docs/adr/0003-postgresql.md)
- [ADR-0004 – Prisma ORM](docs/adr/0004-prisma.md)
- [ADR-0005 – Avtentikacija z JWT](docs/adr/0005-jwt-avtentikacija.md)
- [ADR-0006 – REST API](docs/adr/0006-rest-api.md)

## Agentno programiranje

Pri razvoju smo uporabili **OpenAI Codex CLI 0.172.0**. Agenta zaženete v korenu repozitorija:

```bash
cd /pot/do/TasteNest
codex
```

[AGENTS.md](AGENTS.md) določa strukturo projekta, razvojno vejo, ukaze za preverjanje, konvencije in varnostne omejitve za delo agenta. Projektna skilla sta [add-api-endpoint](.agents/skills/add-api-endpoint/SKILL.md) za dodajanje REST poti z validacijo, preverjanjem pravic in razdelitvijo med usmerjevalnik, kontroler ter servis, in [write-tests](.agents/skills/write-tests/SKILL.md) za teste Vitest, Supertest in React Testing Library, vključno z varnim preverjanjem namenske testne baze.

[Konfiguracija Codex](.codex/config.toml) določa potrjevanje dejanj, omejitve dostopa do skrivnosti in produkcijskih datotek ter izključen omrežni dostop. [Pravila ukazov](.codex/rules/tastenest.rules) zahtevajo potrditev za commit, push in ustvarjanje Pull Requesta ter omejujejo destruktivne ukaze in ponastavitve baze. Konfiguriran [PostToolUse hook](.codex/hooks/eslint_changed.py) po klicih `Bash` ali `apply_patch` preveri spremenjene datoteke JavaScript in JSX z lokalnim ESLint; neuspešen pregled blokira nadaljnji korak.

Konfiguriran je tudi **Playwright MCP** za preverjanje aplikacije v izoliranem brskalniku brez prikaza. Z njim smo na lokalnem frontendu (`http://localhost:5173`) in API-ju (`http://localhost:3000/api`) preverili ustvarjanje ter brisanje začasnega recepta: `DELETE` je vrnil `204`, ponovni `GET` pa `404`. Pri razvoju funkcionalnosti brisanja recepta smo sledili zaporedju [specifikacija](docs/specs/001-brisanje-recepta/spec.md) → [tehnični načrt](docs/specs/001-brisanje-recepta/plan.md) → [naloge](docs/specs/001-brisanje-recepta/tasks.md) → implementacija in testi. Pred zaključkom se za frontend in backend izvedeta lint in testi; za frontend tudi build. Zaključno preverjanje je uspelo: backend 97/97 testov, frontend 92/92 testov ter uspešni lint obeh paketov in frontend build.

## Predvidena struktura projekta

Spodaj je izsek dejanske strukture projekta; podrobnosti so v imenikih posameznih paketov.

```text
TasteNest/
├── AGENTS.md
├── .agents/skills/                  # Projektna navodila za API in teste
├── .codex/                          # Konfiguracija, pravila in ESLint hook
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   └── services/
│   ├── .env.example
│   └── package.json
├── backend/
│   ├── src/
│   │   ├── routes/
│   │   ├── controllers/
│   │   ├── services/
│   │   └── middleware/
│   ├── prisma/
│   │   ├── schema.prisma
│   │   ├── migrations/
│   │   └── seed.js
│   ├── .env.example
│   └── package.json
├── docs/
│   ├── 01-zasnova-resitve.md
│   ├── 02-funkcionalnosti-in-obseg.md
│   ├── 03-podatkovni-model.md
│   ├── 04-arhitektura-in-tehnoloski-sklad.md
│   ├── 05-uporabniske-zgodbe.md
│   ├── 06-wireframes.md
│   ├── 07-vizualna-podoba.md
│   ├── specs/001-brisanje-recepta/  # Specifikacija, načrt in naloge
│   ├── wireframes/                 # Izvirniki SVG in WF-01–WF-03 v PNG
│   └── adr/                        # Predloga in oštevilčene odločitve
├── docker-compose.yml
├── .env.example                    # Nastavitve baze za docker compose
├── .gitignore
└── README.md
```

## Lokalni zagon

### Predpogoji

- Node.js 22 ali novejši in npm
- Docker z Docker Compose

| Storitev | Naslov |
|---|---|
| Frontend | `http://localhost:5173` |
| API | `http://localhost:3000/api` |
| PostgreSQL | `localhost:5432` (baza `tastenest`, testna baza `tastenest_test`) |

### 1. Podatkovna baza

```bash
cp .env.example .env    # nastavite POSTGRES_PASSWORD
docker compose up -d
```

Ob prvem zagonu vsebnik ustvari tudi testno bazo `tastenest_test` (skripta v `docker/postgres-init/`). Če je volumen že obstajal pred to skripto, ga je treba ponovno ustvariti z `docker compose down -v`. Uporabnik in geslo baze veljata samo ob prvem zagonu (ob ustvarjanju volumna).

Če so vrata 5432 že zasedena (npr. lokalno nameščen PostgreSQL), v korenskem `.env` nastavite `DB_PORT=5433` in enaka vrata uporabite v `DATABASE_URL` in `TEST_DATABASE_URL` v `backend/.env`.

### 2. Backend

```bash
cd backend
cp .env.example .env    # nastavite JWT_SECRET, ADMIN_PASSWORD, DEMO_PASSWORD in geslo baze v DATABASE_URL
npm install             # ustvari tudi Prisma Client
npm run db:migrate      # uveljavi migracije v bazi tastenest
npm run db:seed         # administrator, kategorije, sestavine in demo podatki
npm run dev
```

Preverjanje: `curl http://localhost:3000/api/health` vrne `{"status":"ok"}`.

| Skripta | Namen |
|---|---|
| `npm run db:migrate` | Ustvari in uveljavi migracije med razvojem |
| `npm run db:deploy` | Uveljavi obstoječe migracije brez ustvarjanja novih |
| `npm run db:seed` | Idempotentno napolni bazo z začetnimi podatki |
| `npm run db:reset` | Pobriše bazo, ponovno uveljavi migracije in zažene seed |

### 3. Frontend

V drugem terminalu:

```bash
cd frontend
cp .env.example .env    # VITE_API_URL=http://localhost:3000/api
npm install
npm run dev
```

Aplikacija je dostopna na `http://localhost:5173`. Produkcijska gradnja: `npm run build` (rezultat v `frontend/dist/`).

Če so vrata 5173 zasedena, zaženite `npm run dev -- --port 5174` in v `backend/.env` nastavite `CORS_ORIGIN=http://localhost:5174`, sicer brskalnik zavrne klice API.

### Začetni računi

Prvi administrator se ustvari samo s seed skripto iz `ADMIN_EMAIL` in `ADMIN_PASSWORD` v `backend/.env`. Če je nastavljen `DEMO_PASSWORD`, seed ustvari še demo račune za lokalni razvoj z istim geslom (izklop: `SEED_DEMO_DATA=false` ali prazen `DEMO_PASSWORD`):

| Vloga | E-naslov |
|---|---|
| `AUTHOR` | `avtor@tastenest.local` |
| `USER` | `uporabnik@tastenest.local` |

Gesla so samo v lokalnih datotekah `.env`, ki niso v Gitu.

### Testi

```bash
cd backend && npm test     # integracijski testi API (potrebna je zagnana baza)
cd frontend && npm test    # testi komponent in odjemalca API (jsdom)
```

Integracijski testi backenda uporabljajo bazo iz `TEST_DATABASE_URL` (`tastenest_test`), pred zagonom nanjo uveljavijo migracije in jo med testi praznijo. Testi se samodejno izvedejo tudi na vsakem Pull Requestu (GitHub Actions, `.github/workflows/ci-cd.yml`).

`.env` in skrivnosti se ne vključujejo v Git; vzorčne datoteke `.env.example`, shema Prisma in migracije se vključujejo.

## Viri fotografij

Fotografije demo receptov in prijavne strani so v `frontend/src/assets/photos/` (pomanjšane), vir je Wikimedia Commons:

| Datoteka | Avtor | Licenca | Vir |
|---|---|---|---|
| `korenckova-juha.jpg` | Vegan Feast Catering | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) | [Cream of Carrot Soup](https://commons.wikimedia.org/wiki/File:Cream_of_Carrot_Soup_(4129540261).jpg) |
| `palacinke.jpg` | Line 1921 | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Crêpe à la confiture de fruit](https://commons.wikimedia.org/wiki/File:Cr%C3%AApe_%C3%A0_la_confiture_de_fruit.jpg) |
| `testenine-s-paradiznikovo-omako.jpg` | HaJunkiyada | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) | [Spaghetti with Tomato Sauce](https://commons.wikimedia.org/wiki/File:Liat_Portal_for_Foodie_Disorder_-_Spaghetti_with_Tomato_Sauce.jpg) |
| `paradiznikova-omaka.jpg` | Dennis Klein | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | [Fresh Tomato Sauce](https://commons.wikimedia.org/wiki/File:Fresh_Tomato_Sauce_(Unsplash).jpg) |

## CI/CD – GitHub Actions

[![CI/CD](https://github.com/anzo26/TasteNest/actions/workflows/ci-cd.yml/badge.svg)](https://github.com/anzo26/TasteNest/actions/workflows/ci-cd.yml)

Aplikacija TasteNest uporablja avtomatiziran CI/CD cevovod z GitHub Actions. Workflow se sproži ob vsakem Pull Requestu v vejo `main` in ob vsakem pushu na `main`.

### Faze cevovoda

| Faza | Opis |
|---|---|
| **Lint** | ESLint preveri slog in kakovost JavaScript kode frontenda in backenda. |
| **Build** | Zgradi React frontend, pripravi backend in Docker sliko ter shrani artefakte. Za hitrejšo namestitev odvisnosti uporablja npm cache. |
| **Test** | Izvede teste frontenda in backenda z Vitest. Poročili o pokritosti kode se shranita kot artefakta. |
| **Deploy** | Ob uspešnem pushu na `main` objavi Docker sliko v GHCR, izvede Prisma migracije, sproži namestitev backenda na Render ter objavi frontend na Netlify. |
| **E2E** | Playwright izvede pet glavnih uporabniških tokov. Ob napaki shrani videoposnetek in objavi povezavo na PR. |
| **MegaLinter** | Preveri kakovost kode, podvajanje kode, varnostne težave in ranljivosti odvisnosti. |
| **Agent Security Scan** | Aguara pregleda skille in konfiguracije agentov ob relevantnih spremembah, brez zagona MCP strežnikov. |
| **Spec and ADR Compliance Review** | GitHub Copilot CLI po združitvi PR v `main` preveri skladnost s specifikacijami in ADR-ji. Ločen job objavi povzetek in ob dokazanih neskladnostih ustvari največ en issue. |

Job `deploy` se izvede samo, če so jobi `lint`, `build` in `test` uspešni. Pred združitvijo Pull Requesta so obvezna preverjanja `lint`, `build`, `test`, `e2e` in `megalinter`.

Za deployment se uporabljajo artefakti iz faze `build`, brez ponovne gradnje aplikacije. Občutljive nastavitve so shranjene kot GitHub Environment Secrets v okolju `production`.

### Pregled skladnosti s specifikacijami in ADR-ji

[Workflow za pregled](.github/workflows/spec-adr-review.yml) ob združitvi PR v `main` neposredno zažene uradni paket `@github/copilot` s parametroma `--model fusion --fusion-tier standard`. Neposredni CLI nadomešča GitHub Agentic Workflows (gh-aw), ker naročnina GitHub Copilot Student omejuje neposredno izbiro posameznih modelov. CLI za sklepanje uporablja obstoječi repozitorijski secret `COPILOT_GITHUB_TOKEN` z dovoljenjem Copilot Requests.

Pregled prebere dejanski diff PR-ja prek GitHub API-ja ter specifikacije, ADR-je in `AGENTS.md` iz končnega commita združitve. [Navodila za pregled](.github/prompts/spec-adr-review.md) se naložijo iz revizije workflowa. Copilot ima samo orodje za branje, MCP strežniki so izklopljeni. Ločen job z dovoljenji za komentarje in issues preveri obliko JSON in sklice, preden objavi povzetek. Ponovni zagon posodobi obstoječi komentar in uporabi morebitni že ustvarjeni issue za isti PR, tudi če je zaprt. Napaka CLI ali neveljaven rezultat ustavi objavo.

### Nameščena aplikacija

- **Frontend:** https://tastenest-anzo26.netlify.app
- **Backend API:** https://tastenest-api.onrender.com/api
- **Preverjanje delovanja API-ja:** https://tastenest-api.onrender.com/api/health

Frontend gostuje na Netlify, backend na Render, podatki pa se hranijo v PostgreSQL podatkovni bazi na Renderju.
