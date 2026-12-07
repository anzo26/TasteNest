# US-07 – Priljubljeni recepti

## Opis funkcionalnosti

Prijavljen uporabnik z vlogo `USER` ali `AUTHOR` lahko objavljen recept doda med svoje priljubljene, ga odstrani in pregleda seznam svojih priljubljenih receptov. Na strani podrobnosti objavljenega recepta vidi svoje stanje in ga lahko spremeni z gumbom. Priljubljena povezava je zaseben podatek: javni odgovori ne razkrivajo, kdo je recept shranil.

Funkcionalnost spada v F4 – Interakcije z recepti [MVP]. Uporabi obstoječi model `Favorite` s sestavljenim primarnim ključem `(userId, recipeId)`; spremembe Prisma sheme in nove migracije niso del naloge. Izhodišča so [uporabniške zgodbe](../../05-uporabniske-zgodbe.md), [obseg in poslovna pravila](../../02-funkcionalnosti-in-obseg.md), [podatkovni model](../../03-podatkovni-model.md), [arhitektura](../../04-arhitektura-in-tehnoloski-sklad.md), [WF-02](../../06-wireframes.md) in [vizualna podoba](../../07-vizualna-podoba.md). Upoštevajo se tudi [ADR-0003](../../adr/0003-postgresql.md), [ADR-0004](../../adr/0004-prisma.md), [ADR-0005](../../adr/0005-jwt-avtentikacija.md) in [ADR-0006](../../adr/0006-rest-api.md).

## Uporabniška zgodba US-07

**Kot uporabnik želim dodati recept med priljubljene, da ga lahko pozneje hitro najdem.**

Obstoječa merila sprejemljivosti US-07 ostanejo nespremenjena:

1. Dodajanje objavljenega recepta ustvari povezavo med prijavljenim uporabnikom in receptom; recept se prikaže na njegovem seznamu priljubljenih.
2. Ponovno dodajanje istega recepta ne ustvari podvojene povezave ali podvojenega prikaza.
3. Odstranitev iz priljubljenih odstrani samo uporabnikovo povezavo; recept ostane objavljen in priljubljeni drugih uporabnikov ostanejo nespremenjeni.
4. Neprijavljen uporabnik ne more dodajati ali odstranjevati priljubljenih; uporabnik ne more spreminjati priljubljenih drugega računa.
5. Umaknjenega recepta ni mogoče na novo dodati med priljubljene in ni prikazan kot dostopen objavljen recept na seznamu.

## Funkcionalne zahteve

- **FZ-01:** `USER` in `AUTHOR` lahko objavljen recept dodata med svoje priljubljene. `AUTHOR` podeduje pravice uporabnika. Vloga `ADMIN` po obstoječih pravilih teh pravic ne podeduje, zato ne upravlja niti svojih priljubljenih; zaščitene operacije zanjo vrnejo `403`. Sistem vlog se ne spreminja.
- **FZ-02:** Isti par uporabnik–recept je lahko shranjen največ enkrat, tudi ob ponovljenih ali sočasnih zahtevah. Seznam ne vsebuje dvojnikov.
- **FZ-03:** Odstranitev izbriše samo povezavo prijavljenega uporabnika. Recept in povezave drugih uporabnikov ostanejo nespremenjeni.
- **FZ-04:** Zasebni seznam vsebuje samo uporabnikove priljubljene recepte s statusom `PUBLISHED`. Skritega recepta ni mogoče na novo dodati.
- **FZ-05:** Podrobnosti objavljenega recepta prijavljenemu uporabniku pokažejo, ali je recept med njegovimi priljubljenimi, in ponudijo ustrezen gumb za dodajanje ali odstranitev. Stanje drugih uporabnikov ni vidno.
- **FZ-06:** Med spremembo stanja je gumb onemogočen, da isti uporabniški dogodek ne pošlje podvojene zahteve. Po uspehu se prikaz posodobi; ob napaki se pokaže sporočilo in neuspeh ni prikazan kot uspeh.
- **FZ-07:** Prazen seznam ima posebno prazno stanje. Napaka pri nalaganju seznama ima ločeno sporočilo in gumb za ponovni poskus; ne prikazuje se kot prazen seznam.
- **FZ-08:** Po omrežni napaki pri spremembi, ko izid ni znan, vmesnik ponovno prebere stanje s strežnika, preden pokaže dokončno stanje gumba. Če tudi preverjanje ne uspe, pokaže napako in omogoči ponovni poskus preverjanja; ne ugiba o izidu.

## Predvidene operacije REST API

Vse operacije zahtevajo veljaven JWT aktivnega računa z vlogo `USER` ali `AUTHOR`. `userId` izhaja iz preverjene identitete na backendu in ni vhodni parameter. Poti so pod `/api` in uporabljajo obstoječo obliko napak JSON.

| Operacija | Namen | Uspešen odgovor |
|---|---|---|
| `GET /api/recipes/favorites` | Vrne samo objavljene recepte v priljubljenih prijavljenega uporabnika. | `200`, `{ "recipes": [...] }` |
| `GET /api/recipes/:id/favorite` | Vrne uporabnikovo stanje za objavljen recept. | `200`, `{ "isFavorite": true/false }` |
| `POST /api/recipes/:id/favorite` | Doda objavljen recept med priljubljene. | `201` za novo povezavo ali `200` za že obstoječo; `{ "isFavorite": true }` |
| `DELETE /api/recipes/:id/favorite` | Odstrani samo uporabnikovo povezavo. | `204` brez telesa |

Pot `/favorites` mora biti registrirana pred `/:id`. Parameter `:id` se preveri kot UUID. Neveljaven UUID vrne `400`, manjkajoč ali neveljaven JWT `401`, vloga `ADMIN` `403`. `POST` in `GET` za stanje pri neobstoječem ali skritem receptu vrneta `404` in ne razkrijeta vsebine skritega recepta. Podvojeno dodajanje, tudi ob tekmi dveh zahtev, vrne stanje že obstoječe povezave brez podvojenega zapisa.

`DELETE` je ponovljiv: za veljaven UUID vrne `204` tudi, če prijavljeni uporabnik povezave nima ali recept ne obstaja. Ne razkriva obstoja tujega ali skritega recepta. Tako lahko uporabnik odstrani tudi svojo starejšo povezavo do pozneje skritega recepta.

Operacije imajo samostojne vhode in določene odgovore, zato jih lahko pozneje uporablja tudi lasten MCP strežnik. Ta mora posredovati uporabnikovo identiteto po ustreznem avtoriziranem postopku; preverjanje aktivnosti računa, vloge, lastništva in statusa recepta ostane na backendu. MCP strežnik ne dostopa neposredno do tabele `favorites`.

## Preverjanje pravic in lastništva

- Backend pri vsaki operaciji preveri JWT, trenutno aktivnost računa in vlogo; prikaz ali skrivanje gumba ni varnostna meja.
- `USER` in `AUTHOR` lahko berejo ter spreminjajo le svoje priljubljene. `ADMIN` nima pravice do upravljanja lastnih ali tujih priljubljenih. Gost nima dostopa do zasebnega seznama ali stanja in ne more spreminjati povezav.
- Branje seznama in stanja ter zapis in odstranitev so omejeni na `userId` iz preverjene zahteve. API ne sprejema `userId` drugega računa.
- Javni seznam in javne podrobnosti recepta ne vključujejo uporabnikove priljubljene povezave. Stanje se pridobi z ločeno zaščiteno operacijo.

## Merila sprejemljivosti za izvedbo

Poleg petih nespremenjenih meril US-07 se preveri še:

1. Na podrobnostih objavljenega recepta prijavljeni `USER` ali `AUTHOR` vidi svoje pravilno stanje in ga spremeni z gumbom. Med zahtevo je gumb onemogočen; po uspehu se oznaka in stanje posodobita.
2. Seznam priljubljenih je zaseben. Ob nič rezultatih pokaže prazno stanje; ob napaki API pokaže sporočilo in ponovni poskus. Uspešen ponovni poskus prikaže podatke ali prazno stanje glede na odgovor.
3. `ADMIN` z veljavnim JWT pri vseh štirih operacijah prejme `403`; gost prejme `401`. Nobena zavrnjena zahteva ne spremeni podatkov.
4. Po omrežni napaki pri dodajanju ali odstranjevanju, ko izid ni znan, vmesnik preveri dejansko stanje na strežniku. Če preverjanje uspe, pokaže to stanje; če ne uspe, ne trdi, da je sprememba uspela, in omogoči ponovni poskus preverjanja.
5. `POST` za `HIDDEN` ali izbrisan recept ne ustvari povezave. `HIDDEN` ni na seznamu; `DELETE` lahko kljub temu odstrani že obstoječo uporabnikovo povezavo.

## Robni primeri

- **Recept postane `HIDDEN` po dodajanju:** povezava lahko ostane shranjena, vendar recept izgine s seznama. Novo dodajanje je zavrnjeno. Lastnik povezave jo lahko odstrani prek `DELETE`, tudi če mu podrobnosti skritega recepta niso dostopne. Avtorju, ki lahko vidi podrobnosti svojega skritega recepta, gumb za novo dodajanje ni na voljo.
- **Fizično izbrisan recept:** obstoječe brisanje recepta zavrne brisanje, dokler obstaja povezava `Favorite`; tuji ključ to dodatno varuje. Če recept ne obstaja, `POST` in `GET` za stanje vrneta `404`, `DELETE` pa `204`.
- **Sočasno dodajanje:** sestavljeni primarni ključ prepreči dvojnik; API tekmo obravnava kot že obstoječe priljubljeno stanje.
- **Ponovna odstranitev:** ne vpliva na recept ali druge uporabnike in vrne `204`.
- **Odjava, potek JWT ali deaktivacija računa:** zaščitene zahteve ne vrnejo zasebnih podatkov. Vmesnik ne obdrži prikazanega stanja prejšnjega uporabnika.
- **Omrežna napaka po poslani spremembi:** izid lahko ostane neznan; prikaz se uskladi z novim branjem stanja, brez slepega preklopa gumba.

## Omejitve in odprta vprašanja

- Zunaj obsega so javni seznami uporabnikovih priljubljenih, števci priljubljenosti, osebne zbirke, spremembe vlog, nove knjižnice in kompleksne abstrakcije.
- Seznam uporablja povzetke objavljenih receptov, primerne za obstoječe kartice. Predlagani vrstni red je po času dodajanja od najnovejšega, nato po ID recepta za stabilen prikaz.
- Zasnova predvideva logični umik receptov, obstoječa koda pa omogoča tudi fizično brisanje recepta brez povezanih zapisov. Ta specifikacija upošteva oboje in ne spreminja pravil brisanja.
- Odprtih vprašanj, ki bi preprečevala izvedbo US-07, ni. Način prihodnje avtentikacije lastnega MCP strežnika se določi ob njegovi zasnovi; pravila tega API ostanejo enaka.
