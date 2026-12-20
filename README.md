# Open Wings: Romania

![Open Wings: Romania](itch/banner-960x540.png)

**Open Wings** is a free browser flight simulator over the real Romania, built with [CesiumJS](https://cesium.com/platform/cesiumjs/):
- 42 Romanian airports and airfields;
- 20 aircraft: gliders, light aircraft, airliners and military jets;
- realistic flight physics;
- 6 step-by-step lessons and 11 missions;
- career mode, air traffic control (ATC) with voice, weather and seasons;
- 4 languages: English, Romanian, German, Hungarian.

**▶ Play online:** https://mihn03a.github.io/open-wings/

**Run it locally:** clone the repository, then run `python -m http.server 8080` in the folder and open http://localhost:8080 (on Windows you can double-click `porneste.bat`).

**3D terrain:** get a free Cesium ion token at https://ion.cesium.com, then either paste it in the game menu (Settings → 3D terrain) or copy `config.example.js` to `config.js` and put the token there. Without a token, Romania is flat.

The rest of this file is in Romanian (in Romanian the game used to be called *Aripi Libere*).

---


Simulator de zbor în browser, pe harta reală a României (CesiumJS), cu 42 de aeroporturi și aerodromuri și 20 de avioane.

## Pornire

Jocul trebuie deschis printr-un server local (nu direct cu dublu-click pe `index.html`).

- Dublu-click pe `porneste.bat`, sau
- în PowerShell, din folderul jocului: `python -m http.server 8080`, apoi deschide http://localhost:8080

## Pentru începători

- **Zbor rapid:** butonul mare din ecranul de start. Pornește direct cu Cessna 172 la Brașov, pe vreme bună, pe pistă.
- **Lecții** (tab-ul „Lecții”): 6 lecții pas cu pas. Fiecare pas îți spune ce tastă să apeși și așteaptă până reușești.
  1. Decolarea.
  2. Viraje, urcare și coborâre.
  3. Aterizarea.
  4. Pilotul automat și ILS (A320).
  5. Zborul cu planorul.
  6. Avionul de vânătoare (F-16).

  Poți sări peste un pas sau poți relua lecția de la început.
- **Instrucțiuni înainte de zbor:** prima dată când zbori cu un avion apare o fișă cu ce ai de făcut, comenzile acelui avion și vitezele lui. În Setări poți alege să apară înainte de fiecare zbor sau niciodată.

## Limbi

Jocul merge în **română, engleză, germană și maghiară**. Alegi limba din colțul de sus al meniului (lista „Limba”). Se traduc meniul, mesajele, misiunile, carnetul de zbor, etichetele de pe panouri și vocea ATC (vocea apare dacă Windows are instalată limba respectivă: Setări → Oră și limbă → Vorbire).

Traducerile sunt în `js/i18n.js`. Fiecare rând are forma `[română, engleză, germană, maghiară]`. Dacă adaugi un text nou în joc, adaugă și rândul lui acolo.

## Descărcat de pe GitHub?

Fișierul `config.js`, cu cheia Cesium, nu e pus pe GitHub, ca să nu-ți folosească altcineva cheia. Ca să-l ai:

1. Copiază `config.example.js` cu numele `config.js`.
2. Pune cheia ta între ghilimele.

Sau pune cheia direct din meniul jocului (Setări → Relief 3D). Fără cheie, jocul merge oricum, dar România e plată.

## Relief 3D (munții reali)

Fără cheie, România e plată (doar imaginea din satelit). Pentru relief real:

1. Fă-ți cont gratuit pe https://ion.cesium.com
2. Mergi la **Access Tokens** și copiază cheia „Default Token”.
3. Lipește-o în meniul jocului (secțiunea „Relief 3D”) și apasă **Salvează**, sau pune-o în `config.js`.

## Flota

| Categorie | Avioane |
|---|---|
| Planoare | IAR IS-28B2, IAR IS-29D2, Schempp-Hirth Discus-2a |
| Avioane mici | Cessna 172, Cessna 182T, IAR-46S, Zlin Z-142, PZL-104 Wilga 35A, Extra 330SC, Extra 300L |
| Comerciale | Airbus A320neo, Boeing 737-800, Boeing 777-300ER, ATR 72-600 |
| Militare | F-16C, F/A-18C, Eurofighter Typhoon, Dassault Rafale, C-130J, F-35A |

Fiecare are masa, aripa, motoarele, vitezele și limitele lui, plus sunetul motorului lui:
- piston (4 sau 6 cilindri);
- motor stelat (Wilga);
- Rotax (IAR-46);
- turbopropulsor (ATR, C-130);
- reactor de linie, cu „bâzâitul” CFM la 737;
- avion de vânătoare cu postcombustie.

Avioanele de linie au și claxon de tren, iar planoarele au variometru cu bip.

- **Comenzi clasice** (avioanele mici, planoarele, 737, ATR, C-130): manșa mișcă direct suprafețele, iar trimul (Q/E) e esențial.
- **Fly-by-wire** (A320, 777, avioanele de vânătoare): manșa comandă factorul de sarcină. Lăsată liberă, avionul își ține panta. Are protecție la angajare și limită de g.
- **Planoare**: lansare cu troliul (cablul se eliberează singur la ~300–400 m sau cu L), curenți termici sub norii cumulus, frâne aerodinamice (X). Unități metrice: km/h, m, m/s.
- **Avioane de vânătoare**: maneta peste 90% = postcombustie (AB).

La prăbușire, epava își păstrează inerția: se rostogolește, alunecă și scoate scântei. Apar explozie, foc, fum și bucăți care zboară, iar camera se rotește în jurul ei. Dacă avionul se rupe în aer, cade în flăcări și explodează la sol.

## Vreme, oră, lumini

- **Ora:** dimineață, ziua, apus (calculat după poziția reală a soarelui în ziua de azi) sau noapte. Noaptea apar luminile orașelor (dacă ai adăugat în contul Cesium imaginea „Earth at Night”), balizajul pistelor, rampele de apropiere cu lumini secvențiale și luminile avionului: navigație, girofar, stroboscoape și far de aterizare.
- **Vremea:**
  - Senin.
  - Nori cumulus, cu curenți termici.
  - Înnorat: plafon de nori jos; prin nori nu vezi nimic.
  - Ceață la sol.
  - Ploaie, cu rafale.
- **PAPI:** 4 lumini în stânga pistei. 2 albe + 2 roșii = ești pe panta de 3°. Prea multe albe = prea sus, prea multe roșii = prea jos.
- **ILS:** pe pistele mari, romburile mov de pe orizontul artificial arată abaterea de la axul pistei și de la panta de coborâre.
- **Munți:** vântul care urcă panta muntelui dă ascendență (bună pentru planoare). În spatele crestelor aerul coboară și e turbulent.

## Pilot automat

Panoul de sub busolă: **AP** (K), **A/THR** automanetă (J), **APP** apropiere ILS (N), plus butoanele HDG / ALT / V/S / SPD. Cu APP armat, avionul prinde singur axul pistei (LOC) și panta (G/S) și coboară până la minime. Acolo se decuplează și aterizezi tu. Orice mișcare a manșei decuplează pilotul automat.

## Combustibil și încărcătură

Alegi din meniu cât combustibil și cât de încărcat e avionul (pasageri, marfă, armament sau apă de balast la Discus). Avionul greu decolează mai lung. Combustibilul arde după turația motorului (postcombustia arde foarte mult), iar când se termină, motorul se oprește.

## Misiuni

- Tur de pistă cu porți.
- Aterizare cu vânt lateral.
- Circuit de planor Ghimbav (Sânpetru, Prejmer, înapoi).
- Interceptare cu F-16 de la Fetești.
- Aterizare scurtă cu Wilga la Măgura.
- Remorcaj de planor cu Wilga.
- **Zbor de linie cu pasageri** (A320, 737, 777 sau ATR). Se notează:
  - confortul pasagerilor: viraje sub 30°, fără smucituri;
  - punctualitatea față de ora planificată;
  - aterizarea și combustibilul rămas.

  Primești de la 1 la 5 stele. Pe drum se aude gongul din cabină și apar anunțurile echipajului.
- **Salvare montană în Bucegi:** lansezi cu L, din Wilga, un pachet cu parașută lângă Cabana Babele.
- **Parașutiști cu Wilga:** urci la 1000 m, îi lași să sară deasupra aerodromului Ghimbav (cu L), apoi aterizezi.
- **Show aerian cu Extra 330SC:** 10 porți, inclusiv un looping, contra cronometru.
- **Alimentare în zbor cu F/A-18C:** bagi sonda în coșul furtunului de la un KC-130J și ții contactul 15 secunde.

**Clasament:** cele mai bune 5 rezultate la fiecare misiune se salvează în browser, pe calculatorul tău. Le vezi sub descrierea misiunii și în Carnetul de zbor.

## Grafică, încărcare, pauză

- **Grafică** (în meniu sau în pauză):
  - **Mică:** pentru laptopuri slabe. Mai puține detalii de teren, rezoluție redusă, fără clădiri.
  - **Medie:** setarea implicită.
  - **Ridicată:** rezoluție completă și mai multe detalii.

  Dacă jocul merge sub 18 cadre pe secundă, te anunță.
- **Ecran de încărcare** cu bară de progres și sfaturi, cât se încarcă terenul.
- **Esc în zbor** deschide meniul de pauză. De acolo schimbi imediat ora, vremea, anotimpul, vântul și grafica, sau repornești zborul.

## Sunete de cabină

- Clicuri la flaps, tren, spoilere și frâna de parcare.
- Motorașul hidraulic al trenului și al flapsurilor.
- **Avioanele de linie și C-130** au apelurile automate, în engleză, ca în avioanele adevărate:
  - la decolare: „eighty knots”, „V one”, „rotate”, „positive rate”;
  - la aterizare: „one thousand”, „five hundred”, „minimums”, „fifty, forty, thirty, twenty, ten” (la A320 și „retard”).
- **Avertizările GPWS** (avioane de linie și militare): „SINK RATE”, „PULL UP”, „TOO LOW GEAR”, „BANK ANGLE”. Apar și scrise pe ecran.

## Cabina

Camera „cabină” (C) arată panoul de bord al avionului:
- **Avioanele mici:** cele 6 ceasuri clasice, plus turație, combustibil, flaps și trim.
- **Planoarele:** vitezometru în km/h, variometru, altimetru în metri și sfoara de girație pe parbriz.
- **Avioanele de linie, ATR și C-130:** ecrane PFD și ND.
- **Avioanele de vânătoare:** HUD verde, cu vectorul viteză.

## Trafic și controlul traficului aerian (ATC)

- **Trafic:** la aeroporturile din jur apar avioane de linie, ATR, avioane mici și avioane militare (la Fetești, Kogălniceanu, Câmpia Turzii) care decolează și aterizează pe pista din vânt. Dacă ești pe pistă, cel de pe finală ratează aterizarea. Dacă te ciocnești de unul, e prăbușire.
- **ATC:** turnul îți dă autorizarea de decolare (sau te ține pe loc dacă e trafic pe finală). București Control îți dă altitudinea și direcția, apoi coborârea și apropierea, iar turnul de la destinație îți dă autorizarea de aterizare. La final primești nota pentru disciplina radio. Vocea în română apare dacă browserul are una (Windows: Setări → Oră și limbă → Vorbire).

## Carieră

Bifezi **Mod carieră** în meniu și începi ca elev pilot: Cessna 172, IAR-46S și IS-28B2. Brevetele (PPL, planorist, CPL, pilot de linie, pilot militar) deblochează restul avioanelor. **Carnet de zbor** arată orele, aterizările, brevetele cu ce mai ai de făcut și ultimele zboruri.

## Piloți și copii de siguranță

Apasă pe numele pilotului din ecranul de start, de exemplu „Pilot · Elev pilot”.

- **Mai mulți piloți pe același calculator.** Fiecare are cariera, carnetul de zbor, recordurile și ultimele alegeri din meniu ale lui. „Pilot nou” creează unul gol, iar „Alege” trece la altul.
- **Progresul e salvat doar în browser.** Dacă ștergi datele browserului sau treci pe alt calculator, îl pierzi, așa că fă din când în când o copie de siguranță:
  - **Salvează fișier:** descarcă un fișier `.json` cu tot progresul.
  - **Copiază codul:** copiază un cod de salvare (începe cu `AL1-`), pe care îl poți trimite pe mail sau pe chat.
- **Pe alt calculator,** în aceeași fereastră, la „Încarcă un pilot salvat”, alegi fișierul sau lipești codul, iar pilotul apare în listă.
- Dacă ai zburat mult și n-ai făcut nicio copie de o săptămână, butonul pilotului se colorează în portocaliu.

## Reluare, hartă, anotimpuri, joystick

- **U:** reluarea zborului, cu 4 camere (urmărire, orbită, din turn, trecere pe lângă avion), pauză, viteză și derulare.
- **M:** harta României. Un click pe un aeroport îl face destinație.
- **Anotimp:**
  - Vara.
  - Toamna, cu zăpadă pe vârfuri.
  - Iarna, cu zăpadă aproape peste tot, piste alunecoase și ninsoare în loc de ploaie.
- **Temperatura reală** schimbă densitatea aerului: iarna avionul urcă mai bine.
- **Gheață:** în nori sau precipitații, sub 0 °C, se adună gheață pe aripi (angajare mai devreme, rezistență mai mare). Avioanele mari și militare au dezghețare (I).
- **Joystick / manșă** (în meniu): alegi axa pentru fiecare comandă (cu inversare) și butoanele pentru tren, flaps, frână, pilot automat, cameră, spoilere și revers. Setările se salvează.

## Fișiere

- `index.html` — pagina și interfața
- `js/intro.js` — introducerea CGS Studios, la deschiderea jocului
- `js/i18n.js` — traducerile (engleză, germană, maghiară)
- `js/profiles.js` — piloții (conturi locale) și copiile de siguranță
- `js/tutorial.js` — lecțiile, instrucțiunile înainte de zbor și „Zbor rapid”
- `itch/` — arhiva pentru itch.io, coperta, capturile și ghidul de publicare (`itch/PUBLICARE-ITCH.md`)
- `js/aircraft.js` — datele și modelele 3D ale avioanelor
- `js/game.js` — fizica de zbor, camera, instrumentele, sunetul
- `js/extras.js` — vreme și oră, lumini, ILS/PAPI, pilot automat, combustibil, munți, misiuni, remorcaj, panouri de bord
- `js/extras2.js` — trafic, ATC, carieră, reluare, hartă, anotimpuri, joystick
- `js/extras3.js` — ecran de încărcare, grafică, meniul de pauză, sunete de cabină și GPWS, zboruri de linie, misiunile noi, clasament
- `airports-ro.js` — aeroporturile din România (din datele publice OurAirports), folosit de joc
- `airports-ro.json` — aceleași date, ca JSON
- `config.js` — cheia Cesium (opțional; nu se pune pe GitHub, pornești de la `config.example.js`)

## Comenzi

| Tastă | Ce face |
|---|---|
| ↑ / ↓ | botul în jos / sus (manșa se mișcă treptat) |
| ← / → | înclinare |
| A / D | palonier; la sol bracează roata din față sau din coadă |
| W / S | manetă motor |
| Q / E | trim bot sus / jos (nu la fly-by-wire) |
| F / V | flaps |
| G | tren escamotabil |
| X | spoilere / frâne aerodinamice |
| Z | revers (ține apăsat, la sol) |
| L | eliberează cablul troliului (planoare) |
| Spațiu | frână (ține apăsat) |
| Shift + A / D | la sol: volanul roții de bot până la ~70° (avioane mari) sau frână doar pe roata din stânga/dreapta (avioane mici; roata de coadă devine liberă) |
| B | frâna de parcare |
| Y | manșă cu mouse-ul |
| C | cameră (urmărire, cabină, orbită) |
| K / J / N | pilot automat / automanetă / APP (ILS) |
| M | harta mare |
| U | reluarea zborului |
| I | dezghețare |
| , / . | cap ales la pilotul automat −/+ 5° |
| T | timp accelerat ×1 / ×2 / ×4 / ×8 |
| R | repornire · P pauză · H ascunde ajutorul |
| Esc | meniul de pauză (ora, vremea, anotimpul, vântul, grafica) |

## Publicare pe internet

Folderul se poate pune pe GitHub Pages, Netlify sau orice găzduire de fișiere statice. Dacă folosești cheia Cesium pe un site public, în contul Cesium poți restrânge cheia doar la adresa site-ului tău.
