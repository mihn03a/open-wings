# Publicarea pe itch.io

## Ce e în folderul `itch/`

| Fișier | La ce folosește |
|---|---|
| `open-wings-web.zip` | Jocul. Se încarcă pe itch.io ca „HTML”. |
| `cover-630x500.png` | Coperta (Cover image). |
| `banner-960x540.png` | Imagine mare, opțională, pentru partea de sus a paginii. |
| `screenshots/*.jpg` | Capturi din joc (1600×900). |

Dacă schimbi ceva în joc, refă arhiva cu `python itch/fa-arhiva.py` (din folderul jocului).

## Pași pe itch.io

1. **Fă-ți contul.** itch.io cere vârsta minimă din condițiile lor. Dacă nu o ai, contul îl face un părinte.
2. **Creează pagina.** Dashboard → **Create new project**.
3. **Completează câmpurile:**
   - **Title:** Open Wings: Romania
   - **Project URL:** de exemplu `open-wings`
   - **Short description:** textul scurt de mai jos
   - **Classification:** Games
   - **Kind of project:** **HTML**
   - **Release status:** Released (sau In development)
   - **Pricing:** No payments (gratuit; vezi mai jos de ce)
4. **Uploads:** încarcă `open-wings-web.zip` și bifează **This file will be played in the browser**.
5. **Embed options:**
   - Viewport dimensions: **1280 × 720**
   - bifează **Click to launch in fullscreen** sau **Fullscreen button**
   - Mobile friendly: **nu** (jocul e greu pentru telefoane)
   - Enable scrollbars: **nu**
6. **Imagini:**
   - **Cover image:** `cover-630x500.png`
   - **Screenshots:** cele 5 imagini din `screenshots/`
7. **Text și detalii:**
   - **Description:** textul lung de mai jos (în engleză, cu partea în română la final)
   - **Genre:** Simulation
   - **Tags:** `flight-simulator`, `flight`, `airplanes`, `simulation`, `3d`, `romania`, `aviation`, `browser`
   - **Languages:** English, Romanian, German, Hungarian
   - **Inputs:** Keyboard, Mouse, Joystick
8. **Salvează.** Apasă **Save**, verifică pagina (View page), apoi pune-o pe Public.

## Foarte important: cheia Cesium

Arhiva folosește cheia publică din `config.public.js`, nu cheia ta privată din `config.js`. Verifică în contul Cesium că acea cheie are adresele potrivite:

1. Intră pe https://ion.cesium.com → **Access Tokens** → cheia **„Open Wings public”**.
2. La **Allowed URLs** trebuie să fie:
   - `https://mihn03a.github.io` (GitHub Pages)
   - `https://*.itch.zone` (acolo rulează jocurile HTML de pe itch.io)
   - `https://*.hwcdn.net`
   - `http://localhost:8080` (ca să meargă și la tine pe calculator)
3. **Testează jocul pe itch.io după ce salvezi.** Dacă munții nu mai apar, deschide consola browserului (F12) și vezi de pe ce adresă rulează jocul, apoi adaug-o la Allowed URLs.

**Limite:** planul gratuit Cesium e pentru proiecte **necomerciale** și are o limită lunară de folosire. De aceea:

- publică jocul **gratuit**, fără plată și fără donații obligatorii;
- dacă jocul ajunge foarte popular, harta se poate opri până luna următoare.

Harta fără cheie și harta mare folosesc imagini Esri. Atribuirea „© Esri” apare deja în joc.

---

## Short description (în engleză, max ~120 caractere)

> Fly over the real Romania: 42 airports, 20 aircraft, missions, lessons and realistic physics, right in your browser.

## Description (textul lung, de copiat pe pagină)

**Open Wings: Romania** is a free browser flight simulator set over the real Romania, using real satellite imagery and real terrain, from the Danube Delta to the Carpathians.

**What's inside**
- **42 Romanian airports and airfields**, from Bucharest Otopeni to small grass strips like Ghimbav and Măgura.
- **20 aircraft:**
  - gliders (IS-28B2, IS-29D2, Discus);
  - light aircraft (Cessna 172/182, IAR-46, Zlin, Wilga, Extra 300/330);
  - airliners (A320neo, 737-800, 777-300ER, ATR 72);
  - military jets (F-16, F/A-18, Typhoon, Rafale, F-35, C-130).
- **Realistic flight physics:**
  - fly-by-wire on Airbus and fighter jets, conventional controls with trim on the others;
  - crosswind, thermals and ridge lift for gliders, icing in winter.
- **6 step-by-step lessons:** takeoff, turns, landing, autopilot and ILS, gliding, fighter jets.
- **11 missions:**
  - traffic pattern, crosswind landing, glider cross-country;
  - F-16 interception, short-field landing;
  - glider aerotow, airline flight with passengers;
  - mountain rescue in the Bucegi, skydivers, air show;
  - air-to-air refuelling.
- **Air traffic control with voice, AI traffic and cockpit callouts** (the radio-altimeter calls and GPWS warnings real airliners give).
- **Career mode** with licences (PPL, CPL, ATPL, military), a logbook and local leaderboards.
- **Time of day, weather (clouds, fog, rain, snow) and seasons**, all changeable mid-flight.
- **Replay system and a full map of Romania.**
- **4 languages:** English, Romanian, German, Hungarian.

**Controls:** keyboard (arrows, W/S throttle, A/D rudder), mouse yoke (Y) or joystick (configurable). New to flying? Click **Lessons** in the menu.

**Saving:** progress is stored in your browser. Use **Pilots → Save file / Copy code** to back it up or move it to another computer.

Works best on a desktop or laptop with a recent Chrome, Edge or Firefox.

---

**Română:** simulator de zbor gratuit deasupra României reale. Include 42 de aeroporturi, 20 de avioane, lecții pas cu pas, misiuni, carieră cu brevete, ATC cu voce, vreme și anotimpuri. Se poate juca în română, engleză, germană și maghiară.

Made in Romania with CesiumJS. Map data © Cesium, Esri, OpenStreetMap contributors. Airport data: OurAirports (public domain).
