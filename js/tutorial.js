/* Aripi Libere: România — lecții de pilotaj, instrucțiuni înainte de zbor și „Zbor rapid”.
 * Lecțiile au pași cu instrucțiuni; fiecare pas așteaptă până faci ce scrie (jocul verifică singur).
 * Înainte de un zbor cu un avion nou apare o fișă cu ce ai de făcut, comenzile avionului și vitezele lui.
 */
window.GeoTutorial = function (C, HX) {
"use strict";
const { S, G, ENV, keys, D2R, KT, FT, FPM, FLEET } = C;
const $ = id => document.getElementById(id);
const X = () => window.__X || {};
const tmpE = new THREE.Euler(0, 0, 0, 'YXZ');
const att = () => tmpE.setFromQuaternion(S.q, 'YXZ');
const bankDeg = () => Math.abs(att().z) / D2R;
const pitchDeg = () => att().x / D2R;
const hdgDeg = () => ((-att().y / D2R) % 360 + 360) % 360;
const wrap180 = d => ((d % 360) + 540) % 360 - 180;
const kt = () => S.ias * KT;
const altFt = () => (G.ell - C.GEOID) * FT;
const aglFt = () => (G.agl + Math.min(...C.AC.gear.points.map(p => p.y))) * FT;
const gsMs = () => Math.hypot(S.vel.x, S.vel.z);
const ls = {
  get(k, fb) { try { return JSON.parse(localStorage.getItem(k)) || fb; } catch (e) { return fb; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};
const pull = () => ($('optInv') && $('optInv').checked ? '↑' : '↓'); // tasta care ridică botul
const push = () => ($('optInv') && $('optInv').checked ? '↓' : '↑');
const k = s => s.split(' ').map(x => `<kbd>${x}</kbd>`).join(' ');
const maxFlap = () => (C.AC.flaps && C.AC.flaps.names ? C.AC.flaps.names.length - 1 : 0);

const css = document.createElement('style');
css.textContent = `
#tut{top:calc(150px + env(safe-area-inset-top,0px));right:max(12px, env(safe-area-inset-right,0px));width:min(360px, calc(100vw - 24px));padding:12px 14px;pointer-events:auto;display:flex;flex-direction:column;gap:8px;z-index:9}
#tut .th{display:flex;justify-content:space-between;align-items:baseline;gap:8px}
#tut .th b{font-size:13px;color:var(--acc)}
#tut .dots{display:flex;gap:4px}
#tut .dots i{width:8px;height:8px;border-radius:50%;background:rgba(255,255,255,.15)}
#tut .dots i.ok{background:var(--acc)}
#tut .dots i.cur{background:var(--warn)}
#tut .tx{font-size:14px;line-height:1.55}
#tut .tx kbd,#brief kbd{font-family:var(--mono);color:var(--ink);background:rgba(255,255,255,.1);border:1px solid var(--line);border-radius:4px;padding:0 5px}
#tut .tip{font-size:12px;color:var(--dim);line-height:1.45}
#tut .live{font-family:var(--mono);font-size:12px;color:#4fd0ff}
#tut .tb{display:flex;gap:6px;flex-wrap:wrap}
#tut .tb .btn{font-size:11px;padding:5px 9px}
#tut .tb .btn.pri{background:var(--acc);color:#06261c;border-color:var(--acc)}
#tut.flash{box-shadow:0 0 0 2px var(--acc), 0 0 24px rgba(86,240,192,.5)}
#brief{position:fixed;inset:0;z-index:19;display:grid;place-items:center;background:rgba(5,10,18,.6);padding:16px}
#brief .card{max-width:620px;max-height:calc(100vh - 32px);overflow:auto}
#brief h2{margin:0;font-size:24px}
#brief h3{margin:4px 0 0;font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:var(--acc)}
#brief ol{margin:0;padding-left:20px;display:flex;flex-direction:column;gap:5px;font-size:13px;line-height:1.5}
#brief .kg{display:grid;grid-template-columns:repeat(2,1fr);gap:5px 16px;font-size:12px;color:var(--dim)}
#brief .kg span{display:flex;gap:6px;align-items:baseline}
#brief .kg kbd{flex:none}
#brief .spd{display:flex;gap:8px;flex-wrap:wrap}
#brief .spd div{flex:1;min-width:110px;padding:8px 10px;border:1px solid var(--line);border-radius:8px;display:flex;flex-direction:column;gap:2px}
#brief .spd b{font-family:var(--mono);font-size:18px;color:var(--acc)}
#brief .spd span{font-size:11px;color:var(--dim)}
#brief .note{font-size:12px;color:var(--dim);line-height:1.5}
#brief .go{font-family:var(--font);font-size:15px;font-weight:700;color:#06261c;background:var(--acc);border:0;border-radius:10px;padding:12px;cursor:pointer}
.quick{display:flex;align-items:center;gap:14px;font-family:var(--font);text-align:left;color:#06261c;background:var(--acc);border:0;border-radius:14px;padding:14px 18px;cursor:pointer;box-shadow:0 10px 30px rgba(86,240,192,.25);transition:transform .15s, background .15s}
.quick:hover{background:#7ff5d1;transform:translateY(-1px)}
.quick:focus-visible{outline:2px solid var(--ink);outline-offset:3px}
.quick .pl{width:40px;height:40px;flex:none;border-radius:50%;background:#06261c;display:grid;place-items:center}
.quick .pl svg{width:16px;height:16px;fill:var(--acc);margin-left:3px}
.quick b{display:block;font-size:18px}
.quick small{display:block;font-size:12px;color:#0e4a37}
.firstHint{display:flex;align-items:center;gap:10px;padding:10px 12px;border:1px dashed rgba(255,181,71,.6);border-radius:12px;background:rgba(8,16,26,.6);font-size:13px}
.firstHint .btn{margin-left:auto;white-space:nowrap}
.lesGrid{display:flex;flex-direction:column;gap:8px}
.lesCard{display:flex;align-items:center;gap:12px;font-family:var(--font);text-align:left;color:var(--ink);background:rgba(255,255,255,.04);border:1px solid var(--line);border-radius:10px;padding:10px 12px;cursor:pointer}
.lesCard:hover{border-color:var(--acc);background:rgba(86,240,192,.08)}
.lesCard:focus-visible{outline:2px solid var(--acc)}
.lesCard .n{width:32px;height:32px;flex:none;border-radius:50%;display:grid;place-items:center;font-family:var(--mono);font-weight:700;border:1px solid var(--line)}
.lesCard.done .n{background:var(--acc);color:#06261c;border-color:var(--acc)}
.lesCard span{display:flex;flex-direction:column;gap:2px;min-width:0}
.lesCard b{font-size:14px}
.lesCard small{font-size:12px;color:var(--dim);line-height:1.4}
.lesCard i{font-style:normal;margin-left:auto;color:var(--dim);font-size:11px;white-space:nowrap}
`;
document.head.appendChild(css);

/* =====================================================================
 * LECȚIILE
 * ===================================================================== */
// fiecare pas: t = instrucțiunea, ok(s, dt) = gata?, hold = câte secunde trebuie să rămână adevărat, live = ce arată sub instrucțiune
const LESSONS = [
  { id: 'decolare', name: 'Decolarea', ac: 'c172', ap: 'LRBV', rw: '0:0', mode: 'runway', time: '3 min',
    desc: 'Primul tău zbor: frâna, motorul, rularea pe pistă și desprinderea de sol cu Cessna 172.',
    steps: [
      { t: () => `Bine ai venit în cabină! Avionul stă pe pistă cu frâna de parcare trasă. Apasă ${k('B')} ca s-o eliberezi.`, ok: () => !S.parking },
      { t: () => `Dă motor la maximum: ține apăsat ${k('W')} până bara „Manetă” ajunge la 100%.`, ok: () => S.thr > .95, live: () => `${Math.round(S.thr * 100)}%` },
      { t: () => `Avionul accelerează. Ține-l pe mijlocul pistei cu ${k('A D')} (palonierul) și așteaptă viteza de 55 kt.`, ok: () => kt() >= 53, live: () => `${Math.round(kt())} kt`, tip: 'Elicea trage avionul ușor spre stânga: corectează cu puțin palonier dreapta (D).' },
      { t: () => `Acum ridică botul: ține ${k(pull())} o secundă, până avionul se desprinde de pistă.`, ok: () => !S.onGround && aglFt() > 15, live: () => `${Math.round(kt())} kt · ${Math.round(pitchDeg())}°` },
      { t: () => 'Ai decolat! Ține botul la ~8° deasupra orizontului și urcă până la 500 ft deasupra solului.', ok: () => aglFt() >= 500, live: () => `${Math.round(aglFt())} ft · ${Math.round(kt())} kt`, tip: 'Dacă viteza scade sub 65 kt, lasă botul puțin în jos.' },
      { t: () => `Strânge flapsurile: apasă ${k('V')}.`, ok: () => S.flapSet === 0 },
      { t: () => `Folosește trimul ca să nu mai ții săgețile: ${k('Q E')}. Ia mâna de pe săgeți: avionul trebuie să zboare singur 4 secunde fără să cadă.`, ok: () => !keys.ArrowUp && !keys.ArrowDown && pitchDeg() > -3 && pitchDeg() < 15 && S.vel.y > -2, hold: 4, live: () => `${Math.round(pitchDeg())}° · ${Math.round(S.vel.y * FPM)} ft/min` }
    ] },
  { id: 'viraje', name: 'Viraje, urcare și coborâre', ac: 'c172', ap: 'LRBV', rw: '0:0', mode: 'air', time: '4 min',
    desc: 'Cum înclini avionul, cum ții virajul și cum schimbi altitudinea.',
    steps: [
      { t: () => `Ești în zbor drept. Orizontul artificial de pe panou arată înclinarea. Înclină avionul la ~20° cu ${k('←')} sau ${k('→')}.`, ok: () => bankDeg() > 15, live: () => `${Math.round(bankDeg())}°` },
      { t: () => `Ține înclinarea și trage foarte puțin de manșă (${k(pull())}) ca să nu pierzi înălțime. Virează 90°.`, ok: s => Math.abs(s.turn) >= 85, live: s => `${Math.round(Math.abs(s.turn))}° / 90° · ${Math.round(bankDeg())}°` },
      { t: () => 'Revino la aripi orizontale cu săgeata opusă și ține-le așa 2 secunde.', ok: () => bankDeg() < 5, hold: 2, live: () => `${Math.round(bankDeg())}°` },
      { t: () => `Urcă 300 ft: dă motor (${k('W')}) și trage ușor de manșă.`, ok: s => altFt() - s.alt0 >= 300, live: s => `+${Math.max(0, Math.round(altFt() - s.alt0))} / 300 ft` },
      { t: () => `Coboară 300 ft: redu motorul (${k('S')}) și lasă botul puțin în jos (${k(push())}).`, ok: s => s.alt0 - altFt() >= 300, live: s => `−${Math.max(0, Math.round(s.alt0 - altFt()))} / 300 ft`, tip: 'Viteza crește când cobori cu botul în jos: ține-o sub 120 kt.' },
      { t: () => 'Acum un viraj de 180° în cealaltă parte, cu ~30° înclinare.', ok: s => Math.abs(s.turn) >= 170, live: s => `${Math.round(Math.abs(s.turn))}° / 180° · ${Math.round(bankDeg())}°` }
    ] },
  { id: 'aterizare', name: 'Aterizarea', ac: 'c172', ap: 'LRBV', rw: '0:0', mode: 'final', time: '3 min',
    desc: 'Apropierea pe finală, panta, rotunjirea și oprirea pe pistă.',
    steps: [
      { t: () => `Ești pe finală, la 6 km de pistă. Ține viteza la ~65 kt cu motorul (${k('W S')}) și cu botul.`, ok: () => kt() > 57 && kt() < 75, hold: 4, live: () => `${Math.round(kt())} kt` },
      { t: () => 'Privește luminile PAPI din stânga pistei: 2 albe + 2 roșii înseamnă că ești pe pantă. Coboară constant spre începutul pistei, până la 300 ft.', ok: () => aglFt() < 300, live: () => `${Math.round(aglFt())} ft · ${Math.round(kt())} kt`, tip: 'Mai multe lumini albe = prea sus. Mai multe roșii = prea jos.' },
      { t: () => `Coboară flapsurile complet: apasă ${k('F')}.`, ok: () => S.flapSet >= maxFlap() },
      { t: () => `Deasupra pistei, redu motorul la zero: ține ${k('S')}.`, ok: () => S.thr < .05, live: () => `${Math.round(S.thr * 100)}% · ${Math.round(aglFt())} ft` },
      { t: () => `Rotunjește: la câțiva metri deasupra pistei trage ușor de manșă (${k(pull())}) ca să atingi pista lin.`, ok: () => S.onGround, live: () => `${Math.round(aglFt())} ft · ${Math.round(S.vel.y * FPM)} ft/min` },
      { t: () => `Frânează: ține ${k('Spațiu')} până te oprești.`, ok: () => S.onGround && gsMs() < 1.5, live: () => `${Math.round(gsMs() * KT)} kt` }
    ] },
  { id: 'ils', name: 'Pilotul automat și ILS', ac: 'a320', ap: 'LROP', rw: '0:0', mode: 'final', time: '5 min',
    desc: 'A320 la Otopeni: pilotul automat, automaneta și apropierea automată pe ILS.',
    steps: [
      { t: () => `A320 pe finală la Otopeni. Pornește pilotul automat: ${k('K')}.`, ok: () => X().AP && X().AP.on },
      { t: () => `Pornește automaneta, care ține viteza singură: ${k('J')}.`, ok: () => X().AP && X().AP.at },
      { t: () => `Armează apropierea ILS: ${k('N')}. Avionul va prinde singur axul pistei (LOC) și panta de coborâre (G/S).`, ok: () => X().AP && X().AP.app },
      { t: () => `Pregătește avionul: tren jos (${k('G')} dacă nu e deja) și flapsuri FULL (${k('F')}).`, ok: () => S.gearDown && S.flapSet >= maxFlap(), tip: 'Romburile mov de pe orizontul artificial arată cât de departe ești de ax și de pantă.' },
      { t: () => 'Acum lasă avionul să coboare singur. La minime pilotul automat se decuplează: atunci aterizezi tu, cu botul ușor sus și motorul redus.', ok: () => S.onGround, live: () => `${Math.round(aglFt())} ft · ${Math.round(kt())} kt` },
      { t: () => `Revers și frână: ține ${k('Z')} și ${k('Spațiu')} până te oprești.`, ok: () => S.onGround && gsMs() < 2, live: () => `${Math.round(gsMs() * KT)} kt` }
    ] },
  { id: 'planor', name: 'Zborul cu planorul', ac: 'is28', ap: 'LRBV', rw: '0:0', mode: 'air', wx: 'cumulus', time: '5 min',
    desc: 'Fără motor: viteza bună, curenții termici, spirala și frânele aerodinamice.',
    steps: [
      { t: () => 'Planorul n-are motor: coboară mereu puțin. Ține viteza între 80 și 100 km/h cu botul.', ok: () => kt() * 1.852 > 78 && kt() * 1.852 < 105, hold: 5, live: () => `${Math.round(kt() * 1.852)} km/h` },
      { t: () => 'Zboară sub un nor cumulus. Când variometrul bipăie des și arată urcare, ai intrat într-un curent termic.', ok: () => S.vel.y > .6, hold: 2, live: () => `${S.vel.y >= 0 ? '+' : ''}${S.vel.y.toFixed(1)} m/s`, tip: 'Norii cumulus albi și pufoși au aer cald care urcă sub ei.' },
      { t: () => 'Spiralează în curent: înclină ~35° și ține virajul strâns. Urcă 100 m.', ok: s => (altFt() - s.alt0) / FT >= 100, live: s => `+${Math.max(0, Math.round((altFt() - s.alt0) / FT))} / 100 m · ${S.vel.y >= 0 ? '+' : ''}${S.vel.y.toFixed(1)} m/s` },
      { t: () => `Frânele aerodinamice te ajută să cobori la aterizare. Scoate-le: ${k('X')}.`, ok: () => S.spoilerSet > 0 },
      { t: () => `Bagă-le la loc: ${k('X')} (de încă una sau două ori).`, ok: () => S.spoilerSet === 0 }
    ] },
  { id: 'vanatoare', name: 'Avionul de vânătoare', ac: 'f16', ap: 'LRFT', rw: '0:1', mode: 'air', time: '3 min',
    desc: 'F-16: fly-by-wire, postcombustie, factorul de sarcină (g) și frâna aerodinamică.',
    steps: [
      { t: () => `F-16 are fly-by-wire: lăsată liberă, manșa ține avionul pe traiectorie. Dă postcombustie: maneta peste 90% (${k('W')}).`, ok: () => (S.ab || 0) > .1, live: () => `${Math.round(S.thr * 100)}%` },
      { t: () => `Trage de manșă (${k(pull())}) până la 4 g. Uită-te la valoarea G de pe panou.`, ok: () => (S.nz || 1) >= 3.8, live: () => `${(S.nz || 1).toFixed(1)} g` },
      { t: () => `Fă un tonou: ține ${k('←')} până avionul se rotește complet și revine cu aripile orizontale.`, ok: s => s.rolled && bankDeg() < 20, live: () => `${Math.round(bankDeg())}°` },
      { t: () => `Încetinește sub 300 kt: redu motorul (${k('S')}) și scoate frâna aerodinamică (${k('X')}).`, ok: () => kt() < 300 && S.spoilerSet > 0, live: () => `${Math.round(kt())} kt` }
    ] }
];
const LKEY = 'geo-ro-lessons';
let DONE = ls.get(LKEY, {});
const TU = { L: null, step: 0, pending: false, hold: 0, s: null, finished: false, flashT: 0 };

const panel = document.createElement('div'); panel.id = 'tut'; panel.className = 'hud glass'; panel.hidden = true; document.body.appendChild(panel);
function stepState() { return { alt0: altFt(), turn: 0, prevH: hdgDeg(), rolled: false, maxBank: 0 }; }
function renderPanel() {
  const L = TU.L; if (!L) { panel.hidden = true; return; }
  const n = L.steps.length, idx = LESSONS.indexOf(L);
  const dots = L.steps.map((_, i) => `<i class="${i < TU.step || TU.finished ? 'ok' : i === TU.step ? 'cur' : ''}"></i>`).join('');
  let body;
  if (TU.finished) {
    const next = LESSONS[idx + 1];
    body = `<div class="tx">✔ <b>Lecție terminată!</b> ${next ? `Urmează: ${next.name}.` : 'Ai terminat toate lecțiile. Acum ești gata pentru misiuni.'}</div>
      <div class="tb">${next ? '<button class="btn pri" type="button" data-a="next">Lecția următoare</button>' : ''}<button class="btn" type="button" data-a="free">Zbor liber de aici</button><button class="btn" type="button" data-a="menu">Meniu</button></div>`;
  } else {
    const st = L.steps[TU.step];
    body = `<div class="tx">${st.t()}</div>${st.live ? `<div class="live" id="tutLive"></div>` : ''}${st.tip ? `<div class="tip">💡 ${st.tip}</div>` : ''}
      <div class="tb"><button class="btn" type="button" data-a="skip">Sari peste pas</button><button class="btn" type="button" data-a="restart">De la început</button><button class="btn" type="button" data-a="quit">Ieși din lecție</button></div>`;
  }
  panel.innerHTML = `<div class="th"><b>Lecția ${idx + 1}: ${L.name}</b><span class="lbl">${TU.finished ? n : TU.step + 1}/${n}</span></div><div class="dots">${dots}</div>${body}`;
}
panel.addEventListener('click', e => {
  const a = e.target.closest('[data-a]'); if (!a) return; a.blur();
  const act = a.dataset.a, idx = LESSONS.indexOf(TU.L);
  if (act === 'skip') nextStep();
  else if (act === 'restart') { if (window.__GEO && C.spawnArgs) window.__GEO.spawn(...C.spawnArgs); }
  else if (act === 'quit' || act === 'free') endLesson();
  else if (act === 'menu') { endLesson(); C.openMenu(); }
  else if (act === 'next') startLesson(LESSONS[idx + 1]);
});
function nextStep() {
  if (!TU.L || TU.finished) return;
  TU.step++; TU.hold = 0; TU.s = stepState();
  panel.classList.add('flash'); TU.flashT = .6;
  if (window.__X3 && __X3.chime && TU.step >= TU.L.steps.length) __X3.chime();
  if (TU.step >= TU.L.steps.length) { TU.finished = true; DONE[TU.L.id] = true; ls.set(LKEY, DONE); lessonCards(); heroHint(); }
  renderPanel();
}
function endLesson() { TU.L = null; TU.finished = false; panel.hidden = true; }
function startLesson(L) {
  if (!L) return;
  if (HX.cancelMission) HX.cancelMission();
  const keep = (() => { try { return localStorage.getItem('geo-ro-sel'); } catch (e) { return null; } })();
  C.selAc.value = L.ac; X().MH.setRunwaySelection(L.ap, L.rw);
  C.selDest.value = ''; C.selWind.value = 'calm';
  $('selTime').value = 'zi'; $('selWx').value = L.wx || 'senin'; $('selSeason').value = 'vara'; $('selFuel').value = '0.75';
  if (L.ac === 'a320' || L.ac === 'f16') $('selPay').value = '0.5';
  C.acInfo();
  TU.L = L; TU.step = 0; TU.finished = false; TU.pending = true; TU.s = null;
  C.startFlight(L.mode);
  try { if (keep !== null) localStorage.setItem('geo-ro-sel', keep); } catch (e) {} // lecția nu schimbă alegerile tale din meniu
}
function lessonFrame(dt) {
  if (!TU.L || TU.finished || S.crashed || S.frozen) return;
  if (!TU.s) TU.s = stepState();
  const s = TU.s, h = hdgDeg();
  s.turn += wrap180(h - s.prevH); s.prevH = h;
  const b = bankDeg(); if (b > 150) s.rolled = true;
  const st = TU.L.steps[TU.step];
  if (st.ok(s, dt)) { TU.hold += dt; if (TU.hold >= (st.hold || 0)) nextStep(); }
  else TU.hold = 0;
}
function lessonRender(dt) {
  const show = !!TU.L && C.started && !S.frozen && $('start').hidden;
  panel.hidden = !show;
  if (!show) return;
  if (TU.flashT > 0) { TU.flashT -= dt; if (TU.flashT <= 0) panel.classList.remove('flash'); }
  const st = !TU.finished && TU.L.steps[TU.step], lv = $('tutLive');
  if (st && st.live && lv) lv.textContent = st.live(TU.s || stepState()) + (st.hold && TU.hold > 0 ? ` · ${Math.max(0, st.hold - TU.hold).toFixed(1)} s` : '');
}

// tab-ul „Lecții” din meniu
function lessonCards() {
  const g = $('lesGrid'); if (!g) return;
  g.innerHTML = '';
  LESSONS.forEach((L, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'lesCard' + (DONE[L.id] ? ' done' : '');
    const ac = FLEET.find(a => a.id === L.ac);
    b.innerHTML = `<span class="n">${DONE[L.id] ? '✔' : i + 1}</span><span><b>${L.name}</b><small>${L.desc}</small><small>${ac ? ac.name : ''}</small></span><i>~${L.time}</i>`;
    b.addEventListener('click', () => startLesson(L));
    g.appendChild(b);
  });
}
lessonCards();

/* =====================================================================
 * „ZBOR RAPID” ȘI SFATUL PENTRU ÎNCEPĂTORI
 * ===================================================================== */
const hero = document.querySelector('.hero'), route = $('heroRoute');
const quick = document.createElement('button'); quick.type = 'button'; quick.className = 'quick'; quick.id = 'bQuick';
quick.innerHTML = '<span class="pl"><svg viewBox="0 0 10 12"><path d="M0 0l10 6-10 6z"/></svg></span><span><b>Zbor rapid</b><small>Cessna 172 · Brașov · vreme bună · pe pistă</small></span>';
if (hero && route) hero.insertBefore(quick, route);
quick.addEventListener('click', () => {
  endLesson(); if (HX.cancelMission) HX.cancelMission();
  const sel = $('selMis'); if (sel && sel.value !== 'liber') { sel.value = 'liber'; sel.dispatchEvent(new Event('change')); }
  C.selAc.value = 'c172'; X().MH.setRunwaySelection('LRBV', '0:0'); C.selDest.value = '';
  C.selWind.value = 'calm'; $('selTime').value = 'zi'; $('selWx').value = 'senin'; $('selSeason').value = 'vara';
  C.acInfo(); ENV.windRel = undefined;
  C.startFlight('runway');
});
const hint = document.createElement('div'); hint.className = 'firstHint'; hint.hidden = true;
hint.innerHTML = '<span>👋 Prima dată aici? Începe cu lecția de decolare.</span><button class="btn" type="button">Lecția 1</button>';
if (hero && route) hero.insertBefore(hint, route);
hint.querySelector('button').addEventListener('click', () => startLesson(LESSONS[0]));
function heroHint() { hint.hidden = Object.keys(DONE).length > 0; }
heroHint();
// orice alt zbor pornit din meniu încheie lecția
document.querySelectorAll('[data-start], #bMis').forEach(b => b.addEventListener('click', () => endLesson(), true));

/* =====================================================================
 * INSTRUCȚIUNI ÎNAINTE DE ZBOR
 * ===================================================================== */
const BKEY = 'geo-ro-brief';
let BR = ls.get(BKEY, { mode: 'first', seen: {} });
if (!BR.seen) BR.seen = {};
// alegerea din Setări
{
  const slot = $('gfxSlot') || document.querySelector('[data-pane="setari"] .row3');
  const row = document.querySelector('[data-pane="setari"] .row3');
  if (row) {
    const l = document.createElement('label'); l.className = 'field';
    l.innerHTML = '<span class="lbl">Instrucțiuni înainte de zbor</span><select id="selBrief"><option value="first">Prima dată cu fiecare avion</option><option value="always">Înainte de fiecare zbor</option><option value="never">Niciodată</option></select>';
    row.appendChild(l);
    const s = l.querySelector('select'); s.value = BR.mode;
    s.addEventListener('change', () => { BR.mode = s.value; ls.set(BKEY, BR); });
  }
  void slot;
}
const brief = document.createElement('div'); brief.id = 'brief'; brief.hidden = true; document.body.appendChild(brief);
const CAT_NAME = { planor: 'Planor', mic: 'Avion mic', comercial: 'Avion de linie', militar: 'Avion militar' };
const MODE_NAME = { runway: 'Pe pistă', final: 'Pe finală', air: 'În aer', tow: 'Remorcaj cu Wilga' };
function spd(v) { return C.metric() ? `${Math.round(v * 1.852)} km/h` : `${Math.round(v)} kt`; }
function buildBrief() {
  const AC = C.AC, E = AC.engine, mode = C.spawnArgs ? C.spawnArgs[0] : 'runway', glider = AC.cat === 'planor', fbw = AC.ctl.fbw;
  const M = X().M, mis = M && !M.done && X().MISSIONS && X().MISSIONS[M.id];
  const todo = [];
  if (mode === 'runway' && glider) todo.push('<span>Troliul te trage singur în 1–2 secunde.</span>', `<span>Ține aripile orizontale cu</span> ${k('← →')}`, '<span>După ce te desprinzi de sol, urcă la ~45°.</span>', `<span>Cablul se eliberează singur sau cu</span> ${k('L')}`);
  else if (mode === 'runway') {
    todo.push(`<span>Eliberează frâna de parcare:</span> ${k('B')}`, `<span>Dă motor la maximum:</span> ${k('W')}`, `<span>Ține axul pistei cu palonierul:</span> ${k('A D')}`, `<span>Ridică botul la viteza de rotire:</span> ${k(pull())} <b>${spd(AC.speeds.vr)}</b>`);
    if (AC.gear.retract) todo.push(`<span>După decolare strânge trenul:</span> ${k('G')}`);
  } else if (mode === 'tow') todo.push('<span>Ține planorul în spatele și puțin deasupra remorcherului.</span>', `<span>Eliberează cablul peste 500 m:</span> ${k('L')}`);
  else if (mode === 'final') {
    todo.push(`<span>Ține viteza de apropiere:</span> <b>${spd(AC.speeds.vapp)}</b>`, '<span>Coboară spre începutul pistei, după luminile PAPI.</span>');
    if (!glider) todo.push(`<span>Deasupra pistei redu motorul la zero:</span> ${k('S')}`);
    todo.push(`<span>După aterizare frânează:</span> ${k('Spațiu')}`);
  } else {
    if (glider) todo.push('<span>Caută curenți termici sub norii cumulus și spiralează în ei.</span>');
    else todo.push(C.dest ? '<span>Urmărește săgeata roz de pe busolă spre destinație.</span>' : '<span>Zbor liber: explorează România.</span>');
    if (!fbw && !glider) todo.push(`<span>Folosește trimul ca să nu ții manșa tot timpul:</span> ${k('Q E')}`);
  }
  const kb = [[push() + ' ' + pull(), 'botul în jos / sus'], ['← →', 'înclinare stânga / dreapta']];
  if (E) kb.push(['W S', 'mai mult / mai puțin motor']);
  kb.push(['A D', 'palonier (virare la sol)']);
  if (!fbw) kb.push(['Q E', 'trim bot sus / jos']);
  if (AC.flaps && AC.flaps.names) kb.push(['F V', 'flaps']);
  if (AC.gear.retract) kb.push(['G', 'tren']);
  if (AC.spoilers) kb.push(['X', 'spoilere / frâne aerodinamice']);
  if (E && E.rev) kb.push(['Z', 'revers (ține apăsat, la sol)']);
  if (E && E.Tab) kb.push(['W', 'peste 90% = postcombustie']);
  if (glider) kb.push(['L', 'eliberează cablul troliului']);
  if (E) kb.push(['Spațiu', 'frână'], ['B', 'frâna de parcare']);
  if (!glider) kb.push(['K J N', 'pilot automat · automanetă · ILS']);
  kb.push(['C', 'cameră'], ['M', 'harta mare'], ['Esc', 'meniul de pauză']);
  const spds = [];
  if (!glider) spds.push(['Rotire', AC.speeds.vr]);
  spds.push(['Apropiere', AC.speeds.vapp], [glider ? 'Viteză bună' : 'Croazieră', AC.speeds.cruise]);
  brief.innerHTML = `<div class="card">
    <div><span class="lbl">${CAT_NAME[AC.cat] || ''} · ${MODE_NAME[mode] || ''}</span><h2>${AC.name}</h2></div>
    ${mis ? `<h3>Misiunea</h3><div class="note"><b>${mis.name}.</b> ${mis.desc}</div>` : ''}
    <h3>Ce ai de făcut</h3><ol>${todo.map(t => `<li>${t}</li>`).join('')}</ol>
    <h3>Comenzi pentru acest avion</h3><div class="kg">${kb.map(([kk, t]) => `<span>${k(kk)} <span>${t}</span></span>`).join('')}</div>
    <h3>Viteze</h3><div class="spd">${spds.map(([n, v]) => `<div><span>${n}</span><b>${spd(v)}</b></div>`).join('')}</div>
    <h3>Bine de știut</h3><div class="note">${fbw ? '<p style="margin:0 0 6px">Fly-by-wire: lăsată liberă, manșa ține avionul pe traiectorie; nu ai nevoie de trim.</p>' : ''}<p style="margin:0">${AC.tips}</p></div>
    <label class="opt"><input type="checkbox" id="briefNever"> Nu mai arăta instrucțiunile înainte de zbor</label>
    <button class="go" type="button" id="briefGo">Am înțeles, pornește (Enter)</button>
  </div>`;
  $('briefGo').addEventListener('click', closeBrief);
}
function closeBrief() {
  if (brief.hidden) return;
  if ($('briefNever') && $('briefNever').checked) { BR.mode = 'never'; const s = $('selBrief'); if (s) s.value = 'never'; }
  ls.set(BKEY, BR);
  brief.hidden = true; C.setPaused(false);
}
window.addEventListener('keydown', e => { if (!brief.hidden && (e.code === 'Enter' || e.code === 'NumpadEnter')) { e.preventDefault(); closeBrief(); } });
let wasFrozen = true;
function briefCheck() {
  const frozen = !C.started || S.frozen;
  if (wasFrozen && !frozen && C.started) {
    const AC = C.AC, M = X().M, key = AC.id + (M && !M.done ? ':' + M.id : '');
    const want = !TU.L && BR.mode !== 'never' && (BR.mode === 'always' || !BR.seen[key]);
    BR.seen[key] = true; ls.set(BKEY, BR);
    if (want) { buildBrief(); brief.hidden = false; C.setPaused(true); C.hideMsg(); setTimeout(() => { const g = $('briefGo'); if (g) g.focus(); }, 50); }
  }
  if (!C.started && !brief.hidden) { brief.hidden = true; }
  wasFrozen = frozen;
}

/* ---------- legăturile cu jocul ---------- */
const oldSpawn = HX.spawn;
HX.spawn = function (...a) {
  const r = oldSpawn ? oldSpawn.apply(this, a) : undefined;
  if (TU.L) { if (TU.pending) TU.pending = false; TU.step = 0; TU.finished = false; TU.hold = 0; TU.s = null; renderPanel(); }
  return r;
};
const oldAfter = HX.afterSpawn;
HX.afterSpawn = function (...a) { if (TU.L) return true; return oldAfter ? oldAfter.apply(this, a) : false; }; // în lecții nu apare mesajul obișnuit de pornire
const oldFrame = HX.frame;
HX.frame = function (dt) { if (oldFrame) oldFrame(dt); lessonFrame(dt); };
const oldRender = HX.render;
HX.render = function (dt) { if (oldRender) oldRender(dt); briefCheck(); lessonRender(dt); };
const oldCrash = HX.crash;
HX.crash = function (...a) {
  if (oldCrash) oldCrash.apply(this, a);
  if (TU.L && !TU.finished) setTimeout(() => { if (TU.L) C.showMsg('Nu-i nimic, se întâmplă!', 'Apasă „De la început” sau R ca să reîncerci lecția.', 0); }, 2500);
};

window.__TUT = { LESSONS, TU, startLesson, endLesson, nextStep, get DONE() { return DONE; }, buildBrief, BR };
};
