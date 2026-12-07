---
name: add-api-endpoint
description: Uporabi pri dodajanju ali spreminjanju končne točke REST API v backendu TasteNest.
---

# Končne točke API

1. Preveri povezano uporabniško zgodbo in obstoječe poti v `backend/src/routes/`. API je pod `/api`; novo pot umesti v ustrezen usmerjevalnik. Konkretne poti, kot je `/mine`, registriraj pred parametričnimi potmi, kot je `/:id`.
2. V poti uporabi Zod shemo in `validate` za ustrezne dele zahteve (`params`, `query`, `body`). Razčlenjene vrednosti beri iz `req.valid`; napake polj naj sledijo obliki `body.field` ali `query.field`.
3. Določi zahtevano identiteto in pravice z obstoječimi `authenticate`, `optionalAuth` in `requireRole`. Lastništvo vira preveri tudi v servisu. Javni dostop do skritih ali tujih podatkov ne sme razkriti njihove vsebine.
4. Kontroler naj obravnava zahtevo in HTTP odgovor; poslovno logiko ter poizvedbe Prisma postavi v `backend/src/services/`. Pri odgovorih ohrani obstoječe oblike JSON in izrecno izberi ustrezen status, na primer `201` ob ustvaritvi.
5. Za pričakovane napake uporabi pomočnike v `backend/src/utils/httpError.js`. Ohrani skupno obliko napake iz `errorHandler`; ne vračaj gesel, žetonov ali internih podatkov baze.
6. Dodaj ali posodobi teste končne točke po projektnem skillu `write-tests`. Ne spreminjaj produkcijske konfiguracije, migracij ali CI/CD v okviru tega postopka.
