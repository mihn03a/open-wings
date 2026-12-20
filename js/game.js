/* Open Wings: România — simulator de zbor pe CesiumJS.
 *
 * Fizica: corp rigid cu 6 grade de libertate, cu datele avionului ales din js/aircraft.js:
 * portanță/rezistență (cu efect de sol și compresibilitate), momente și amortizări, comenzi directe
 * sau fly-by-wire (Airbus, Boeing 777, avioane de vânătoare), motor cu piston, turbopropulsor sau reactor
 * (cu postcombustie și revers), tren fix sau escamotabil cu amortizoare, frâne, spoilere.
 * Mediu: vânt cu rafale, curenți termici cu nori cumulus deasupra, aer mai rarefiat la altitudine.
 *
 * Sistem local: x = est, y = sus, z = sud (botul avionului e spre -z în sistemul lui).
 * Când avionul se îndepărtează, originea se mută sub el (rebase), ca să nu conteze curbura.
 */
(async function () {
"use strict";
const $ = id => document.getElementById(id);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const D2R = Math.PI / 180, KT = 1.94384, FT = 3.28084, FPM = 196.85;

if (location.protocol === 'file:') {
  const w = document.createElement('div');
  w.style.cssText = 'background:#5a1418;border:1px solid #ff5d5d;border-radius:10px;padding:12px 14px;font-size:13px;line-height:1.5;color:#ffe9e9';
  w.innerHTML = '<b>Harta nu se poate încărca așa.</b> Ai deschis jocul direct din fișier, iar Pământul va apărea negru. ' +
    'Închide pagina, apoi dă dublu-click pe <b>porneste.bat</b> din folderul jocului. Adresa din browser trebuie să înceapă cu <b>http://localhost:8080</b>.';
  document.querySelector('#start .card').prepend(w);
}

/* ---------- Cesium ---------- */
let token = '';
try { token = localStorage.getItem('geo-ro-token') || ''; } catch (e) {}
if (!token && window.GEO_CONFIG && window.GEO_CONFIG.cesiumToken) token = window.GEO_CONFIG.cesiumToken.trim();
const HAS_TERRAIN = !!token;
if (HAS_TERRAIN) Cesium.Ion.defaultAccessToken = token;
const GEOID = HAS_TERRAIN ? 40 : 0;

const vopts = {
  animation: false, timeline: false, baseLayerPicker: false, geocoder: false, homeButton: false,
  sceneModePicker: false, navigationHelpButton: false, fullscreenButton: false, infoBox: false,
  selectionIndicator: false, shouldAnimate: true // ceasul trebuie să meargă pentru fum și foc
};
if (HAS_TERRAIN) {
  vopts.terrain = Cesium.Terrain.fromWorldTerrain();
  vopts.baseLayer = Cesium.ImageryLayer.fromWorldImagery({ style: Cesium.IonWorldImageryStyle.AERIAL });
} else {
  vopts.baseLayer = Cesium.ImageryLayer.fromProviderAsync(
    Cesium.ArcGisMapServerImageryProvider.fromUrl('https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer'));
}
const viewer = new Cesium.Viewer('cesium', vopts);
const scene = viewer.scene, globe = scene.globe;
scene.screenSpaceCameraController.enableInputs = false;
globe.depthTestAgainstTerrain = true;
globe.maximumScreenSpaceError = 1.6;
globe.tileCacheSize = 400;
viewer.clock.currentTime = Cesium.JulianDate.fromIso8601(new Date().toISOString().slice(0, 10) + 'T09:30:00Z');
viewer.camera.frustum.fov = 1.15;
if (HAS_TERRAIN) Cesium.createOsmBuildingsAsync().then(t => scene.primitives.add(t)).catch(() => {});
$('terrState').innerHTML = HAS_TERRAIN ? '<b>activ</b> (munți reali)' : 'plat (fără cheie Cesium)';

/* ---------- airports & fleet ---------- */
const AIRPORTS = window.AIRPORTS_RO;
AIRPORTS.forEach(a => { a.short = a.name.replace(/ International| Airport| Airfield| Aerodrome| Air Base/g, '').replace(/\s+/g, ' ').trim(); });
const FLEET = window.AIRCRAFT;
let AC = FLEET.find(a => a.id === 'c172');
let HX = {}; // legăturile cu js/extras.js (vreme, lumini, ILS, pilot automat, misiuni, remorcaj, panouri)

/* ---------- local frame ---------- */
const C = new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, -1, 0, 0, 1, 0, 0, 0, 0, 0, 1);
const Cinv = C.clone().transpose();
let L2E = new THREE.Matrix4(), E2L = new THREE.Matrix4(), R_L2E = new THREE.Matrix4(), R_E2L = new THREE.Matrix4();
function setOrigin(lon, lat) {
  const m = Cesium.Transforms.eastNorthUpToFixedFrame(Cesium.Cartesian3.fromDegrees(lon, lat, 0));
  L2E = new THREE.Matrix4().fromArray(Cesium.Matrix4.toArray(m)).multiply(C);
  E2L = L2E.clone().invert();
  R_L2E = new THREE.Matrix4().extractRotation(L2E);
  R_E2L = new THREE.Matrix4().extractRotation(E2L);
}
const toCart = v => new Cesium.Cartesian3(v.x, v.y, v.z);
function localToECEF(v) { return toCart(v.clone().applyMatrix4(L2E)); }
function geoToLocal(lon, lat, h) { const e = Cesium.Cartesian3.fromDegrees(lon, lat, h); return new THREE.Vector3(e.x, e.y, e.z).applyMatrix4(E2L); }
function localToCarto(v) { return Cesium.Cartographic.fromCartesian(localToECEF(v)); }
function rebase() {
  const ecef = S.pos.clone().applyMatrix4(L2E), velE = S.vel.clone().applyMatrix4(R_L2E);
  const qOld = new THREE.Quaternion().setFromRotationMatrix(R_L2E);
  const qE = qOld.clone().multiply(S.q), cqE = qOld.clone().multiply(camQ);
  const winchE = S.winch ? S.winch.p.clone().applyMatrix4(L2E) : null;
  const c = Cesium.Cartographic.fromCartesian(toCart(ecef));
  const oldL2E = L2E.clone();
  setOrigin(c.longitude / D2R, c.latitude / D2R);
  if (HX.rebase) HX.rebase(oldL2E);
  const qNew = new THREE.Quaternion().setFromRotationMatrix(R_E2L);
  S.pos.copy(ecef.applyMatrix4(E2L)); S.vel.copy(velE.applyMatrix4(R_E2L));
  S.q.copy(qNew.clone().multiply(qE)).normalize(); camQ.copy(qNew.multiply(cqE)).normalize();
  if (winchE) S.winch.p.copy(winchE.applyMatrix4(E2L));
}

/* ---------- models ---------- */
const modelCache = {};
function exportGLB(obj) {
  obj.updateMatrixWorld(true);
  return new Promise(res => new THREE.GLTFExporter().parse(obj, buf => res(URL.createObjectURL(new Blob([buf], { type: 'model/gltf-binary' }))), { binary: true }));
}
async function loadModel(obj) {
  const url = await exportGLB(obj);
  const m = await Cesium.Model.fromGltfAsync({ url, upAxis: Cesium.Axis.Y, forwardAxis: Cesium.Axis.X, minimumPixelSize: 0 });
  m.show = false; scene.primitives.add(m); return m;
}
async function getModels(def) {
  if (modelCache[def.id]) return modelCache[def.id];
  const b = window.buildAircraft(def);
  const r = { body: await loadModel(b.body), gear: b.gear.children.length ? await loadModel(b.gear) : null, props: [], flames: [] };
  for (const p of b.props) r.props.push({ m: await loadModel(p.group), pos: new THREE.Vector3(...p.pos) });
  for (const f of b.flames) r.flames.push({ m: await loadModel(f.group), pos: new THREE.Vector3(...f.pos) });
  modelCache[def.id] = r; return r;
}
let MODELS = null;
function showModels(on) {
  if (!MODELS) return;
  MODELS.body.show = on; if (MODELS.gear) MODELS.gear.show = on;
  MODELS.props.forEach(p => p.m.show = on); MODELS.flames.forEach(f => f.m.show = false);
}

/* ---------- state ---------- */
const S = {
  pos: new THREE.Vector3(), vel: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3(),
  thr: 0, N: .05, ab: 0, flapSet: 0, flapPos: 0, trim: 0, brake: 0, parking: false, gearDown: true, gearPos: 1,
  spoiler: 0, spoilerSet: 0, reverse: false, onGround: true, crashed: false, airT: 0, frozen: true, propA: 0,
  alpha: 0, beta: 0, alphaPrev: 0, adot: 0, ias: 0, mach: 0, gload: 1, nz: 1, stallWarn: false, stalled: false,
  tailStrikeT: 0, touchCount: 0, lastTouchT: -99, simT: 0, winch: null, runner: false, warn: '',
  steer: 0, steerTail: 0, tiller: 0, brakeL: 0, brakeR: 0,
  mass: 1043, I: [1825, 2667, 1285], kScale: 1, fuel: 1e9, fuelCap: 0, massBase: 1043, apOn: false
};
const G = { ground: 0, px: 0, pz: 0, gx: 0, gz: 0, n: new THREE.Vector3(0, 1, 0), slope: 0, terrainRaw: 0, terrainF: null, ell: 0, agl: 0,
  wind: new THREE.Vector3(), lat: 0, lon: 0, thermal: 0 };
const inp = { pitch: 0, roll: 0, yaw: 0 };
const ENV = { windKt: 0, windDir: 0, gust: false, cloudBase: 2400 };

/* ---------- terrain ---------- */
// Înălțimea de referință: terenul exact (cea mai fină rezoluție), citit în fundal sub avion.
// globe.getHeight dă detaliul vizibil, dar când hărțile nu s-au încărcat poate da valori complet greșite.
const REF = { ok: false, h: 0, gx: 0, gz: 0, lat: 0, lon: 0, busy: false, t: 0 };
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
async function refreshRef(force) {
  if (REF.busy && !force) return; REF.busy = true; REF.t = performance.now();
  try {
    const c = localToCarto(S.pos.clone().addScaledVector(S.vel, .4));
    if (!HAS_TERRAIN) Object.assign(REF, { h: 0, gx: 0, gz: 0, lat: c.latitude, lon: c.longitude, ok: true });
    else {
      const d = 25 / 6371000, dl = d / Math.cos(c.latitude);
      const r = await withTimeout(Cesium.sampleTerrainMostDetailed(viewer.terrainProvider, [new Cesium.Cartographic(c.longitude, c.latitude), new Cesium.Cartographic(c.longitude + dl, c.latitude), new Cesium.Cartographic(c.longitude, c.latitude + d)]), 4000);
      if (r.every(p => isFinite(p.height))) Object.assign(REF, { h: r[0].height, gx: (r[1].height - r[0].height) / 25, gz: -(r[2].height - r[0].height) / 25, lat: c.latitude, lon: c.longitude, ok: true });
    }
  } catch (e) {}
  REF.busy = false;
}
function refAt(lonRad, latRad) {
  const dx = (lonRad - REF.lon) * 6371000 * Math.cos(latRad), dz = -(latRad - REF.lat) * 6371000;
  return { h: REF.h + clamp(REF.gx, -1, 1) * dx + clamp(REF.gz, -1, 1) * dz, dist: Math.hypot(dx, dz) };
}
const scratchCarto = new Cesium.Cartographic();
function terrainAt(lonRad, latRad, fallback) {
  scratchCarto.longitude = lonRad; scratchCarto.latitude = latRad; scratchCarto.height = 0;
  const h = globe.getHeight(scratchCarto);
  if (REF.ok) { const r = refAt(lonRad, latRad); if (h === undefined || Math.abs(h - r.h) > 20 + .3 * r.dist) return r.h; }
  return h === undefined ? fallback : h;
}
function sampleGround(dt) {
  const c = localToCarto(S.pos);
  const th = terrainAt(c.longitude, c.latitude, G.terrainRaw);
  G.terrainRaw = th;
  const agl = c.height - th;
  if (G.terrainF === null || agl > 60) G.terrainF = th;
  else { const hs = Math.hypot(S.vel.x, S.vel.z), maxd = (1.5 + .12 * hs) * dt; G.terrainF += clamp(th - G.terrainF, -maxd, maxd); }
  G.ell = c.height; G.agl = c.height - G.terrainF; G.lat = c.latitude / D2R; G.lon = c.longitude / D2R;
  G.ground = S.pos.y + (G.terrainF - c.height);
  G.px = S.pos.x; G.pz = S.pos.z;
  const dLat = 25 / 6371000, dLon = dLat / Math.cos(c.latitude);
  const hx = terrainAt(c.longitude + dLon, c.latitude, th) - terrainAt(c.longitude - dLon, c.latitude, th);
  const hz = terrainAt(c.longitude, c.latitude + dLat, th) - terrainAt(c.longitude, c.latitude - dLat, th);
  let ngx = clamp(hx / 50, -1.5, 1.5), ngz = clamp(-hz / 50, -1.5, 1.5);
  // aproape de sol folosim panta din datele exacte (altfel amestecul de surse poate „înclina” pista brusc)
  if (REF.ok && HAS_TERRAIN) { const rr = refAt(c.longitude, c.latitude); if (rr.dist < 150) { ngx = clamp(REF.gx, -1.5, 1.5); ngz = clamp(REF.gz, -1.5, 1.5); } }
  if (agl > 60 || dt === 0) { G.gx = ngx; G.gz = ngz; }
  else { const k = 1 - Math.exp(-dt / .25); G.gx += (ngx - G.gx) * k; G.gz += (ngz - G.gz) * k; }
  G.n.set(-G.gx, 1, -G.gz).normalize();
  G.slope = Math.hypot(G.gx, G.gz);
  updateWind();
}
const groundY = (x, z) => G.ground + G.gx * (x - G.px) + G.gz * (z - G.pz);

/* ---------- vânt și curenți termici ---------- */
function hash(i, j) { let h = (Math.imul(i | 0, 374761393) + Math.imul(j | 0, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
const TH_LAT = .025, TH_LON = .035;
function thermalCell(i, j) {
  if (hash(i, j) > .36) return null;
  return { lat: (i + .2 + .6 * hash(i + 7, j)) * TH_LAT, lon: (j + .2 + .6 * hash(i, j + 11)) * TH_LON, R: 160 + 240 * hash(i + 3, j + 5), W: 1.2 + 3.6 * hash(i + 13, j + 17) };
}
function thermalAt(lat, lon, hMSL, agl) {
  const ci = Math.floor(lat / TH_LAT), cj = Math.floor(lon / TH_LON); let w = 0;
  const kx = 111320 * Math.cos(lat * D2R);
  for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
    const t = thermalCell(ci + di, cj + dj); if (!t) continue;
    const dy = (lat - t.lat) * 111320, dx = (lon - t.lon) * kx, rr = (dx * dx + dy * dy) / (t.R * t.R);
    if (rr > 40) continue;
    w += t.W * (Math.exp(-rr) - .22 * Math.exp(-rr / 5));
  }
  return w * smooth(0, 250, agl) * (1 - smooth(ENV.cloudBase - 500, ENV.cloudBase, hMSL));
}
function updateWind() {
  const t = S.simT, ws = ENV.windKt / KT;
  const prof = Math.pow(clamp((G.agl + 2) / 300, .03, 1), .16);
  let gust = 0, side = 0;
  if (ENV.gust) { gust = ws * .35 * (Math.sin(t * .9) * .6 + Math.sin(t * 2.3 + 1) * .4) * (Math.sin(t * .17) > 0 ? 1 : .3); side = ws * .2 * Math.sin(t * 1.3 + 2); }
  const s = ws * prof + gust, th = ENV.windDir * D2R;
  G.wind.set(-Math.sin(th) * s + Math.cos(th) * side, 0, Math.cos(th) * s + Math.sin(th) * side);
  G.thermal = thermalAt(G.lat, G.lon, G.ell - GEOID, G.agl);
  const turb = G.agl < 1500 ? (ws * .04 + .15) * (Math.sin(t * 3.1) + Math.sin(t * 5.7 + 2) * .5) : 0;
  if (ENV.thermalsOn === false) G.thermal = 0;
  G.wind.y = G.thermal + turb;
  if (HX.wind) HX.wind();
}
let thermalClouds = null;
function placeThermalClouds(lat0, lon0) {
  if (thermalClouds) scene.primitives.remove(thermalClouds);
  thermalClouds = scene.primitives.add(new Cesium.CloudCollection());
  const ci = Math.floor(lat0 / TH_LAT), cj = Math.floor(lon0 / TH_LON);
  for (let di = -14; di <= 14; di++) for (let dj = -11; dj <= 11; dj++) {
    const t = thermalCell(ci + di, cj + dj); if (!t) continue;
    const s = 500 + t.W * 260;
    thermalClouds.add({ position: Cesium.Cartesian3.fromDegrees(t.lon, t.lat, ENV.cloudBase + 60 + s * .15), scale: new Cesium.Cartesian2(s * 1.6, s * .55), maximumSize: new Cesium.Cartesian3(50, 22, 30), slice: .36, brightness: 1 });
  }
}

/* ---------- aerodinamică ---------- */
function flapCoef() {
  const F = AC.flaps;
  if (!F) return { cl: 0, cd: 0, frac: 0 };
  if (F.auto) { const k = S.gearPos; return { cl: F.cl * k, cd: F.cd * k, frac: k }; }
  const f = clamp(S.flapPos, 0, F.cl.length - 1), i = Math.min(F.cl.length - 2, Math.floor(f)), t = f - i;
  return { cl: lerp(F.cl[i], F.cl[i + 1], t), cd: lerp(F.cd[i], F.cd[i + 1], t), frac: f / (F.cl.length - 1) };
}
function liftCoef(a, flapCl, aStall) {
  const A = AC.aero;
  const lin = A.CL0 + A.CLa * a + flapCl;
  if (a < aStall && a > -.25) return lin;
  const plate = 1.15 * Math.sin(2 * a);
  if (a >= aStall) {
    const peak = A.CL0 + A.CLa * aStall + flapCl, t = clamp((a - aStall) / .12, 0, 1);
    const post = lerp(peak, peak * .72, t * t * (3 - 2 * t));
    return a < aStall + .25 ? post : lerp(post, plate, clamp((a - aStall - .25) / .3, 0, 1));
  }
  return lerp(A.CL0 + A.CLa * -.25, plate, clamp((-.25 - a) / .3, 0, 1));
}
function airDensity(h) { return 1.225 * Math.pow(Math.max(.2, 1 - 2.2558e-5 * Math.max(h, 0)), 4.2559) * (ENV.densK || 1); }
function soundSpeed(h) { return 340.3 * Math.sqrt(Math.max(216.65, 288.15 - .0065 * Math.max(h, 0)) / 288.15); }
function waveDrag(M) {
  const A = AC.aero; if (M <= A.Mcrit) return 0;
  if (M < 1.05) { const x = (M - A.Mcrit) / (1.05 - A.Mcrit); return A.cdw * x * x * x; }
  return A.cdw * (.75 + .25 * 1.05 / M);
}

/* ---------- motor ---------- */
function engineUpdate(dt) {
  const E = AC.engine; if (!E) { S.N = 0; S.ab = 0; return; }
  const jet = E.type === 'jet', idle = jet ? .2 : .04;
  const lever = E.Tab ? Math.min(S.thr / .9, 1) : S.thr;
  const target = S.crashed || S.fuel <= 0 ? 0 : idle + (1 - idle) * lever;
  let tau = E.spool; if (jet && target > S.N && S.N < .55) tau *= 1.7;
  S.N += (target - S.N) * (1 - Math.exp(-dt / tau));
  const abT = E.Tab && S.thr > .9 && !S.crashed && S.fuel > 0 ? (S.thr - .9) / .1 : 0;
  S.ab += (abT - S.ab) * (1 - Math.exp(-dt / .35));
}
function engineThrust(u, sigma, M) {
  const E = AC.engine; if (!E || S.crashed) return 0;
  if (E.type === 'jet') {
    const f = Math.pow(clamp((S.N - .18) / .82, 0, 1), 1.3) + .03;
    let T = (E.Tdry * f + (E.Tab ? (E.Tab - E.Tdry) * S.ab : 0)) * Math.pow(sigma, .75) * Math.max(.3, 1 - E.lapse * M + (E.Tab ? .3 * M * S.ab : 0));
    if (S.reverse && E.rev) T = -E.rev * E.Tdry * f;
    return T;
  }
  const pw = Math.max(S.N, 0) * sigma;
  if (S.reverse && E.rev) return -E.rev * E.Ts * pw;
  return 1 / (1 / (E.Ts * pw + 1e-3) + Math.max(u, 0) / (E.eta * E.P * pw + 1e-3));
}

/* ---------- physics ---------- */
const T = {
  qinv: new THREE.Quaternion(), va: new THREE.Vector3(), vb: new THREE.Vector3(), fwd: new THREE.Vector3(), right: new THREE.Vector3(), up: new THREE.Vector3(),
  F: new THREE.Vector3(), M: new THREE.Vector3(), vd: new THREE.Vector3(), ld: new THREE.Vector3(), tmp: new THREE.Vector3(), ww: new THREE.Vector3(),
  pw: new THREE.Vector3(), rel: new THREE.Vector3(), vp: new THREE.Vector3(), long: new THREE.Vector3(), lat: new THREE.Vector3(), Fw: new THREE.Vector3(),
  Tw: new THREE.Vector3(), Iw: new THREE.Vector3(), dq: new THREE.Quaternion(), ax: new THREE.Vector3(), e: new THREE.Euler(0, 0, 0, 'YXZ'), hook: new THREE.Vector3(),
  gp: new THREE.Vector3()
};
/* ---------- prăbușire: epavă, explozie, foc, fum, bucăți ---------- */
const FX = { list: [], follow: [], wreck: null, msgT: 0, shake: 0, cp: null, camYaw: 0, sparks: null, fire: false, windE: new Cesium.Cartesian3() };
const PUFF = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.45, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return c.toDataURL(); })();
const CHUNK = (() => { const c = document.createElement('canvas'); c.width = c.height = 16; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(2, 4); x.lineTo(14, 1); x.lineTo(12, 13); x.lineTo(3, 15); x.fill(); return c.toDataURL(); })();
const tmpG = new Cesium.Cartesian3();
function gravityCB(p, dt) { Cesium.Cartesian3.normalize(p.position, tmpG); Cesium.Cartesian3.multiplyByScalar(tmpG, -9.81 * dt, tmpG); Cesium.Cartesian3.add(p.velocity, tmpG, p.velocity); }
function driftCB(p, dt) { Cesium.Cartesian3.multiplyByScalar(FX.windE, dt, tmpG); Cesium.Cartesian3.add(p.position, tmpG, p.position); }
function wreckMatrix() { return Cesium.Transforms.eastNorthUpToFixedFrame(localToECEF(S.pos)); }
function addPS(opts, follow) {
  const ps = scene.primitives.add(new Cesium.ParticleSystem(Object.assign({ image: PUFF, sizeInMeters: true, modelMatrix: wreckMatrix() }, opts)));
  FX.list.push(ps); if (follow) FX.follow.push(ps); return ps;
}
function clearFX() {
  FX.list.forEach(p => scene.primitives.remove(p)); FX.list = []; FX.follow = []; FX.wreck = null; FX.sparks = null; FX.fire = false; FX.shake = 0; FX.cp = null;
  clearTimeout(FX.msgT);
  if (MODELS) [MODELS.body, MODELS.gear].forEach(m => { if (m) { m.color = Cesium.Color.WHITE; m.colorBlendAmount = 0; } });
}
function startFire(k, big) {
  FX.fire = true;
  addPS({ startColor: new Cesium.Color(1, .75, .25, .95), endColor: new Cesium.Color(.8, .15, .02, 0), startScale: 1, endScale: big ? 2.6 : 1.8,
    minimumParticleLife: .4, maximumParticleLife: 1.1, minimumSpeed: 2, maximumSpeed: 6 * Math.sqrt(k), imageSize: new Cesium.Cartesian2(2.6 * k, 2.6 * k),
    emissionRate: big ? 60 : 30, emitter: new Cesium.SphereEmitter(1.2 * k), lifetime: 600, updateCallback: driftCB }, true);
}
function startSmoke(k, dark) {
  addPS({ startColor: dark ? new Cesium.Color(.1, .1, .1, .75) : new Cesium.Color(.55, .55, .55, .45), endColor: new Cesium.Color(.4, .4, .4, 0), startScale: 1, endScale: 6,
    minimumParticleLife: 6, maximumParticleLife: 12, minimumSpeed: 3, maximumSpeed: 7, imageSize: new Cesium.Cartesian2(5 * k, 5 * k),
    emissionRate: dark ? 12 : 6, emitter: new Cesium.ConeEmitter(Cesium.Math.toRadians(18)), lifetime: 600, updateCallback: driftCB }, true);
}
function explode(sp, k, fuel) {
  const I = clamp(sp / 60, .2, 1.5);
  if (fuel && sp > 18) {
    addPS({ startColor: new Cesium.Color(1, .95, .6, 1), endColor: new Cesium.Color(.9, .2, .03, 0), startScale: 1, endScale: 4.5, minimumParticleLife: .5, maximumParticleLife: 1.6,
      minimumSpeed: 5 * Math.sqrt(k), maximumSpeed: 20 * Math.sqrt(k) * I, imageSize: new Cesium.Cartesian2(4.5 * k, 4.5 * k), emissionRate: 0,
      bursts: [new Cesium.ParticleBurst({ time: 0, minimum: 140, maximum: 200 })], lifetime: 2.5, loop: false, emitter: new Cesium.SphereEmitter(1.5 * k) });
    addPS({ startColor: new Cesium.Color(.08, .07, .06, .85), endColor: new Cesium.Color(.3, .3, .3, 0), startScale: 1.5, endScale: 7, minimumParticleLife: 3, maximumParticleLife: 6,
      minimumSpeed: 4, maximumSpeed: 12 * I, imageSize: new Cesium.Cartesian2(6 * k, 6 * k), emissionRate: 0,
      bursts: [new Cesium.ParticleBurst({ time: .15, minimum: 40, maximum: 60 })], lifetime: 7, loop: false, emitter: new Cesium.SphereEmitter(2 * k), updateCallback: driftCB });
    startFire(k, true); startSmoke(k, true);
    boom(I);
    FX.shake = 1.4 * I;
  } else if (sp > 7) {
    boom(I * .5); FX.shake = .6 * I;
    if (fuel && sp > 12) startFire(k * .6, false);
    startSmoke(k * .8, fuel && sp > 12);
  } else startSmoke(k * .6, false);
  // bucăți din avion (cad sub efectul gravitației)
  if (sp > 7) addPS({ image: CHUNK, startColor: new Cesium.Color(.32, .33, .35, 1), endColor: new Cesium.Color(.2, .2, .2, 1), startScale: 1, endScale: 1,
    minimumParticleLife: 2.5, maximumParticleLife: 4.5, minimumSpeed: 4, maximumSpeed: (6 + sp * .4) * Math.min(1.4, Math.sqrt(k)),
    minimumImageSize: new Cesium.Cartesian2(.3 * k, .3 * k), maximumImageSize: new Cesium.Cartesian2(1.1 * k, 1.1 * k), emissionRate: 0,
    bursts: [new Cesium.ParticleBurst({ time: 0, minimum: 25, maximum: 25 + Math.min(60, sp) })], lifetime: 5, loop: false,
    emitter: new Cesium.SphereEmitter(1.5 * k), updateCallback: gravityCB });
  // scântei când epava alunecă pe sol
  FX.sparks = addPS({ startColor: new Cesium.Color(1, .9, .5, 1), endColor: new Cesium.Color(1, .4, .1, 0), startScale: 1, endScale: .3, minimumParticleLife: .3, maximumParticleLife: .8,
    minimumSpeed: 3, maximumSpeed: 9, imageSize: new Cesium.Cartesian2(.35, .35), emissionRate: 0, emitter: new Cesium.ConeEmitter(Cesium.Math.toRadians(60)), lifetime: 600, updateCallback: gravityCB }, true);
}
function crash(reason) {
  if (S.crashed) return;
  const sp = S.vel.length();
  S.crashed = true; S.thr = 0; S.N = 0; S.ab = 0; S.winch = null; S.reverse = false;
  const air = G.agl > AC.L * .5 + 8;
  const k = clamp(AC.b / 11, .6, 5);
  const wE = G.wind.clone().applyMatrix4(R_L2E); FX.windE = new Cesium.Cartesian3(wE.x * .6, wE.y * .6, wE.z * .6);
  FX.wreck = { t: 0, air, k, sp, slide: 0 };
  FX.gearBroken = sp > 10;
  // epava își păstrează o parte din inerție și începe să se rostogolească
  if (!air) { S.vel.multiplyScalar(.55); if (S.vel.y < 0) S.vel.y = -S.vel.y * .25; }
  const tb = clamp(sp / 40, 0, 1.5) * (air ? .7 : 1);
  S.w.set((Math.random() - .5) * 2 * tb, (Math.random() - .5) * 1.2 * tb, (Math.random() - .5) * 3 * tb);
  if (air) { startFire(k * .8, false); startSmoke(k, true); boom(.35); FX.shake = .4; }
  else explode(sp, k, !!AC.engine);
  const e = tmpE.setFromQuaternion(S.q, 'YXZ'); FX.camYaw = e.y;
  hideMsg(); clearTimeout(FX.msgT);
  FX.msgT = setTimeout(() => showMsg(reason, 'Apasă R pentru a încerca din nou sau Meniu pentru alt avion sau aeroport.', 0), air ? 7000 : 2200);
  FX.reason = reason;
  if (HX.crash) HX.crash(reason);
}
// mișcarea epavei: cade, ricoșează, alunecă și se oprește
function wreckStep(dt) {
  const W = FX.wreck; if (!W) return; W.t += dt;
  const v = S.vel, w = S.w;
  S.ias = v.length(); S.stallWarn = false; S.nz = 1; S.gload = 1;
  v.y -= 9.81 * dt;
  if (W.air) v.multiplyScalar(1 - .08 * dt);
  S.pos.addScaledVector(v, dt);
  const wl = w.length(); if (wl > 1e-6) { T.ax.copy(w).divideScalar(wl); T.dq.setFromAxisAngle(T.ax, wl * dt); S.q.multiply(T.dq).normalize(); }
  const R = AC.geo.fus.R * AC.geo.fus.sy, gy = groundY(S.pos.x, S.pos.z) + R * .8;
  W.slide = 0;
  if (S.pos.y < gy) {
    S.pos.y = gy;
    if (W.air) { W.air = false; const sp = v.length(); explode(sp, W.k, !!AC.engine); v.multiplyScalar(.5); clearTimeout(FX.msgT); FX.msgT = setTimeout(() => showMsg(FX.reason, 'Apasă R pentru a încerca din nou sau Meniu pentru alt avion sau aeroport.', 0), 2200); }
    if (v.y < 0) v.y = Math.abs(v.y) > 3 ? -v.y * .2 : 0;
    const hs = Math.hypot(v.x, v.z);
    if (hs > 0) { const dec = Math.min(hs, 5 * dt); v.x -= v.x / hs * dec; v.z -= v.z / hs * dec; }
    w.multiplyScalar(Math.exp(-2.2 * dt));
    W.slide = hs;
  }
  if (FX.sparks) FX.sparks.emissionRate = W.slide > 4 ? Math.min(150, W.slide * 4) : 0;
  // avionul se înnegrește în foc
  if (MODELS && FX.fire) [MODELS.body, MODELS.gear].forEach(m => { if (m) { m.color = Cesium.Color.fromBytes(35, 30, 26); m.colorBlendMode = Cesium.ColorBlendMode.MIX; m.colorBlendAmount = Math.min(.8, W.t * .12); } });
  if (FX.follow.length) { const m = wreckMatrix(); FX.follow.forEach(p => p.modelMatrix = m); }
}

function physics(dt) {
  const A = AC.aero, K = AC.ctl, I = S.I, q = S.q, v = S.vel, w = S.w, E = AC.engine;
  S.simT += dt;
  T.qinv.copy(q).invert();
  T.fwd.set(0, 0, -1).applyQuaternion(q); T.right.set(1, 0, 0).applyQuaternion(q); T.up.set(0, 1, 0).applyQuaternion(q);
  engineUpdate(dt);
  const hMSL = G.ell - GEOID, rho = airDensity(hMSL), sigma = rho / 1.225;

  // viteza față de aer
  T.va.copy(v).sub(G.wind);
  T.vb.copy(T.va).applyQuaternion(T.qinv);
  const u = -T.vb.z, vs = T.vb.x, wv = -T.vb.y;
  const V = T.va.length(), Ve = Math.max(V, 3);
  const alpha = V > 1 ? Math.atan2(wv, u) : 0, beta = V > 1 ? Math.asin(clamp(vs / V, -1, 1)) : 0;
  S.adot = clamp((alpha - S.alphaPrev) / dt, -3, 3) * .3 + S.adot * .7; S.alphaPrev = alpha;
  S.alpha = alpha; S.beta = beta;
  const p = -w.z, qr = w.x, r = -w.y;
  const qbar = .5 * rho * V * V;
  S.ias = V * Math.sqrt(sigma); S.mach = V / soundSpeed(hMSL);

  const thrust = engineThrust(u, sigma, S.mach);
  const slip = E && E.single ? .12 * thrust / (Math.PI * (AC.geo.props[0].r ** 2)) : 0;
  const qTail = qbar + Math.max(0, slip);

  const fc = flapCoef();
  const ice = S.ice || 0; // gheață pe aripi (0…1)
  const aStall = A.alphaStall - .03 * fc.frac - .07 * ice;
  const hgt = Math.max(.2, S.pos.y - groundY(S.pos.x, S.pos.z) + (AC.geo.wing ? AC.geo.wing.y : 0));
  const xg = 16 * hgt / AC.b, phiGE = (xg * xg) / (1 + xg * xg);
  const ph = p * AC.b / (2 * Ve), qh = qr * AC.c / (2 * Ve), rh = r * AC.b / (2 * Ve);
  const stallFrac = clamp((Math.abs(alpha) - aStall) / .08, 0, 1);

  // momente fără comenzi (L ruliu, M tangaj, N girație — axe aerodinamice)
  let Cl0 = A.Clb * beta + A.Clp * (1 - 1.3 * stallFrac) * ph + A.Clr * rh - stallFrac * .06 * clamp(r * 4 + beta * 6, -1, 1);
  const Cn0 = A.Cnb * beta + A.Cnp * ph + A.Cnr * rh;
  const Cm0 = A.Cm0 + A.Cma * Math.sin(alpha) + A.Cmq * qh + A.Cmadot * S.adot * AC.c / (2 * Ve);
  let Lb = qbar * AC.S * AC.b * Cl0, Mbase = qbar * AC.S * AC.c * Cm0, Nb = qbar * AC.S * AC.b * Cn0;
  if (E && E.single) { Lb += -(S.N * sigma - .7) * E.torque; Nb += -(thrust * (.07 + .25 * clamp(alpha, 0, .3)) - thrust * .07 * .45); }
  if (E && E.dy) Mbase += -E.dy * thrust;
  const Me = qTail * AC.S * AC.c * A.Cmde, La = qbar * AC.S * AC.b * A.Clda, Na = qbar * AC.S * AC.b * A.Cnda;
  const Lr = qTail * AC.S * AC.b * A.Cldr, Nr = qTail * AC.S * AC.b * A.Cndr;

  // comenzi: directe sau fly-by-wire
  let de, da, dr;
  const fbwOn = K.fbw && !S.onGround && S.ias > 25;
  if (fbwOn) {
    const e = T.e.setFromQuaternion(q, 'YXZ'), th = e.x, phi = -e.z, g = 9.81;
    const law = K.fbw === 'fighter' ? { nmax: K.nmaxC, nmin: -3, pmax: K.pmax * D2R, hold: 0, bmax: 0, kq: 7, kp: 9 }
      : K.fbw === 'airbus' ? { nmax: 2.5, nmin: -1, pmax: 15 * D2R, hold: 33 * D2R, bmax: 67 * D2R, kq: 3.5, kp: 4 }
      : { nmax: 2.5, nmin: -1, pmax: 18 * D2R, hold: 35 * D2R, bmax: 70 * D2R, kq: 3, kp: 3.5 };
    const cth = Math.cos(th), cph = Math.cos(clamp(phi, -1.2, 1.2));
    const n1 = Math.abs(phi) < 1.3 ? cth / Math.max(cph, .4) : 0;
    const nzc = n1 + (inp.pitch >= 0 ? inp.pitch * (law.nmax - n1) : inp.pitch * (n1 - law.nmin));
    let qc = g * (nzc - cth * Math.cos(phi)) / Ve + 1.2 * g * (nzc - S.nz) / Ve;
    // manșa lăsată liberă: avionul ține panta pe care o avea (ca la Airbus)
    const gam = Math.asin(clamp(v.y / Math.max(v.length(), 1), -1, 1));
    if (Math.abs(inp.pitch) < .03 && Math.abs(phi) < .9 && !S.apOn) { if (S.gHold === null) S.gHold = gam; qc += .5 * (S.gHold - gam); } else S.gHold = null;
    qc = Math.min(qc, (A.alphaStall - .04 - alpha) * 3);   // protecție la angajare
    qc = Math.max(qc, (-.2 - alpha) * 3);
    de = clamp((I[0] * law.kq * (qc - qr) - Mbase) / Me, -K.de, K.de);
    let pc = inp.roll * law.pmax;
    if (Math.abs(inp.roll) < .05) { pc = 0; if (law.hold && Math.abs(phi) > law.hold) pc = -Math.sign(phi) * Math.min(.09, (Math.abs(phi) - law.hold) * .6); }
    if (law.bmax && Math.abs(phi) > law.bmax && pc * phi > 0) pc = 0;
    da = clamp((I[2] * law.kp * (pc - p) - Lb) / La, -K.da, K.da);
    const rc = g * Math.sin(phi) * cth / Ve + inp.yaw * .15;
    dr = clamp((I[1] * 2.5 * (rc - r) - Nb - Na * da) / Nr, -K.dr, K.dr);
  } else {
    de = -(inp.pitch * K.de + (K.fbw ? 0 : S.trim * K.trim));
    da = inp.roll * K.da; dr = inp.yaw * K.dr;
    if (K.yd && !S.onGround) dr = clamp(dr - 1.2 * r, -K.dr, K.dr);
  }
  S.de = de; S.da = da; S.dr = dr;

  // forțe aerodinamice
  const sp = AC.spoilers ? S.spoiler : 0;
  let CL = liftCoef(alpha, fc.cl, aStall) + A.CLq * qh + A.CLde * de + (AC.spoilers ? AC.spoilers.cl * sp : 0);
  CL *= 1 + .1 * (1 - phiGE);
  let CD = A.CD0 + fc.cd + A.K * phiGE * CL * CL + waveDrag(S.mach) + (AC.spoilers ? AC.spoilers.cd * sp : 0) + (AC.gear.retract ? .012 * S.gearPos * (AC.mass < 30000 ? 1 : .6) : 0);
  CD += ice * .03;
  CD = Math.max(CD, 1.28 * Math.sin(alpha) ** 2 + A.CD0);
  S.stalled = !S.onGround && stallFrac > .05;
  S.stallWarn = !S.onGround && V > 8 && alpha > aStall - (K.fbw === 'fighter' ? .02 : .085);
  const CY = A.CYb * beta;
  const F = T.F.set(0, -S.mass * 9.81, 0);
  let lift = 0;
  if (V > .5) {
    T.vd.copy(T.va).divideScalar(V);
    T.ld.crossVectors(T.right, T.vd).normalize();
    lift = qbar * AC.S * CL;
    F.addScaledVector(T.ld, lift);
    F.addScaledVector(T.vd, -qbar * AC.S * CD);
    F.addScaledVector(T.right, qbar * AC.S * CY + qTail * AC.S * A.CYdr * dr);
  }
  F.addScaledVector(T.fwd, thrust);
  S.gload = lift / (S.mass * 9.81);
  const Lm = Lb + La * da + Lr * dr, Mm = Mbase + Me * de, Nm = Nb + Na * da + Nr * dr;
  const Mb = T.M.set(Mm, -Nm, -Lm);

  // troliu (planoare)
  if (S.winch) {
    T.hook.set(0, -.12, -.25).applyQuaternion(q).add(S.pos);
    T.tmp.subVectors(S.winch.p, T.hook); const dist = T.tmp.length(); T.tmp.divideScalar(dist);
    const horiz = Math.hypot(S.winch.p.x - T.hook.x, S.winch.p.z - T.hook.z), elev = Math.atan2(T.hook.y - S.winch.p.y, horiz);
    const Wt = S.mass * 9.81, Vt = AC.speeds.winch / KT;
    if (!S.winch.L0) S.winch.L0 = dist;
    const ramp = clamp(S.winch.t / 2.5, 0, 1); S.winch.t += dt;
    // troliul trage cât să țină viteza de lansare; cablul nu se lungește
    let ten = clamp(Wt * (.55 + .3 * (Vt - V)), Wt * .2, Wt * 1.15) * ramp;
    if (dist > S.winch.L0) ten += (dist - S.winch.L0) * Wt * .5;
    F.addScaledVector(T.tmp, ten);
    T.rel.subVectors(T.hook, S.pos); T.Tw.crossVectors(T.rel, T.tmp.clone().multiplyScalar(ten));
    Mb.add(T.Tw.applyQuaternion(T.qinv));
    if (elev > 70 * D2R || horiz < 100 || dist < 80 || dist > S.winch.L0 + 15) { S.winch = null; showMsg('Cablul s-a eliberat', `Înălțime ${Math.round(G.agl)} m. Coboară botul și caută ascendențe.`, 4000); }
  }
  if (HX.force) HX.force(F, Mb, dt);
  // „ajutorul de la aripă”: la start, cineva ține aripile planorului orizontale
  if (S.runner && S.onGround && Math.hypot(v.x, v.z) < 9) Mb.z += -S.mass * 25 * T.right.y - S.mass * 6 * w.z;

  // tren de aterizare și patine
  T.ww.copy(w).applyQuaternion(q);
  T.Tw.set(0, 0, 0);
  let anyContact = false, mainContact = false, gearFail = false;
  const pts = AC.gear.points, gearOut = !AC.gear.retract || S.gearPos > .95;
  for (const g of pts) {
    const wheel = g.kind === 'nose' || g.kind === 'main' || g.kind === 'tail';
    if (wheel && !gearOut) continue;
    T.pw.set(g.x, g.y, g.z).applyQuaternion(q).add(S.pos);
    const d = groundY(T.pw.x, T.pw.z) - T.pw.y;
    if (d <= 0) continue;
    anyContact = true; if (g.kind === 'main') mainContact = true;
    T.rel.subVectors(T.pw, S.pos);
    T.vp.copy(T.ww).cross(T.rel).add(v);
    const n = G.n, vn = T.vp.dot(n);
    if (wheel && d > AC.gear.comp * 3.5 && vn < -1.5) gearFail = true;
    const Fn = Math.max(0, g.k * S.kScale * d - g.c * Math.sqrt(S.kScale) * vn);
    T.long.copy(T.fwd);
    // unghiul roții: roata din față urmează palonierul / volanul, roata de coadă e legată prin arcuri de palonier
    if (g.steer) T.long.applyAxisAngle(T.up, (g.kind === 'tail' ? S.steerTail : -S.steer) * D2R);
    T.long.addScaledVector(n, -T.long.dot(n)).normalize();
    T.lat.crossVectors(T.long, n).normalize();
    const vl = T.vp.dot(T.long), vt = T.vp.dot(T.lat);
    let Fl, Ft;
    if (wheel) {
      const side = g.x < -.05 ? S.brakeL : g.x > .05 ? S.brakeR : 0;
      const bk = g.brake ? Math.max(S.brake, side, S.parking ? 1 : 0) : 0;
      const mu = .015 + (ENV.snowGround ? .01 : 0) + (AC.mass > 10000 ? .5 : .55) * bk * (ENV.mu ?? 1);
      Fl = -mu * Fn * clamp(vl / .25, -1, 1);
      // pneul: forța laterală crește cu unghiul de derapaj și se saturează pe la ~6° (apoi roata alunecă)
      const slip = Math.atan2(vt, Math.max(Math.abs(vl), 1.5));
      const castor = g.kind === 'tail' && (S.brakeL > .3 || S.brakeR > .3); // la frânare diferențiată roata de coadă devine liberă
      Ft = -(castor ? .04 : .72 * (.55 + .45 * (ENV.mu ?? 1))) * Fn * clamp(slip / .105, -1, 1);
    } else { Fl = -.35 * Fn * clamp(vl / .3, -1, 1); Ft = -.45 * Fn * clamp(vt / .3, -1, 1); }
    T.Fw.copy(n).multiplyScalar(Fn).addScaledVector(T.long, Fl);
    F.add(T.Fw); F.addScaledVector(T.lat, Ft);
    T.Tw.add(T.tmp.crossVectors(T.rel, T.Fw));
    // forța laterală: centrul de greutate al modelului e mai sus decât la avionul real, așa că o aplicăm
    // puțin mai sus, ca avionul să derapeze (ca în realitate) în loc să se răstoarne la viraje bruște
    T.rel.addScaledVector(T.up, .4 * Math.abs(g.y)); T.Fw.copy(T.lat).multiplyScalar(Ft);
    T.Tw.add(T.tmp.crossVectors(T.rel, T.Fw));
  }
  Mb.add(T.Tw.applyQuaternion(T.qinv));
  T.gp.copy(F); T.gp.y += S.mass * 9.81;
  S.nz = T.gp.dot(T.up) / (S.mass * 9.81);

  // integrare
  v.addScaledVector(F, dt / S.mass);
  S.pos.addScaledVector(v, dt);
  T.Iw.set(w.x * I[0], w.y * I[1], w.z * I[2]);
  T.tmp.crossVectors(w, T.Iw);
  w.x += (Mb.x - T.tmp.x) / I[0] * dt; w.y += (Mb.y - T.tmp.y) / I[1] * dt; w.z += (Mb.z - T.tmp.z) / I[2] * dt;
  const wl = w.length();
  if (wl > 1e-7) { T.ax.copy(w).divideScalar(wl); T.dq.setFromAxisAngle(T.ax, wl * dt); q.multiply(T.dq).normalize(); }

  // ce a atins solul
  if (gearFail) { crash('Trenul a cedat: aterizare prea dură'); return; }
  if (!gearOut && AC.gear.retract) {
    T.pw.set(0, -AC.geo.fus.R * AC.geo.fus.sy, 0).applyQuaternion(q).add(S.pos);
    if (groundY(T.pw.x, T.pw.z) > T.pw.y) { crash(Math.hypot(v.x, v.z) > 15 ? 'Aterizare pe burtă: trenul era ridicat' : 'Avionul a căzut pe burtă: trenul era ridicat'); return; }
  }
  for (const h of AC.hard) {
    T.pw.set(h.x, h.y, h.z).applyQuaternion(q).add(S.pos);
    if (groundY(T.pw.x, T.pw.z) > T.pw.y) { crash(h.why); return; }
  }
  T.pw.set(AC.tail.x, AC.tail.y, AC.tail.z).applyQuaternion(q).add(S.pos);
  if (AC.cat !== 'planor' && groundY(T.pw.x, T.pw.z) > T.pw.y) {
    if (v.y < -2.5) { crash('Coada a lovit solul'); return; }
    if (S.simT - S.tailStrikeT > 3) { S.tailStrikeT = S.simT; showMsg('Coada a atins pista!', 'Ai ridicat botul prea mult.', 3000); }
    v.y = Math.max(v.y, 0); S.pos.y += groundY(T.pw.x, T.pw.z) - T.pw.y;
  }
  if (S.gload > AC.limits.nmax * 1.5 || S.gload < AC.limits.nmin * 1.5) { crash(`Structura a cedat (${S.gload.toFixed(1)} g)`); return; }
  if (S.ias * KT > AC.limits.vne * 1.2) { crash('Structura a cedat: viteză prea mare'); return; }

  if (mainContact && !S.onGround && S.airT > 1.5) touchdown();
  if (anyContact) { S.onGround = true; S.airT = 0; } else { S.onGround = false; S.airT += dt; }
  // spoilere automate la aterizare (avioane de linie)
  if (AC.spoilers && AC.spoilers.ground && S.onGround && S.thr < .1 && Math.hypot(v.x, v.z) > 30 && S.simT - S.lastTouchT < 30) S.spoilerSet = 1;
}

/* ---------- runways, missions ---------- */
function haversine(lat1, lon1, lat2, lon2) {
  const R = 6371000, p1 = lat1 * D2R, p2 = lat2 * D2R, dp = p2 - p1, dl = (lon2 - lon1) * D2R;
  const a = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}
function bearing(lat1, lon1, lat2, lon2) {
  const p1 = lat1 * D2R, p2 = lat2 * D2R, dl = (lon2 - lon1) * D2R;
  return (Math.atan2(Math.sin(dl) * Math.cos(p2), Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl)) / D2R + 360) % 360;
}
function planeLatLon() { const c = localToCarto(S.pos); return [c.latitude / D2R, c.longitude / D2R]; }
function runwayRelative(ap) {
  let best = null;
  for (const r of ap.rwys) {
    const a = geoToLocal(r.lon1, r.lat1, 0), b = geoToLocal(r.lon2, r.lat2, 0);
    const d = new THREE.Vector2(b.x - a.x, b.z - a.z), len = d.length(); d.divideScalar(len);
    const px = S.pos.x - a.x, pz = S.pos.z - a.z;
    let along = px * d.x + pz * d.y; const across = -px * d.y + pz * d.x;
    const heading = S.vel.x * d.x + S.vel.z * d.y;
    const name = heading >= 0 ? r.le : r.he;
    if (heading < 0) along = len - along;
    const on = along >= -30 && along <= len + 30 && Math.abs(across) <= r.wid / 2 + 10;
    const cand = { r, name, along, across, len, on };
    if (!best || (on && !best.on) || (on === best.on && Math.abs(across) < Math.abs(best.across))) best = cand;
  }
  return best;
}
function nearestAirport() {
  const [la, lo] = planeLatLon(); let best = null, bd = 1e12;
  for (const a of AIRPORTS) { const d = haversine(la, lo, a.lat, a.lon); if (d < bd) { bd = d; best = a; } }
  return [best, bd];
}
const metric = () => AC.units === 'metric';
const fmtVS = vsms => metric() ? `${(vsms).toFixed(1)} m/s` : `${Math.round(vsms * FPM)} ft/min`;
const fmtSpd = ms => metric() ? `${Math.round(ms * 3.6)} km/h` : `${Math.round(ms * KT)} kt`;

let lastTD = null, dest = null, spawnArgs = null;
function touchdown() {
  const sink = -S.vel.y, vsfpm = sink * FPM;
  if (S.simT - S.lastTouchT < 6) S.touchCount++; else S.touchCount = 1;
  S.lastTouchT = S.simT;
  if (vsfpm > AC.limits.tdFpm) { crash(`Trenul a cedat: ai aterizat cu ${fmtVS(sink)}`); return; }
  const [la, lo] = planeLatLon();
  let ap = null, rr = null;
  for (const a of AIRPORTS) {
    if (haversine(la, lo, a.lat, a.lon) > 6000) continue;
    const x = runwayRelative(a);
    if (!rr || (x.on && !rr.on) || (x.on === rr.on && Math.abs(x.across) < Math.abs(rr.across))) { rr = x; ap = a; }
  }
  const k = AC.limits.tdFpm / 950;
  let rating;
  if (vsfpm < 100 * k) rating = 'Ca pe unt!'; else if (vsfpm < 250 * k) rating = 'Aterizare lină';
  else if (vsfpm < 450 * k) rating = 'Aterizare bună'; else if (vsfpm < 700 * k) rating = 'Aterizare fermă'; else rating = 'Aterizare dură';
  const notes = [fmtVS(sink), fmtSpd(S.ias)];
  if (rr && rr.on) { notes.push(`${Math.abs(rr.across).toFixed(1)} m de ax`, `${Math.round(rr.along)} m după prag`); if (rr.along > rr.len / 3) notes.push('prea lung'); }
  else notes.push('în afara pistei');
  if (S.touchCount > 1) rating = 'Ai sărit (balon) — ' + rating.toLowerCase();
  lastTD = { sink, rating, ap: rr && rr.on ? ap : null };
  if (HX.touchdown) HX.touchdown({ sink, rating, rr, ap, kt: S.ias * KT });
  showMsg(rating, notes.join(' · '), 5000);
}
function checkArrival() {
  if (!S.onGround || S.crashed || !lastTD || !lastTD.ap) return;
  if (Math.hypot(S.vel.x, S.vel.z) > 2) return;
  const ap = lastTD.ap;
  if (dest && ap.id === dest.id) { showMsg(`Ai ajuns la ${ap.short}!`, `${lastTD.rating} (${fmtVS(lastTD.sink)}) cu ${AC.name}. Alege o nouă destinație din Meniu.`, 9000); dest = null; }
  else showMsg(`Oprit la ${ap.short}`, `${lastTD.rating} (${fmtVS(lastTD.sink)}).`, 5000);
  lastTD = null;
}

async function terrainHeights(pts, fallback) {
  if (!HAS_TERRAIN) return pts.map(() => 0);
  try { const cs = await withTimeout(Cesium.sampleTerrainMostDetailed(viewer.terrainProvider, pts.map(p => Cesium.Cartographic.fromDegrees(p[0], p[1]))), 8000); return cs.map(c => isFinite(c.height) ? c.height : fallback); }
  catch (e) { return pts.map(() => fallback); }
}
function trimFor(V, flapIdx, gamma) {
  const A = AC.aero, qb = .5 * 1.225 * V * V;
  const F = AC.flaps, fcl = !F ? 0 : F.auto ? F.cl : (F.cl[flapIdx] || 0);
  const CLreq = S.mass * 9.81 * Math.cos(gamma) / (qb * AC.S);
  const a = (CLreq - A.CL0 - fcl) / A.CLa;
  const de = -(A.Cm0 + A.Cma * Math.sin(a)) / A.Cmde;
  return { alpha: a, trim: AC.ctl.fbw ? 0 : clamp(-de / AC.ctl.trim, -1, 1) };
}
// atitudinea la sol (avioanele cu roată de coadă stau cu botul sus)
function groundPitch() {
  const wh = AC.gear.points.filter(p => p.kind !== 'tip' && p.kind !== 'skid');
  const f = wh.reduce((a, b) => a.z < b.z ? a : b), r = wh.reduce((a, b) => a.z > b.z ? a : b);
  return Math.atan((f.y - r.y) / (f.z - r.z));
}

async function spawn(mode, ap, ri, side) {
  spawnArgs = [mode, ap, ri, side];
  S.frozen = true; S.crashed = false; S.w.set(0, 0, 0); S.stalled = false; lastTD = null; S.touchCount = 0; S.simT = 0;
  inp.pitch = inp.roll = inp.yaw = 0; S.parking = false; S.brake = 0; S.winch = null; S.runner = false; S.reverse = false;
  S.spoiler = S.spoilerSet = 0; S.ab = 0; S.thr = 0; S.gHold = null; S.steer = S.steerTail = S.tiller = S.brakeL = S.brakeR = 0;
  showMsg('Se încarcă…', `${AC.name} · ${ap.icao} ${ap.short}`, 0);
  clearFX();
  // masa la plecare: avionul gol + încărcătura aleasă + combustibilul ales
  S.fuelCap = AC.fuel || 0; S.fuel = S.fuelCap ? S.fuelCap * (ENV.fuelFrac ?? .5) : 1e9;
  S.massBase = AC.mass - .5 * (AC.fuel || 0) - .5 * (AC.pay || 0) + (AC.pay || 0) * (ENV.payFrac ?? .5);
  S.mass = S.massBase + (S.fuelCap ? S.fuel : 0); S.kScale = S.mass / AC.mass;
  S.I = AC.I.map(v => v * S.kScale); S.apOn = false;
  if (HX.preSpawn) await HX.preSpawn(mode, ap);
  if (MODELS) { showModels(false); MODELS = null; } // altfel modelul vechi reapare cât se încarcă cel nou
  MODELS = await getModels(AC);
  [MODELS.body, MODELS.gear].forEach(m => { if (m) { m.color = Cesium.Color.WHITE; m.colorBlendAmount = 0; } });
  const r = ap.rwys[ri];
  setOrigin(ap.lon, ap.lat);
  placeThermalClouds(ap.lat, ap.lon);
  const [h1, h2] = await terrainHeights([[r.lon1, r.lat1], [r.lon2, r.lat2]], ap.elev + GEOID);
  let A = geoToLocal(r.lon1, r.lat1, h1), B = geoToLocal(r.lon2, r.lat2, h2);
  if (side === 1) [A, B] = [B, A];
  const dir = new THREE.Vector3(B.x - A.x, 0, B.z - A.z); const rwLen = dir.length(); dir.normalize();
  const hdg = Math.atan2(dir.x, -dir.z);
  const rwName = side ? r.he : r.le;
  // vânt: dinspre o direcție apropiată de pistă (vânt din față cu componentă laterală)
  ENV.windDir = ((hdg / D2R + (ENV.windRel !== undefined ? ENV.windRel : (hash(ri + 3, Date.now() / 1e5 | 0) - .5) * 100)) + 360) % 360;
  G.terrainF = null; G.terrainRaw = side ? h2 : h1;
  { const tl = side ? [r.lon2, r.lat2] : [r.lon1, r.lat1]; Object.assign(REF, { ok: true, h: G.terrainRaw, gx: 0, gz: 0, lon: tl[0] * D2R, lat: tl[1] * D2R }); }
  const F = AC.flaps && AC.flaps.names ? AC.flaps : null;
  const sp = AC.speeds;
  S.gearDown = true; S.gearPos = 1;
  if (mode === 'runway' || mode === 'tow') {
    const th = groundPitch(), lowest = Math.min(...AC.gear.points.filter(p => p.kind !== 'tip' && p.kind !== 'skid').map(p => p.y * Math.cos(th) - p.z * Math.sin(th)));
    S.pos.copy(A).addScaledVector(dir, Math.max(40, AC.L * .6)); S.pos.y = A.y - lowest - AC.gear.comp * .8;
    S.vel.set(0, 0, 0); S.q.setFromEuler(new THREE.Euler(th, -hdg, 0, 'YXZ'));
    S.thr = 0; S.N = AC.engine ? (AC.engine.type === 'jet' ? .2 : .04) : 0;
    S.flapSet = S.flapPos = F ? F.to : 0; S.trim = AC.ctl.fbw ? 0 : .1; S.onGround = true; S.parking = !!AC.engine;
    if (mode === 'tow') S.runner = true; // remorcajul: avionul Wilga se pune în fața planorului (în extras.js)
    else if (AC.cat === 'planor') { // troliul e la ~1100 m în față, pe pistă
      const wl = Math.min(1100, rwLen - 60);
      S.winch = { p: A.clone().addScaledVector(dir, Math.max(40, AC.L * .6) + Math.max(600, wl)), t: 0 }; S.runner = true;
    }
  } else if (mode === 'final') {
    const glider = AC.cat === 'planor';
    const d = glider ? 2200 : (sp.vapp > 110 ? 11000 : 6000), gp = (glider ? 5.5 : 3) * D2R, v = sp.vapp / KT;
    const fi = F ? F.app : 0;
    S.flapSet = S.flapPos = fi;
    const t = trimFor(v, fi, -gp);
    S.pos.copy(A).addScaledVector(dir, -d); S.pos.y = A.y + d * Math.tan(gp) + 15 + AC.L * .1;
    S.vel.copy(dir).multiplyScalar(v * Math.cos(gp)); S.vel.y = -v * Math.sin(gp);
    S.q.setFromEuler(new THREE.Euler(t.alpha - gp, -hdg, 0, 'YXZ'));
    S.thr = AC.engine ? (AC.engine.type === 'jet' ? .45 : .32) : 0; S.N = S.thr; S.trim = t.trim; S.onGround = false; S.airT = 10;
    if (glider) S.spoiler = S.spoilerSet = .5;
    dest = ap;
  } else {
    let h = hdg;
    if (dest) h = bearing(ap.lat, ap.lon, dest.lat, dest.lon) * D2R;
    const fdir = new THREE.Vector3(Math.sin(h), 0, -Math.cos(h));
    const alt = sp.airAlt, v = sp.cruise / KT / Math.sqrt(airDensity(alt + A.y) / 1.225);
    const t = trimFor(sp.cruise / KT, 0, 0);
    S.pos.copy(A).addScaledVector(fdir, -1500); S.pos.y = A.y + alt;
    S.vel.copy(fdir).multiplyScalar(v);
    S.q.setFromEuler(new THREE.Euler(t.alpha, -h, 0, 'YXZ'));
    S.thr = AC.engine ? (AC.engine.type === 'jet' ? (AC.engine.Tab ? .5 : .55) : .72) : 0; S.N = S.thr;
    S.flapSet = S.flapPos = 0; S.trim = t.trim; S.onGround = false; S.airT = 10;
    if (AC.gear.retract) { S.gearDown = false; S.gearPos = 0; }
  }
  S.alphaPrev = t0alpha(); S.adot = 0;
  camQ.copy(S.q);
  if (HX.spawn) HX.spawn({ mode, ap, r, ri, side, A, B, dir, hdg, rwLen, rwName });
  showModels(true); updateModel();
  const t0 = performance.now();
  await new Promise(res => {
    const chk = () => { if ((globe.tilesLoaded && performance.now() - t0 > 1200) || performance.now() - t0 > 15000) { scene.postRender.removeEventListener(chk); res(); } };
    scene.postRender.addEventListener(chk);
  });
  await refreshRef(true);
  G.terrainF = null; sampleGround(0);
  if (mode === 'runway' || mode === 'tow') { const th = groundPitch(); const lowest = Math.min(...AC.gear.points.filter(p => p.kind !== 'tip' && p.kind !== 'skid').map(p => p.y * Math.cos(th) - p.z * Math.sin(th))); S.pos.y = G.ground - lowest - AC.gear.comp * .8; }
  else S.vel.add(new THREE.Vector3(G.wind.x, 0, G.wind.z));
  S.frozen = false; last = performance.now();
  audioFor(AC);
  const windTxt = ENV.windKt ? ` Vânt ${String(Math.round(ENV.windDir)).padStart(3, '0')}° / ${ENV.windKt} kt${ENV.gust ? ' cu rafale' : ''}.` : '';
  if (HX.afterSpawn && HX.afterSpawn({ mode, ap, rwName })) return; // misiunile își afișează singure mesajul
  if (mode === 'tow') showMsg(`Remorcaj · ${ap.icao} pista ${rwName}`, 'Wilga din față te trage în aer. Ține planorul ușor deasupra remorcherului și în spatele lui; eliberează cablul cu L.' + windTxt, 12000);
  else if (mode === 'runway') showMsg(`${AC.name} · ${ap.icao} pista ${rwName}`, (AC.cat === 'planor' ? 'Troliul trage în 1–2 secunde. ' : (AC.engine ? 'Frâna de parcare e trasă: B o eliberează. ' : '')) + AC.tips + windTxt + (dest ? ` Destinație: ${dest.short}.` : ''), 14000);
  else if (mode === 'final') showMsg(`Pe finală, pista ${rwName}`, `${ap.short}. Apropiere la ${fmtSpd(sp.vapp / KT)}.` + (AC.gear.retract ? ' Trenul e jos.' : '') + windTxt, 9000);
  else showMsg('În aer', (dest ? `Destinație: ${dest.short}. Urmărește săgeata roz de pe busolă. ` : 'Zbor liber. ') + (AC.cat === 'planor' ? 'Caută norii cumulus: sub ei urcă aerul.' : (AC.ctl.fbw ? '' : 'Folosește trimul (Q/E).')) + windTxt, 8000);
}
function t0alpha() { return 0; }

/* ---------- input ---------- */
const keys = {}; let invert = false, paused = false, started = false, warp = 1, mouseYoke = false;
const mouse = { x: .5, y: .5 };
try { invert = localStorage.getItem('geo-ro-inv') === '1'; mouseYoke = localStorage.getItem('geo-ro-yoke') === '1'; } catch (e) {}
$('optInv').checked = invert;
$('optInv').addEventListener('change', e => { invert = e.target.checked; try { localStorage.setItem('geo-ro-inv', invert ? '1' : '0'); } catch (_) {} });
const CAMS = ['urmărire', 'cabină', 'orbită']; let camMode = 0;
function cycleCam() { camMode = (camMode + 1) % 3; $('bCam').textContent = 'Cameră: ' + CAMS[camMode]; }
function cycleWarp() { warp = warp >= 8 ? 1 : warp * 2; $('bWarp').textContent = 'Timp ×' + warp; }
function setYoke(on) {
  mouseYoke = on; $('bYoke').textContent = 'Manșă: ' + (on ? 'mouse' : 'tastatură'); $('yokeDot').hidden = !on;
  try { localStorage.setItem('geo-ro-yoke', on ? '1' : '0'); } catch (e) {}
  if (on && started) showMsg('Manșa e pe mouse', 'Mișcă mouse-ul față de centrul ecranului: în jos = tragi de manșă, lateral = înclini. Y comută înapoi.', 4000);
}
function setFlaps(n) {
  const F = AC.flaps; if (!F || F.auto) { showMsg(F && F.auto ? 'Flapsurile sunt automate' : 'Avionul nu are flaps', '', 1500); return; }
  n = clamp(n, 0, F.names.length - 1); S.flapSet = n;
  if (S.ias * KT > F.vfe[n] + 5 && n > 0) showMsg(`Prea repede pentru flaps ${F.names[n]}`, `Maxim ${fmtSpd(F.vfe[n] / KT)}.`, 2500);
}
function toggleGear() {
  if (!AC.gear.retract) { showMsg('Trenul e fix', `La ${AC.name} roțile nu se strâng.`, 1800); return; }
  if (S.onGround && S.gearDown) { showMsg('Trenul nu se ridică la sol', '', 1500); return; }
  S.gearDown = !S.gearDown;
}
function cycleSpoiler() {
  if (!AC.spoilers) { showMsg('Avionul nu are spoilere', '', 1500); return; }
  S.spoilerSet = S.spoilerSet >= 1 ? 0 : S.spoilerSet + .5;
}
window.addEventListener('keydown', e => {
  if (!started || e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  keys[e.code] = true;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  switch (e.code) {
    case 'KeyF': setFlaps(S.flapSet + 1); break;
    case 'KeyV': setFlaps(S.flapSet - 1); break;
    case 'KeyB': if (AC.engine || AC.cat === 'planor') { S.parking = !S.parking; showMsg(S.parking ? 'Frâna de parcare trasă' : 'Frâna de parcare eliberată', '', 1500); } break;
    case 'KeyG': toggleGear(); break;
    case 'KeyX': cycleSpoiler(); break;
    case 'KeyL': if (S.winch) { S.winch = null; showMsg('Ai eliberat cablul', '', 2000); } else if (HX.release) HX.release(); break;
    case 'KeyC': cycleCam(); break;
    case 'KeyY': setYoke(!mouseYoke); break;
    case 'KeyT': cycleWarp(); break;
    case 'KeyR': if (spawnArgs) spawn(...spawnArgs); break;
    case 'KeyP': paused = !paused; if (paused) showMsg('Pauză', 'Apasă P pentru a continua.', 0); else hideMsg(); break;
    case 'KeyH': $('help').hidden = !$('help').hidden; break;
    case 'Escape': if (!(HX.escape && HX.escape())) openMenu(); break;
  }
});
window.addEventListener('keyup', e => { keys[e.code] = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
window.addEventListener('mousemove', e => {
  mouse.x = e.clientX / window.innerWidth; mouse.y = e.clientY / window.innerHeight;
  const d = $('yokeDot'); d.style.left = e.clientX + 'px'; d.style.top = e.clientY + 'px';
});

const touch = { x: 0, y: 0, active: false, brake: false };
if (window.matchMedia && matchMedia('(pointer: coarse)').matches) document.body.classList.add('touchOn');
(function () {
  const st = $('stick'), kn = $('knob'); let id = null;
  function mv(e) { const r = st.getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / (r.width / 2), y = (e.clientY - r.top - r.height / 2) / (r.height / 2); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } touch.x = x; touch.y = y; kn.style.transform = `translate(${x * 43}px,${y * 43}px)`; }
  st.addEventListener('pointerdown', e => { id = e.pointerId; st.setPointerCapture(id); touch.active = true; mv(e); });
  st.addEventListener('pointermove', e => { if (e.pointerId === id) mv(e); });
  const up = e => { if (e.pointerId !== id) return; id = null; touch.active = false; touch.x = touch.y = 0; kn.style.transform = ''; };
  st.addEventListener('pointerup', up); st.addEventListener('pointercancel', up);
  const th = $('thrTouch'); let tid = null;
  function tm(e) { const r = th.getBoundingClientRect(); S.thr = clamp(1 - (e.clientY - r.top) / r.height, 0, 1); }
  th.addEventListener('pointerdown', e => { tid = e.pointerId; th.setPointerCapture(tid); tm(e); });
  th.addEventListener('pointermove', e => { if (e.pointerId === tid) tm(e); });
  th.addEventListener('pointerup', () => { tid = null; });
  document.querySelectorAll('#tBtns .btn').forEach(b => {
    const t = b.dataset.t;
    if (t === 'brake') { b.addEventListener('pointerdown', () => touch.brake = true); ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => b.addEventListener(ev, () => touch.brake = false)); }
    else b.addEventListener('click', () => { if (t === 'gear') toggleGear(); else if (t === 'flap') setFlaps(AC.flaps && AC.flaps.names ? (S.flapSet + 1) % AC.flaps.names.length : 0); else cycleCam(); });
  });
})();

const orb = { yaw: 0, pitch: .25, dist: 22, drag: false, lx: 0, ly: 0 };
const cv = viewer.canvas;
cv.addEventListener('pointerdown', e => { if (camMode !== 2) return; orb.drag = true; orb.lx = e.clientX; orb.ly = e.clientY; });
window.addEventListener('pointermove', e => { if (!orb.drag) return; orb.yaw -= (e.clientX - orb.lx) * .008; orb.pitch = clamp(orb.pitch + (e.clientY - orb.ly) * .006, -.4, 1.4); orb.lx = e.clientX; orb.ly = e.clientY; });
window.addEventListener('pointerup', () => orb.drag = false);
cv.addEventListener('wheel', e => { if (camMode === 2) { orb.dist = clamp(orb.dist * (1 + Math.sign(e.deltaY) * .1), 8, 400); e.preventDefault(); } }, { passive: false });

function ramp(cur, target, dt, up, back) {
  const rate = target === 0 ? back : (cur * target < 0 ? back + up : up);
  const d = target - cur, s = rate * dt;
  return Math.abs(d) <= s ? target : cur + Math.sign(d) * s;
}
function readInput(dt) {
  const up = keys.ArrowUp ? 1 : 0, dn = keys.ArrowDown ? 1 : 0;
  const kp = invert ? up - dn : dn - up;
  const kr = (keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0);
  const shift = keys.ShiftLeft || keys.ShiftRight;
  const kyRaw = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
  // la avioanele mici frânele sunt în vârful pedalelor: Shift + D = pedala dreaptă apăsată + frână dreapta
  const ky = shift && AC.mass > 10000 ? 0 : kyRaw, tillerKey = shift ? kyRaw : 0;
  const fast = AC.cat === 'militar' && AC.ctl.fbw ? 1.6 : 1;
  let tp, tr, ty;
  if (mouseYoke) {
    const mp = clamp((mouse.y - .5) / .32, -1, 1), mr = clamp((mouse.x - .5) / .32, -1, 1);
    tp = invert ? -mp : mp; tr = mr;
    tp = Math.sign(tp) * tp * tp * .4 + tp * .6; tr = Math.sign(tr) * tr * tr * .4 + tr * .6;
  } else { tp = ramp(inp.pitch, kp, dt, 1.2 * fast, 2.2 * fast); tr = ramp(inp.roll, kr, dt, 1.8 * fast, 3 * fast); }
  ty = ramp(inp.yaw, ky, dt, 1.6, 2.5);
  if (keys.KeyW || keys.PageUp) S.thr = clamp(S.thr + dt * .45, 0, 1);
  if (keys.KeyS || keys.PageDown) S.thr = clamp(S.thr - dt * .45, 0, 1);
  if (!AC.ctl.fbw) { if (keys.KeyQ) S.trim = clamp(S.trim + dt * .25, -1, 1); if (keys.KeyE) S.trim = clamp(S.trim - dt * .25, -1, 1); }
  S.brake = (keys.Space || touch.brake) ? clamp(S.brake + dt * 3, 0, 1) : 0;
  S.reverse = !!(keys.KeyZ && S.onGround && AC.engine && AC.engine.rev);
  if (touch.active) { tp = invert ? -touch.y : touch.y; tr = touch.x; if (S.onGround) ty = touch.x; }
  const jg = HX.gamepad ? HX.gamepad(dt) : null; // joystick / manșă, configurat în meniu
  if (jg) {
    if (jg.pitch !== undefined) tp = invert ? -jg.pitch : jg.pitch;
    if (jg.roll !== undefined) tr = jg.roll;
    if (jg.yaw !== undefined) ty = jg.yaw;
    if (jg.thr !== undefined) S.thr = jg.thr;
    if (jg.thrRate) S.thr = clamp(S.thr + jg.thrRate * dt, 0, 1);
    if (jg.brake) S.brake = 1;
  }
  inp.pitch = clamp(tp, -1, 1); inp.roll = clamp(tr, -1, 1); inp.yaw = clamp(ty, -1, 1);
  $('thrFill').style.height = (S.thr * 100) + '%';
  // virare la sol: palonierul bracează roata (avioanele mari puțin, ±7°), volanul (Shift + A/D) până la ~70°;
  // la avioanele mici Shift + A/D frânează doar roata din stânga sau din dreapta
  const big = AC.mass > 10000, tailDragger = AC.gear.points.some(p => p.kind === 'tail' && p.steer);
  if (big) { S.tiller = ramp(S.tiller, tillerKey, dt, .9, 1.4); S.brakeL = S.brakeR = 0; }
  else {
    S.tiller = 0;
    S.brakeL = tillerKey < 0 ? clamp(S.brakeL + dt * 2, 0, .65) : 0;
    S.brakeR = tillerKey > 0 ? clamp(S.brakeR + dt * 2, 0, .65) : 0;
  }
  const gspd = Math.hypot(S.vel.x, S.vel.z);
  let cmd = inp.yaw * (big ? 7 : 10 * lerp(1, .6, clamp(gspd / 15, 0, 1)));
  if (big) cmd = clamp(cmd + S.tiller * (AC.L > 50 ? 70 : 75), -78, 78);
  const rate = big ? 20 : 70; // grade pe secundă: roata se rotește treptat (hidraulic la avioanele mari)
  S.steer += clamp(cmd - S.steer, -rate * dt, rate * dt);
  S.steerTail = tailDragger ? inp.yaw * 25 : 0;
  if (AC.flaps && AC.flaps.names) S.flapPos += clamp(S.flapSet - S.flapPos, -AC.flaps.rate * dt, AC.flaps.rate * dt);
  if (AC.gear.retract) S.gearPos = clamp(S.gearPos + (S.gearDown ? 1 : -1) * dt / 7, 0, 1);
  S.spoiler += clamp(S.spoilerSet - S.spoiler, -dt * 1.5, dt * 1.5);
}

/* ---------- audio ---------- */
let AU = null, soundOn = true;
function initAudio() {
  if (AU) return;
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const master = ctx.createGain(); master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor(); master.connect(comp); comp.connect(ctx.destination);
    const nb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const noise = () => { const s = ctx.createBufferSource(); s.buffer = nb; s.loop = true; s.start(); return s; };
    const osc = (type, f) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.start(); return o; };
    const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to || master); return g; };
    const filt = (type, f, Q) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; if (Q) b.Q.value = Q; return b; };
    // motor cu piston: două oscilatoare pe frecvența aprinderilor + zgomot modulat
    const eng = gain(0), engLP = filt('lowpass', 600); engLP.connect(eng);
    const e1 = osc('sawtooth', 60), e2 = osc('square', 30); e1.connect(engLP); e2.connect(engLP);
    const rough = gain(0, engLP); noise().connect(rough);
    // elice (pale)
    const prop = gain(0), propBP = filt('bandpass', 100, 1.5); propBP.connect(prop); const po = osc('sawtooth', 100); po.connect(propBP);
    // turbină: fluierat (compresor și ventilator)
    const wh1 = gain(0), wh2 = gain(0), whO1 = osc('sine', 3000), whO2 = osc('sine', 7000); whO1.connect(wh1); whO2.connect(wh2);
    // vuiet jet / vânt / roți / postcombustie
    const roar = gain(0), roarLP = filt('lowpass', 800); roarLP.connect(roar); noise().connect(roarLP);
    const wind = gain(0), windBP = filt('bandpass', 900, .6); windBP.connect(wind); noise().connect(windBP);
    const roll = gain(0), rollLP = filt('lowpass', 220); rollLP.connect(roll); noise().connect(rollLP);
    const abG = gain(0), abLP = filt('lowpass', 160); abLP.connect(abG); noise().connect(abLP);
    // avertizări și variometru
    const horn = gain(0), hornO = osc('sawtooth', 520); hornO.connect(horn);
    const shaker = gain(0), shLP = filt('lowpass', 45); shLP.connect(shaker); noise().connect(shLP);
    const vario = gain(0), varioO = osc('triangle', 700); varioO.connect(vario);
    // foc (trosnete) și tablă care se freacă de sol
    const crackle = gain(0), crBP = filt('bandpass', 2600, .8); crBP.connect(crackle); noise().connect(crBP);
    const fireLow = gain(0), fLP = filt('lowpass', 180); fLP.connect(fireLow); noise().connect(fLP);
    const scrape = gain(0), scBP = filt('bandpass', 1100, 2.5); scBP.connect(scrape); noise().connect(scBP);
    AU = { ctx, master, nb, eng, engLP, e1, e2, rough, prop, propBP, po, wh1, wh2, whO1, whO2, roar, roarLP, wind, windBP, roll, abG, horn, hornO, shaker, vario, varioO, crackle, fireLow, scrape };
  } catch (e) { AU = null; }
}
// bubuitura exploziei: zgomot puternic care se stinge în ~3 s, cu frecvențele înalte dispărând primele
function boom(I) {
  if (!AU || !soundOn) return;
  const ctx = AU.ctx, t = ctx.currentTime;
  const src = ctx.createBufferSource(); src.buffer = AU.nb;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(2500, t); lp.frequency.exponentialRampToValueAtTime(50, t + 2.8);
  const g = ctx.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(.05, 1.4 * I), t + .015); g.gain.exponentialRampToValueAtTime(.0001, t + 3.2);
  src.connect(lp); lp.connect(g); g.connect(AU.master); src.start(t); src.stop(t + 3.3);
}
let SND = null;
function audioFor(def) {
  const E = def.engine;
  SND = { kind: E ? E.snd : 'glider', E };
}
function toggleSound() { soundOn = !soundOn; $('bSnd').textContent = 'Sunet: ' + (soundOn ? 'pornit' : 'oprit'); }
function setG(node, v, t, tc) { node.gain.setTargetAtTime(v, t, tc || .12); }
function updateAudio() {
  if (!AU || !SND) return;
  const t = AU.ctx.currentTime, V = S.vel.length(), N = S.crashed ? 0 : S.N, k = SND.kind, E = SND.E;
  const cock = camMode === 1 ? .75 : 1;
  setG(AU.master, soundOn && started ? .3 : 0, t, .1);
  let eng = 0, rough = 0, prop = 0, wh1 = 0, wh2 = 0, roar = 0, ab = 0;
  if (E && E.type === 'prop' && k !== 'turboprop') {
    const rpm = E.rpm[0] + (E.rpm[1] - E.rpm[0]) * Math.sqrt(clamp(N, 0, 1));
    const fire = rpm / 60 * (E.cyl / 2);
    AU.e1.frequency.setTargetAtTime(fire, t, .08); AU.e2.frequency.setTargetAtTime(fire / (k === 'rotax' ? 1 : 2), t, .08);
    AU.engLP.frequency.setTargetAtTime((k === 'rotax' ? 500 : 250) + N * (k === 'rotax' ? 1800 : 1100), t, .1);
    eng = (.18 + .3 * N) * (E.loud || 1); rough = k === 'radial' ? .25 + .2 * N : .06;
    const prpm = rpm / E.gearR; AU.po.frequency.setTargetAtTime(prpm / 60 * E.blades, t, .08); AU.propBP.frequency.setTargetAtTime(prpm / 60 * E.blades, t, .08);
    prop = .05 + .1 * N;
  } else if (k === 'turboprop') {
    wh1 = .025 + .03 * N; wh2 = .01 + .012 * N;
    AU.whO1.frequency.setTargetAtTime(3800 + 2500 * N, t, .3); AU.whO2.frequency.setTargetAtTime(8500 + 2000 * N, t, .3);
    const prpm = E.rpm[0] + (E.rpm[1] - E.rpm[0]) * N;
    AU.po.frequency.setTargetAtTime(prpm / 60 * E.blades, t, .1); AU.propBP.frequency.setTargetAtTime(prpm / 60 * E.blades, t, .1);
    prop = .1 + .2 * N; roar = .05 + .12 * N; AU.roarLP.frequency.setTargetAtTime(500 + 800 * N, t, .2);
  } else if (E && E.type === 'jet') {
    const f = clamp((N - .18) / .82, 0, 1);
    if (k === 'fighter') { roar = .12 + .45 * f ** 1.4; AU.roarLP.frequency.setTargetAtTime(250 + 900 * f, t, .2); wh1 = .015 + .02 * f; ab = .7 * S.ab; }
    else { roar = .05 + .4 * f * f; AU.roarLP.frequency.setTargetAtTime(350 + 1500 * f, t, .2); wh1 = .02 + .035 * f; wh2 = .008 + .02 * f;
      if (k === 'cfm' && f > .7) { AU.po.frequency.setTargetAtTime(140 + 60 * f, t, .2); AU.propBP.frequency.setTargetAtTime(160, t, .2); prop = .06 * (f - .7) / .3; } }
  }
  if (E && E.type === 'jet') { // fluieratul turbinei urmează turația
    const f = clamp(S.N, 0, 1);
    AU.whO1.frequency.setTargetAtTime((k === 'fighter' ? 2600 : 1400) + 2600 * f, t, .4); AU.whO2.frequency.setTargetAtTime(5500 + 3500 * f, t, .4);
  }
  setG(AU.eng, eng * cock, t); setG(AU.rough, rough, t); setG(AU.prop, prop * cock, t);
  setG(AU.wh1, wh1, t); setG(AU.wh2, wh2, t); setG(AU.roar, roar * cock, t, .2); setG(AU.abG, ab, t, .2);
  const vref = AC.cat === 'planor' ? 45 : (AC.cat === 'mic' ? 70 : 150);
  setG(AU.wind, clamp(V / vref, 0, 1.4) ** 2 * (AC.cat === 'planor' ? .35 : .2) * (camMode === 1 ? 1 : .7), t, .3);
  AU.windBP.frequency.setTargetAtTime(500 + V * 8, t, .3);
  setG(AU.roll, S.onGround && !S.crashed ? clamp(V / 20, 0, 1) * .45 : 0, t, .08);
  // avertizări: claxon de angajare (avioane mici), scuturarea manșei (avioane de linie), claxonul trenului
  const smallWarn = S.stallWarn && !S.crashed && (AC.cat === 'mic' || AC.cat === 'planor');
  const big = S.stallWarn && !S.crashed && (AC.cat === 'comercial' || (AC.cat === 'militar' && !AC.ctl.fbw));
  const gearWarn = AC.gear.retract && !S.gearDown && !S.onGround && G.agl < 250 && S.thr < .3 && !S.crashed;
  const over = !S.crashed && ((AC.limits.mmo && S.mach > AC.limits.mmo) || S.ias * KT > AC.limits.vne);
  if (over) { AU.hornO.frequency.setTargetAtTime(1100, t, .01); setG(AU.horn, (performance.now() % 140 < 70) ? .05 : 0, t, .005); }
  else if (gearWarn) { AU.hornO.frequency.setTargetAtTime(420, t, .01); setG(AU.horn, .05, t, .02); }
  else { AU.hornO.frequency.setTargetAtTime(520, t, .01); setG(AU.horn, smallWarn ? .05 : 0, t, .03); }
  setG(AU.shaker, big ? .9 : 0, t, .03);
  // variometru acustic (planoare): bipuri mai dese și mai înalte cu cât urci mai repede
  let vb = 0;
  if (AC.cat === 'planor' && !S.onGround && !S.crashed) {
    const vs = S.vel.y;
    if (vs > .2) { AU.varioO.frequency.setTargetAtTime(600 + 140 * vs, t, .05); const per = Math.max(110, 520 - 70 * vs); vb = (performance.now() % per) < per * .55 ? .06 : 0; }
    else if (vs < -2.2) { AU.varioO.frequency.setTargetAtTime(260, t, .1); vb = .025; }
  }
  setG(AU.vario, vb, t, .008);
  const W = S.crashed && FX.wreck;
  setG(AU.crackle, W && FX.fire ? (.015 + Math.random() * .07) * Math.min(1, FX.wreck.k) : 0, t, .015);
  setG(AU.fireLow, W && FX.fire ? .35 : 0, t, .3);
  setG(AU.scrape, W ? clamp(FX.wreck.slide / 25, 0, 1) * .25 : 0, t, .05);
}

/* ---------- HUD ---------- */
const att = $('att').getContext('2d'), hdgC = $('hdg').getContext('2d'), ctl = $('ctl').getContext('2d');
function drawAtt(pitch, bank) {
  const c = att, W = 236, R = W / 2; c.save(); c.clearRect(0, 0, W, W);
  c.beginPath(); c.arc(R, R, R - 2, 0, Math.PI * 2); c.clip();
  c.translate(R, R); c.rotate(-bank); c.translate(0, pitch / D2R * 3.2);
  c.fillStyle = '#2e78c8'; c.fillRect(-300, -900, 600, 900); c.fillStyle = '#7a5530'; c.fillRect(-300, 0, 600, 900);
  c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.moveTo(-300, 0); c.lineTo(300, 0); c.stroke();
  c.fillStyle = '#fff'; c.font = '15px "B612 Mono", monospace'; c.textAlign = 'left'; c.textBaseline = 'middle';
  for (let d = -80; d <= 80; d += 5) { if (!d) continue; const y = -d * 3.2, w = d % 10 ? 16 : 34; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-w, y); c.lineTo(w, y); c.stroke(); if (d % 10 === 0) c.fillText(Math.abs(d), w + 5, y); }
  c.restore();
  c.save(); c.translate(R, R); c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 2;
  for (const b of [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60]) { c.save(); c.rotate(b * D2R); c.beginPath(); c.moveTo(0, -R + 4); c.lineTo(0, -R + (b % 30 ? 12 : 18)); c.stroke(); c.restore(); }
  c.save(); c.rotate(-bank); c.fillStyle = '#ffd34d'; c.beginPath(); c.moveTo(0, -R + 20); c.lineTo(-7, -R + 32); c.lineTo(7, -R + 32); c.fill(); c.restore();
  const ball = clamp(-S.beta / D2R * 4, -40, 40);
  c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(-46, R - 34, 92, 16); c.fillStyle = '#fff'; c.beginPath(); c.arc(ball, R - 26, 7, 0, 7); c.fill();
  c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-9, R - 34); c.lineTo(-9, R - 18); c.moveTo(9, R - 34); c.lineTo(9, R - 18); c.stroke();
  c.strokeStyle = '#ffd34d'; c.lineWidth = 5; c.lineCap = 'round'; c.beginPath(); c.moveTo(-58, 0); c.lineTo(-22, 0); c.lineTo(-12, 10); c.moveTo(58, 0); c.lineTo(22, 0); c.lineTo(12, 10); c.stroke();
  c.fillStyle = '#ffd34d'; c.beginPath(); c.arc(0, 0, 4, 0, 7); c.fill(); c.restore();
  c.strokeStyle = 'rgba(150,210,245,.5)'; c.lineWidth = 3; c.beginPath(); c.arc(R, R, R - 2, 0, 7); c.stroke();
}
function drawHdg(h, brg) {
  const c = hdgC, W = 640, Hh = 76; c.clearRect(0, 0, W, Hh);
  c.strokeStyle = 'rgba(233,245,255,.8)'; c.font = '22px "B612 Mono", monospace'; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  const ppd = 7;
  for (let d = Math.floor(h - 48); d <= h + 48; d++) {
    if (d % 5) continue; const x = W / 2 + (d - h) * ppd, dd = ((d % 360) + 360) % 360;
    c.lineWidth = 2; c.beginPath(); c.moveTo(x, Hh); c.lineTo(x, Hh - (dd % 10 ? 10 : 18)); c.stroke();
    if (dd % 30 === 0) { const lab = { 0: 'N', 90: 'E', 180: 'S', 270: (window.I18N ? I18N.west : 'V') }[dd]; c.fillStyle = lab ? '#56f0c0' : '#e9f5ff'; c.fillText(lab || String(dd / 10), x, Hh - 26); }
  }
  if (brg != null) { let dl = ((brg - h + 540) % 360) - 180; dl = clamp(dl, -45, 45); const x = W / 2 + dl * ppd; c.fillStyle = '#ff6fd8'; c.beginPath(); c.moveTo(x, Hh - 2); c.lineTo(x - 8, Hh - 14); c.lineTo(x + 8, Hh - 14); c.fill(); }
  c.fillStyle = 'rgba(8,16,26,.95)'; c.fillRect(W / 2 - 38, 0, 76, 34); c.strokeStyle = '#56f0c0'; c.lineWidth = 2; c.strokeRect(W / 2 - 38, 1, 76, 32);
  c.fillStyle = '#56f0c0'; c.font = 'bold 24px "B612 Mono", monospace'; c.fillText(String(Math.round(h) % 360 || 360).padStart(3, '0'), W / 2, 26);
}
function drawCtl() {
  const c = ctl, W = 260, H = 200; c.clearRect(0, 0, W, H);
  c.strokeStyle = 'rgba(150,210,245,.35)'; c.lineWidth = 2;
  const bx = 20, by = 16, bs = 140;
  c.strokeRect(bx, by, bs, bs); c.beginPath(); c.moveTo(bx + bs / 2, by); c.lineTo(bx + bs / 2, by + bs); c.moveTo(bx, by + bs / 2); c.lineTo(bx + bs, by + bs / 2); c.stroke();
  c.fillStyle = '#56f0c0'; c.beginPath(); c.arc(bx + bs / 2 + inp.roll * bs / 2, by + bs / 2 + inp.pitch * bs / 2, 9, 0, 7); c.fill();
  c.strokeRect(bx, 172, bs, 14); c.fillStyle = '#ffb547'; c.fillRect(bx + bs / 2 + inp.yaw * bs / 2 - 5, 170, 10, 18);
  if (S.onGround) { // unghiul roții de bot (alb) și frânele pe fiecare parte
    const maxS = AC.mass > 10000 ? 78 : 12; c.fillStyle = '#e9f5ff'; c.fillRect(bx + bs / 2 + clamp(S.steer / maxS, -1, 1) * bs / 2 - 2, 168, 4, 22);
    c.fillStyle = '#ff5d5d'; if (S.brakeL > .05) c.fillRect(bx - 12, 172, 8, 14); if (S.brakeR > .05) c.fillRect(bx + bs + 4, 172, 8, 14);
  }
  c.strokeRect(190, by, 18, bs); c.fillStyle = '#e9f5ff'; if (!AC.ctl.fbw) c.fillRect(186, by + bs / 2 - S.trim * bs / 2 - 3, 26, 6);
  c.strokeRect(226, by, 18, bs); c.fillStyle = S.ab > .05 ? '#ff9a30' : '#56f0c0'; c.fillRect(226, by + bs * (1 - S.thr), 18, bs * S.thr);
  if (AC.engine && AC.engine.Tab) { c.strokeStyle = '#ff9a30'; c.beginPath(); c.moveTo(222, by + bs * .1); c.lineTo(248, by + bs * .1); c.stroke(); }
  c.fillStyle = '#8eb0c6'; c.font = '14px "B612", sans-serif'; c.textAlign = 'center';
  c.fillText(AC.ctl.fbw ? 'A' : 'T', 199, 190); c.fillText('M', 235, 190);
}
let msgTimer = 0;
function showMsg(t, s, ms) { $('msgT').textContent = t; $('msgS').textContent = s || ''; $('msg').hidden = false; clearTimeout(msgTimer); if (ms) msgTimer = setTimeout(hideMsg, ms); }
function hideMsg() { $('msg').hidden = true; }
const tmpE = new THREE.Euler(0, 0, 0, 'YXZ');
let hudT = 0;
function updateHUD(dt) {
  const e = tmpE.setFromQuaternion(S.q, 'YXZ');
  const hdg = ((-e.y / D2R) % 360 + 360) % 360;
  let brg = null, dist = 0; const [la, lo] = planeLatLon();
  const nav = HX.nav ? HX.nav() : null; // misiunile își arată singure următorul punct
  const tgt = nav || dest;
  if (tgt) { brg = bearing(la, lo, tgt.lat, tgt.lon); dist = haversine(la, lo, tgt.lat, tgt.lon); }
  drawAtt(e.x, -e.z); if (HX.drawAttExtra) HX.drawAttExtra(att); drawHdg(hdg, brg); drawCtl();
  hudT -= dt; if (hudT > 0) return; hudT = .12;
  const agl = G.agl + Math.min(...AC.gear.points.map(p => p.y));
  const M = metric();
  $('spd').textContent = M ? Math.round(S.ias * 3.6) : Math.round(S.ias * KT); $('spdU').textContent = M ? 'km/h' : 'kt';
  const altM = G.ell - GEOID + Math.min(...AC.gear.points.map(p => p.y));
  $('alt').textContent = M ? Math.round(altM) : Math.round(altM * FT); $('altU').textContent = M ? 'm' : 'ft';
  if (M) { $('vs').textContent = (S.vel.y > 0 ? '+' : '') + S.vel.y.toFixed(1); $('vsU').textContent = 'm/s'; }
  else { const vs = Math.round(S.vel.y * FPM / 10) * 10; $('vs').textContent = (vs > 0 ? '+' : '') + vs; $('vsU').textContent = 'ft/min'; }
  $('thrBar').style.width = (S.thr * 100) + '%'; $('thrTxt').textContent = Math.round(S.thr * 100) + '%';
  const E = AC.engine;
  if (!E) { $('rpmL').textContent = 'Mach'; $('rpm').textContent = S.mach.toFixed(2); $('rpmU').textContent = ''; }
  else if (E.type === 'jet') { $('rpmL').textContent = 'N1'; $('rpm').textContent = Math.round(S.N * 100) + (S.ab > .1 ? ' AB' : ''); $('rpmU').textContent = `% · M ${S.mach.toFixed(2)}`; }
  else { const rpm = S.crashed ? 0 : Math.round((E.rpm[0] + (E.rpm[1] - E.rpm[0]) * Math.sqrt(clamp(S.N, 0, 1))) / 10) * 10; $('rpmL').textContent = E.snd === 'turboprop' ? 'Elice' : 'Turație'; $('rpm').textContent = rpm; $('rpmU').textContent = 'rpm'; }
  $('gload').textContent = (S.nz ?? 1).toFixed(1);
  const F = AC.flaps;
  $('cFlap').hidden = !F; if (F) { $('cFlap').className = 'chip' + (S.flapPos > .05 || (F.auto && S.gearPos > .5) ? ' amber' : ''); $('cFlap').textContent = F.auto ? 'FLAPS AUTO' : 'FLAPS ' + F.names[Math.round(S.flapPos)]; }
  $('cTrim').textContent = AC.ctl.fbw ? 'FBW' : 'TRIM ' + (S.trim > 0 ? '+' : '') + Math.round(S.trim * 100);
  $('cBrk').className = 'chip' + ((S.brake > 0 || S.parking) ? ' amber' : ''); $('cBrk').textContent = S.parking ? 'PARCARE' : 'FRÂNĂ';
  $('cGear').hidden = !AC.gear.retract;
  if (AC.gear.retract) { $('cGear').className = 'chip' + (S.gearPos > .99 ? ' on' : (S.gearPos > .01 ? ' amber' : '')); $('cGear').textContent = S.gearPos > .99 ? 'TREN JOS' : (S.gearPos > .01 ? 'TREN …' : 'TREN SUS'); }
  $('cSpd').hidden = !AC.spoilers; if (AC.spoilers) { $('cSpd').className = 'chip' + (S.spoiler > .05 ? ' amber' : ''); $('cSpd').textContent = AC.spoilers.name + (S.spoiler > .05 ? ' ' + Math.round(S.spoiler * 100) + '%' : ''); }
  $('cRev').hidden = !S.reverse;
  $('agl').textContent = (!S.onGround && agl < 760) ? 'Radio alt ' + (M ? Math.round(agl) + ' m' : Math.round(agl * FT) + ' ft') : (S.onGround ? 'La sol' : '');
  let w = '';
  const kt = S.ias * KT;
  if (S.crashed) w = '';
  else if (S.stallWarn) w = 'STALL';
  else if (kt > AC.limits.vne || (AC.limits.mmo && S.mach > AC.limits.mmo)) w = 'OVERSPEED';
  else if (S.gload > AC.limits.nmax) w = 'OVER G';
  else if (F && F.vfe && S.flapPos > .1 && kt > F.vfe[Math.ceil(S.flapPos - .01)] + 5) w = 'FLAPS VITEZĂ';
  else if (AC.gear.retract && S.gearPos > .5 && AC.limits.gearV && kt > AC.limits.gearV + 5) w = 'TREN VITEZĂ';
  else if (AC.gear.retract && !S.gearDown && !S.onGround && agl < 250 && S.thr < .3) w = 'TREN!';
  else if (!S.onGround && agl < 150 && S.vel.y < -8) w = 'TEREN!';
  $('warn').hidden = !w; $('warn').textContent = w;
  const [na, nd] = nearestAirport();
  let html = `<span class="lbl">${AC.name}</span><br>`;
  if (nav) html += nav.text + '<br>';
  else if (dest) {
    const eta = S.vel.length() > 5 ? Math.round(dist / S.vel.length() / 60) : null;
    html += `${dest.icao} · ${dest.short}<br><span class="num">${(dist / 1000).toFixed(1)} km · ${String(Math.round(brg) % 360).padStart(3, '0')}°</span>` + (eta != null && !S.onGround ? `<br><span class="muted">≈ ${eta} min</span>` : '') + '<br>';
  } else html += 'Zbor liber<br>';
  html += `<span class="muted">Aproape: ${na.icao} (${(nd / 1000).toFixed(1)} km)</span>`;
  if (ENV.windKt) html += `<br><span class="muted">Vânt ${String(Math.round(ENV.windDir)).padStart(3, '0')}°/${ENV.windKt} kt${ENV.gust ? ' rafale' : ''}</span>`;
  if (HX.navExtra) html += HX.navExtra();
  if (AC.cat === 'planor' && !S.onGround) html += `<br><span class="muted">Fineță ${S.vel.y < -.05 ? Math.round(Math.hypot(S.vel.x, S.vel.z) / -S.vel.y) : '∞'} · bază nori ${ENV.cloudBase} m</span>`;
  $('navWrap').innerHTML = html;
}

/* ---------- camera ---------- */
const camQ = new THREE.Quaternion(), lookQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -.12), cockQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -.08);
const cp = new THREE.Vector3(), cq = new THREE.Quaternion(), mtx = new THREE.Matrix4();
function updateCamera(dt) {
  if (S.crashed && FX.wreck) {
    // după prăbușire camera se rotește încet în jurul epavei
    FX.camYaw += dt * .12;
    const k = FX.wreck.k, d = AC.cam.dist * 1.3 + 12 * k, hgt = Math.max(AC.cam.h * 1.6, 5 * k);
    T.tmp.set(S.pos.x + Math.sin(FX.camYaw) * d, S.pos.y + hgt, S.pos.z + Math.cos(FX.camYaw) * d);
    if (!FX.cp) FX.cp = cp.clone();
    FX.cp.lerp(T.tmp, 1 - Math.exp(-dt * 1.5)); cp.copy(FX.cp);
    if (FX.shake > 0) { const s = FX.shake * k * .6; cp.x += (Math.random() - .5) * s; cp.y += (Math.random() - .5) * s; cp.z += (Math.random() - .5) * s; FX.shake -= dt; }
    mtx.lookAt(cp, S.pos, new THREE.Vector3(0, 1, 0)); cq.setFromRotationMatrix(mtx);
  } else if (camMode === 0) {
    camQ.slerp(S.q, 1 - Math.exp(-dt * 3.2));
    cp.set(0, AC.cam.h, AC.cam.dist).applyQuaternion(camQ).add(S.pos); cq.copy(camQ).multiply(lookQ);
  } else if (camMode === 1) {
    camQ.copy(S.q); cp.set(...AC.eye).applyQuaternion(S.q).add(S.pos); cq.copy(S.q).multiply(cockQ);
  } else {
    camQ.copy(S.q);
    const e = tmpE.setFromQuaternion(S.q, 'YXZ'); const y = e.y + orb.yaw, dd = orb.dist * AC.cam.dist / 15;
    cp.set(S.pos.x + Math.sin(y) * Math.cos(orb.pitch) * dd, S.pos.y + Math.sin(orb.pitch) * dd, S.pos.z + Math.cos(y) * Math.cos(orb.pitch) * dd);
    mtx.lookAt(cp, S.pos, new THREE.Vector3(0, 1, 0)); cq.setFromRotationMatrix(mtx);
  }
  if (camMode !== 1) { const gmin = groundY(cp.x, cp.z) + 1.5; if (cp.y < gmin) cp.y = gmin; }
  if (![cp.x, cp.y, cp.z, cq.x, cq.w].every(isFinite)) return;
  const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(cq).applyMatrix4(R_L2E).normalize();
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(cq).applyMatrix4(R_L2E).normalize();
  viewer.camera.setView({ destination: localToECEF(cp), orientation: { direction: toCart(dir), up: toCart(up) } });
}

const ONE = new THREE.Vector3(1, 1, 1), T3 = new THREE.Matrix4(), MM = new THREE.Matrix4(), PR = new THREE.Matrix4(), PT = new THREE.Matrix4(), RZ = new THREE.Matrix4(), SC = new THREE.Matrix4();
function updateModel() {
  if (!MODELS || ![S.pos.x, S.pos.y, S.pos.z, S.q.w].every(isFinite)) return;
  T3.compose(S.pos, S.q, ONE);
  MM.copy(L2E).multiply(T3).multiply(Cinv);
  const m = Cesium.Matrix4.fromArray(MM.elements);
  MODELS.body.modelMatrix = m;
  MODELS.body.show = !(camMode === 1 && started && !S.crashed); // în cabină vezi afară, nu interiorul fuzelajului
  if (MODELS.gear) { MODELS.gear.modelMatrix = m; MODELS.gear.show = S.gearPos > .5 && !(S.crashed && FX.gearBroken) && MODELS.body.show; }
  MODELS.props.forEach((p, i) => {
    RZ.makeRotationZ(S.propA * (i % 2 ? 1 : 1)); PT.makeTranslation(p.pos.x, p.pos.y, p.pos.z);
    PR.copy(L2E).multiply(T3).multiply(PT).multiply(RZ).multiply(Cinv);
    p.m.modelMatrix = Cesium.Matrix4.fromArray(PR.elements);
  });
  MODELS.flames.forEach(f => {
    f.m.show = S.ab > .05 && !S.crashed;
    if (!f.m.show) return;
    const s = .5 + .5 * S.ab + Math.sin(performance.now() * .05) * .05;
    PT.makeTranslation(f.pos.x, f.pos.y, f.pos.z); SC.makeScale(1, 1, s);
    PR.copy(L2E).multiply(T3).multiply(PT).multiply(SC).multiply(Cinv);
    f.m.modelMatrix = Cesium.Matrix4.fromArray(PR.elements);
  });
}

/* ---------- loop ---------- */
let last = performance.now(), acc = 0;
const H = 1 / 240;
scene.preUpdate.addEventListener(() => {
  const now = performance.now();
  const dt = Math.min((now - last) / 1000, .1); last = now;
  const replaying = HX.replaying && HX.replaying();
  if (started && !paused && !S.frozen && !replaying) {
    readInput(dt);
    if (HX.afterInput) HX.afterInput(dt * warp);
    if (!S.crashed) {
      if (Math.hypot(S.pos.x, S.pos.z) > 10000) rebase();
      if (performance.now() - REF.t > (G.agl < 300 ? 300 : 1500)) refreshRef();
      sampleGround(dt * warp);
      acc += dt * warp; let n = 0;
      while (acc >= H && n < 240 * 8 * .1 + 1) { physics(H); acc -= H; n++; if (S.crashed) break; }
      if (![S.pos.x, S.pos.y, S.vel.x, S.q.w, S.w.x].every(isFinite)) { console.error('stare invalidă', JSON.stringify(S)); if (spawnArgs) spawn(...spawnArgs); }
      checkArrival();
      if (HX.frame) HX.frame(dt * warp);
    } else {
      if (Math.hypot(S.pos.x, S.pos.z) > 10000) rebase();
      sampleGround(dt);
      wreckStep(dt);
    }
  }
  const E = AC.engine;
  S.propA += (S.crashed || !E ? 0 : (E.type === 'prop' ? (E.snd === 'turboprop' ? 40 : 6 + S.N * 75) : 0)) * dt;
  if (!(replaying && HX.replayFrame && HX.replayFrame(dt))) { updateModel(); if (started) updateCamera(dt); }
  if (started && !S.frozen) updateHUD(dt);
  if (HX.render) HX.render(dt);
  updateAudio();
});

/* ---------- menu ---------- */
const TYPE_LBL = { large: 'Aeroporturi mari', medium: 'Aeroporturi medii și baze', small: 'Aerodromuri mici' };
const CAT_LBL = { planor: 'Planoare', mic: 'Avioane mici', comercial: 'Avioane comerciale', militar: 'Avioane militare' };
const selAp = $('selAp'), selRw = $('selRw'), selDest = $('selDest'), selAc = $('selAc'), selWind = $('selWind');
for (const c of ['planor', 'mic', 'comercial', 'militar']) {
  const og = document.createElement('optgroup'); og.label = CAT_LBL[c];
  FLEET.filter(a => a.cat === c).forEach(a => { const o = document.createElement('option'); o.value = a.id; o.textContent = a.name; og.appendChild(o); });
  selAc.appendChild(og);
}
for (const t of ['large', 'medium', 'small']) {
  const og = document.createElement('optgroup'); og.label = TYPE_LBL[t];
  AIRPORTS.filter(a => a.type === t).forEach(a => { const o = document.createElement('option'); o.value = a.id; o.textContent = `${a.icao} · ${a.short}`; og.appendChild(o); });
  selAp.appendChild(og);
}
const byId = id => AIRPORTS.find(a => a.id === id);
function acInfo() {
  const a = FLEET.find(x => x.id === selAc.value); AC = a;
  const E = a.engine;
  const HP = { c172: '180 CP', c182: '230 CP', iar46: '115 CP (Rotax 914)', z142: '210 CP', wilga: '260 CP (stelat AI-14)', e330: '315 CP', e300: '300 CP', atr72: '2 × 2750 CP (PW127)', c130: '4 × 4637 CP (AE2100)' };
  const eng = !E ? 'fără motor' : E.type === 'jet' ? `${E.n} × ${Math.round(E.Tdry / E.n / 1000)} kN${E.Tab ? ` (${Math.round(E.Tab / E.n / 1000)} kN cu postcombustie)` : ''}` : (HP[a.id] || `${Math.round(E.P / 745.7)} CP`);
  const sp = s => a.units === 'metric' ? `${Math.round(s * 1.852)} km/h` : `${s} kt`;
  const ap = byId(selAp.value), maxLen = Math.max(...ap.rwys.map(r => r.len));
  const need = a.speeds.runway || 0;
  $('acInfo').innerHTML = `<b>${a.maker}</b>${a.livery ? ' · ' + a.livery : ''}<br>${a.desc}<br><span class="num">${a.b} m anvergură · ${Math.round(a.mass)} kg · ${eng} · apropiere ${sp(a.speeds.vapp)}</span>` +
    (need && maxLen < need ? `<br><b style="color:var(--warn)">Pista de la ${ap.icao} (${maxLen} m) e prea scurtă: are nevoie de ~${need} m.</b>` : '');
  document.querySelector('[data-start="runway"] b').textContent = a.cat === 'planor' ? 'Lansare cu troliul' : 'Pe pistă';
  document.querySelector('[data-start="runway"] small').textContent = a.cat === 'planor' ? 'Troliul te trage la ~400 m în câteva secunde.' : `Rotire la ${sp(a.speeds.vr)}. ${a.ctl.fbw ? 'Fly-by-wire.' : 'Comenzi clasice, cu trim.'}`;
  document.querySelector('[data-start="final"] small').textContent = `Pe panta de apropiere, la ${sp(a.speeds.vapp)}.`;
  document.querySelector('[data-start="air"] small').textContent = a.cat === 'planor' ? 'La 1000 m, printre curenți termici.' : `În croazieră, la ${sp(a.speeds.cruise)}.`;
}
function fillRunways() {
  const a = byId(selAp.value); selRw.innerHTML = '';
  a.rwys.forEach((r, i) => {
    const h1 = Math.round(bearing(r.lat1, r.lon1, r.lat2, r.lon2));
    [[r.le, h1, 0], [r.he, (h1 + 180) % 360, 1]].forEach(([n, h, s]) => { const o = document.createElement('option'); o.value = i + ':' + s; o.textContent = `${n} (${String(h).padStart(3, '0')}°)`; selRw.appendChild(o); });
  });
  const r0 = a.rwys[0];
  $('apInfo').textContent = `${a.city || ''}${a.city ? ' · ' : ''}${a.rwys.length > 1 ? a.rwys.length + ' piste' : 'pistă'} de ${r0.len} m${r0.hard ? ', asfalt/beton' : ', iarbă/pământ'} · elevație ${Math.round(a.elev * FT)} ft` + (r0.approx ? ' · poziția pistei e aproximativă' : '');
  const cur = selDest.value;
  selDest.innerHTML = '<option value="">Fără destinație (zbor liber)</option>';
  AIRPORTS.filter(b => b.id !== a.id).map(b => [b, haversine(a.lat, a.lon, b.lat, b.lon)]).sort((x, y) => x[1] - y[1])
    .forEach(([b, d]) => { const o = document.createElement('option'); o.value = b.id; o.textContent = `${b.icao} · ${b.short} (${Math.round(d / 1000)} km)`; selDest.appendChild(o); });
  if ([...selDest.options].some(o => o.value === cur)) selDest.value = cur;
  acInfo();
}
let saved = {};
try { saved = JSON.parse(localStorage.getItem('geo-ro-sel') || '{}'); } catch (e) {}
selAc.value = saved.ac && FLEET.some(a => a.id === saved.ac) ? saved.ac : 'c172';
selAp.value = saved.ap && byId(saved.ap) ? saved.ap : 'LRBV';
fillRunways();
if (saved.rw && [...selRw.options].some(o => o.value === saved.rw)) selRw.value = saved.rw;
selDest.value = saved.dest !== undefined && [...selDest.options].some(o => o.value === saved.dest) ? saved.dest : 'LRSB';
if (saved.wind) selWind.value = saved.wind;
selAp.addEventListener('change', fillRunways);
selAc.addEventListener('change', acInfo);

function openMenu() { started = false; $('start').hidden = false; hideMsg(); }
// pornește zborul cu ce e ales în meniu (misiunile își pun singure avionul, aeroportul și vremea în meniu înainte)
function startFlight(mode) {
  initAudio(); if (AU && AU.ctx.state === 'suspended') AU.ctx.resume();
  acInfo();
  const ap = byId(selAp.value); const [ri, side] = selRw.value.split(':').map(Number);
  dest = selDest.value ? byId(selDest.value) : null;
  const wv = selWind.value; ENV.windKt = wv === 'calm' ? 0 : parseInt(wv, 10); ENV.gust = wv.endsWith('g');
  ENV.time = $('selTime').value; ENV.weather = $('selWx').value;
  ENV.fuelFrac = parseFloat($('selFuel').value); ENV.payFrac = parseFloat($('selPay').value);
  try { localStorage.setItem('geo-ro-sel', JSON.stringify({ ac: selAc.value, ap: selAp.value, rw: selRw.value, dest: selDest.value, wind: wv, time: ENV.time, wx: ENV.weather, fuel: $('selFuel').value, pay: $('selPay').value })); } catch (e) {}
  $('start').hidden = true; started = true; paused = false; acc = 0;
  return spawn(mode, ap, ri, side);
}
document.querySelectorAll('[data-start]').forEach(b => b.addEventListener('click', () => { ENV.windRel = undefined; if (HX.cancelMission) HX.cancelMission(); startFlight(b.dataset.start); }));
if (saved.time) $('selTime').value = saved.time;
if (saved.wx) $('selWx').value = saved.wx;
if (saved.fuel) $('selFuel').value = saved.fuel;
if (saved.pay) $('selPay').value = saved.pay;
$('bCam').addEventListener('click', cycleCam);
$('bWarp').addEventListener('click', cycleWarp);
$('bYoke').addEventListener('click', () => setYoke(!mouseYoke));
$('bSnd').addEventListener('click', () => { initAudio(); toggleSound(); });
$('bMenu').addEventListener('click', openMenu);
$('tokIn').value = token;
$('tokSave').addEventListener('click', () => { try { localStorage.setItem('geo-ro-token', $('tokIn').value.trim()); } catch (e) {} (window.introSkipNext && introSkipNext(), location.reload()); });
if (!HAS_TERRAIN) $('tokBox').open = true;
setYoke(mouseYoke);

const mtxLocal = new THREE.Matrix4(), mtxOut = new THREE.Matrix4();
const CORE = {
  S, G, ENV, REF, inp, keys, viewer, scene, globe, AIRPORTS, FLEET, HAS_TERRAIN, GEOID, D2R, KT, FT, FPM, clamp, lerp, smooth, hash,
  get AC() { return AC; }, get camMode() { return camMode; }, get started() { return started; }, get paused() { return paused; },
  get L2E() { return L2E; }, get E2L() { return E2L; }, get R_L2E() { return R_L2E; }, get AU() { return AU; }, get soundOn() { return soundOn; },
  get dest() { return dest; }, set dest(v) { dest = v; }, get MODELS() { return MODELS; }, get mouseYoke() { return mouseYoke; }, get thermalClouds() { return thermalClouds; },
  localToECEF, geoToLocal, localToCarto, groundY, terrainAt, haversine, bearing, planeLatLon, runwayRelative, nearestAirport, byId,
  setPaused(v) { paused = v; if (!v) last = performance.now(); }, cycleWarp, boom, get spawnArgsAp() { return spawnArgs && spawnArgs[1]; },
  showMsg, hideMsg, crash, metric, fmtSpd, fmtVS, airDensity, getModels, startFlight, openMenu, fillRunways, acInfo,
  selAp, selRw, selAc, selDest, selWind,
  // matricea unui model aflat la poziția/orientarea dată în sistemul local
  modelMatrix(pos, q, off, rotZ) {
    mtxLocal.compose(pos, q, ONE);
    if (off) mtxLocal.multiply(new THREE.Matrix4().makeTranslation(off.x, off.y, off.z));
    if (rotZ) mtxLocal.multiply(new THREE.Matrix4().makeRotationZ(rotZ));
    mtxOut.copy(L2E).multiply(mtxLocal).multiply(Cinv);
    return Cesium.Matrix4.fromArray(mtxOut.elements);
  },
  setPanelVisible(v) { $('panel').hidden = !v; $('ctl').style.visibility = v ? '' : 'hidden'; },
  toggleGear, setFlaps, cycleCam, cycleSpoiler, setYoke, toggleSound, exportGLB, Cinv, ONE,
  get flapSet() { return S.flapSet; }, get spawnArgs() { return spawnArgs; }, get warp() { return warp; }
};
HX = window.GeoExtras ? window.GeoExtras(CORE) : {};
if (window.GeoExtras2) window.GeoExtras2(CORE, HX); // trafic, ATC, carieră, reluare, hartă, anotimpuri, joystick
if (window.GeoExtras3) window.GeoExtras3(CORE, HX); // încărcare, grafică, pauză, sunete de cabină, zboruri de linie, misiuni noi, recorduri
if (window.GeoTutorial) window.GeoTutorial(CORE, HX); // lecții, instrucțiuni înainte de zbor, „Zbor rapid”

const ap0 = byId(selAp.value);
setOrigin(ap0.lon, ap0.lat);
viewer.camera.setView({ destination: Cesium.Cartesian3.fromDegrees(ap0.lon, ap0.lat - .06, 2500), orientation: { heading: 0, pitch: -.35, roll: 0 } });

window.__GEO = { get HX() { return HX; }, S, G, ENV, REF, refreshRef, inp, physics, spawn, sampleGround, trimFor, AIRPORTS, FLEET, viewer, keys, runwayRelative, setAC: id => { AC = FLEET.find(a => a.id === id); }, get AC() { return AC; } };
})().catch(err => {
  console.error(err);
  const m = document.getElementById('msg');
  document.getElementById('msgT').textContent = 'Jocul nu a pornit';
  document.getElementById('msgS').textContent = String(err && err.message || err) + ' · Pornește-l cu porneste.bat (vezi README).';
  m.hidden = false;
});
