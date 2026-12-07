# Specifikacija: brisanje lastnega recepta

## Opis funkcionalnosti

Prijavljen avtor lahko po potrditvi fizično izbriše svoj recept, če nanj niso vezani komentarji, ocene, priljubljeni zapisi ali načrtovani obroki. Če katera od teh povezav obstaja, API vrne `409 Conflict` in ne izbriše ničesar. Brisanje ni skrbniško moderiranje in ne dovoljuje brisanja tujih receptov.

**Zavestno odstopanje od prvotne zasnove MVP:** [funkcionalni obseg](../../02-funkcionalnosti-in-obseg.md), [podatkovni model](../../03-podatkovni-model.md), [US-13](../../05-uporabniske-zgodbe.md) in [ADR-0003](../../adr/0003-postgresql.md) za umik recepta predvidevajo logično spremembo statusa v `HIDDEN`, ki ohrani recept in njegove sklice. Ta funkcionalnost uvaja ločeno, pogojno fizično brisanje. Status `HIDDEN` ostane namenjen umiku; ne sme se uporabljati kot nadomestek za izbris.

## Uporabniška zgodba

Kot avtor želim po potrditvi izbrisati svoj recept, ki ga ne želim več hraniti, in prejeti jasno pojasnilo, kadar brisanje zaradi povezanih podatkov ni dovoljeno.

## Izhodiščno stanje pred implementacijo

- [US-03](../../05-uporabniske-zgodbe.md) in obstoječa implementacija podpirata objavo ter urejanje lastnih receptov. [Pot za recepte](../../../backend/src/routes/recipes.routes.js) nima `DELETE /api/recipes/:id`; [avtorjev seznam](../../../frontend/src/pages/MyRecipesPage.jsx) in [podrobnosti recepta](../../../frontend/src/pages/RecipeDetailPage.jsx) nimata dejanja za brisanje.
- `GET /api/recipes/mine` vrne avtorjeve objavljene **in** skrite recepte. `HIDDEN` je avtorju še vedno viden; samo sprememba statusa zato ne izpolni zahteve, da recept po brisanju izgine iz prikaza tudi po ponovnem nalaganju.
- Obstoječi `PATCH /api/recipes/:id` vrne `403` za tujega avtorja in `404` za neobstoječ ali neveljaven ID. Javni `GET /api/recipes/:id` vrne `404` za recept `HIDDEN`, razen njegovemu avtorju. To razlikovanje med zaščiteno spremembo in javnim branjem je podlaga za spodaj določene statuse. Glej [servis receptov](../../../backend/src/services/recipe.service.js), [teste API](../../../backend/tests/recipes/publish.test.js) in [ADR-0006](../../adr/0006-rest-api.md).
- V [shemi Prisma](../../../backend/prisma/schema.prisma) se `RecipeIngredient` ob brisanju recepta odstrani kaskadno. `Comment`, `Rating`, `Favorite` in `PlannedMeal` se sklicujejo na recept brez kaskadnega brisanja. `ShoppingListItem` je posnetek sestavin in se ne sklicuje neposredno na recept.

## Stanje po implementaciji

- [Pot za recepte](../../../backend/src/routes/recipes.routes.js) zdaj vključuje `DELETE /api/recipes/:id`; [servis](../../../backend/src/services/recipe.service.js) izvede preverjanje pravic in povezav ter pogojno fizično brisanje. Gumb je samo na strani [Moji recepti](../../../frontend/src/pages/MyRecipesPage.jsx), ne na strani podrobnosti.
- Objava ali ureditev recepta prenese enkratno sporočilo prek React Router `location.state`. Stran **Moji recepti** ga prevzame v lokalno stanje in z zamenjavo trenutnega navigacijskega vnosa odstrani iz `location.state`, zato se po kasnejšem brisanju ne more znova prikazati.
- Ob `404` med brisanjem vmesnik ohrani vrstico in pojasni, da recepta ni več ter da lahko uporabnik seznam znova naloži. Samodejnega osveževanja seznama ni; to je skladno z merilom, da ob neuspehu recept ostane prikazan.

## Funkcionalne zahteve

1. Dejanje brisanja je na voljo samo prijavljenemu, aktivnemu uporabniku s trenutno vlogo `AUTHOR`, ki je lastnik recepta. Frontend dejanje prikaže samo lastniku, backend pa ob vsaki zahtevi sam preveri identiteto, aktivnost, vlogo in lastništvo. Vloga `ADMIN` sama po sebi ne daje pravice do brisanja tujega recepta.
2. Pred pošiljanjem zahteve frontend prikaže dostopno potrditveno okno z naslovom recepta, opozorilom o trajnem izbrisu ter dejanjema **Prekliči** in **Izbriši**. Preklic, zaprtje okna ali pritisk Escape ne pošljejo zahteve. Fokus se ob odprtju premakne v okno in se ob preklicu vrne na sprožilec.
3. API uporablja `DELETE /api/recipes/:id` brez telesa. Uspeh vrne `204 No Content` brez telesa; napake uporabljajo obstoječo obliko `{ "error": { "message": "..." } }`.
4. Statusi sledijo obstoječemu `PATCH`: `401` za manjkajoč/neveljaven žeton ali neaktiven račun; `403` za neustrezno vlogo ali tuj recept, tudi če je ta `HIDDEN`; `404` za neobstoječ ali neveljaven ID; `409` za recept s povezavami, ki preprečujejo brisanje. Javno branje tujih skritih receptov še naprej vrača `404`; pravilo `403` tukaj velja za avtenticirano spremembo, pri kateri se preverja lastništvo. Sporočilo `403` ne razkrije podatkov recepta.
5. Backend pred brisanjem preveri obstoj `Comment`, `Rating`, `Favorite` in `PlannedMeal`. Če obstaja vsaj en zapis, vrne `409` z razumljivim sporočilom, npr. »Recepta ni mogoče izbrisati, ker je povezan s komentarji, ocenami, priljubljenimi recepti ali načrtovanimi obroki.« Ne briše povezav, recepta ali sestavin recepta.
6. Preverjanje lastništva, povezanih zapisov in brisanje potekajo varno ob sočasnih zahtevah. Uspeh je atomaren: izbrišeta se recept in njegove `RecipeIngredient` vrstice, brez delnega brisanja. Če med preverjanjem in brisanjem nastane povezava ali baza zavrne brisanje zaradi tujega ključa oziroma sočasnega konflikta, se celotna operacija razveljavi in vrne razumljiv `409`; nepričakovane napake ne razkrijejo podrobnosti baze. Sočasno brisanje istega recepta lahko uspe samo enkrat; naslednja zahteva vrne `404`.
7. Po `204` se recept odstrani iz trenutnega avtorjevega seznama; po ponovnem nalaganju ga `GET /api/recipes/mine` ne vrne. Če je brisanje sproženo na strani podrobnosti, se uporabnika preusmeri na **Moji recepti**. Objavljen recept izgine tudi iz javnega seznama in iskanja, stari URL podrobnosti pa vrne `404`.
8. Ob neuspehu recept ostane prikazan. Vmesnik pokaže razumljivo sporočilo, vključno s posebnim pojasnilom za `409`; pri omrežni napaki uporabi obstoječe sporočilo odjemalca API. Med pošiljanjem onemogoči ponovno sprožitev iste zahteve.

## Merila sprejemljivosti

1. Avtor potrdi brisanje svojega recepta brez navedenih povezav: API vrne `204`; recept in njegove sestavine niso več shranjeni, ni ga v avtorjevem ali javnem seznamu, stari URL vrne `404`.
2. Avtor prekliče potrditveno okno: `DELETE` ni poslan in prikaz ostane nespremenjen.
3. Gost pošlje neposredno zahtevo: prejme `401`; podatki ostanejo nespremenjeni.
4. Račun `USER`, `ADMIN` brez avtorstva ali drug `AUTHOR` pošlje neposredno zahtevo: prejme `403`; podatki ostanejo nespremenjeni.
5. Za vsako vrsto povezave (`Comment`, `Rating`, `Favorite`, `PlannedMeal`) brisanje vrne `409`; recept, njegove sestavine in vsi povezani zapisi ostanejo nespremenjeni. Enako velja, če povezava nastane sočasno z brisanjem.
6. Neobstoječ ali neveljaven ID vrne `404`. Ponovljena zahteva po uspešnem brisanju prav tako vrne `404`.
7. Avtor lahko po enakih pravilih izbriše svoj `HIDDEN` recept brez povezav; brisanje ne spremeni pravil javne vidnosti drugih skritih receptov.
8. Če se račun med trajanjem žetona deaktivira ali izgubi vlogo `AUTHOR`, zahteva ne uspe in recept ostane nespremenjen.
9. Ob `409`, drugi napaki API ali nedosegljivem strežniku vmesnik pokaže sporočilo in recepta ne odstrani.

## Robni primeri

- Dve potrditvi ali dve sočasni zahtevi za isti recept ne povzročita dvojnega uspeha ali delnega brisanja.
- Načrtovani obrok prepreči brisanje tudi, če je recept `HIDDEN`; že ustvarjeni nakupovalni seznam se pri neuspelem brisanju ne spremeni.
- Iztek prijave med odprtim potrditvenim oknom povzroči `401`; frontend uporabnika usmeri v obstoječi tok ponovne prijave in recept ostane.
- Če je recept med odprtim oknom izbrisala druga zahteva, potrditev vrne `404` in vmesnik pojasni, da recepta ni več.

## Omejitve in vprašanja za pregled

- Specifikacija ne spreminja podatkovne sheme, migracij, pravil skrbniškega umika ali povezanih podatkov. Receptov z odvisnimi zapisi v tej različici ni mogoče izbrisati; uporabnik dobi `409`.
- Potrjeno poslovno pravilo o fizičnem brisanju je treba ob izvedbi uskladiti z dokumenti, ki še opisujejo izključno logični umik v MVP. `HIDDEN` ostaja ločeno dejanje z drugačnim namenom.
- Odločitev o mestu dejanja je zaključena: gumb je samo na strani **Moji recepti**. Pogojno pravilo o preusmeritvi s strani podrobnosti se zato ne uporablja.
