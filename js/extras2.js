/* Aripi Libere: România — extensii, partea a doua.
 * Trafic aerian, controlul traficului aerian (ATC) cu voce, carieră și carnet de zbor,
 * reluarea zborului, harta mare a României, anotimpuri (zăpadă, gheață, temperatură) și configurarea joystick-ului.
 * Se leagă de joc prin aceleași funcții HX ca js/extras.js (le înlănțuie, nu le înlocuiește).
 */
window.GeoExtras2 = function (C, HX) {
"use strict";
const { S, G, ENV, inp, viewer, scene, globe, AIRPORTS, FLEET, clamp, lerp, smooth, D2R, KT, FT, FPM } = C;
const $ = id => document.getElementById(id);
const V3 = THREE.Vector3, Q = THREE.Quaternion;
const X = () => window.__X || {};
const wrap180 = d => ((d % 360) + 540) % 360 - 180;
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
const tmpE = new THREE.Euler(0, 0, 0, 'YXZ');
const headingDeg = () => ((-tmpE.setFromQuaternion(S.q, 'YXZ').y / D2R) % 360 + 360) % 360;
const altFt = () => (G.ell - C.GEOID + Math.min(...C.AC.gear.points.map(p => p.y))) * FT;
const fmt3 = n => String(Math.round(((n % 360) + 360) % 360) || 360).padStart(3, '0');
// înlănțuirea funcțiilor HX: întâi cea veche (din extras.js), apoi cea nouă
function chain(name, fn) {
  const old = HX[name];
  HX[name] = old ? function (...a) { const r = old.apply(this, a); fn.apply(this, a); return r; } : fn;
}
function chainAsync(name, fn) {
  const old = HX[name];
  HX[name] = async function (...a) { if (old) await old.apply(this, a); await fn.apply(this, a); };
}

/* =====================================================================
 * MODELE PENTRU ALTE AVIOANE (fiecare avion din trafic are modelele lui)
 * ===================================================================== */
const glbCache = {};
async function glbFor(def) {
  if (glbCache[def.id]) return glbCache[def.id];
  const b = window.buildAircraft(def);
  const r = { body: await C.exportGLB(b.body), gear: b.gear.children.length ? await C.exportGLB(b.gear) : null, props: [] };
  for (const p of b.props) r.props.push({ url: await C.exportGLB(p.group), pos: new V3(...p.pos) });
  return (glbCache[def.id] = r);
}
async function newModel(url) {
  const m = await Cesium.Model.fromGltfAsync({ url, upAxis: Cesium.Axis.Y, forwardAxis: Cesium.Axis.X, minimumPixelSize: 0 });
  m.show = false; scene.primitives.add(m); return m;
}
async function instance(def) {
  const g = await glbFor(def);
  return { body: await newModel(g.body), gear: g.gear ? await newModel(g.gear) : null, props: await Promise.all(g.props.map(async p => ({ m: await newModel(p.url), pos: p.pos }))) };
}
function destroyInst(inst) { [inst.body, inst.gear, ...inst.props.map(p => p.m)].forEach(m => { if (m) scene.primitives.remove(m); }); }
const gearH = def => -Math.min(...def.gear.points.filter(p => p.kind !== 'tip' && p.kind !== 'skid').map(p => p.y));

/* =====================================================================
 * 1. TRAFIC AERIAN
 * ===================================================================== */
const TR = { list: [], next: {}, busy: false, lights: null };
const MAXT = 5;
const AIRLINES = ['Wizz', 'TAROM', 'Blue Air', 'Lufthansa', 'Turkish', 'Hisky', 'Ryanair', 'Austrian'];
const LET = 'ABCDEFGHIJKLMNOPRSTUVZ';
function regYR() { return 'YR-' + [0, 1, 2].map(() => LET[Math.floor(Math.random() * LET.length)]).join(''); }
function callsignFor(def) {
  if (def.cat === 'comercial') return def.id === 'atr72' ? `TAROM ${Math.floor(rnd(600, 699))}` : `${pick(AIRLINES)} ${Math.floor(rnd(100, 9999))}`;
  if (def.cat === 'militar') return def.id === 'c130' ? `Hercules ${Math.floor(rnd(10, 99))}` : `Viper ${Math.floor(rnd(1, 9))}`;
  return regYR();
}
function playerCallsign() {
  const AC = C.AC;
  if (ATC.callFor === AC.id) return ATC.call;
  ATC.callFor = AC.id;
  const map = { a320: 'Wizz', b738: 'TAROM', b773: 'Turkish', atr72: 'TAROM' };
  if (map[AC.id]) ATC.call = `${map[AC.id]} ${Math.floor(rnd(100, 999))}`;
  else if (AC.cat === 'militar') ATC.call = { f16: 'Viper 1', f18: 'Hornet 1', typhoon: 'Typhoon 1', rafale: 'Rafale 1', f35: 'Lightning 1', c130: 'Hercules 31' }[AC.id] || 'Viper 1';
  else if (AC.cat === 'planor') ATC.call = 'YR-' + Math.floor(rnd(1000, 9999));
  else ATC.call = regYR();
  return ATC.call;
}
function runwayInUse(ap) {
  const r = ap.rwys.reduce((a, b) => (b.len > a.len ? b : a));
  const h1 = C.bearing(r.lat1, r.lon1, r.lat2, r.lon2);
  const into1 = Math.abs(wrap180(h1 - (ENV.windDir || h1))) <= 90;
  const [t, o] = into1 ? [[r.lon1, r.lat1], [r.lon2, r.lat2]] : [[r.lon2, r.lat2], [r.lon1, r.lat1]];
  const hE = ap.elev + C.GEOID;
  const A = C.geoToLocal(t[0], t[1], hE), B = C.geoToLocal(o[0], o[1], hE);
  const dir = new V3(B.x - A.x, 0, B.z - A.z); const len = dir.length(); dir.normalize();
  return { r, A, dir, len, name: into1 ? r.le : r.he, hdg: Math.atan2(dir.x, -dir.z), thr: t };
}
async function spawnAI(ap, kind) {
  if (TR.busy) return; TR.busy = true;
  try {
    let types = ap.type === 'large' ? ['a320', 'b738', 'atr72', 'a320', 'b738'] : ap.type === 'medium' ? ['atr72', 'c172', 'a320', 'c130'] : ['c172', 'wilga', 'iar46', 'c182'];
    if (ap.icao === 'LROP') types.push('b773');
    if (ap.icao === 'LRFT' || ap.icao === 'LRCK' || ap.icao === 'LRBO' || ap.icao === 'LRCT') types = ['f16', 'f16', 'c130'];
    const maxLen = Math.max(...ap.rwys.map(r => r.len));
    const want = pick(types); let def = FLEET.find(a => a.id === want);
    if ((def.speeds.runway || 0) > maxLen) def = FLEET.find(a => a.id === 'c172');
    const rw = runwayInUse(ap); rw.ap = ap;
    const big = def.mass > 10000;
    // dacă jucătorul stă pe pista asta, nu punem un avion în fața lui
    if (kind === 'dep' && S.onGround && S.pos.distanceTo(rw.A) < 1500) kind = 'arr';
    const inst = await instance(def);
    const gh = gearH(def);
    const ai = { def, inst, ap, rw, kind, t: 0, call: callsignFor(def), gear: true, prop: 0, bank: 0, turned: 0, lights: [] };
    const fwd = rw.dir;
    if (kind === 'arr') {
      const D = big ? rnd(9000, 15000) : rnd(4000, 7000);
      ai.pos = rw.A.clone().addScaledVector(fwd, -D); ai.pos.y = rw.A.y + D * Math.tan(3 * D2R) + gh;
      ai.spd = def.speeds.vapp / KT; ai.vs = -ai.spd * Math.sin(3 * D2R); ai.hdg = rw.hdg; ai.pitch = 2 * D2R; ai.phase = 'app';
    } else {
      ai.pos = rw.A.clone().addScaledVector(fwd, 60); ai.pos.y = rw.A.y + gh;
      ai.spd = 0; ai.vs = 0; ai.hdg = rw.hdg; ai.pitch = 0; ai.phase = 'roll'; ai.turn = Math.random() < .5 ? -1 : 1;
    }
    ai.gy = rw.A.y + gh;
    if (!TR.lights) TR.lights = scene.primitives.add(new Cesium.PointPrimitiveCollection());
    const g = def.geo, half = def.b / 2, w = g.wing, ty = w.y + half * Math.tan((w.dih || 0) * D2R), tz = w.z + half * Math.tan((w.sweep || 0) * D2R) + w.ct * .3;
    [[[half, ty, tz], Cesium.Color.LIME, 'nav'], [[-half, ty, tz], Cesium.Color.RED, 'nav'], [[0, g.fus.R * g.fus.sy + .1, 0], Cesium.Color.RED, 'beacon'], [[half, ty, tz - .2], Cesium.Color.WHITE, 'strobe'], [[0, -g.fus.R * .6, g.fus.zN + g.fus.L * .15], Cesium.Color.WHITE, 'land']]
      .forEach(([b, col, k]) => ai.lights.push({ b: new V3(...b), k, p: TR.lights.add({ color: col, pixelSize: 5 }) }));
    [inst.body, inst.gear, ...inst.props.map(p => p.m)].forEach(m => { if (m) m.show = true; });
    TR.list.push(ai);
  } finally { TR.busy = false; }
}
function removeAI(ai) { destroyInst(ai.inst); ai.lights.forEach(l => TR.lights.remove(l.p)); TR.list.splice(TR.list.indexOf(ai), 1); }
function clearTraffic() { [...TR.list].forEach(removeAI); TR.next = {}; }
const dirOf = h => new V3(Math.sin(h), 0, -Math.cos(h));
function playerOnRunway(ai) {
  if (!S.onGround) return false;
  const d = S.pos.clone().sub(ai.rw.A), along = d.x * ai.rw.dir.x + d.z * ai.rw.dir.z, across = d.x * ai.rw.dir.z - d.z * ai.rw.dir.x;
  return along > -50 && along < ai.rw.len + 50 && Math.abs(across) < ai.rw.r.wid;
}
function updAI(ai, dt) {
  const def = ai.def, big = def.mass > 10000, gy = ai.gy;
  ai.t += dt; ai.prop += (def.engine && def.engine.type === 'prop' ? 60 : 0) * dt;
  let turnRate = 0;
  if (ai.phase === 'app') {
    // jucătorul pe pistă → avionul din trafic ratează aterizarea
    const dThr = ai.pos.distanceTo(ai.rw.A);
    if (dThr < 2500 && playerOnRunway(ai)) { ai.phase = 'climb'; ai.goaround = true; atcSay(towerName(ai.ap), `${ai.call}, ratați aterizarea, pistă ocupată, urcați pe axul pistei.`, true); }
    ai.pos.y += ai.vs * dt;
    if (ai.pos.y - gy < 6) { ai.vs = lerp(ai.vs, -.4, dt * 2); ai.pitch = lerp(ai.pitch, 5 * D2R, dt); }
    if (ai.pos.y <= gy) { ai.pos.y = gy; ai.phase = 'land'; ai.vs = 0; }
  } else if (ai.phase === 'land') {
    ai.spd = Math.max(7, ai.spd - (big ? 2.2 : 1.8) * dt); ai.pitch = lerp(ai.pitch, 0, dt * 2);
    if (ai.spd <= 7.5) { ai.phase = 'taxi'; ai.tt = 0; }
  } else if (ai.phase === 'taxi') {
    ai.tt += dt; if (ai.tt < 3) turnRate = 30; ai.spd = 6;
    if (ai.tt > 30) return removeAI(ai);
  } else if (ai.phase === 'roll') {
    ai.spd += (big ? 1.9 : 2.4) * dt;
    if (ai.spd * KT >= def.speeds.vr) ai.phase = 'climb';
  } else if (ai.phase === 'climb') {
    ai.pitch = lerp(ai.pitch, (big ? 9 : 7) * D2R, dt); ai.vs = lerp(ai.vs, big ? 10 : 3.5, dt * .5);
    ai.spd = Math.min(ai.spd + dt, (big ? 200 : 95) / KT);
    ai.pos.y += ai.vs * dt;
    if (ai.pos.y - gy > 150) ai.gear = false;
    if (ai.pos.y - gy > 500 && ai.turned < 60) { turnRate = 2.5 * ai.turn; ai.turned += 2.5 * dt; }
    if (ai.t > 260 || ai.pos.distanceTo(ai.rw.A) > 26000) return removeAI(ai);
  }
  ai.hdg += turnRate * D2R * dt; ai.bank = lerp(ai.bank, -turnRate * 6 * D2R * (S.onGround && ai.phase === 'taxi' ? 0 : 1), dt * 2);
  ai.pos.addScaledVector(dirOf(ai.hdg), ai.spd * dt);
  const q = new Q().setFromEuler(new THREE.Euler(ai.pitch, -ai.hdg, ai.bank, 'YXZ'));
  ai.inst.body.modelMatrix = C.modelMatrix(ai.pos, q);
  if (ai.inst.gear) { ai.inst.gear.modelMatrix = ai.inst.body.modelMatrix; ai.inst.gear.show = ai.gear; }
  ai.inst.props.forEach(p => p.m.modelMatrix = C.modelMatrix(ai.pos, q, p.pos, ai.prop));
  const night = ENV.sunElev < 3, tt = performance.now() / 1000;
  ai.lights.forEach(l => {
    l.p.position = C.localToECEF(l.b.clone().applyQuaternion(q).add(ai.pos));
    l.p.show = l.k === 'nav' ? true : l.k === 'beacon' ? (tt + ai.t) % 1.1 < .12 : l.k === 'strobe' ? ai.phase !== 'taxi' && (tt % 1.25) < .05 : night && ai.gear;
    l.p.pixelSize = l.k === 'land' ? 11 : night ? 7 : 4;
  });
  // coliziune cu jucătorul
  const sep = Math.max(def.b, C.AC.b) * .42;
  if (!S.crashed && ai.pos.distanceTo(S.pos) < sep) C.crash(`Coliziune cu ${ai.call}`);
}
function trafficFrame(dt) {
  [...TR.list].forEach(ai => updAI(ai, dt));
  if (S.crashed) return;
  const [la, lo] = C.planeLatLon();
  for (const ap of AIRPORTS) {
    const d = C.haversine(la, lo, ap.lat, ap.lon);
    if (d > 45000 || (ap.type === 'small' && d > 15000)) continue;
    if (TR.next[ap.id] === undefined) TR.next[ap.id] = rnd(5, 40);
    TR.next[ap.id] -= dt;
    if (TR.next[ap.id] <= 0 && TR.list.length < MAXT && !TR.busy) {
      TR.next[ap.id] = ap.type === 'large' ? rnd(70, 140) : ap.type === 'medium' ? rnd(150, 300) : rnd(220, 420);
      spawnAI(ap, Math.random() < .5 ? 'arr' : 'dep');
    }
  }
}

/* =====================================================================
 * 2. CONTROLUL TRAFICULUI AERIAN (ATC)
 * ===================================================================== */
const ATC = { phase: 'off', call: '', callFor: null, alt: null, hdg: null, msgs: [], score: 100, warnT: 0, cleared: false, t: 0, lastTold: 0, rw: null, ap: null, voice: true };
const atcEl = document.createElement('div'); atcEl.id = 'atc'; atcEl.className = 'hud glass'; atcEl.hidden = true; document.body.appendChild(atcEl);
let roVoice = null;
function loadVoices() { if (!window.speechSynthesis) return; const vs = speechSynthesis.getVoices(), lg = (window.I18N ? I18N.lang : 'ro'); roVoice = vs.find(v => v.lang.toLowerCase().startsWith(lg)) || null; }
if (window.speechSynthesis) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }
const spokenNum = s => s.replace(/(\d)/g, ' $1').replace(/\s+/g, ' ');
function radioClick() {
  const A = C.AU; if (!A || !C.soundOn) return;
  const t = A.ctx.currentTime, src = A.ctx.createBufferSource(), bp = A.ctx.createBiquadFilter(), g = A.ctx.createGain();
  src.buffer = A.nb; bp.type = 'bandpass'; bp.frequency.value = 1800; g.gain.setValueAtTime(.08, t); g.gain.exponentialRampToValueAtTime(.001, t + .18);
  src.connect(bp); bp.connect(g); g.connect(A.master); src.start(t); src.stop(t + .2);
}
function atcSay(who, text, other) {
  ATC.msgs.unshift({ who, text, t: performance.now(), other: !!other });
  ATC.msgs = ATC.msgs.slice(0, 4);
  radioClick();
  if (ATC.voice && !other && window.speechSynthesis && C.soundOn) {
    const say = window.I18N ? I18N.tr(`${who}. ${text}`) : `${who}. ${text}`;
    const u = new SpeechSynthesisUtterance(spokenNum(say));
    if (roVoice) u.voice = roVoice; u.lang = window.I18N ? I18N.voice : 'ro-RO'; u.rate = 1.12; u.pitch = .9; u.volume = .9;
    speechSynthesis.speak(u);
  }
}
function atcRender() {
  const now = performance.now();
  const vis = ATC.msgs.filter(m => now - m.t < 25000);
  atcEl.hidden = !C.started || !vis.length || S.frozen;
  atcEl.innerHTML = vis.map((m, i) => `<div class="am${i ? ' old' : ''}${m.other ? ' oth' : ''}"><b>${m.who}</b> ${m.text}</div>`).join('');
}
const towerName = ap => `${ap.city && ap.type !== 'small' ? ap.city.split(' ')[0].split('(')[0] : ap.short.split(' ')[0]} Turn`;
const controlName = () => 'București Control';
const windStr = () => ENV.windKt ? `vânt ${fmt3(ENV.windDir)} grade, ${ENV.windKt} noduri` : 'vânt calm';
function rwyNameFor(ap) {
  // pista aliniată cel mai bine cu direcția de zbor (sau cea în vânt)
  let best = null, bd = 999;
  for (const r of ap.rwys) { const h1 = C.bearing(r.lat1, r.lon1, r.lat2, r.lon2); for (const [n, h] of [[r.le, h1], [r.he, (h1 + 180) % 360]]) { const d = Math.abs(wrap180(h - (S.onGround ? (ENV.windDir || h) : headingDeg()))); if (d < bd) { bd = d; best = n; } } }
  return best;
}
function trafficOnRunway(ap) { return TR.list.find(ai => ai.ap === ap && (ai.phase === 'land' || ai.phase === 'roll' || ai.phase === 'taxi' && ai.tt < 10)); }
function trafficOnFinal(ap) { return TR.list.find(ai => ai.ap === ap && ai.phase === 'app' && ai.pos.distanceTo(ai.rw.A) < 5000); }
function atcStart(ctx) {
  ATC.call = playerCallsign(); ATC.score = 100; ATC.alt = null; ATC.hdg = null; ATC.cleared = false; ATC.t = 0; ATC.lastTold = 0; ATC.msgs = [];
  ATC.ap = ctx.ap; ATC.rw = ctx.rwName;
  if (X().M) { ATC.phase = 'off'; return; } // în misiuni ATC-ul tace
  if (ctx.mode === 'runway' || ctx.mode === 'tow') ATC.phase = 'pre';
  else if (ctx.mode === 'final') ATC.phase = 'final';
  else ATC.phase = 'enroute';
  ATC.needIdent = ATC.phase === 'enroute'; // se anunță după ce terenul e încărcat (altitudinea e corectă)
}
function atcFrame(dt) {
  if (ATC.phase === 'off' || S.crashed || !C.started) return;
  ATC.t += dt; ATC.warnT -= dt;
  const AC = C.AC, glider = AC.cat === 'planor', ap = ATC.ap, alt = altFt(), kt = S.ias * KT;
  const dest = C.dest;
  if (ATC.phase === 'pre') {
    if (ATC.t > 3 && !ATC.cleared && !ATC.told) {
      ATC.told = true;
      const fin = trafficOnFinal(ap);
      if (fin) { atcSay(towerName(ap), `${ATC.call}, mențineți poziția la pista ${ATC.rw}, trafic pe finală, ${fin.call}.`); ATC.hold = true; }
      else { atcSay(towerName(ap), glider ? `${ATC.call}, pista ${ATC.rw}, ${windStr()}, autorizat lansare.` : `${ATC.call}, pista ${ATC.rw}, ${windStr()}, autorizat decolare.`); ATC.cleared = true; }
    }
    if (ATC.hold && !trafficOnFinal(ap) && !trafficOnRunway(ap)) { ATC.hold = false; ATC.cleared = true; atcSay(towerName(ap), `${ATC.call}, pista ${ATC.rw}, ${windStr()}, autorizat decolare.`); }
    if (!ATC.cleared && S.vel.length() > 12 && ATC.warnT <= 0) { ATC.warnT = 20; ATC.score -= 20; atcSay(towerName(ap), `${ATC.call}, nu sunteți autorizat la decolare! Opriți imediat.`); }
    if (!S.onGround && G.agl > 300) {
      if (glider) { ATC.phase = 'off'; return; }
      ATC.phase = 'dep';
      atcSay(towerName(ap), `${ATC.call}, contactați București Control pe 121 virgulă 1. Zbor plăcut!`);
      ATC.depAt = ATC.t + 7;
    }
  } else if (ATC.phase === 'dep') {
    if (ATC.t >= ATC.depAt) {
        const cruise = AC.cat === 'mic' ? Math.max(3500, Math.ceil((ap.elev * FT + 2500) / 500) * 500) : AC.cat === 'militar' && AC.ctl.fbw ? 15000 : AC.id === 'atr72' || AC.id === 'c130' ? 12000 : 10000;
        ATC.alt = cruise; ATC.altT = ATC.t;
        const [la, lo] = C.planeLatLon();
        ATC.hdg = dest ? Math.round(C.bearing(la, lo, dest.lat, dest.lon) / 5) * 5 : Math.round(headingDeg() / 5) * 5;
        atcSay(controlName(), `${ATC.call}, identificat radar, urcați la ${ATC.alt} picioare, ` + (dest ? `direct ${dest.short}, cap ${fmt3(ATC.hdg)}.` : `mențineți capul ${fmt3(ATC.hdg)}.`));
        ATC.phase = 'enroute';
    }
  } else if (ATC.phase === 'enroute') {
    if (ATC.needIdent && ATC.t > 2) { ATC.needIdent = false; ATC.alt = Math.round(alt / 500) * 500; ATC.altT = ATC.t; atcSay(controlName(), `${ATC.call}, identificat radar, mențineți ${ATC.alt} picioare.`); }
    if (ATC.alt !== null && ATC.t - (ATC.altT || 0) > 150 && Math.abs(alt - ATC.alt) > 500 && ATC.warnT <= 0) { ATC.warnT = 60; ATC.score -= 8; atcSay(controlName(), `${ATC.call}, verificați altitudinea, mențineți ${ATC.alt} picioare.`); }
    if (alt < 10000 && kt > 260 && AC.cat !== 'militar' && ATC.warnT <= 0) { ATC.warnT = 60; ATC.score -= 8; atcSay(controlName(), `${ATC.call}, reduceți viteza la 250 noduri sub nivelul 100.`); }
    // apropierea de destinație
    const [la, lo] = C.planeLatLon();
    const target = dest || (S.vel.y < -2 ? (() => { const [n, d] = C.nearestAirport(); return d < 15000 ? n : null; })() : null);
    if (target) {
      const d = C.haversine(la, lo, target.lat, target.lon);
      const appD = AC.cat === 'mic' ? 20000 : 40000;
      if (d < appD) {
        ATC.phase = 'app'; ATC.ap = target; ATC.rw = rwyNameFor(target);
        ATC.alt = Math.round((target.elev * FT + (AC.cat === 'mic' ? 2000 : 3000)) / 500) * 500; ATC.altT = ATC.t;
        const ils = target.type !== 'small' && target.rwys.some(r => r.hard && r.len >= 1500);
        atcSay(controlName(), `${ATC.call}, coborâți la ${ATC.alt} picioare, așteptați ${ils ? 'apropierea ILS' : 'apropierea vizuală'} pista ${ATC.rw}, ${target.short}.`);
      }
    }
  } else if (ATC.phase === 'app') {
    const [la, lo] = C.planeLatLon(), d = C.haversine(la, lo, ATC.ap.lat, ATC.ap.lon);
    if (d < (AC.cat === 'mic' ? 9000 : 14000)) { ATC.phase = 'final'; atcSay(controlName(), `${ATC.call}, contactați ${towerName(ATC.ap)} pe 118 virgulă 3.`); }
  } else if (ATC.phase === 'final') {
    const [la, lo] = C.planeLatLon(), d = C.haversine(la, lo, ATC.ap.lat, ATC.ap.lon);
    if (!ATC.cleared && !ATC.toldFinal && d < 12000) {
      ATC.toldFinal = true; ATC.rw = rwyNameFor(ATC.ap);
      if (trafficOnRunway(ATC.ap)) atcSay(towerName(ATC.ap), `${ATC.call}, continuați apropierea pista ${ATC.rw}, trafic pe pistă.`);
      else { ATC.cleared = true; atcSay(towerName(ATC.ap), `${ATC.call}, pista ${ATC.rw}, ${windStr()}, autorizat aterizare.`); }
    }
    if (ATC.toldFinal && !ATC.cleared && !trafficOnRunway(ATC.ap)) { ATC.cleared = true; atcSay(towerName(ATC.ap), `${ATC.call}, pista ${ATC.rw}, ${windStr()}, autorizat aterizare.`); }
    if (ATC.toldFinal && !ATC.cleared && G.agl < 60 && !S.onGround && !ATC.ga) { ATC.ga = true; ATC.score -= 10; atcSay(towerName(ATC.ap), `${ATC.call}, ratați aterizarea! Pistă ocupată. Urcați pe axul pistei, ${Math.round((ATC.ap.elev * FT + 2000) / 100) * 100} picioare.`); }
    if (S.onGround && kt < 40 && ATC.cleared) {
      ATC.phase = 'done';
      const city = ATC.ap.city ? ATC.ap.city.split('(')[0].trim() : ATC.ap.short;
      atcSay(towerName(ATC.ap), `${ATC.call}, eliberați pista la prima intersecție, contactați Sol pe 121 virgulă 7. Bun venit la ${city}!`);
      setTimeout(() => C.showMsg('Disciplină radio (ATC)', `${Math.max(0, ATC.score)}% — ${ATC.score >= 90 ? 'excelent, ai respectat instrucțiunile' : ATC.score >= 70 ? 'bine, cu câteva abateri' : 'ai ignorat multe instrucțiuni'}.`, 8000), 6000);
    }
  }
}
// cât de bine respecți capul dat de ATC
let hdgCheckT = 0;
function atcHeadingCheck(dt) {
  hdgCheckT -= dt;
  if (ATC.phase !== 'enroute' || ATC.hdg === null || hdgCheckT > 0 || ATC.t - (ATC.altT || 0) < 90) return;
  hdgCheckT = 30;
  if (Math.abs(wrap180(headingDeg() - ATC.hdg)) > 25 && !C.dest) { ATC.score -= 5; atcSay(controlName(), `${ATC.call}, reveniți la capul ${fmt3(ATC.hdg)}.`); }
  if (C.dest) { const [la, lo] = C.planeLatLon(); ATC.hdg = Math.round(C.bearing(la, lo, C.dest.lat, C.dest.lon) / 5) * 5; }
}

/* =====================================================================
 * 3. CARIERĂ ȘI CARNET DE ZBOR
 * ===================================================================== */
const CAREER_KEY = 'geo-ro-career';
function loadProfile() {
  let p = null; try { p = JSON.parse(localStorage.getItem(CAREER_KEY) || 'null'); } catch (e) {}
  return Object.assign({ hours: { mic: 0, planor: 0, comercial: 0, militar: 0 }, landings: 0, good: 0, byCat: { mic: 0, planor: 0, comercial: 0, militar: 0 }, flights: [], lic: {}, missions: {}, mode: false }, p || {});
}
let PROF = loadProfile();
function saveProfile() { try { localStorage.setItem(CAREER_KEY, JSON.stringify(PROF)); } catch (e) {} }
const LIC = [
  { id: 'elev', name: 'Elev pilot', unlock: ['c172', 'iar46', 'is28'], req: () => true, txt: 'Început. Ai Cessna 172, IAR-46S și planorul IS-28B2.' },
  { id: 'ppl', name: 'Pilot privat (PPL)', unlock: ['c182', 'z142', 'wilga', 'e300', 'e330'], req: p => p.byCat.mic >= 3 && p.missions.tur, txt: p => `3 aterizări cu avioane mici (${Math.min(3, p.byCat.mic)}/3) + misiunea „Tur de pistă” (${p.missions.tur ? '✔' : '—'})` },
  { id: 'glider', name: 'Pilot planorist', unlock: ['is29', 'discus'], req: p => p.byCat.planor >= 1 && (p.missions.remorcaj || p.missions.planor), txt: p => `1 aterizare cu planorul (${Math.min(1, p.byCat.planor)}/1) + „Remorcaj” sau „Circuit de planor” (${p.missions.remorcaj || p.missions.planor ? '✔' : '—'})` },
  { id: 'cpl', name: 'Pilot comercial (CPL)', unlock: ['atr72', 'c130'], req: p => p.lic.ppl && totalHours(p) >= 1 && p.missions.vant, txt: p => `PPL + 1 oră de zbor (${totalHours(p).toFixed(1)}/1 h) + „Aterizare cu vânt lateral” (${p.missions.vant ? '✔' : '—'})` },
  { id: 'atpl', name: 'Pilot de linie (ATPL)', unlock: ['a320', 'b738', 'b773'], req: p => p.lic.cpl && p.byCat.comercial >= 3, txt: p => `CPL + 3 aterizări cu ATR sau avioane de linie (${Math.min(3, p.byCat.comercial)}/3)` },
  { id: 'mil', name: 'Pilot militar', unlock: ['f16', 'f18', 'typhoon', 'rafale', 'f35'], req: p => p.lic.cpl && p.missions.scurt, txt: p => `CPL + „Aterizare scurtă cu Wilga” (${p.missions.scurt ? '✔' : '—'})` }
];
const totalHours = p => Object.values(p.hours).reduce((a, b) => a + b, 0);
function unlocked(id) { return !PROF.mode || LIC.some(l => (l.id === 'elev' || PROF.lic[l.id]) && l.unlock.includes(id)); }
function checkLicenses() {
  for (const l of LIC) {
    if (l.id === 'elev' || PROF.lic[l.id] || !l.req(PROF)) continue;
    PROF.lic[l.id] = true; saveProfile();
    const names = l.unlock.map(id => FLEET.find(a => a.id === id).name).join(', ');
    setTimeout(() => C.showMsg(`Felicitări! Ai obținut brevetul: ${l.name}`, PROF.mode ? `Ai deblocat: ${names}.` : 'Îl vezi în carnetul de zbor.', 10000), 4000);
  }
  applyLocks();
}
function applyLocks() {
  [...C.selAc.options].forEach(o => {
    const ok = unlocked(o.value);
    o.disabled = !ok;
    const base = FLEET.find(a => a.id === o.value).name;
    o.textContent = ok ? base : `${base} (blocat)`;
  });
  if (!unlocked(C.selAc.value)) { C.selAc.value = 'c172'; C.acInfo(); }
}
const FL = { airT: 0, from: null, td: null, saveT: 0 };
function careerFrame(dt) {
  if (S.crashed || !C.started) return;
  if (!S.onGround) { PROF.hours[C.AC.cat] += dt / 3600; FL.airT += dt; }
  FL.saveT -= dt; if (FL.saveT <= 0) { FL.saveT = 15; saveProfile(); }
  if (FL.td && S.onGround && Math.hypot(S.vel.x, S.vel.z) < 2) {
    const td = FL.td; FL.td = null;
    PROF.landings++; if (td.good) PROF.good++;
    if (td.ap) PROF.byCat[C.AC.cat]++;
    PROF.flights.unshift({ d: new Date().toISOString().slice(0, 10), ac: C.AC.name, from: FL.from ? FL.from.icao : '?', to: td.ap ? td.ap.icao : 'teren', min: Math.round(FL.airT / 60), r: td.rating });
    PROF.flights = PROF.flights.slice(0, 40);
    FL.airT = 0; FL.from = td.ap;
    saveProfile(); checkLicenses();
  }
}

/* =====================================================================
 * 4. RELUAREA ZBORULUI
 * ===================================================================== */
const REC = { f: [], acc: 0 };
const RP = { on: false, t: 0, speed: 1, play: true, cam: 0, flyby: null, tower: null, orbit: 0, cpos: null, fov: null };
const CAMNAMES = ['urmărire', 'orbită', 'din turn', 'trecere'];
const rpEl = document.createElement('div'); rpEl.id = 'rp'; rpEl.className = 'hud glass'; rpEl.hidden = true;
rpEl.innerHTML = `<button data-r="play">⏸</button><button data-r="speed">1×</button><input type="range" id="rpSlider" min="0" max="1000" value="0"><span id="rpTime" class="num">0:00</span><button data-r="cam">Cameră: urmărire</button><button data-r="exit">Închide reluarea</button>`;
document.body.appendChild(rpEl);
function recFrame(dt) {
  REC.acc += dt; if (REC.acc < .1) return; REC.acc = 0;
  const pe = C.localToECEF(S.pos), qL = new Q().setFromRotationMatrix(C.R_L2E), qe = qL.multiply(S.q);
  const c = Cesium.Cartographic.fromCartesian(pe);
  REC.f.push({ t: S.simT, p: [pe.x, pe.y, pe.z], q: [qe.x, qe.y, qe.z, qe.w], g: S.gearPos, pr: S.propA, la: c.latitude / D2R, lo: c.longitude / D2R });
  if (REC.f.length > 9000) REC.f.shift();
}
function rpToggle(on) {
  if (on === RP.on) return;
  if (on && REC.f.length < 20) { C.showMsg('Nimic de reluat încă', 'Zboară puțin, apoi apasă U.', 2500); return; }
  RP.on = on; rpEl.hidden = !on;
  if (on) { RP.t = REC.f[0].t; RP.play = true; RP.cpos = null; RP.fov = viewer.camera.frustum.fov; RP.flyby = null; RP.tower = null; C.hideMsg(); }
  else if (RP.fov) viewer.camera.frustum.fov = RP.fov;
  if (C.MODELS && !on) { C.MODELS.body.show = true; }
}
HX.replaying = () => RP.on;
rpEl.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const a = b.dataset.r;
  if (a === 'play') RP.play = !RP.play;
  if (a === 'speed') RP.speed = RP.speed >= 4 ? .5 : RP.speed * 2;
  if (a === 'cam') { RP.cam = (RP.cam + 1) % 4; RP.flyby = null; RP.tower = null; RP.cpos = null; }
  if (a === 'exit') rpToggle(false);
  b.blur();
});
$('rpSlider').addEventListener('input', e => { const f = REC.f; if (!f.length) return; RP.t = f[0].t + (f[f.length - 1].t - f[0].t) * e.target.value / 1000; RP.cpos = null; RP.flyby = null; });
function sampleRec(t) {
  const f = REC.f; let lo = 0, hi = f.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (f[m].t <= t) lo = m; else hi = m; }
  const a = f[lo], b = f[hi], k = b.t > a.t ? clamp((t - a.t) / (b.t - a.t), 0, 1) : 0;
  const p = new V3(lerp(a.p[0], b.p[0], k), lerp(a.p[1], b.p[1], k), lerp(a.p[2], b.p[2], k));
  const q = new Q(...a.q).slerp(new Q(...b.q), k);
  return { p, q, g: lerp(a.g, b.g, k), pr: lerp(a.pr, b.pr, k), la: a.la, lo: a.lo, i: lo };
}
const ecefMtx = (p, q, off, rz) => {
  const m = new THREE.Matrix4().compose(p, q, C.ONE);
  if (off) m.multiply(new THREE.Matrix4().makeTranslation(off.x, off.y, off.z));
  if (rz) m.multiply(new THREE.Matrix4().makeRotationZ(rz));
  m.multiply(C.Cinv); return Cesium.Matrix4.fromArray(m.elements);
};
HX.replayFrame = function (dt) {
  const f = REC.f; if (!f.length) return false;
  const t0 = f[0].t, t1 = f[f.length - 1].t;
  if (RP.play) RP.t += dt * RP.speed;
  if (RP.t >= t1) { RP.t = t1; RP.play = false; }
  const s = sampleRec(RP.t), M = C.MODELS;
  if (M) {
    M.body.show = true; M.body.modelMatrix = ecefMtx(s.p, s.q);
    if (M.gear) { M.gear.show = s.g > .5; M.gear.modelMatrix = M.body.modelMatrix; }
    M.props.forEach(pp => pp.m.modelMatrix = ecefMtx(s.p, s.q, pp.pos, s.pr));
    M.flames.forEach(fl => fl.m.show = false);
  }
  // camera
  const up = s.p.clone().normalize(), AC = C.AC;
  let cam;
  if (RP.cam === 0) cam = new V3(0, AC.cam.h, AC.cam.dist).applyQuaternion(s.q).add(s.p);
  else if (RP.cam === 1) { RP.orbit += dt * .25; const east = new V3(0, 0, 1).cross(up).normalize(), north = up.clone().cross(east); const d = AC.cam.dist * 1.6; cam = s.p.clone().addScaledVector(east, Math.cos(RP.orbit) * d).addScaledVector(north, Math.sin(RP.orbit) * d).addScaledVector(up, AC.cam.h * 2); }
  else if (RP.cam === 2) {
    if (!RP.tower) { let best = null, bd = 1e12; for (const ap of AIRPORTS) { const d = C.haversine(s.la, s.lo, ap.lat, ap.lon); if (d < bd) { bd = d; best = ap; } } const e = Cesium.Cartesian3.fromDegrees(best.lon + .002, best.lat + .002, best.elev + C.GEOID + 30); RP.tower = new V3(e.x, e.y, e.z); }
    cam = RP.tower.clone();
  } else {
    const v = (() => { const n = sampleRec(Math.min(t1, RP.t + .5)).p.clone().sub(s.p); return n.length() > .01 ? n.normalize() : new V3(0, 0, -1).applyQuaternion(s.q); })();
    if (!RP.flyby || RP.flyby.clone().sub(s.p).dot(v) < -150) { const side = v.clone().cross(up).normalize(); RP.flyby = s.p.clone().addScaledVector(v, 260 + AC.L * 3).addScaledVector(side, 25 + AC.b).addScaledVector(up, 6); }
    cam = RP.flyby.clone();
  }
  if (RP.cam === 0) { if (!RP.cpos) RP.cpos = cam.clone(); RP.cpos.lerp(cam, 1 - Math.exp(-dt * 4)); cam = RP.cpos; }
  const dist = cam.distanceTo(s.p);
  viewer.camera.frustum.fov = RP.cam === 2 || RP.cam === 3 ? clamp(2 * Math.atan(AC.b * 1.6 / dist), .04, 1.15) : RP.fov || 1.15;
  const dir = s.p.clone().sub(cam).normalize(), right = dir.clone().cross(up).normalize(), u2 = right.clone().cross(dir).normalize();
  viewer.camera.setView({ destination: new Cesium.Cartesian3(cam.x, cam.y, cam.z), orientation: { direction: new Cesium.Cartesian3(dir.x, dir.y, dir.z), up: new Cesium.Cartesian3(u2.x, u2.y, u2.z) } });
  $('rpSlider').value = Math.round((RP.t - t0) / Math.max(1, t1 - t0) * 1000);
  const el = RP.t - t0; $('rpTime').textContent = `${Math.floor(el / 60)}:${String(Math.floor(el % 60)).padStart(2, '0')}`;
  rpEl.querySelector('[data-r=play]').textContent = RP.play ? '⏸' : '▶';
  rpEl.querySelector('[data-r=speed]').textContent = RP.speed + '×';
  rpEl.querySelector('[data-r=cam]').textContent = 'Cameră: ' + CAMNAMES[RP.cam];
  return true;
};

/* =====================================================================
 * 5. HARTA MARE (M)
 * ===================================================================== */
const mapEl = document.createElement('canvas'); mapEl.id = 'map2'; mapEl.hidden = true; document.body.appendChild(mapEl);
const mctx = mapEl.getContext('2d');
const MAP = { open: false, lat: 45.9, lon: 25, zoom: 7, follow: true, drag: null, tiles: {} };
const TILE = (z, x, y) => `https://services.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/${z}/${y}/${x}`;
const mx = (lon, z) => (lon + 180) / 360 * 256 * 2 ** z;
const my = (lat, z) => { const s = Math.sin(lat * D2R); return (.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 256 * 2 ** z; };
const ilon = (x, z) => x / (256 * 2 ** z) * 360 - 180;
const ilat = (y, z) => { const n = Math.PI - 2 * Math.PI * y / (256 * 2 ** z); return 180 / Math.PI * Math.atan(.5 * (Math.exp(n) - Math.exp(-n))); };
function mapToggle(on) {
  MAP.open = on; mapEl.hidden = !on;
  if (on) { const [la, lo] = C.planeLatLon(); MAP.lat = la; MAP.lon = lo; MAP.follow = true; }
}
function tileImg(z, x, y) {
  const k = `${z}/${x}/${y}`; let t = MAP.tiles[k];
  if (!t) { t = new Image(); t.crossOrigin = 'anonymous'; t.src = TILE(z, x, y); MAP.tiles[k] = t; }
  return t.complete && t.naturalWidth ? t : null;
}
function drawMap() {
  const r = window.devicePixelRatio || 1, W = mapEl.clientWidth, H = mapEl.clientHeight;
  if (mapEl.width !== Math.round(W * r)) { mapEl.width = Math.round(W * r); mapEl.height = Math.round(H * r); }
  const c = mctx; c.setTransform(r, 0, 0, r, 0, 0);
  c.fillStyle = '#0b1622'; c.fillRect(0, 0, W, H);
  const [pla, plo] = C.planeLatLon();
  if (MAP.follow) { MAP.lat = pla; MAP.lon = plo; }
  const z = Math.floor(MAP.zoom), sc = 2 ** (MAP.zoom - z);
  const cx = mx(MAP.lon, z), cy = my(MAP.lat, z);
  const P = (la, lo) => [W / 2 + (mx(lo, z) - cx) * sc, H / 2 + (my(la, z) - cy) * sc];
  const tx0 = Math.floor((cx - W / 2 / sc) / 256), tx1 = Math.floor((cx + W / 2 / sc) / 256), ty0 = Math.floor((cy - H / 2 / sc) / 256), ty1 = Math.floor((cy + H / 2 / sc) / 256);
  for (let tx = tx0; tx <= tx1; tx++) for (let ty = ty0; ty <= ty1; ty++) {
    if (ty < 0 || ty >= 2 ** z) continue;
    const img = tileImg(z, ((tx % 2 ** z) + 2 ** z) % 2 ** z, ty);
    const x = W / 2 + (tx * 256 - cx) * sc, y = H / 2 + (ty * 256 - cy) * sc;
    if (img) c.drawImage(img, x, y, 256 * sc + .5, 256 * sc + .5); else { c.fillStyle = '#16222e'; c.fillRect(x, y, 256 * sc, 256 * sc); }
  }
  c.fillStyle = 'rgba(8,16,26,.18)'; c.fillRect(0, 0, W, H);
  // traseul zborului
  if (REC.f.length > 1) { c.strokeStyle = '#ff4d3d'; c.lineWidth = 2.5; c.beginPath(); REC.f.forEach((f, i) => { const [x, y] = P(f.la, f.lo); i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke(); }
  // aeroporturi
  c.font = '12px "B612", sans-serif'; c.textAlign = 'left';
  MAP.hit = [];
  for (const ap of AIRPORTS) {
    const [x, y] = P(ap.lat, ap.lon); if (x < -20 || y < -20 || x > W + 20 || y > H + 20) continue;
    if (MAP.zoom >= 10) ap.rwys.forEach(rw => { const [a, b] = P(rw.lat1, rw.lon1), [d, e] = P(rw.lat2, rw.lon2); c.strokeStyle = '#1b2a38'; c.lineWidth = Math.max(3, rw.wid * sc * 2 ** z / 156543 / Math.cos(ap.lat * D2R) * 1.0); c.beginPath(); c.moveTo(a, b); c.lineTo(d, e); c.stroke(); });
    const isDest = C.dest && C.dest.id === ap.id;
    c.fillStyle = isDest ? '#ff4fd8' : ap.type === 'large' ? '#2b5fb8' : ap.type === 'medium' ? '#3f8fd8' : '#7a8a99';
    c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.beginPath(); c.arc(x, y, ap.type === 'small' ? 4 : 6, 0, 7); c.fill(); c.stroke();
    if (MAP.zoom >= 7.3 || ap.type === 'large') { c.fillStyle = '#0b1622'; c.fillText(ap.icao, x + 9, y + 4); c.fillStyle = '#fff'; c.fillText(ap.icao, x + 8, y + 3); }
    MAP.hit.push({ ap, x, y });
  }
  // destinație și țintă
  const nav = HX.nav ? HX.nav() : null, tgt = nav || C.dest;
  const [px, py] = P(pla, plo);
  if (tgt) { const [x, y] = P(tgt.lat, tgt.lon); c.strokeStyle = '#ff4fd8'; c.setLineDash([10, 6]); c.lineWidth = 2; c.beginPath(); c.moveTo(px, py); c.lineTo(x, y); c.stroke(); c.setLineDash([]); }
  // trafic
  c.font = '11px "B612 Mono", monospace';
  TR.list.forEach(ai => { const cc = C.localToCarto(ai.pos), [x, y] = P(cc.latitude / D2R, cc.longitude / D2R); c.save(); c.translate(x, y); c.rotate(ai.hdg); c.fillStyle = '#ffd23d'; c.beginPath(); c.moveTo(0, -7); c.lineTo(5, 6); c.lineTo(-5, 6); c.fill(); c.restore(); c.fillStyle = '#ffd23d'; c.fillText(`${ai.call} ${Math.round((ai.pos.y - ai.gy) * FT / 100)}`, x + 8, y + 12); });
  // avionul
  c.save(); c.translate(px, py); c.rotate(headingDeg() * D2R); c.fillStyle = '#56f0c0'; c.strokeStyle = '#06261c'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -12); c.lineTo(8, 9); c.lineTo(0, 5); c.lineTo(-8, 9); c.closePath(); c.fill(); c.stroke(); c.restore();
  // legendă
  c.fillStyle = 'rgba(8,16,26,.85)'; c.fillRect(12, H - 58, Math.min(W - 24, 640), 46);
  c.fillStyle = '#e9f5ff'; c.font = '12px "B612", sans-serif';
  c.fillText((window.I18N ? I18N.tr : (x => x))('Click pe un aeroport = destinație · rotița = zoom · trage = mută · C = centrează pe avion · M = închide'), 22, H - 38);
  c.fillStyle = '#8eb0c6'; c.fillText((window.I18N ? I18N.tr : (x => x))(`Hartă © Esri · ${C.AC.name} · ${Math.round(altFt())} ft · ${Math.round(S.ias * KT)} kt`), 22, H - 20);
}
mapEl.addEventListener('wheel', e => { e.preventDefault(); MAP.zoom = clamp(MAP.zoom - Math.sign(e.deltaY) * .35, 5, 13); }, { passive: false });
mapEl.addEventListener('pointerdown', e => { MAP.drag = { x: e.clientX, y: e.clientY, moved: false }; mapEl.setPointerCapture(e.pointerId); });
mapEl.addEventListener('pointermove', e => {
  if (!MAP.drag) return; const dx = e.clientX - MAP.drag.x, dy = e.clientY - MAP.drag.y;
  if (Math.abs(dx) + Math.abs(dy) > 3) { MAP.drag.moved = true; MAP.follow = false; }
  if (!MAP.drag.moved) return;
  const z = MAP.zoom; MAP.lon = ilon(mx(MAP.lon, z) - dx, z); MAP.lat = ilat(my(MAP.lat, z) - dy, z); MAP.drag.x = e.clientX; MAP.drag.y = e.clientY;
});
mapEl.addEventListener('pointerup', e => {
  const d = MAP.drag; MAP.drag = null; if (!d || d.moved) return;
  const r = mapEl.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
  const h = (MAP.hit || []).find(h => Math.hypot(h.x - x, h.y - y) < 12);
  if (h) { C.dest = h.ap; C.showMsg(`Destinație: ${h.ap.icao} · ${h.ap.short}`, 'Săgeata roz de pe busolă arată acum direcția.', 3500); }
});

/* =====================================================================
 * 6. ANOTIMPURI: TEMPERATURĂ, ZĂPADĂ, NINSOARE, GHEAȚĂ, PISTE ALUNECOASE
 * ===================================================================== */
const snowMat = new Cesium.Material({
  fabric: {
    type: 'ZapadaRomania', uniforms: { snowline: 3000, full: 3300 },
    source: `
      czm_material czm_getMaterial(czm_materialInput materialInput) {
        czm_material m = czm_getDefaultMaterial(materialInput);
        float a = smoothstep(snowline, full, materialInput.height); // zăpadă peste altitudinea dată
        m.diffuse = vec3(0.94, 0.96, 1.0);
        m.alpha = a * 0.88;
        return m;
      }`
  }
});
const snowStage = scene.postProcessStages.add(new Cesium.PostProcessStage({
  fragmentShader: `
    uniform sampler2D colorTexture; in vec2 v_textureCoordinates;
    float snow(vec2 uv, float scale) {
      float time = czm_frameNumber / 60.0;
      float w = smoothstep(1., 0., -uv.y * (scale / 10.));
      if (w < .1) return 0.;
      uv += time / scale; uv.y += time * 2. / scale; uv.x += sin(uv.y + time * .5) / scale;
      uv *= scale;
      vec2 s = floor(uv), f = fract(uv), p = vec2(0.0);
      float k = 3., d;
      p = .5 + .35 * sin(11. * fract(sin((s + p + scale) * mat2(7, 3, 6, 5)) * 5.)) - f;
      d = length(p); k = min(d, k);
      k = smoothstep(0., k, sin(f.x + f.y) * 0.01);
      return k * w;
    }
    void main() {
      vec2 res = czm_viewport.zw;
      vec2 uv = (gl_FragCoord.xy * 2. - res.xy) / min(res.x, res.y);
      float c = snow(uv, 10.) + snow(uv, 8.) + snow(uv, 6.) + snow(uv, 5.);
      vec4 col = texture(colorTexture, v_textureCoordinates);
      out_FragColor = vec4(mix(col.rgb, vec3(1.0), clamp(c, 0.0, 1.0) * .8), 1.0);
    }`
}));
snowStage.enabled = false;
const SEASON = { vara: { t: 27, snow: [3000, 3300], mu: 1 }, toamna: { t: 11, snow: [1700, 2000], mu: .9 }, iarna: { t: -3, snow: [120, 380], mu: .55 } };
function applySeason(ap) {
  const se = SEASON[ENV.season] || SEASON.vara;
  const tod = ENV.time === 'noapte' ? -6 : ENV.time === 'dimineata' ? -3 : ENV.time === 'apus' ? -2 : 0;
  ENV.T0 = se.t + tod - (ap.elev / 1000) * 6.5 * 0; // temperatura la nivelul mării, corectată cu ora zilei
  ENV.densK = 288.15 / (273.15 + ENV.T0);
  snowMat.uniforms.snowline = se.snow[0]; snowMat.uniforms.full = se.snow[1];
  globe.material = ENV.season === 'vara' ? undefined : snowMat;
  ENV.snowGround = ENV.season === 'iarna';
  const precip = ENV.weather === 'ploaie', cold = ENV.T0 - ap.elev / 1000 * 6.5 < 1;
  ENV.snowing = precip && cold;
  const rs = X().rainStage; if (rs) rs.enabled = precip && !cold;
  snowStage.enabled = ENV.snowing;
  ENV.mu = se.mu * (precip ? (cold ? .75 : .7) : 1);
  if (ENV.season === 'iarna') ENV.thermalsOn = false;
  if (ENV.snowing) setTimeout(() => C.showMsg('Ninge', `Pista e acoperită de zăpadă: frânele țin mai slab. Temperatura la sol ${Math.round(ENV.T0 - ap.elev / 1000 * 6.5)} °C.`, 6000), 10000);
}
const oat = () => ENV.T0 - (G.ell - C.GEOID) / 1000 * 6.5;
let iceWarn = 0;
function iceFrame(dt) {
  if (S.crashed) return;
  const W = X().W || {}, h = G.ell - C.GEOID, t = oat();
  const inCloud = W.overcast && h >= W.base && h <= W.top;
  const precip = ENV.weather === 'ploaie' && (!W.overcast || h < W.base);
  const hasAnti = C.AC.engine && C.AC.cat !== 'mic';
  let rate = 0;
  if (t < 1.5 && t > -18 && (inCloud || precip) && !S.onGround) rate = inCloud ? .011 : .005;
  if (S.antiIce && hasAnti) rate = -.025;
  else if (rate === 0) rate = t > 3 ? -.012 : -.0015;
  S.ice = clamp((S.ice || 0) + rate * dt, 0, 1);
  if (S.ice > .12 && iceWarn === 0) { iceWarn = 1; C.showMsg('Gheață pe aripi!', hasAnti ? 'Pornește dezghețarea (I) sau ieși din nori.' : 'Avionul nu are dezghețare: ieși din nori și coboară spre aer mai cald.', 6000); }
  if (S.ice < .05) iceWarn = 0;
}

/* =====================================================================
 * 7. JOYSTICK CONFIGURABIL
 * ===================================================================== */
const JKEY = 'geo-ro-joy';
const JDEF = { axes: { pitch: { a: 1, inv: false }, roll: { a: 0, inv: false }, yaw: { a: -1, inv: false }, thr: { a: -1, inv: true } }, btn: { gear: -1, flapDown: -1, flapUp: -1, brake: -1, ap: -1, cam: -1, spoiler: -1, rev: -1 }, dz: .06, trig: true };
let JCFG = (() => { try { return Object.assign(JSON.parse(JSON.stringify(JDEF)), JSON.parse(localStorage.getItem(JKEY) || '{}')); } catch (e) { return JSON.parse(JSON.stringify(JDEF)); } })();
const jsave = () => { try { localStorage.setItem(JKEY, JSON.stringify(JCFG)); } catch (e) {} };
const AXN = { pitch: 'Tangaj (manșă față/spate)', roll: 'Ruliu (manșă stânga/dreapta)', yaw: 'Palonier', thr: 'Manetă motor' };
const BTN = { gear: 'Tren', flapDown: 'Flaps jos', flapUp: 'Flaps sus', brake: 'Frână (ține)', ap: 'Pilot automat', cam: 'Cameră', spoiler: 'Spoilere', rev: 'Revers (ține)' };
const prevBtn = {}; let learn = null;
const firstPad = () => { const ps = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : []; return ps[0] || null; };
HX.gamepad = function () {
  const gp = firstPad(); if (!gp) return null;
  const out = {}, dz = JCFG.dz;
  const ax = k => { const c = JCFG.axes[k]; if (c.a < 0 || c.a >= gp.axes.length) return undefined; let v = gp.axes[c.a]; if (c.inv) v = -v; return v; };
  for (const k of ['pitch', 'roll', 'yaw']) { const v = ax(k); if (v !== undefined && Math.abs(v) > dz) out[k] = Math.sign(v) * (Math.abs(v) - dz) / (1 - dz); }
  const t = ax('thr'); if (t !== undefined) out.thr = clamp((t + 1) / 2, 0, 1);
  else if (JCFG.trig) { const up = gp.buttons[7] ? gp.buttons[7].value : 0, dn = gp.buttons[6] ? gp.buttons[6].value : 0; if (up > .05 || dn > .05) out.thrRate = (up - dn) * .5; }
  const press = k => { const i = JCFG.btn[k]; if (i < 0 || !gp.buttons[i]) return false; const p = gp.buttons[i].pressed; const was = prevBtn[k]; prevBtn[k] = p; return p && !was; };
  const held = k => { const i = JCFG.btn[k]; return i >= 0 && gp.buttons[i] && gp.buttons[i].pressed; };
  if (press('gear')) C.toggleGear();
  if (press('flapDown')) C.setFlaps(C.flapSet + 1);
  if (press('flapUp')) C.setFlaps(C.flapSet - 1);
  if (press('cam')) C.cycleCam();
  if (press('spoiler')) C.cycleSpoiler();
  if (press('ap') && X().apEngage) X().apEngage(!X().AP.on);
  if (held('brake')) out.brake = true;
  if (held('rev') && S.onGround && C.AC.engine && C.AC.engine.rev) S.reverse = true;
  return out;
};
function buildJoyUI() {
  const box = $('joyBody'); if (!box) return;
  const opts = (sel, n) => ['<option value="-1">— niciuna —</option>'].concat([...Array(n)].map((_, i) => `<option value="${i}"${sel === i ? ' selected' : ''}>Axa ${i}</option>`)).join('');
  box.innerHTML = `<p id="joyStat" class="muted"></p>
    <table class="joy"><tr><th>Comandă</th><th>Axă</th><th>Invers</th><th>Valoare</th></tr>
    ${Object.keys(AXN).map(k => `<tr><td>${AXN[k]}</td><td><select data-ax="${k}">${opts(JCFG.axes[k].a, 8)}</select></td><td><input type="checkbox" data-inv="${k}"${JCFG.axes[k].inv ? ' checked' : ''}></td><td><span class="jbar"><i id="jv_${k}"></i></span></td></tr>`).join('')}
    </table>
    <table class="joy"><tr><th>Funcție</th><th>Buton</th><th></th></tr>
    ${Object.keys(BTN).map(k => `<tr><td>${BTN[k]}</td><td class="num" id="jb_${k}">${JCFG.btn[k] >= 0 ? 'buton ' + JCFG.btn[k] : '—'}</td><td><button class="btn" type="button" data-learn="${k}">Setează</button> <button class="btn" type="button" data-clr="${k}">×</button></td></tr>`).join('')}
    </table>
    <label class="opt"><input type="checkbox" id="jTrig"${JCFG.trig ? ' checked' : ''}> Trăgaciul dreapta/stânga (butoanele 7/6) mișcă maneta, dacă nu ai axă de manetă</label>
    <button class="btn" type="button" id="jReset">Setări implicite</button>`;
  box.querySelectorAll('[data-ax]').forEach(s => s.addEventListener('change', () => { JCFG.axes[s.dataset.ax].a = parseInt(s.value, 10); jsave(); }));
  box.querySelectorAll('[data-inv]').forEach(s => s.addEventListener('change', () => { JCFG.axes[s.dataset.inv].inv = s.checked; jsave(); }));
  box.querySelectorAll('[data-learn]').forEach(b => b.addEventListener('click', () => { learn = b.dataset.learn; $('jb_' + learn).textContent = 'apasă un buton…'; }));
  box.querySelectorAll('[data-clr]').forEach(b => b.addEventListener('click', () => { JCFG.btn[b.dataset.clr] = -1; jsave(); buildJoyUI(); }));
  $('jTrig').addEventListener('change', e => { JCFG.trig = e.target.checked; jsave(); });
  $('jReset').addEventListener('click', () => { JCFG = JSON.parse(JSON.stringify(JDEF)); jsave(); buildJoyUI(); });
}
const learnPrev = {};
function joyUIFrame() {
  const box = $('joyBox'); if (!box || !box.open) return;
  const gp = firstPad();
  const st = $('joyStat'); if (st) st.textContent = gp ? `Conectat: ${gp.id} (${gp.axes.length} axe, ${gp.buttons.length} butoane). Mișcă manșa ca să vezi ce axă se mișcă.` : 'Niciun joystick detectat. Conectează-l și apasă un buton pe el.';
  if (!gp) return;
  for (const k of Object.keys(AXN)) { const c = JCFG.axes[k], el = $('jv_' + k); if (!el) continue; const v = c.a >= 0 && c.a < gp.axes.length ? (c.inv ? -gp.axes[c.a] : gp.axes[c.a]) : 0; el.style.left = (50 + Math.min(0, v) * 50) + '%'; el.style.width = Math.abs(v) * 50 + '%'; }
  if (learn) gp.buttons.forEach((b, i) => { if (b.pressed && !learnPrev[i]) { JCFG.btn[learn] = i; jsave(); learn = null; buildJoyUI(); } learnPrev[i] = b.pressed; });
}

/* =====================================================================
 * LEGĂTURILE CU JOCUL
 * ===================================================================== */
chainAsync('preSpawn', async (mode, ap) => {
  if (RP.on) rpToggle(false);
  clearTraffic(); REC.f = []; REC.acc = 0; S.ice = 0; S.antiIce = false; iceWarn = 0;
  ENV.season = $('selSeason') ? $('selSeason').value : 'vara';
  ATC.voice = $('optVoice') ? $('optVoice').checked : true;
  applySeason(ap);
  FL.airT = 0; FL.td = null; FL.from = ap;
});
chain('spawn', ctx => {
  ENV.sunElev = 10;
  atcStart(ctx);
  // trafic de la început la aeroportul de plecare
  TR.next[ctx.ap.id] = ctx.ap.type === 'small' ? rnd(40, 120) : rnd(3, 10);
});
chain('frame', dt => {
  try { const d = Cesium.JulianDate.toDate(viewer.clock.currentTime); ENV.sunElev = sunElevApprox(d); } catch (e) {}
  trafficFrame(dt);
  atcFrame(dt); atcHeadingCheck(dt);
  careerFrame(dt);
  recFrame(dt);
  iceFrame(dt);
});
chain('render', dt => {
  if (RP.on) { C.setPanelVisible(false); const ap = $('ap'); if (ap) ap.hidden = true; }
  atcRender();
  joyUIFrame();
  if (MAP.open) drawMap();
  $('bReplay').hidden = !C.started || S.frozen;
});
chain('rebase', oldL2E => {
  const conv = v => v.applyMatrix4(oldL2E).applyMatrix4(C.E2L);
  TR.list.forEach(ai => { conv(ai.pos); conv(ai.rw.A); ai.gy = ai.rw.A.y + gearH(ai.def); });
});
chain('touchdown', info => {
  const k = C.AC.limits.tdFpm / 950, good = info.sink * FPM < 300 * k;
  FL.td = { ap: info.rr && info.rr.on ? info.ap : null, rating: info.rating, good };
});
chain('crash', () => {
  if (ATC.phase !== 'off') atcSay(towerName(ATC.ap || C.nearestAirport()[0]), `Mayday la ${ATC.call}! Trimitem pompierii.`, true);
  ATC.phase = 'off';
  PROF.flights.unshift({ d: new Date().toISOString().slice(0, 10), ac: C.AC.name, from: FL.from ? FL.from.icao : '?', to: 'prăbușit', min: Math.round(FL.airT / 60), r: '—' }); saveProfile();
  setTimeout(() => { if (S.crashed && REC.f.length > 20) C.showMsg('Vrei să vezi ce s-a întâmplat?', 'Apasă U pentru reluare, R pentru o nouă încercare.', 0); }, 4500);
});
const oldNavExtra = HX.navExtra;
HX.navExtra = function () {
  let h = oldNavExtra ? oldNavExtra() : '';
  if (ENV.season && ENV.season !== 'vara' || Math.abs(oat()) < 3) h += `<br><span class="muted">Temperatură ${Math.round(oat())} °C</span>`;
  if ((S.ice || 0) > .03) h += `<br><span class="mis">Gheață ${Math.round(S.ice * 100)}%${S.antiIce ? ' · dezghețare pornită' : ''}</span>`;
  if (ATC.phase !== 'off' && ATC.alt !== null && ATC.phase !== 'done') h += `<br><span class="muted">ATC: ${ATC.alt} ft${ATC.hdg !== null && ATC.phase === 'enroute' ? ` · cap ${fmt3(ATC.hdg)}` : ''}</span>`;
  if (PROF.mode) { const next = LIC.find(l => l.id !== 'elev' && !PROF.lic[l.id]); if (next) h += `<br><span class="muted">Carieră: ${next.name}</span>`; }
  return h;
};
const oldMissionEnd = HX.missionEnd;
HX.missionEnd = (id, ok) => { if (oldMissionEnd) oldMissionEnd(id, ok); if (ok) { PROF.missions[id] = true; saveProfile(); checkLicenses(); } };
function sunElevApprox(d) { // aceeași formulă ca în extras.js (pentru luminile traficului)
  const r = D2R, n = d.getTime() / 86400000 + 2440587.5 - 2451545.0, L = (280.46 + .9856474 * n) % 360, g = (357.528 + .9856003 * n) % 360;
  const lam = L + 1.915 * Math.sin(g * r), eps = 23.439, dec = Math.asin(Math.sin(eps * r) * Math.sin(lam * r)), ra = Math.atan2(Math.cos(eps * r) * Math.sin(lam * r), Math.cos(lam * r));
  const ha = ((280.46061837 + 360.98564736629 * n) % 360 + (G.lon || 25)) * r - ra, lat = (G.lat || 45.5) * r;
  return Math.asin(Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(ha)) / r;
}

/* ---------- taste ---------- */
window.addEventListener('keydown', e => {
  if (!C.started || e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.repeat) return;
  if (e.code === 'KeyM') mapToggle(!MAP.open);
  if (e.code === 'KeyU') rpToggle(!RP.on);
  if (e.code === 'KeyI') { if (C.AC.engine && C.AC.cat !== 'mic') { S.antiIce = !S.antiIce; C.showMsg(S.antiIce ? 'Dezghețare pornită' : 'Dezghețare oprită', '', 1500); } else C.showMsg('Avionul nu are dezghețare', 'Evită norii când e frig.', 2000); }
  if (e.code === 'KeyC' && MAP.open) MAP.follow = true;
  if (e.code === 'Escape') { mapToggle(false); if (RP.on) rpToggle(false); }
});

/* ---------- meniu: butoane, carieră, carnet, joystick ---------- */
$('bMap').addEventListener('click', e => { mapToggle(!MAP.open); e.target.blur(); });
$('bReplay').addEventListener('click', e => { rpToggle(!RP.on); e.target.blur(); });
$('optCareer').checked = PROF.mode;
$('optCareer').addEventListener('change', e => { PROF.mode = e.target.checked; saveProfile(); applyLocks(); });
$('bLog').addEventListener('click', () => { renderLog(); $('logModal').hidden = false; });
$('logClose').addEventListener('click', () => { $('logModal').hidden = true; });
let resetArm = false;
$('logReset').addEventListener('click', e => {
  if (!resetArm) { resetArm = true; e.target.textContent = 'Sigur? Apasă din nou pentru a șterge tot'; return; }
  const mode = PROF.mode; PROF = loadProfileEmpty(); PROF.mode = mode; saveProfile(); resetArm = false; e.target.textContent = 'Șterge carnetul'; renderLog(); applyLocks();
});
function loadProfileEmpty() { return { hours: { mic: 0, planor: 0, comercial: 0, militar: 0 }, landings: 0, good: 0, byCat: { mic: 0, planor: 0, comercial: 0, militar: 0 }, flights: [], lic: {}, missions: {}, mode: false }; }
function renderLog() {
  const p = PROF, hrs = h => `${Math.floor(h)} h ${Math.round((h % 1) * 60)} min`;
  $('logBody').innerHTML = `
    <div class="lgrid"><div><span class="lbl">Ore de zbor</span><b>${hrs(totalHours(p))}</b></div><div><span class="lbl">Aterizări</span><b>${p.landings}</b></div><div><span class="lbl">Aterizări line</span><b>${p.good}</b></div><div><span class="lbl">Misiuni reușite</span><b>${Object.keys(p.missions).length}</b></div></div>
    <p class="muted">Avioane mici ${hrs(p.hours.mic)} · planoare ${hrs(p.hours.planor)} · de linie ${hrs(p.hours.comercial)} · militare ${hrs(p.hours.militar)}</p>
    <h3>Brevete</h3>
    <ul class="lic">${LIC.map(l => { const ok = l.id === 'elev' || p.lic[l.id]; return `<li class="${ok ? 'ok' : ''}"><b>${ok ? '✔' : '○'} ${l.name}</b><br><span class="muted">${typeof l.txt === 'function' ? l.txt(p) : l.txt}</span><br><span class="muted">Deblochează: ${l.unlock.map(id => FLEET.find(a => a.id === id).name).join(', ')}</span></li>`; }).join('')}</ul>
    <h3>Ultimele zboruri</h3>
    ${p.flights.length ? `<table class="joy"><tr><th>Data</th><th>Avion</th><th>De la</th><th>La</th><th>Min</th><th>Aterizare</th></tr>${p.flights.slice(0, 10).map(f => `<tr><td>${f.d}</td><td>${f.ac}</td><td>${f.from}</td><td>${f.to}</td><td>${f.min}</td><td>${f.r}</td></tr>`).join('')}</table>` : '<p class="muted">Niciun zbor încă.</p>'}`;
}
// în modul carieră, misiunile cu avioane încă blocate nu pornesc
$('bMis').addEventListener('click', e => {
  const mid = $('selMis').value, mx = (X().MISSIONS || {})[mid];
  const need = { planor: 'is28', remorcaj: 'is28', intercept: 'f16', scurt: 'wilga' }[mid] || (mx && mx.ext && mx.ext.needAc);
  if (need && !unlocked(need)) { e.stopImmediatePropagation(); C.showMsg('Misiune blocată', `Ai nevoie de brevetul pentru ${FLEET.find(a => a.id === need).name}. Vezi Carnetul de zbor.`, 4000); }
}, true);
buildJoyUI();
$('joyBox').addEventListener('toggle', buildJoyUI);
applyLocks();
C.selAc.addEventListener('change', () => { if (!unlocked(C.selAc.value)) { C.showMsg('Avion blocat', 'Obține brevetul necesar în modul carieră (vezi Carnet de zbor).', 3000); C.selAc.value = 'c172'; C.acInfo(); } });

window.__X2 = { applySeason, unlocked, SEASON, TR, ATC, PROF: () => PROF, REC, RP, MAP, JCFG: () => JCFG, spawnAI, mapToggle, rpToggle, checkLicenses };
};
