---
name: write-tests
description: Uporabi pri ustvarjanju ali posodabljanju testov Vitest za frontend ali backend TasteNest.
---

# Testi

1. Poveži test z vedenjem iz ustrezne uporabniške zgodbe in njenimi merili sprejemljivosti. Sledi obstoječi razporeditvi: backend testi v `backend/tests/`, frontend testi ob pripadajoči kodi kot `.test.js` ali `.test.jsx`.
2. Za backend uporabi Vitest in Supertest z `createApp()`. Ponovno uporabi `backend/tests/helpers/` za uporabnike, katalog, recepte in čiščenje testne baze. Preveri status, obliko odgovora in pri zapisih tudi učinek v bazi.
3. Pred zagonom backend testov upoštevaj preverjanje namenske testne baze iz AGENTS.md. V istem procesnem okolju, v katerem boš zagnal teste, razčleni `TEST_DATABASE_URL` z `new URL(...)` in preveri, da je gostitelj lokalen (`localhost`, `127.0.0.1` ali `[::1]`) ter da je ime baze v poti natančno `tastenest_test`. Izpiši samo rezultat preverjanja (uspeh/neuspeh), nikoli URL-ja, uporabniškega imena ali gesla; ne odpiraj datotek `.env`. Če efektivnega cilja ni mogoče varno potrditi, backend testov ne zaganjaj. `globalSetup` na testno bazo uveljavi obstoječe migracije, testi pa jo lahko praznijo.
4. Za frontend uporabi Vitest, React Testing Library in `user-event`. Pri testih strani uporabi `renderApp` ali `renderWithProviders` ter `mockApi` iz `frontend/src/test/utils.jsx`; preverjaj uporabniku vidno vedenje z vlogami, oznakami in sporočili.
5. Pokrij uspešen potek, neveljaven vhod, napake API in pomembne robne primere. Pri zaščitenih dejanjih preveri gosta, napačno vlogo in tujega lastnika; kjer je pomembno, preveri tudi spremembo vloge ali deaktivacijo računa.
6. Po testu očisti ustvarjene nadomestke, kot so `vi.stubGlobal`, po vzorcu obstoječih testov. Ne piši testov, ki zgolj ponavljajo implementacijo. Ne spreminjaj produkcijske konfiguracije, migracij ali CI/CD.
7. Samostojno zaženi `npm run lint` in `npm test` v `frontend/` ter `backend/`; ob spremembah frontenda zaženi tudi `npm run build` v `frontend/`.
