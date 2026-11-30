/* Aripi Libere: România — extensii, partea a treia.
 * 1. Ecran de încărcare și setarea de grafică (Mică / Medie / Mare).
 * 2. Meniul de pauză (Esc): schimbi ora, vremea, anotimpul, vântul și grafica din zbor.
 * 3. Sunete de cabină: clicuri la tren și flaps, motorașul trenului, gong de cabină,
 *    apelurile de altitudine („fifty, forty, thirty…”), apelurile la decolare și avertizările GPWS.
 * 4. Zbor de linie cu pasageri (confort, punctualitate, aterizare, combustibil).
 * 5. Misiuni noi: salvare montană, parașutiști, show aerian, alimentare în zbor.
 * 6. Clasament local pentru misiuni (cele mai bune 5 rezultate, salvate în browser).
 */
window.GeoExtras3 = function (C, HX) {
"use strict";
const { S, G, ENV, viewer, scene, globe, AIRPORTS, FLEET, clamp, D2R, KT, FT, FPM } = C;
const $ = id => document.getElementById(id);
const V3 = THREE.Vector3;
const X = () => window.__X || {}, X2 = () => window.__X2 || {};
const T = s => (window.I18N ? I18N.tr(s) : s);
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const tmpE = new THREE.Euler(0, 0, 0, 'YXZ');
const att = () => tmpE.setFromQuaternion(S.q, 'YXZ'); // x = tangaj, -z = înclinare, -y = cap
const headingDeg = () => ((-att().y / D2R) % 360 + 360) % 360;
const gearLow = () => Math.min(...C.AC.gear.points.map(p => p.y));
const raFt = () => (G.agl + gearLow()) * FT; // radioaltimetrul, la roți
const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function chain(name, fn) {
  const old = HX[name];
  HX[name] = old ? function (...a) { const r = old.apply(this, a); fn.apply(this, a); return r; } : fn;
}
const css = document.createElement('style');
css.textContent = `
#loadScr{position:fixed;inset:0;z-index:15;display:grid;place-items:center;background:radial-gradient(120% 90% at 50% 20%, rgba(43,95,184,.45), rgba(5,10,18,.96));pointer-events:none;transition:opacity .5s}
#loadScr.off{opacity:0}
#loadScr .box{width:min(440px, calc(100vw - 32px));display:flex;flex-direction:column;gap:12px;text-align:center}
#loadScr h2{margin:0;font-size:22px}
#loadScr .bar{height:6px;border-radius:3px;background:rgba(255,255,255,.1);overflow:hidden}
#loadScr .bar i{display:block;height:100%;width:0;background:linear-gradient(90deg,var(--acc),#b6ffe9);transition:width .3s}
#loadScr p{margin:0;color:var(--dim);font-size:13px;line-height:1.5}
#pauseM{position:fixed;inset:0;z-index:18;display:grid;place-items:center;background:rgba(5,10,18,.55);padding:16px}
#pauseM .card{max-width:520px}
#pauseM h2{margin:0;font-size:24px}
#pauseM .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px}
#pauseM .row{display:flex;gap:8px;flex-wrap:wrap}
#pauseM .row .btn{flex:1;font-size:14px;padding:10px}
#gpws{top:22%;left:50%;transform:translateX(-50%);font-family:var(--mono);font-weight:700;font-size:22px;letter-spacing:.18em;padding:4px 14px}
#gpws.red{color:var(--crit);text-shadow:0 0 12px rgba(255,80,80,.6)}
#gpws.amber{color:var(--warn);text-shadow:0 0 12px rgba(255,180,70,.5)}
.recs{margin-top:8px;font-size:12px;color:var(--dim)}
.recs ol{margin:4px 0 0;padding-left:20px}
.recs li{margin:2px 0}
.recs b{color:var(--acc);font-family:var(--mono)}
`;
document.head.appendChild(css);

/* =====================================================================
 * 1. ECRAN DE ÎNCĂRCARE ȘI GRAFICĂ
 * ===================================================================== */
const TIPS = [
  'Ține bila de la mijloc cu palonierul în viraje: avionul zboară mai curat.',
  'La aterizare, rotunjește lin la 5–10 m deasupra pistei și lasă avionul să se așeze singur.',
  'Apasă Esc în zbor ca să schimbi vremea, ora sau anotimpul fără să o iei de la capăt.',
  'Indicatorul PAPI: 2 lumini albe și 2 roșii înseamnă că ești pe panta bună.',
  'Planoarele urcă sub norii cumulus: caută bipurile variometrului și spiralează strâns.',
  'Dacă jocul merge greu, alege Grafică: Mică din meniu.',
  'Avioanele de linie te anunță singure când ești prea jos sau cobori prea repede.',
  'Apasă U după un zbor ca să-l vezi din alte unghiuri.'
];
const ld = document.createElement('div'); ld.id = 'loadScr'; ld.className = 'off'; ld.hidden = true;
ld.innerHTML = '<div class="box"><h2 id="ldT">Se încarcă…</h2><div class="bar"><i id="ldBar"></i></div><p id="ldS"></p><p id="ldTip"></p></div>';
document.body.appendChild(ld);
const LD = { on: false, q: 0, maxQ: 1, prog: 0, t0: 0 };
globe.tileLoadProgressEvent.addEventListener(n => { LD.q = n; if (n > LD.maxQ) LD.maxQ = n; });
function loadFrame() {
  const want = C.started && S.frozen && !S.crashed;
  if (want && !LD.on) {
    LD.on = true; LD.maxQ = Math.max(1, LD.q); LD.prog = 0; LD.t0 = performance.now();
    const ap = C.spawnArgsAp;
    $('ldT').textContent = C.AC.name; $('ldS').textContent = ap ? `${ap.icao} · ${ap.short}` : '';
    $('ldTip').textContent = pick(TIPS);
    ld.hidden = false; requestAnimationFrame(() => ld.classList.remove('off'));
  }
  if (LD.on) {
    const tilesP = 1 - LD.q / LD.maxQ, timeP = Math.min(1, (performance.now() - LD.t0) / 9000);
    LD.prog = Math.max(LD.prog, Math.min(.97, .15 + .85 * Math.max(tilesP * .9, timeP * .6)));
    $('ldBar').style.width = Math.round((want ? LD.prog : 1) * 100) + '%';
  }
  if (!want && LD.on) { LD.on = false; ld.classList.add('off'); setTimeout(() => { if (!LD.on) ld.hidden = true; }, 550); }
}

const GFX = {
  mica: { sse: 4, rec: true, res: .75, fxaa: false, bld: false, cache: 150, pre: false },
  medie: { sse: 2, rec: true, res: 1, fxaa: true, bld: true, cache: 300, pre: true },
  mare: { sse: 1.4, rec: false, res: 1, fxaa: true, bld: true, cache: 600, pre: true }
};
let gfx = 'medie';
try { gfx = localStorage.getItem('geo-ro-gfx') || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4 ? 'mica' : 'medie'); } catch (e) {}
if (!GFX[gfx]) gfx = 'medie';
function applyGfx(q) {
  gfx = GFX[q] ? q : 'medie'; const g = GFX[gfx];
  try { localStorage.setItem('geo-ro-gfx', gfx); } catch (e) {}
  globe.maximumScreenSpaceError = g.sse; globe.tileCacheSize = g.cache;
  globe.preloadSiblings = g.pre; globe.preloadAncestors = true;
  viewer.useBrowserRecommendedResolution = g.rec; viewer.resolutionScale = g.res;
  if (scene.postProcessStages.fxaa) scene.postProcessStages.fxaa.enabled = g.fxaa;
  applyBuildings();
  document.querySelectorAll('.selGfx').forEach(s => { s.value = gfx; });
}
function applyBuildings() {
  const g = GFX[gfx];
  for (let i = 0; i < scene.primitives.length; i++) { const p = scene.primitives.get(i); if (p instanceof Cesium.Cesium3DTileset) p.show = g.bld; }
}
function gfxSelect(id) {
  const s = document.createElement('select'); s.id = id; s.className = 'selGfx';
  s.innerHTML = '<option value="mica">Mică</option><option value="medie">Medie</option><option value="mare">Ridicată</option>';
  s.value = gfx; s.addEventListener('change', () => applyGfx(s.value));
  return s;
}
// lista din meniul principal, lângă combustibil și încărcătură
{
  const row = document.getElementById('gfxSlot');
  if (row) { const l = document.createElement('label'); l.className = 'field'; l.innerHTML = '<span class="lbl">Grafică</span>'; l.appendChild(gfxSelect('selGfx')); row.replaceWith(l); }
}
applyGfx(gfx);
setTimeout(applyBuildings, 4000); setTimeout(applyBuildings, 12000); // clădirile se încarcă mai târziu
// cadre pe secundă
const FPS = { n: 0, t: performance.now(), v: 60, low: 0, warned: false };
scene.postRender.addEventListener(() => {
  FPS.n++; const now = performance.now();
  if (now - FPS.t >= 1000) {
    FPS.v = FPS.n * 1000 / (now - FPS.t); FPS.n = 0; FPS.t = now;
    if (C.started && !S.frozen && !C.paused && FPS.v < 18 && gfx !== 'mica') FPS.low++; else FPS.low = 0;
    if (FPS.low > 15 && !FPS.warned) { FPS.warned = true; C.showMsg('Jocul merge greu', `${Math.round(FPS.v)} cadre pe secundă. Apasă Esc și alege Grafică: Mică.`, 7000); }
    if (PM.open) $('pmFps').textContent = `${Math.round(FPS.v)} FPS`;
  }
});

/* =====================================================================
 * 2. MENIUL DE PAUZĂ (Esc)
 * ===================================================================== */
const PM = { open: false };
const pm = document.createElement('div'); pm.id = 'pauseM'; pm.hidden = true;
pm.innerHTML = `<div class="card">
  <div style="display:flex;justify-content:space-between;align-items:baseline"><h2>Pauză</h2><span class="lbl num" id="pmFps"></span></div>
  <div class="grid" id="pmGrid"></div>
  <div class="row"><button class="btn" type="button" id="pmGo">Continuă</button><button class="btn" type="button" id="pmRe">Repornește zborul</button><button class="btn" type="button" id="pmMenu">Meniu principal</button></div>
  <p class="lbl" style="margin:0;text-transform:none;letter-spacing:0">Schimbările de vreme, oră și anotimp se aplică imediat, fără să pornești din nou. Esc închide meniul.</p>
</div>`;
document.body.appendChild(pm);
const PSEL = [['selTime', 'Ora'], ['selWx', 'Vreme'], ['selSeason', 'Anotimp'], ['selWind', 'Vânt']];
PSEL.forEach(([id, lbl]) => {
  const src = $(id); if (!src) return;
  const l = document.createElement('label'); l.className = 'field'; l.innerHTML = `<span class="lbl">${lbl}</span>`;
  const s = src.cloneNode(true); s.id = 'p_' + id; s.addEventListener('change', () => liveChange(id, s.value));
  l.appendChild(s); $('pmGrid').appendChild(l);
});
{ const l = document.createElement('label'); l.className = 'field'; l.innerHTML = '<span class="lbl">Grafică</span>'; l.appendChild(gfxSelect('p_gfx')); $('pmGrid').appendChild(l); }
function curAp() { return C.spawnArgsAp || C.nearestAirport()[0]; }
function liveChange(id, v) {
  const main = $(id); if (main) main.value = v;
  const ap = curAp();
  if (id === 'selTime') { ENV.time = v; if (X().applyTime) X().applyTime(G.lat || ap.lat, G.lon || ap.lon); }
  if (id === 'selWx') { ENV.weather = v; if (X().applyWeather) X().applyWeather(ap); }
  if (id === 'selSeason') ENV.season = v;
  if (id === 'selWind') { ENV.windKt = v === 'calm' ? 0 : parseInt(v, 10); ENV.gust = v.endsWith('g'); if (ENV.weather === 'ploaie') { ENV.gust = true; ENV.windKt = Math.max(ENV.windKt, 12); } }
  if (X2().applySeason) X2().applySeason(ap); // ploaie / ninsoare, temperatură, aderența pistei
  // curenții termici: doar ziua, pe vreme senină sau cu cumulus, și nu iarna
  ENV.thermalsOn = (ENV.weather === 'senin' || ENV.weather === 'cumulus') && (ENV.sunElev === undefined || ENV.sunElev > 12) && ENV.season !== 'iarna';
  const tc = C.thermalClouds; if (tc) tc.show = ENV.weather === 'cumulus' && ENV.thermalsOn;
}
function pauseMenu(on) {
  PM.open = on; pm.hidden = !on; C.setPaused(on);
  if (on) {
    C.hideMsg();
    const cur = { selTime: ENV.time, selWx: ENV.weather, selSeason: ENV.season || 'vara', selWind: ENV.windKt ? ENV.windKt + (ENV.gust ? 'g' : '') : 'calm' };
    PSEL.forEach(([id]) => { const s = $('p_' + id); if (s && [...s.options].some(o => o.value === cur[id])) s.value = cur[id]; });
    $('pmFps').textContent = `${Math.round(FPS.v)} FPS`;
  }
}
HX.escape = () => {
  if (!C.started || S.frozen) return false;
  if ((X2().MAP && X2().MAP.open) || (X2().RP && X2().RP.on)) return true; // Esc închide harta / reluarea (în extras2.js)
  pauseMenu(!PM.open); return true;
};
$('pmGo').addEventListener('click', () => pauseMenu(false));
$('pmRe').addEventListener('click', () => { pauseMenu(false); if (window.__GEO && C.spawnArgs) window.__GEO.spawn(...C.spawnArgs); });
$('pmMenu').addEventListener('click', () => { pauseMenu(false); C.openMenu(); });

/* =====================================================================
 * 3. SUNETE DE CABINĂ ȘI APELURI
 * ===================================================================== */
let SA = null;
function initSA() {
  const A = C.AU; if (!A || SA) return;
  const ctx = A.ctx;
  const hum = ctx.createGain(); hum.gain.value = 0;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 320;
  const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 95; o.start(); o.connect(lp); lp.connect(hum); hum.connect(A.master);
  SA = { ctx, hum, o };
}
function click(vol, f) { // clicul unui comutator sau al manetei de flaps
  if (!SA || !C.soundOn) return;
  const ctx = SA.ctx, t = ctx.currentTime, src = ctx.createBufferSource(); src.buffer = C.AU.nb;
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f || 2200; bp.Q.value = 3;
  const g = ctx.createGain(); g.gain.setValueAtTime(vol || .5, t); g.gain.exponentialRampToValueAtTime(.001, t + .045);
  src.connect(bp); bp.connect(g); g.connect(C.AU.master); src.start(t); src.stop(t + .06);
}
function chime() { // gongul din cabină („ding-dong”)
  if (!SA || !C.soundOn) return;
  const ctx = SA.ctx, t = ctx.currentTime;
  [[659, 0], [523, .55]].forEach(([f, dt]) => {
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
    const g = ctx.createGain(); g.gain.setValueAtTime(.0001, t + dt); g.gain.exponentialRampToValueAtTime(.25, t + dt + .02); g.gain.exponentialRampToValueAtTime(.0001, t + dt + 1.4);
    o.connect(g); g.connect(C.AU.master); o.start(t + dt); o.stop(t + dt + 1.5);
  });
}
// vocea avionului (în engleză, ca în avioanele adevărate)
let enVoice = null;
function pickVoice() { if (!window.speechSynthesis) return; const vs = speechSynthesis.getVoices(); enVoice = vs.find(v => /^en[-_]US/i.test(v.lang)) || vs.find(v => /^en/i.test(v.lang)) || null; }
if (window.speechSynthesis) { pickVoice(); speechSynthesis.addEventListener('voiceschanged', pickVoice); }
function say(txt, urgent) {
  if (!window.speechSynthesis || !C.soundOn || C.paused) return;
  if (urgent || speechSynthesis.speaking) speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(txt); u.lang = 'en-US'; if (enVoice) u.voice = enVoice;
  u.rate = 1.15; u.pitch = .85; u.volume = 1; speechSynthesis.speak(u);
}
const gp = document.createElement('div'); gp.id = 'gpws'; gp.className = 'hud glass'; gp.hidden = true; document.body.appendChild(gp);
const CO = { prev: { gear: null, flap: null, spd: null, park: null }, ra: 0, armed: {}, t: {}, gpT: 0, to: {}, air0: 0 };
const RA_CALLS = [[2500, 'twenty five hundred'], [1000, 'one thousand'], [500, 'five hundred'], [200, 'minimums'], [100, 'one hundred'], [50, 'fifty'], [40, 'forty'], [30, 'thirty'], [20, 'twenty'], [10, 'ten']];
function resetCallouts() {
  CO.prev = { gear: S.gearDown, flap: S.flapSet, spd: S.spoilerSet, park: S.parking };
  CO.ra = raFt(); RA_CALLS.forEach(([h]) => { CO.armed[h] = CO.ra > h + 30; }); CO.t = {}; CO.to = {}; CO.air0 = S.simT;
  gp.hidden = true;
}
function every(key, sec) { const now = S.simT; if (CO.t[key] !== undefined && now - CO.t[key] < sec) return false; CO.t[key] = now; return true; }
function soundFrame(dt) {
  if (C.AU && !SA) initSA();
  if (!CO.ready) { CO.ready = true; resetCallouts(); }
  if (!SA || S.crashed) { if (SA) SA.hum.gain.setTargetAtTime(0, SA.ctx.currentTime, .1); gp.hidden = true; return; }
  const AC = C.AC, t = SA.ctx.currentTime;
  // clicuri la comenzi
  const p = CO.prev;
  if (p.flap !== null && S.flapSet !== p.flap) click(.6, 1800);
  if (p.gear !== null && S.gearDown !== p.gear) click(.7, 1400);
  if (p.spd !== null && S.spoilerSet !== p.spd) click(.5, 2600);
  if (p.park !== null && S.parking !== p.park) click(.6, 900);
  p.flap = S.flapSet; p.gear = S.gearDown; p.spd = S.spoilerSet; p.park = S.parking;
  // motorașul hidraulic al trenului și al flapsurilor
  const gearMoving = AC.gear.retract && S.gearPos > .01 && S.gearPos < .99;
  const flapMoving = AC.flaps && AC.flaps.names && Math.abs(S.flapPos - S.flapSet) > .02 && AC.cat !== 'planor';
  const big = AC.cat === 'comercial' || AC.cat === 'militar';
  SA.hum.gain.setTargetAtTime(C.soundOn && C.started && (gearMoving || flapMoving) ? (gearMoving ? .07 : .035) * (C.camMode === 1 ? 1.4 : 1) : 0, t, .15);
  SA.o.frequency.setTargetAtTime(gearMoving ? (big ? 70 : 110) : 140, t, .2);
  // apelurile (doar avioanele mari, cu calculator de bord)
  const airliner = AC.cat === 'comercial' || AC.id === 'c130';
  const ra = raFt(), sink = -S.vel.y * FPM, kt = S.ias * KT;
  if (airliner) {
    // decolarea: „eighty knots”, „V one”, „rotate”, „positive rate”
    if (S.onGround && S.thr > .5 && S.vel.length() > 3) {
      if (kt > 80 && !CO.to.k80) { CO.to.k80 = true; say('eighty knots'); }
      if (kt > AC.speeds.vr - 6 && !CO.to.v1) { CO.to.v1 = true; say('V one'); }
      if (kt > AC.speeds.vr && !CO.to.vr) { CO.to.vr = true; say('rotate'); }
    }
    if (CO.to.vr && !CO.to.pr && !S.onGround && S.vel.y > 1.5 && ra > 35) { CO.to.pr = true; say('positive rate'); }
    if (S.onGround && kt < 40) CO.to = {};
    // altitudinile la coborâre
    if (!S.onGround && S.vel.y < -.3) {
      for (const [h, txt] of RA_CALLS) {
        if (CO.armed[h] && CO.ra > h && ra <= h) {
          CO.armed[h] = false;
          if (h <= 500 && !S.gearDown) continue;
          if (h === 10 && AC.id === 'a320' && S.thr > .05) say('retard', true); else say(txt, h <= 100);
        }
      }
    }
    RA_CALLS.forEach(([h]) => { if (ra > h * 1.15 + 60) CO.armed[h] = true; });
  }
  CO.ra = ra;
  // GPWS: avertizări de teren pentru avioanele mari și cele militare
  let warn = '', lvl = '';
  if ((airliner || AC.cat === 'militar') && !S.onGround && S.simT - CO.air0 > 6 && ra > 30 && ra < 2450) {
    if (sink > 1.35 * ra + 1700) { warn = 'PULL UP'; lvl = 'red'; if (every('pull', 1.6)) say('whoop whoop, pull up', true); }
    else if (sink > ra + 1150) { warn = 'SINK RATE'; lvl = 'amber'; if (every('sink', 2.6)) say('sink rate'); }
    else if (airliner && AC.gear.retract && !S.gearDown && ra < 500 && kt < 190 && sink > 200) { warn = 'TOO LOW GEAR'; lvl = 'red'; if (every('gear', 3)) say('too low, gear', true); }
  }
  if (!warn && airliner && !S.onGround && S.simT - CO.air0 > 6) {
    const bank = Math.abs(att().z) / D2R;
    if (bank > 35) { warn = 'BANK ANGLE'; lvl = 'amber'; if (every('bank', 3)) say('bank angle, bank angle'); }
  }
  gp.hidden = !warn || C.paused; if (warn) { gp.textContent = warn; gp.className = 'hud glass ' + lvl; }
}

/* =====================================================================
 * 4. CLASAMENT (rezultatele cele mai bune, salvate pe acest calculator)
 * ===================================================================== */
const REC_KEY = 'geo-ro-records';
let RECS = {};
try { RECS = JSON.parse(localStorage.getItem(REC_KEY) || '{}') || {}; } catch (e) { RECS = {}; }
function addRecord(id, sc) {
  const list = RECS[id] || [];
  const e = { v: sc.v, fmt: sc.fmt, lower: !!sc.lower, ac: C.AC.name, d: new Date().toISOString().slice(0, 10), t: Date.now() };
  list.push(e); list.sort((a, b) => e.lower ? a.v - b.v : b.v - a.v);
  RECS[id] = list.slice(0, 5);
  try { localStorage.setItem(REC_KEY, JSON.stringify(RECS)); } catch (err) {}
  const rank = RECS[id].indexOf(e);
  const name = (X().MISSIONS && X().MISSIONS[id]) ? X().MISSIONS[id].name : id;
  if (rank === 0 && list.length > 1) setTimeout(() => C.showMsg('🏆 Record nou!', `${name}: ${sc.fmt}`, 7000), 6000);
  else if (rank >= 0) setTimeout(() => C.showMsg(`Locul ${rank + 1} în clasament`, `${name}: ${sc.fmt}`, 6000), 6000);
  recUI();
}
function recHTML(id) {
  const list = RECS[id]; if (!list || !list.length) return '';
  return `<div class="recs"><span class="lbl">Clasament pe acest calculator</span><ol>${list.map(r => `<li><b>${r.fmt}</b> · ${r.ac} · ${r.d}</li>`).join('')}</ol></div>`;
}
function recUI() {
  const box = $('misInfo'); if (!box) return;
  const old = box.querySelector('.recs'); if (old) old.remove();
  const h = recHTML($('selMis').value); if (h) box.insertAdjacentHTML('beforeend', h);
}
$('selMis').addEventListener('change', recUI);
const oldEnd = HX.missionEnd;
HX.missionEnd = (id, ok, score) => { if (oldEnd) oldEnd(id, ok, score); if (ok && score) addRecord(id, score); };
// clasamentul apare și în carnetul de zbor
$('bLog').addEventListener('click', () => {
  const ms = X().MISSIONS || {};
  const rows = Object.keys(RECS).filter(k => RECS[k] && RECS[k].length && ms[k]).map(k => `<tr><td>${ms[k].name}</td><td><b>${RECS[k][0].fmt}</b></td><td>${RECS[k][0].ac}</td><td>${RECS[k][0].d}</td></tr>`).join('');
  if (rows) $('logBody').insertAdjacentHTML('beforeend', `<h3>Recorduri la misiuni</h3><table class="joy"><tr><th>Misiune</th><th>Cel mai bun</th><th>Avion</th><th>Data</th></tr>${rows}</table>`);
});

/* =====================================================================
 * 5. MISIUNI NOI
 * ===================================================================== */
const unlocked = id => !X2().unlocked || X2().unlocked(id);
// după pornire, întoarce avionul spre direcția dată, la înălțimea și viteza date (sistem local)
function setFlight(hdg, y, v) {
  const e = att(), h = hdg * D2R, sp = v || S.vel.length();
  S.q.setFromEuler(new THREE.Euler(e.x, -h, 0, 'YXZ'));
  S.vel.set(Math.sin(h) * sp, 0, -Math.cos(h) * sp);
  if (y !== undefined) S.pos.y = y;
}
const ents = [];
function addEnt(o) { const e = viewer.entities.add(o); ents.push(e); return e; }
function clearEnts() { ents.forEach(e => viewer.entities.remove(e)); ents.length = 0; }
const groundAt = (lat, lon, fb) => { const h = globe.getHeight(Cesium.Cartographic.fromDegrees(lon, lat)); return h === undefined ? fb : h; };
async function sampleH(lat, lon, fb) {
  try { const r = await Cesium.sampleTerrainMostDetailed(viewer.terrainProvider, [Cesium.Cartographic.fromDegrees(lon, lat)]); const h = r[0].height; return isFinite(h) ? h : fb; } catch (e) { return fb; }
}
// obiecte care cad din avion (pachete, parașutiști), în coordonate geografice: nu le afectează mutarea originii
const DROPS = [];
function dropObj(kind, spread) {
  const c = C.localToCarto(S.pos), we = G.wind ? G.wind.x : 0, wn = G.wind ? -G.wind.z : 0;
  const o = {
    kind, lat: c.latitude / D2R, lon: c.longitude / D2R, h: c.height - 3,
    ve: S.vel.x + (spread || 0) * (Math.random() - .5), vn: -S.vel.z + (spread || 0) * (Math.random() - .5), vu: S.vel.y - 1,
    t: 0, chute: false, landed: false, we, wn, fb: c.height - G.agl
  };
  o.ent = addEnt({ position: Cesium.Cartesian3.fromDegrees(o.lon, o.lat, o.h), point: { pixelSize: kind === 'pachet' ? 9 : 7, color: kind === 'pachet' ? Cesium.Color.ORANGE : Cesium.Color.fromCssColorString('#ff3b6b'), outlineColor: Cesium.Color.WHITE, outlineWidth: 2, disableDepthTestDistance: 5000 } });
  DROPS.push(o); return o;
}
function dropsFrame(dt) {
  for (const o of DROPS) {
    if (o.landed) continue;
    o.t += dt;
    const gh = groundAt(o.lat, o.lon, o.fb);
    if (!o.chute && (o.kind === 'pachet' ? o.t > 1.6 : o.h - gh < 750)) {
      o.chute = true;
      o.ent.point.pixelSize = o.kind === 'pachet' ? 12 : 11;
      o.ent.point.color = o.kind === 'pachet' ? Cesium.Color.fromCssColorString('#ffd23d') : Cesium.Color.fromCssColorString('#3bc4ff');
    }
    const k = o.chute ? 1.5 : .1;
    o.ve += (o.we - o.ve) * Math.min(1, k * dt); o.vn += (o.wn - o.vn) * Math.min(1, k * dt);
    if (o.chute) o.vu += ((o.kind === 'pachet' ? -6 : -5) - o.vu) * Math.min(1, 2 * dt);
    else { o.vu -= 9.81 * dt; o.vu = Math.max(o.vu, -55); }
    o.lat += o.vn * dt / 111320; o.lon += o.ve * dt / (111320 * Math.cos(o.lat * D2R)); o.h += o.vu * dt;
    if (o.h <= gh) { o.h = gh; o.landed = true; if (o.onLand) o.onLand(o); }
    o.ent.position = Cesium.Cartesian3.fromDegrees(o.lon, o.lat, o.h + .5);
  }
}
function clearDrops() { DROPS.length = 0; }
const distTo = (o, lat, lon) => C.haversine(o.lat, o.lon, lat, lon);
function marker(ox, project, lat, lon, h, label, color) {
  const p = project(Cesium.Cartesian3.fromDegrees(lon, lat, h));
  if (!p || p.x < 0 || p.y < 0 || p.x > ox.canvas.clientWidth || p.y > ox.canvas.clientHeight) return;
  ox.save(); ox.strokeStyle = color; ox.lineWidth = 2; ox.beginPath(); ox.arc(p.x, p.y, 14, 0, 7); ox.stroke();
  ox.fillStyle = color; ox.font = '13px "B612 Mono", monospace'; ox.textAlign = 'center'; ox.fillText(T(label), p.x, p.y + 32); ox.restore();
}

/* ---------- 5a. Zbor de linie cu pasageri ---------- */
const FLIGHT_PREFIX = { a320: 'W6', b738: 'RO', b773: 'TK', atr72: 'RO' };
HX.addMission('linie', {
  name: 'Zbor de linie cu pasageri',
  desc: 'Duci pasagerii de la aeroportul ales la destinație (dacă nu alegi una, primești una la întâmplare). Se notează confortul (viraje line, sub 30° înclinare, fără smucituri și coborâri bruște), punctualitatea față de ora planificată, aterizarea și combustibilul rămas. Merge cu A320, 737, 777 sau ATR.',
  mode: 'runway', needAc: 'atr72',
  setup(MH) {
    const cur = FLEET.find(a => a.id === C.selAc.value);
    if (!(cur && cur.cat === 'comercial' && unlocked(cur.id))) C.selAc.value = ['a320', 'b738', 'atr72', 'b773'].find(unlocked) || 'a320';
    const ac = FLEET.find(a => a.id === C.selAc.value), need = ac.speeds.runway || 1500;
    const longest = a => Math.max(...a.rwys.map(r => r.len));
    let dep = C.byId(C.selAp.value);
    if (!dep || dep.type === 'small' || longest(dep) < need) { MH.setRunwaySelection('LROP'); dep = MH.apByIcao('LROP'); }
    const ok = a => a && a.id !== dep.id && a.type !== 'small' && longest(a) >= need && C.haversine(dep.lat, dep.lon, a.lat, a.lon) > 100000;
    let d = C.selDest.value ? C.byId(C.selDest.value) : null;
    if (!ok(d)) { const cand = AIRPORTS.filter(ok); d = pick(cand.filter(a => C.haversine(dep.lat, dep.lon, a.lat, a.lon) < 450000)) || pick(cand); }
    if (d) C.selDest.value = d.id;
    if ($('selPay').value === '0') $('selPay').value = '0.5';
  },
  init(ctx, M) {
    const AC = C.AC;
    M.dep = ctx.ap; M.dest = C.dest;
    if (!M.dest) { M.text = 'Alege o destinație.'; return; }
    const dist = C.haversine(M.dep.lat, M.dep.lon, M.dest.lat, M.dest.lon);
    M.sched = dist / (AC.speeds.cruise / KT * .78) + 240;
    M.comfort = 100; M.fuel0 = S.fuel; M.ev = {};
    M.pax = Math.max(4, Math.round((AC.pay || 8000) * (ENV.payFrac ?? .5) / 95));
    M.flight = (FLIGHT_PREFIX[AC.id] || 'RO') + ' ' + (100 + Math.floor(Math.random() * 899));
    M.dist = dist;
  },
  update(dt, M, t, MH) {
    if (!M.dest) return;
    const e = att(), bank = Math.abs(e.z) / D2R, pitch = e.x / D2R, vsf = S.vel.y * FPM;
    if (!M.ev.welcome && t > 13) { M.ev.welcome = true; chime(); C.showMsg(`Zborul ${M.flight} · ${M.dep.short} → ${M.dest.short}`, `${M.pax} pasageri la bord · ${Math.round(M.dist / 1000)} km · durata planificată ${mmss(M.sched)}. Pasagerii vor un zbor liniștit: viraje line, fără smucituri, aterizare blândă.`, 9000); }
    const moving = !S.onGround || S.vel.length() > 3;
    if (moving) {
      let pen = 0;
      const nzE = Math.abs((S.nz || 1) - 1);
      if (nzE > .3) pen += (nzE - .3) * 12;
      if (bank > 30) pen += (bank - 30) * .15;
      if (pitch > 20) pen += (pitch - 20) * .2;
      if (pitch < -10) pen += (-10 - pitch) * .2;
      if (vsf < -3500) pen += .4;
      if (S.stallWarn) pen += 3;
      M.comfort = Math.max(0, M.comfort - pen * dt);
    }
    if (M.comfort < 85 && !M.ev.c85) { M.ev.c85 = true; C.showMsg('Pasagerii sunt agitați', 'Evită virajele de peste 30° și schimbările bruște de pantă.', 5000); }
    if (M.comfort < 60 && !M.ev.c60) { M.ev.c60 = true; chime(); C.showMsg('Pasagerii s-au speriat', 'Însoțitorii de bord cer un zbor mai lin.', 5000); }
    const ftMSL = (G.ell - C.GEOID) * FT;
    if (!M.ev.belt && !S.onGround && ftMSL > 10000) { M.ev.belt = true; chime(); C.showMsg('Semnalul de centuri s-a stins', 'Pasagerii se pot plimba prin cabină. Însoțitorii servesc băuturi.', 5000); }
    if (M.ev.belt && !M.ev.belt2 && ftMSL < 9500 && S.vel.y < 0) { M.ev.belt2 = true; chime(); C.showMsg('Coborâre', 'Echipajul pregătește cabina pentru aterizare. Centurile sunt legate.', 5000); }
    const [la, lo] = C.planeLatLon(), left = C.haversine(la, lo, M.dest.lat, M.dest.lon);
    M.text = `${M.flight} · ${M.dep.icao} → ${M.dest.icao} · ${(left / 1000).toFixed(0)} km · confort ${Math.round(M.comfort)}% · ${mmss(t)} / ${mmss(M.sched)}`;
  },
  touchdown(M, info) {
    if (M.tdDone) return; M.tdDone = true;
    const fpm = info.sink * FPM; if (fpm > 360) M.comfort = Math.max(0, M.comfort - Math.min(40, (fpm - 360) / 15));
  },
  stopped(M, L, rr, MH) {
    if (!M.dest) return;
    if (!L.ap || L.ap.id !== M.dest.id || !L.on) { MH.finishMission(false, 'Ai aterizat în altă parte', `Pasagerii trebuiau să ajungă la ${M.dest.short}.`); return; }
    const t = S.simT - M.t0, late = (t - M.sched) / 60;
    const punct = late <= 2 ? 100 : clamp(100 - (late - 2) * 6, 0, 100);
    const fpm = (L.sink || 0) * FPM;
    const land = fpm < 120 ? 100 : fpm < 240 ? 92 : fpm < 400 ? 80 : fpm < 600 ? 55 : 25;
    const fuelLeft = S.fuelCap ? S.fuel / S.fuelCap : 1, fuelPts = fuelLeft >= .05 ? 100 : 40;
    const total = Math.round(.45 * M.comfort + .2 * punct + .25 * land + .1 * fuelPts);
    const stars = total >= 90 ? 5 : total >= 78 ? 4 : total >= 62 ? 3 : total >= 45 ? 2 : 1;
    const used = Math.round((M.fuel0 || 0) - S.fuel);
    MH.finishMission(total >= 45, `Zbor încheiat ${'★'.repeat(stars)}${'☆'.repeat(5 - stars)}`,
      `Scor ${total}/100 · confort ${Math.round(M.comfort)}% · ${late > 2 ? `întârziere ${Math.round(late)} min` : 'la timp'} · ${L.rating} · ${used} kg combustibil`,
      { v: total, lower: false, fmt: `${total}/100 · ${M.dep.icao}→${M.dest.icao}` });
  },
  nav(M) { return M.dest ? { lat: M.dest.lat, lon: M.dest.lon } : null; }
});

/* ---------- 5b. Salvare montană (pachet lansat la Cabana Babele) ---------- */
const BABELE = { lat: 45.4049, lon: 25.4636, elev: 2206 };
HX.addMission('salvare', {
  name: 'Salvare montană în Bucegi',
  desc: 'Un turist s-a accidentat lângă Cabana Babele (2200 m). Salvamontul are nevoie de un pachet cu provizii și o stație radio. Zbori cu Wilga până la cabană (cilindrul roșu), cobori la sub 150 m deasupra solului, încetinești și lansezi pachetul cu L. Pachetul are parașută, deci ține cont de vânt. Ai 2 pachete; unul trebuie să cadă la mai puțin de 100 m de cabană.',
  mode: 'air', needAc: 'wilga',
  setup(MH) { C.selAc.value = 'wilga'; MH.setRunwaySelection('LRBV'); C.selDest.value = ''; C.selWind.value = '10'; },
  init(ctx, M) {
    M.tgt = BABELE; M.tgtH = BABELE.elev + C.GEOID; M.pk = 2; M.best = 1e9;
    sampleH(BABELE.lat, BABELE.lon, M.tgtH).then(h => { M.tgtH = h; });
    const [la, lo] = [ctx.ap.lat, ctx.ap.lon], b = C.bearing(la, lo, BABELE.lat, BABELE.lon);
    setFlight(b, 2650 + C.GEOID, 46);
    // pornești la ~12 km de cabană, pe drumul dinspre Brașov
    const d0 = C.haversine(la, lo, BABELE.lat, BABELE.lon);
    if (d0 > 12000) S.pos.add(new V3(Math.sin(b * D2R), 0, -Math.cos(b * D2R)).multiplyScalar(d0 - 12000 - 1500));
    addEnt({ position: Cesium.Cartesian3.fromDegrees(BABELE.lon, BABELE.lat, BABELE.elev + C.GEOID + 200), cylinder: { length: 600, topRadius: 100, bottomRadius: 100, material: Cesium.Color.RED.withAlpha(.13), outline: true, outlineColor: Cesium.Color.RED.withAlpha(.6), numberOfVerticalLines: 12 } });
  },
  update(dt, M, t, MH) {
    const [la, lo] = C.planeLatLon(), d = C.haversine(la, lo, M.tgt.lat, M.tgt.lon);
    M.text = `Cabana Babele · ${(d / 1000).toFixed(1)} km · ${Math.round(G.agl)} m deasupra solului · pachete: ${M.pk}`;
  },
  release(M, MH) {
    if (M.pk <= 0) return;
    M.pk--;
    const o = dropObj('pachet', 0);
    C.showMsg('Pachet lansat!', G.agl > 250 ? 'Ai lansat de sus: vântul îl poate duce departe.' : 'Urmărește-l cum coboară.', 3000);
    o.onLand = ob => {
      const d = distTo(ob, M.tgt.lat, M.tgt.lon); M.best = Math.min(M.best, d);
      if (M.done) return;
      if (d < 100) MH.finishMission(true, 'Pachetul a ajuns la salvamontiști!', `A căzut la ${Math.round(d)} m de cabană.`, { v: d, lower: true, fmt: `${Math.round(d)} m` });
      else if (M.pk > 0) C.showMsg(`Pachetul a căzut la ${Math.round(d)} m`, 'Prea departe. Mai ai un pachet: întoarce-te și încearcă din nou.', 6000);
      else if (!DROPS.some(x => !x.landed)) MH.finishMission(false, 'Pachetele au căzut prea departe', `Cel mai aproape: ${Math.round(M.best)} m de cabană.`);
    };
  },
  draw(ox, project, M) { marker(ox, project, M.tgt.lat, M.tgt.lon, M.tgtH + 5, 'Cabana Babele', '#ff5d5d'); },
  nav(M) { return { lat: M.tgt.lat, lon: M.tgt.lon }; },
  clear() { clearEnts(); clearDrops(); }
});

/* ---------- 5c. Parașutiști cu Wilga ---------- */
HX.addMission('parasut', {
  name: 'Parașutiști cu Wilga',
  desc: 'Trei parașutiști urcă în Wilga la Ghimbav. Urcă la cel puțin 1000 m deasupra solului, vino deasupra zonei de salt (cilindrul galben de deasupra aerodromului), încetinește sub 75 kt și lasă-i să sară cu L. Apoi aterizează înapoi la Ghimbav. Se notează cât de aproape de centrul zonei au sărit.',
  mode: 'runway', needAc: 'wilga',
  setup(MH) { C.selAc.value = 'wilga'; MH.setRunwaySelection('LRBV'); C.selDest.value = ''; C.selWind.value = '5'; $('selPay').value = '1'; },
  init(ctx, M) {
    M.dz = { lat: ctx.ap.lat, lon: ctx.ap.lon }; M.home = ctx.ap; M.dropped = false; M.dzH = ctx.ap.elev + C.GEOID;
    addEnt({ position: Cesium.Cartesian3.fromDegrees(M.dz.lon, M.dz.lat, M.dzH + 900), cylinder: { length: 1800, topRadius: 500, bottomRadius: 500, material: Cesium.Color.YELLOW.withAlpha(.08), outline: true, outlineColor: Cesium.Color.YELLOW.withAlpha(.5), numberOfVerticalLines: 16 } });
  },
  update(dt, M) {
    const [la, lo] = C.planeLatLon(), d = C.haversine(la, lo, M.dz.lat, M.dz.lon);
    if (!M.dropped) M.text = `Zona de salt · ${(d / 1000).toFixed(1)} km · ${Math.round(G.agl)} / 1000 m · ${Math.round(S.ias * KT)} kt`;
    else M.text = `Parașutiștii au sărit la ${Math.round(M.dropD)} m de centru. Aterizează la Ghimbav.`;
  },
  release(M) {
    if (M.dropped) return;
    const [la, lo] = C.planeLatLon(), d = C.haversine(la, lo, M.dz.lat, M.dz.lon), kt = S.ias * KT;
    if (G.agl < 1000) { C.showMsg('Prea jos pentru salt', `Ești la ${Math.round(G.agl)} m. Parașutiștii sar de la cel puțin 1000 m.`, 3500); return; }
    if (d > 500) { C.showMsg('Nu ești deasupra zonei de salt', `Zona e la ${(d / 1000).toFixed(1)} km. Vino deasupra cilindrului galben.`, 3500); return; }
    if (kt > 75) { C.showMsg('Prea repede pentru salt', `${Math.round(kt)} kt. Redu motorul și coboară flapsurile, sub 75 kt.`, 3500); return; }
    M.dropped = true; M.dropD = d;
    for (let i = 0; i < 3; i++) setTimeout(() => dropObj('om', 3), i * 900);
    S.massBase -= (C.AC.pay || 0) * (ENV.payFrac ?? 1); // avionul e mai ușor
    C.showMsg('Parașutiștii au sărit!', `Au sărit la ${Math.round(d)} m de centrul zonei. Acum coboară și aterizează la Ghimbav.`, 6000);
  },
  stopped(M, L, rr, MH) {
    if (!M.dropped) { MH.finishMission(false, 'Nu ai lansat parașutiștii', 'Au rămas în avion.'); return; }
    const home = L.ap && L.ap.id === M.home.id && L.on;
    MH.finishMission(home, home ? 'Salt reușit!' : 'Ai aterizat în altă parte', `Salt la ${Math.round(M.dropD)} m de centru · ${L.rating}`, { v: M.dropD, lower: true, fmt: `${Math.round(M.dropD)} m` });
  },
  draw(ox, project, M) { if (!M.dropped) marker(ox, project, M.dz.lat, M.dz.lon, M.dzH + 5, 'Zona de salt', '#ffd23d'); },
  nav(M) { return M.dropped ? { lat: M.home.lat, lon: M.home.lon } : { lat: M.dz.lat, lon: M.dz.lon }; },
  clear() { clearEnts(); clearDrops(); }
});

/* ---------- 5d. Show aerian cu Extra 330SC ---------- */
HX.addMission('show', {
  name: 'Show aerian cu Extra 330SC',
  desc: 'Program de acrobație deasupra aerodromului Ghimbav: două porți în linie dreaptă, un looping (patru porți pe cerc), un viraj strâns de 180° și o trecere joasă. Treci prin toate cele 10 porți, în ordine, cât mai repede. Ceasul pornește la prima poartă.',
  mode: 'air', needAc: 'e330',
  setup(MH) { C.selAc.value = 'e330'; MH.setRunwaySelection('LRBV'); C.selDest.value = ''; C.selWind.value = 'calm'; },
  init(ctx, M, MH) {
    const f = ctx.dir.clone(), up = new V3(0, 1, 0), r = new V3(-f.z, 0, f.x); // r = dreapta
    const y0 = ctx.A.y + 600, P0 = ctx.A.clone().setY(y0).addScaledVector(f, ctx.rwLen * .5 - 1300);
    setFlight(ctx.hdg / D2R, y0, 74);
    S.pos.copy(P0).addScaledVector(f, -600);
    const R = 170, at = (a, b, c) => P0.clone().addScaledVector(f, a).addScaledVector(r, b).add(new V3(0, c, 0));
    const L = [
      [at(0, 0, 0), f, 'linie dreaptă'], [at(500, 0, 0), f, 'linie dreaptă'],
      [at(1100, 0, 0), f, 'intrare în looping'], [at(1100 + R, 0, R), up, 'looping'], [at(1100, 0, 2 * R), f.clone().negate(), 'looping (pe spate)'], [at(1100 - R, 0, R), up.clone().negate(), 'looping'],
      [at(1600, 0, 0), f, 'ieșire din looping'], [at(2050, 450, 0), r, 'viraj de 180°'],
      [at(1500, 900, -200), f.clone().negate(), 'coborâre'], [at(700, 900, -440), f.clone().negate(), 'trecere joasă']
    ];
    M.gates = L.map(([p, n, name]) => ({ e: C.localToECEF(p), n: MH.localDirECEF(n), name }));
    MH.addGates(M.gates, 38);
    M.step = 0; M.tStart = null;
  },
  update(dt, M, t, MH) {
    const g = M.gates[M.step];
    if (!g) return;
    const d = Cesium.Cartesian3.distance(C.localToECEF(S.pos), g.e);
    if (d < g.R * 1.3) {
      g.line.material = Cesium.Material.fromType('PolylineGlow', { color: Cesium.Color.GRAY.withAlpha(.3), glowPower: .1 });
      if (M.step === 0) M.tStart = S.simT;
      M.step++; click(.6, 3000);
      const nx = M.gates[M.step];
      if (nx) nx.line.material = Cesium.Material.fromType('PolylineGlow', { color: Cesium.Color.LIME, glowPower: .25 });
      else { const tt = S.simT - M.tStart; MH.finishMission(true, 'Program încheiat!', `Toate cele 10 porți în ${mmss(tt)}.`, { v: tt, lower: true, fmt: mmss(tt) }); return; }
    }
    const tt = M.tStart ? S.simT - M.tStart : 0;
    if (tt > 360) { MH.finishMission(false, 'Timpul a expirat', `Ai trecut prin ${M.step}/10 porți.`); return; }
    M.text = `Poarta ${M.step + 1}/10: ${g.name} · ${Math.round(d)} m · ${mmss(tt)} · ${(S.nz || 1).toFixed(1)} g`;
  },
  draw(ox, project, M) {
    const g = M.gates[M.step]; if (!g) return;
    const p = project(g.e); if (!p) return;
    ox.save(); ox.strokeStyle = '#7dff7a'; ox.lineWidth = 2; ox.beginPath(); ox.moveTo(p.x, p.y - 14); ox.lineTo(p.x + 14, p.y); ox.lineTo(p.x, p.y + 14); ox.lineTo(p.x - 14, p.y); ox.closePath(); ox.stroke(); ox.restore();
  },
  nav(M) { const g = M.gates[M.step]; if (!g) return null; const c = Cesium.Cartographic.fromCartesian(g.e); return { lat: c.latitude / D2R, lon: c.longitude / D2R }; }
});

/* ---------- 5e. Alimentare în zbor (F/A-18C în spatele unui KC-130J) ---------- */
let TK = null;
async function spawnTanker(ctx, M) {
  const def = FLEET.find(a => a.id === 'c130');
  const models = await C.getModels(def);
  if (!C.started || !M || M.done || X().M !== M) return;
  const h = headingDeg() * D2R, f = new V3(Math.sin(h), 0, -Math.cos(h));
  TK = { models, def, pos: S.pos.clone().addScaledVector(f, 320).add(new V3(0, 25, 0)), hdg: h, bank: 0, spd: 215 / KT, t: 0, propA: 0, pl: null, pts: null };
  models.body.show = true; if (models.gear) models.gear.show = false; models.props.forEach(p => p.m.show = true);
  TK.pl = scene.primitives.add(new Cesium.PolylineCollection());
  TK.pts = scene.primitives.add(new Cesium.PointPrimitiveCollection());
  TK.hoses = [-1, 1].map(side => ({ side, line: TK.pl.add({ positions: [new Cesium.Cartesian3(), new Cesium.Cartesian3(1, 1, 1)], width: 3, material: Cesium.Material.fromType('Color', { color: Cesium.Color.fromCssColorString('#30363c') }) }), pt: TK.pts.add({ pixelSize: 11, color: Cesium.Color.WHITE, outlineColor: Cesium.Color.fromCssColorString('#ff7a1a'), outlineWidth: 3 }), basket: new V3(), nominal: new V3() }));
  tankerFrame(0);
}
function tankerQ() { return new THREE.Quaternion().setFromEuler(new THREE.Euler(.04, -TK.hdg, -TK.bank, 'YXZ')); }
function tankerFrame(dt) {
  if (!TK) return;
  TK.t += dt;
  // traseu de tip „hipodrom”: 2 minute drept, apoi un viraj lin
  const turning = (TK.t % 200) > 120;
  TK.bank += ((turning ? 12 : 0) * D2R - TK.bank) * Math.min(1, dt * .5);
  TK.hdg += 9.81 * Math.tan(TK.bank) / TK.spd * dt;
  TK.pos.x += Math.sin(TK.hdg) * TK.spd * dt; TK.pos.z += -Math.cos(TK.hdg) * TK.spd * dt;
  const q = tankerQ();
  TK.models.body.modelMatrix = C.modelMatrix(TK.pos, q);
  TK.propA += 40 * dt; TK.models.props.forEach(p => p.m.modelMatrix = C.modelMatrix(TK.pos, q, p.pos, TK.propA));
  const sway = Math.sin(TK.t * 1.3) * .35;
  TK.hoses.forEach(hz => {
    const pod = new V3(hz.side * 11, -1.4, 1).applyQuaternion(q).add(TK.pos);
    hz.nominal = new V3(hz.side * 11 + sway, -6.5, 25).applyQuaternion(q).add(TK.pos);
    hz.basket.copy(hz.attached ? probePos() : hz.nominal);
    hz.line.positions = [C.localToECEF(pod), C.localToECEF(hz.basket)];
    hz.pt.position = C.localToECEF(hz.basket);
  });
}
const probePos = () => new V3(.6, .9, C.AC.geo.fus.zN + 1.2).applyQuaternion(S.q).add(S.pos);
function clearTanker() {
  if (!TK) return;
  TK.models.body.show = false; if (TK.models.gear) TK.models.gear.show = false; TK.models.props.forEach(p => p.m.show = false);
  scene.primitives.remove(TK.pl); scene.primitives.remove(TK.pts); TK = null;
}
HX.addMission('alimentare', {
  name: 'Alimentare în zbor cu F/A-18C',
  desc: 'Un avion-cisternă KC-130J zboară în fața ta, cu două furtunuri lăsate în urmă. Apropie-te încet din spate, potrivește-i viteza (~215 kt) și bagă sonda din dreapta botului în coșul unui furtun (cercul alb cu portocaliu). Ține contactul 15 secunde ca să se umple rezervoarele. Dacă lovești coșul prea repede, se desprinde.',
  mode: 'air', needAc: 'f18',
  setup(MH) { C.selAc.value = 'f18'; MH.setRunwaySelection('LRFT', '0:1'); C.selDest.value = ''; C.selWind.value = 'calm'; $('selFuel').value = '0.25'; },
  init(ctx, M) {
    setFlight(ctx.hdg / D2R, undefined, 235 / KT);
    M.contact = 0; M.tries = 0; M.state = 'join';
    spawnTanker(ctx, M);
  },
  update(dt, M, t, MH) {
    if (!TK) { M.text = 'Avionul-cisternă se apropie…'; return; }
    tankerFrame(dt); TK.stepped = true; // cisterna se mută întâi, ca să comparăm pozițiile din același moment
    const pr = probePos();
    let best = null, bd = 1e9;
    TK.hoses.forEach(hz => { const d = pr.distanceTo(hz.nominal); if (d < bd) { bd = d; best = hz; } });
    const relV = S.vel.length() - TK.spd;
    if (M.state === 'join' || M.state === 'free') {
      if (bd < 1.8) {
        const closing = Math.abs(relV);
        if (closing > 2.5) { M.tries++; C.showMsg('Ai lovit coșul prea tare', `Viteza de apropiere ${closing.toFixed(1)} m/s. Vino mai încet (sub 2,5 m/s).`, 3500); M.state = 'free'; M.cool = 2; }
        else if (!(M.cool > 0)) { M.state = 'contact'; best.attached = true; M.hz = best; M.contact = 0; click(.8, 700); C.showMsg('Contact!', 'Ține poziția: combustibilul curge.', 2500); }
      }
      M.cool = (M.cool || 0) - dt;
      M.text = `Coș: ${bd < 1000 ? bd.toFixed(1) + ' m' : (bd / 1000).toFixed(1) + ' km'} · viteză relativă ${(relV * KT).toFixed(0)} kt · ${mmss(t)}`;
    } else if (M.state === 'contact') {
      const off = pr.distanceTo(M.hz.nominal);
      M.contact += dt;
      if (S.fuelCap) S.fuel = Math.min(S.fuelCap, S.fuel + 120 * dt);
      M.text = `CONTACT · ${Math.max(0, 15 - M.contact).toFixed(0)} s · abatere ${off.toFixed(1)} m (max 4 m)`;
      if (off > 4) { M.hz.attached = false; M.state = 'free'; M.cool = 2; M.tries++; C.showMsg('Deconectat', 'Te-ai îndepărtat prea mult de poziție. Încearcă din nou.', 3500); }
      else if (M.contact >= 15) { M.hz.attached = false; M.state = 'done'; MH.finishMission(true, 'Alimentare reușită!', `Rezervoare pline în ${mmss(t)}${M.tries ? ` (${M.tries} încercări ratate)` : ''}. Desprinde-te încet înapoi și în jos.`, { v: t, lower: true, fmt: mmss(t) }); }
    }
    if (t > 900 && !M.done) MH.finishMission(false, 'Timpul a expirat', 'Avionul-cisternă a plecat spre bază.');
  },
  draw(ox, project, M) {
    if (!TK || M.state === 'contact') return;
    const pr = probePos(); let best = TK.hoses[0];
    TK.hoses.forEach(hz => { if (pr.distanceTo(hz.nominal) < pr.distanceTo(best.nominal)) best = hz; });
    const p = project(C.localToECEF(best.basket)); if (!p) return;
    const d = pr.distanceTo(best.nominal);
    ox.save(); ox.strokeStyle = d < 6 ? '#7dff7a' : '#ffcf33'; ox.lineWidth = 2; ox.beginPath(); ox.arc(p.x, p.y, 16, 0, 7); ox.stroke();
    ox.fillStyle = ox.strokeStyle; ox.font = '13px "B612 Mono", monospace'; ox.textAlign = 'center'; ox.fillText(d < 1000 ? `${d.toFixed(1)} m` : `${(d / 1000).toFixed(1)} km`, p.x, p.y + 34); ox.restore();
  },
  nav() { if (!TK) return null; const c = C.localToCarto(TK.pos); return { lat: c.latitude / D2R, lon: c.longitude / D2R }; },
  clear() { clearTanker(); }
});

/* =====================================================================
 * LEGĂTURILE CU JOCUL
 * ===================================================================== */
chain('spawn', () => { clearDrops(); CO.ready = false; FPS.low = 0; });
chain('frame', dt => {
  dropsFrame(dt);
  if (TK) { if (!TK.stepped) tankerFrame(dt); TK.stepped = false; }
});
chain('render', dt => {
  loadFrame();
  if (C.started && !S.frozen) soundFrame(dt); else if (SA) SA.hum.gain.setTargetAtTime(0, SA.ctx.currentTime, .1);
  if (!C.started || S.frozen) gp.hidden = true;
});
chain('rebase', oldL2E => { if (TK) TK.pos.applyMatrix4(oldL2E).applyMatrix4(C.E2L); });
chain('release', () => {
  const M = X().M, ms = X().MISSIONS;
  if (M && !M.done && ms && ms[M.id] && ms[M.id].ext && ms[M.id].ext.release) ms[M.id].ext.release(M, X().MH);
});
chain('crash', () => { gp.hidden = true; if (window.speechSynthesis) speechSynthesis.cancel(); });
// textul misiunii și clasamentul apar în meniu
recUI();

/* =====================================================================
 * 6. ECRANUL DE START: tab-uri, carduri de misiuni, rezumatul zborului, camera care se rotește
 * ===================================================================== */
const startEl = $('start'), selMis = $('selMis');
const optText = id => { const s = $(id); return s && s.selectedIndex >= 0 ? s.options[s.selectedIndex].textContent : ''; };
// cifrele de sub titlu
{ const st = document.querySelectorAll('.stats b'); if (st.length >= 3) { st[0].textContent = AIRPORTS.length; st[1].textContent = FLEET.length; st[2].textContent = Object.keys(X().MISSIONS || {}).length - 1; } }
// tab-urile
function showTab(t) {
  document.querySelectorAll('.tabs button').forEach(b => { const on = b.dataset.tab === t; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
  document.querySelectorAll('.pane').forEach(p => { p.hidden = p.dataset.pane !== t; });
  if (t === 'zbor' && selMis.value !== 'liber') { selMis.value = 'liber'; selMis.dispatchEvent(new Event('change')); }
  if (t === 'misiuni') { if (selMis.value === 'liber') pickMission(Object.keys(X().MISSIONS || {}).find(k => k !== 'liber')); else markCards(); }
  try { localStorage.setItem('geo-ro-tab', t); } catch (e) {}
}
document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => showTab(b.dataset.tab)));
// cardurile de misiuni
const MIS_AC = { tur: 'Orice avion', vant: 'Orice avion', planor: 'IS-28B2', intercept: 'F-16C', scurt: 'Wilga', remorcaj: 'IS-28B2 + Wilga', linie: 'A320 · 737 · 777 · ATR', salvare: 'Wilga', parasut: 'Wilga', show: 'Extra 330SC', alimentare: 'F/A-18C' };
function buildCards() {
  const g = $('misGrid'); if (!g) return;
  const ms = X().MISSIONS || {}, prof = X2().PROF ? X2().PROF() : null;
  g.innerHTML = '';
  Object.entries(ms).filter(([k]) => k !== 'liber').forEach(([k, m]) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'misCard'; b.dataset.id = k;
    const rec = RECS[k] && RECS[k][0];
    const done = prof && prof.missions && prof.missions[k];
    b.innerHTML = `<b>${m.name}${done ? ' <span class="done">✔</span>' : ''}</b><small>${MIS_AC[k] || ''}</small>${rec ? `<small>🏆 ${rec.fmt}</small>` : ''}`;
    b.addEventListener('click', () => pickMission(k));
    g.appendChild(b);
  });
  markCards();
}
function markCards() { document.querySelectorAll('.misCard').forEach(c => c.classList.toggle('on', c.dataset.id === selMis.value)); }
function pickMission(k) { if (!k) return; selMis.value = k; selMis.dispatchEvent(new Event('change')); markCards(); }
buildCards();
$('bLog').addEventListener('click', () => setTimeout(buildCards, 0));
const oldEnd2 = HX.missionEnd;
HX.missionEnd = (...a) => { if (oldEnd2) oldEnd2(...a); setTimeout(buildCards, 500); };
// rezumatul din stânga: ruta, avionul, condițiile
function updateHero() {
  const from = optText('selAp').split(' · ')[0], dv = C.selDest.value;
  $('rtFrom').textContent = from || '—';
  $('rtTo').textContent = dv ? optText('selDest').split(' · ')[0] : '—';
  $('rtAc').textContent = optText('selAc').replace(/\s*\(.*\)$/, '');
  const cond = [optText('selWind'), optText('selTime'), optText('selSeason'), optText('selWx')].filter(Boolean).join(' · ');
  $('rtWx').textContent = cond; const cs = $('condSum'); if (cs) cs.textContent = cond;
}
startEl.addEventListener('change', () => setTimeout(updateHero, 0));
setInterval(() => { if (!startEl.hidden) updateHero(); }, 1000);
updateHero();
// tab-ul ales data trecută
{ let t = 'zbor'; try { t = localStorage.getItem('geo-ro-tab') || 'zbor'; } catch (e) {} showTab(['zbor', 'misiuni', 'lectii', 'setari'].includes(t) ? t : 'zbor'); }
// în meniu, camera se rotește încet în jurul aeroportului de plecare
const ORB = { h: 0, on: false };
function menuCamera(dt) {
  const inMenu = !startEl.hidden && !C.started;
  document.body.classList.toggle('inMenu', !startEl.hidden);
  if (!inMenu) { if (ORB.on) { ORB.on = false; viewer.camera.lookAtTransform(Cesium.Matrix4.IDENTITY); } return; }
  const ap = C.byId(C.selAp.value); if (!ap) return;
  ORB.on = true; ORB.h += Math.min(dt, .1) * .045;
  const r = ap.type === 'large' ? 5200 : ap.type === 'medium' ? 4000 : 2600;
  viewer.camera.lookAt(Cesium.Cartesian3.fromDegrees(ap.lon, ap.lat, ap.elev + C.GEOID), new Cesium.HeadingPitchRange(ORB.h, -.3, r));
}
// înainte de pornirea zborului, camera revine la normal
const oldPre = HX.preSpawn;
HX.preSpawn = function (...a) { if (ORB.on) { ORB.on = false; viewer.camera.lookAtTransform(Cesium.Matrix4.IDENTITY); } return oldPre ? oldPre.apply(this, a) : undefined; };
chain('render', dt => menuCamera(dt));

window.__X3 = { C, GFX, applyGfx, get gfx() { return gfx; }, PM, pauseMenu, FPS, RECS: () => RECS, addRecord, DROPS, get TK() { return TK; }, say, chime, resetCallouts };
};
