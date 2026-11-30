/* Aripi Libere: România — extensii.
 * Vremea și ora zilei, luminile aeroporturilor (balizaj, rampă de apropiere, PAPI) și ale avionului,
 * ILS, pilot automat, combustibil, turbulență și ascendență de pantă la munte,
 * misiuni, remorcaj de planor cu Wilga, panouri de bord în cabină și HUD-ul avioanelor de vânătoare.
 *
 * game.js apelează funcțiile din obiectul HX întors de GeoExtras (preSpawn, spawn, afterSpawn, afterInput,
 * force, wind, frame, render, touchdown, crash, rebase, nav, navExtra, drawAttExtra, release).
 */
window.GeoExtras = function (C) {
"use strict";
const { S, G, ENV, inp, keys, viewer, scene, globe, AIRPORTS, FLEET, clamp, lerp, smooth, D2R, KT, FT, FPM } = C;
const $ = id => document.getElementById(id);
const V3 = THREE.Vector3;
const HX = {};
const wrap180 = d => ((d % 360) + 540) % 360 - 180;
const tmpE = new THREE.Euler(0, 0, 0, 'YXZ');
const att = () => tmpE.setFromQuaternion(S.q, 'YXZ'); // x = tangaj, -z = înclinare, -y = cap
const headingDeg = () => ((-att().y / D2R) % 360 + 360) % 360;
const trackDeg = () => ((Math.atan2(S.vel.x, -S.vel.z) / D2R) + 360) % 360;
const altMSL = () => G.ell - C.GEOID + Math.min(...C.AC.gear.points.map(p => p.y)); // metri, la roți
let simClock = 0;

/* =====================================================================
 * 1. ORA ZILEI ȘI VREMEA
 * ===================================================================== */
const roOffset = d => { const m = d.getUTCMonth(); return (m >= 3 && m <= 9) ? 3 : 2; }; // ora de vară / iarnă
function sunElev(d, lat, lon) {
  const r = D2R, n = d.getTime() / 86400000 + 2440587.5 - 2451545.0;
  const L = (280.46 + .9856474 * n) % 360, g = (357.528 + .9856003 * n) % 360;
  const lam = L + 1.915 * Math.sin(g * r) + .02 * Math.sin(2 * g * r), eps = 23.439 - 4e-7 * n;
  const dec = Math.asin(Math.sin(eps * r) * Math.sin(lam * r));
  const ra = Math.atan2(Math.cos(eps * r) * Math.sin(lam * r), Math.cos(lam * r));
  const gmst = (280.46061837 + 360.98564736629 * n) % 360;
  const ha = (gmst + lon) * r - ra;
  return Math.asin(Math.sin(lat * r) * Math.sin(dec) + Math.cos(lat * r) * Math.cos(dec) * Math.cos(ha)) / r;
}
function localDate(min) { const now = new Date(); return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), -roOffset(now), min)); }
function findTime(lat, lon, fromH, toH, target, rising) {
  for (let m = fromH * 60; m <= toH * 60; m += 5) { const d = localDate(m), e = sunElev(d, lat, lon); if (rising ? e >= target : e <= target) return d; }
  return localDate(toH * 60);
}
function applyTime(lat, lon) {
  let d;
  if (ENV.time === 'dimineata') d = findTime(lat, lon, 4, 12, 9, true);
  else if (ENV.time === 'apus') d = findTime(lat, lon, 13, 22, 2.5, false);
  else if (ENV.time === 'noapte') d = localDate(22 * 60 + 30);
  else d = localDate(13 * 60);
  viewer.clock.currentTime = Cesium.JulianDate.fromDate(d);
  viewer.clock.multiplier = 1;
  CLK.base = Cesium.JulianDate.fromDate(d); CLK.t0 = performance.now();
}
// ceasul jocului numără singur de la ora aleasă (nu sare dacă se schimbă ora calculatorului)
const CLK = { base: null, t0: 0 };
function tickClock() { if (CLK.base) viewer.clock.currentTime = Cesium.JulianDate.addSeconds(CLK.base, (performance.now() - CLK.t0) / 1000, new Cesium.JulianDate()); }
function sunNow() { const d = Cesium.JulianDate.toDate(viewer.clock.currentTime); return sunElev(d, G.lat || 45.6, G.lon || 25.5); }
globe.enableLighting = true;
// umbrirea zi/noapte și a hărții de noapte se aplică și de aproape, nu doar privit din spațiu
globe.lightingFadeOutDistance = 1; globe.lightingFadeInDistance = 2;
globe.nightFadeOutDistance = 1; globe.nightFadeInDistance = 2;
// luminile orașelor noaptea (imagine NASA „Earth at Night”, prin Cesium ion)
let nightLayer = null;
if (C.HAS_TERRAIN) {
  // (dacă imaginea nu e adăugată în contul Cesium, stratul se scoate fără să deranjeze jocul)
  try {
    nightLayer = Cesium.ImageryLayer.fromProviderAsync(Cesium.IonImageryProvider.fromAssetId(3812)); nightLayer.dayAlpha = 0; nightLayer.nightAlpha = 1; nightLayer.brightness = 1.6;
    nightLayer.errorEvent.addEventListener(() => { viewer.imageryLayers.remove(nightLayer, true); nightLayer = null; });
    viewer.imageryLayers.add(nightLayer);
  } catch (e) { nightLayer = null; }
}

// ceață / vizibilitate (efect pe tot ecranul, după distanța fiecărui punct)
const W = { vis: 90000, skyFog: 0, color: new Cesium.Cartesian3(.75, .82, .9), rain: 0, base: 0, top: 0, ground: 0, overcast: false };
const fogStage = scene.postProcessStages.add(new Cesium.PostProcessStage({
  fragmentShader: `
    uniform sampler2D colorTexture; uniform sampler2D depthTexture;
    uniform float visibility; uniform float skyFog; uniform vec3 fogColor;
    in vec2 v_textureCoordinates;
    void main() {
      vec4 col = texture(colorTexture, v_textureCoordinates);
      float depth = czm_readDepth(depthTexture, v_textureCoordinates);
      float f;
      if (depth >= 1.0) f = skyFog;
      else { vec4 pe = czm_windowToEyeCoordinates(gl_FragCoord.xy, depth); f = 1.0 - exp(-3.0 * length(pe.xyz) / visibility); }
      out_FragColor = vec4(mix(col.rgb, fogColor, clamp(f, 0.0, 1.0)), col.a);
    }`,
  uniforms: { visibility: () => W.vis, skyFog: () => W.skyFog, fogColor: () => W.color }
}));
fogStage.enabled = false;
// ploaie (dâre pe ecran)
const rainStage = scene.postProcessStages.add(new Cesium.PostProcessStage({
  fragmentShader: `
    uniform sampler2D colorTexture; uniform float intensity;
    in vec2 v_textureCoordinates;
    float hash(float x) { return fract(sin(x * 133.3) * 13.13); }
    void main() {
      float time = czm_frameNumber / 60.0;
      vec2 res = czm_viewport.zw;
      vec2 uv = (gl_FragCoord.xy * 2.0 - res.xy) / min(res.x, res.y);
      vec3 c = vec3(.6, .7, .8);
      float a = -.25, si = sin(a), co = cos(a);
      uv *= mat2(co, -si, si, co);
      uv *= length(uv + vec2(0, 4.9)) * .3 + 1.0;
      float v = 1.0 - sin(hash(floor(uv.x * 100.0)) * 2.0);
      float b = clamp(abs(sin(20.0 * time * v + uv.y * (5.0 / (2.0 + v)))) - .95, 0.0, 1.0) * 20.0;
      c *= v * b;
      vec4 col = texture(colorTexture, v_textureCoordinates);
      out_FragColor = vec4(col.rgb * (1.0 - .12 * intensity) + c * .45 * intensity, 1.0);
    }`,
  uniforms: { intensity: () => W.rain }
}));
rainStage.enabled = false;
// stratul de nori (cer acoperit): fața de jos gri, fața de sus albă
let deck = [];
function buildDeck(baseE, topE) {
  deck.forEach(p => scene.primitives.remove(p)); deck = [];
  [[baseE, '#7f8890'], [topE, '#f2f4f6']].forEach(([h, col]) => deck.push(scene.primitives.add(new Cesium.Primitive({
    geometryInstances: new Cesium.GeometryInstance({
      geometry: new Cesium.RectangleGeometry({ rectangle: Cesium.Rectangle.fromDegrees(18.5, 42.5, 31.5, 49.5), height: h, vertexFormat: Cesium.PerInstanceColorAppearance.FLAT_VERTEX_FORMAT }),
      attributes: { color: Cesium.ColorGeometryInstanceAttribute.fromColor(Cesium.Color.fromCssColorString(col)) }
    }),
    appearance: new Cesium.PerInstanceColorAppearance({ flat: true }), asynchronous: false
  }))));
}
function applyWeather(ap) {
  const g = ap.elev + C.GEOID; W.ground = ap.elev;
  W.overcast = ENV.weather === 'innorat' || ENV.weather === 'ploaie';
  if (W.overcast) { W.base = ap.elev + (ENV.weather === 'ploaie' ? 450 : 750); W.top = W.base + 800; buildDeck(W.base + C.GEOID, W.top + C.GEOID); }
  else { deck.forEach(p => scene.primitives.remove(p)); deck = []; }
  rainStage.enabled = ENV.weather === 'ploaie'; W.rain = ENV.weather === 'ploaie' ? 1 : 0;
  if (ENV.weather === 'ploaie') { ENV.gust = true; ENV.windKt = Math.max(ENV.windKt, 12); }
  ENV.cloudBase = W.overcast ? Math.round(W.base) : 2400;
}
function updateWeather() {
  const h = G.ell - C.GEOID, sun = smooth(-8, 8, sunNow());
  let vis = 90000, sky = 0, col = [.75, .82, .9];
  if (W.overcast) {
    if (h < W.base) { vis = ENV.weather === 'ploaie' ? 3500 : 15000; sky = .9; col = [.55, .58, .62]; }
    else if (h < W.top) { vis = 60; sky = 1; col = [.82, .84, .87]; }
    else { vis = 120000; sky = 0; }
  } else if (ENV.weather === 'ceata') {
    const k = smooth(W.ground + 120, W.ground + 420, h);
    vis = lerp(450, 60000, k); sky = 1 - k; col = [.78, .8, .82];
  } else if (ENV.weather === 'cumulus') vis = 70000;
  W.vis = vis; W.skyFog = sky * (.6 + .4 * sun);
  W.color = new Cesium.Cartesian3(col[0] * (.08 + .92 * sun), col[1] * (.08 + .92 * sun), col[2] * (.1 + .9 * sun));
  fogStage.enabled = vis < 60000 || sky > 0;
  scene.skyAtmosphere.brightnessShift = W.overcast && h < W.base ? -.35 : 0;
  scene.skyAtmosphere.saturationShift = W.overcast && h < W.base ? -.6 : 0;
  W.lowVis = vis < 5000;
  if (nightLayer) nightLayer.show = sun < .6;
  // noaptea avioanele nu mai sunt luminate de soare (doar de luminile lor)
  const lk = .12 + .88 * sun, lc = new Cesium.Cartesian3(lk, lk, lk * (sun < .5 ? 1.15 : 1));
  [C.MODELS, TOW && TOW.models, TGT && TGT.models].forEach(m => { if (m) { m.body.lightColor = lc; if (m.gear) m.gear.lightColor = lc; } });
}

/* =====================================================================
 * 2. MUNȚII: ASCENDENȚĂ DE PANTĂ, RAFALE ȘI TURBULENȚĂ ÎN SPATELE CRESTELOR
 * ===================================================================== */
const RG = { n: 0, gx: 0, gz: 0, rough: 0, ridge: 0 };
const noise3 = (t, p) => Math.sin(t * 1.7 + p) * .5 + Math.sin(t * 3.3 + p * 2.1) * .3 + Math.sin(t * .63 + p * 3.7) * .45;
HX.wind = function () {
  if (--RG.n <= 0) {
    RG.n = 10;
    const lat = G.lat * D2R, lon = G.lon * D2R, d = 300 / 6371000, dl = d / Math.cos(lat), h0 = G.terrainF ?? 0;
    const hE = C.terrainAt(lon + dl, lat, h0), hW = C.terrainAt(lon - dl, lat, h0), hN = C.terrainAt(lon, lat + d, h0), hS = C.terrainAt(lon, lat - d, h0);
    RG.gx = clamp((hE - hW) / 600, -1, 1); RG.gz = clamp((hS - hN) / 600, -1, 1); RG.rough = Math.hypot(RG.gx, RG.gz);
  }
  const wx = G.wind.x, wz = G.wind.z, ws = Math.hypot(wx, wz);
  if (ws < .5) { RG.ridge = 0; return; }
  // vântul care urcă panta muntelui ridică aerul; în spatele crestei coboară și e turbulent
  const up = wx * RG.gx + wz * RG.gz;
  RG.ridge = clamp(up, -6, 7) * Math.exp(-Math.max(0, G.agl - 60) / 450);
  const t = S.simT, a = (ws * .05 + Math.max(0, -up) * .55 + RG.rough * ws * .12) * Math.exp(-G.agl / 1300);
  G.wind.x += a * .6 * noise3(t, 2); G.wind.z += a * .6 * noise3(t, 5);
  G.wind.y += RG.ridge + a * noise3(t * 1.3, 9);
};

/* =====================================================================
 * 3. LUMINI: BALIZAJUL PISTELOR, RAMPA DE APROPIERE, PAPI ȘI LUMINILE AVIONULUI
 * ===================================================================== */
const DOT = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'); const g = x.createRadialGradient(16, 16, 0, 16, 16, 16); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.25, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); return c.toDataURL(); })();
const COL = { white: Cesium.Color.fromCssColorString('#fff8e6'), green: Cesium.Color.fromCssColorString('#46ff7a'), red: Cesium.Color.fromCssColorString('#ff3b30'), yellow: Cesium.Color.fromCssColorString('#ffd23d'), blue: Cesium.Color.fromCssColorString('#4aa3ff') };
let rwyBB = null, nightLights = [], papis = [], rabbits = [], lightsOn = null;
function buildAirportLights(lat0, lon0) {
  if (rwyBB) scene.primitives.remove(rwyBB);
  rwyBB = scene.primitives.add(new Cesium.BillboardCollection({ scene }));
  nightLights = []; papis = []; rabbits = []; lightsOn = null;
  for (const ap of AIRPORTS) if (C.haversine(lat0, lon0, ap.lat, ap.lon) < 80000) for (const r of ap.rwys) addRunwayLights(ap, r);
}
function addRunwayLights(ap, r) {
  const kx = 111320 * Math.cos(r.lat1 * D2R), ky = 111320;
  const dE = (r.lon2 - r.lon1) * kx, dN = (r.lat2 - r.lat1) * ky, L = Math.hypot(dE, dN), uE = dE / L, uN = dN / L;
  const pE = uN, pN = -uE; // spre dreapta, privind de la capătul 1 spre 2
  const at = (s, o) => [r.lon1 + (uE * s + pE * o) / kx, r.lat1 + (uN * s + pN * o) / ky];
  const add = (ll, color, scale, night) => {
    const b = rwyBB.add({ position: Cesium.Cartesian3.fromDegrees(ll[0], ll[1], .5), heightReference: Cesium.HeightReference.RELATIVE_TO_GROUND, image: DOT, color, scale: scale || .5,
      scaleByDistance: new Cesium.NearFarScalar(150, 1, 18000, .2), translucencyByDistance: new Cesium.NearFarScalar(20000, 1, 45000, 0) });
    if (night !== false) { nightLights.push(b); b.show = false; }
    return b;
  };
  const hard = r.hard || ap.type !== 'small', w2 = r.wid / 2 + 1;
  for (let s = 0; s <= L + .1; s += 60) { const cz = s > L - 600 || s < 600 ? COL.yellow : COL.white; add(at(s, w2), cz); add(at(s, -w2), cz); }
  for (let o = -r.wid / 2; o <= r.wid / 2; o += 3) { add(at(0, o), COL.green, .45); add(at(L, o), COL.green, .45); add(at(4, o), COL.red, .4); add(at(L - 4, o), COL.red, .4); }
  if (hard && L >= 1800) for (let s = 30; s < L; s += 30) add(at(s, 0), s > L - 900 || s < 900 ? COL.red : COL.white, .3);
  if (!hard) return;
  // rampa de apropiere și luminile care „aleargă” spre pistă (doar la aeroporturile mari și medii)
  [[0, -1], [L, 1]].forEach(([s0, sg]) => {
    if (ap.type !== 'small') {
      const seq = [];
      for (let k = 30; k <= 900; k += 30) { for (const o of [-1.5, 0, 1.5]) add(at(s0 + sg * k, o), COL.white, .4); seq.push(at(s0 + sg * k, 0)); }
      for (let o = -15; o <= 15; o += 2) add(at(s0 + sg * 300, o), COL.white, .4);
      const run = seq.reverse().map(ll => add(ll, COL.white, 1.2, false));
      run.forEach(b => b.show = false); rabbits.push(run);
    }
    // PAPI: 4 lumini pe stânga pistei, la 300 m de prag; unghiuri de la interior spre exterior 3,5° / 3,17° / 2,83° / 2,5°
    const left = sg < 0 ? -1 : 1, lights = [], ang = [3.5, 3.1667, 2.8333, 2.5];
    for (let i = 0; i < 4; i++) lights.push(add(at(s0 - sg * 300, left * (r.wid / 2 + 15 + 9 * i)), COL.red, .9, false));
    const ll = at(s0 - sg * 300, left * (r.wid / 2 + 25));
    papis.push({ lights, ang, ll, h: null, ap, appE: -sg * uE * -1, appN: -sg * uN * -1, dirE: uE * -sg, dirN: uN * -sg });
  });
}
function updateAirportLights() {
  const sun = sunNow(), on = sun < 3 || W.lowVis;
  if (on !== lightsOn) { nightLights.forEach(b => b.show = on); lightsOn = on; }
  // luminile secvențiale („iepurele”), de două ori pe secundă
  const ph = (performance.now() / 500) % 1;
  rabbits.forEach(run => { const k = Math.floor(ph * run.length); run.forEach((b, i) => b.show = on && i === k); });
  // PAPI: fiecare lumină e albă dacă ești deasupra unghiului ei, altfel roșie
  if (!papis.length) return;
  const pe = C.localToECEF(S.pos);
  for (const p of papis) {
    const ph = exactHeight(p.ap.id + p.ll.join(), p.ll[0], p.ll[1], p.ap.elev + C.GEOID, thrCache);
    const base = Cesium.Cartesian3.fromDegrees(p.ll[0], p.ll[1], ph + 1);
    const dv = Cesium.Cartesian3.subtract(pe, base, new Cesium.Cartesian3()), dist = Cesium.Cartesian3.magnitude(dv);
    if (dist > 20000) continue;
    const up = Cesium.Cartesian3.normalize(base, new Cesium.Cartesian3());
    const enu = Cesium.Transforms.eastNorthUpToFixedFrame(base);
    const east = Cesium.Matrix4.getColumn(enu, 0, new Cesium.Cartesian4()), north = Cesium.Matrix4.getColumn(enu, 1, new Cesium.Cartesian4());
    const vE = dv.x * east.x + dv.y * east.y + dv.z * east.z, vN = dv.x * north.x + dv.y * north.y + dv.z * north.z;
    const inFront = -(vE * p.dirE + vN * p.dirN) > 0; // avionul vine dinspre zona de apropiere
    const elev = Math.asin(Cesium.Cartesian3.dot(dv, up) / dist) / D2R;
    p.lights.forEach((b, i) => { b.show = inFront; b.color = elev > p.ang[i] ? COL.white : COL.red; });
  }
}
// luminile avionului: navigație (roșu stânga, verde dreapta, alb coadă), girofar, stroboscoape, far de aterizare
let acL = null, acLights = [];
function buildAircraftLights() {
  if (acL) scene.primitives.remove(acL);
  acL = scene.primitives.add(new Cesium.PointPrimitiveCollection()); acLights = [];
  const AC = C.AC; if (AC.cat === 'planor') return;
  const g = AC.geo, w = g.wing, half = AC.b / 2;
  const ty = w.y + half * Math.tan((w.dih || 0) * D2R), tz = w.z + half * Math.tan((w.sweep || 0) * D2R) + w.ct * .3;
  const f = g.fus, tail = f.zN + f.L + .05, add = (b, color, kind) => acLights.push({ b: new V3(...b), kind, p: acL.add({ color, pixelSize: 5 }) });
  add([half + .05, ty, tz], COL.green, 'nav'); add([-half - .05, ty, tz], COL.red, 'nav'); add([0, (f.tailUp || 0) * .9, tail], COL.white, 'nav');
  add([0, f.R * f.sy + .08, 0], COL.red, 'beacon'); add([0, -f.R * f.sy - .08, f.zN + f.L * .45], COL.red, 'beacon');
  add([half, ty, tz - .15], COL.white, 'strobe'); add([-half, ty, tz - .15], COL.white, 'strobe');
  add([0, -f.R * .6, f.zN + f.L * .15], COL.white, 'landing');
}
function updateAircraftLights() {
  if (!acL || S.crashed) { if (acL) acL.show = !S.crashed; return; }
  acL.show = true;
  const night = sunNow() < 2 || W.lowVis, t = performance.now() / 1000, eng = C.AC.engine && S.N > .02;
  for (const L of acLights) {
    const pw = L.b.clone().applyQuaternion(S.q).add(S.pos);
    L.p.position = C.localToECEF(pw);
    let on = true, size = night ? 7 : 4;
    if (L.kind === 'beacon') { on = eng && (t % 1.1) < .12; size = night ? 9 : 6; }
    if (L.kind === 'strobe') { const k = t % 1.25; on = !S.onGround && (k < .05 || (k > .14 && k < .19)); size = night ? 11 : 8; }
    if (L.kind === 'landing') { on = night && (S.gearPos > .5 || S.onGround) && G.agl < 900; size = 13; }
    L.p.show = on; L.p.pixelSize = size;
  }
}

/* =====================================================================
 * 4. ILS (LOCALIZER ȘI PANTA DE COBORÂRE 3°)
 * ===================================================================== */
const thrCache = {};
function exactHeight(key, lon, lat, guess, store) {
  if (store[key] && !store[key].guess) return store[key].h;
  if (!store[key]) {
    store[key] = { h: guess, guess: true };
    if (C.HAS_TERRAIN) Cesium.sampleTerrainMostDetailed(viewer.terrainProvider, [Cesium.Cartographic.fromDegrees(lon, lat)])
      .then(r => { if (isFinite(r[0].height)) store[key] = { h: r[0].height }; }).catch(() => {});
    else store[key] = { h: 0 };
  }
  return store[key].h;
}
let ILS = null, ilsT = 0;
function computeILS() {
  const [la, lo] = C.planeLatLon(); let best = null;
  for (const ap of AIRPORTS) {
    if (ap.type === 'small' || C.haversine(la, lo, ap.lat, ap.lon) > 36000) continue;
    for (const r of ap.rwys) {
      if (!r.hard || r.len < 1500) continue;
      for (const end of [0, 1]) {
        const t = end ? [r.lon2, r.lat2] : [r.lon1, r.lat1], o = end ? [r.lon1, r.lat1] : [r.lon2, r.lat2];
        const kx = 111320 * Math.cos(t[1] * D2R);
        const dE = (o[0] - t[0]) * kx, dN = (o[1] - t[1]) * 111320, L = Math.hypot(dE, dN), uE = dE / L, uN = dN / L;
        const pE = (lo - t[0]) * kx, pN = (la - t[1]) * 111320;
        const along = -(pE * uE + pN * uN);
        if (along < -L * .4 || along > 34000) continue;
        const cross = pE * uN - pN * uE;
        const loc = Math.atan2(cross, along + L) / D2R;
        if (Math.abs(loc) > 30) continue;
        const course = (Math.atan2(uE, uN) / D2R + 360) % 360;
        if (Math.abs(wrap180(course - headingDeg())) > 90) continue;
        if (!best || Math.abs(loc) < Math.abs(best.loc)) best = { ap, r, name: end ? r.he : r.le, t, along, cross, loc, course, L };
      }
    }
  }
  if (!best) return null;
  const thrH = exactHeight(best.ap.id + best.name, best.t[0], best.t[1], best.ap.elev + C.GEOID, thrCache);
  const hAbove = (G.ell + Math.min(...C.AC.gear.points.map(p => p.y))) - thrH;
  const gsDist = Math.max(30, best.along + 300);
  best.gs = Math.atan2(hAbove, gsDist) / D2R - 3; // + = deasupra pantei
  best.hAbove = hAbove;
  return best;
}
HX.drawAttExtra = function (c) {
  if (!ILS || ILS.along > 30000) return;
  const W2 = 236;
  c.save(); c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(46, 202, 144, 14); c.fillRect(214, 46, 14, 144);
  c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 1.5;
  for (const k of [-2, -1, 1, 2]) { c.beginPath(); c.arc(118 + k * 30, 209, 3, 0, 7); c.stroke(); c.beginPath(); c.arc(221, 118 + k * 30, 3, 0, 7); c.stroke(); }
  c.fillStyle = '#ff5fe0';
  const lx = 118 + clamp(-ILS.loc / 1.25, -2.3, 2.3) * 30, gy = 118 + clamp(ILS.gs / .35, -2.3, 2.3) * 30;
  c.beginPath(); c.moveTo(lx, 202); c.lineTo(lx + 7, 209); c.lineTo(lx, 216); c.lineTo(lx - 7, 209); c.fill();
  if (ILS.along > -100) { c.beginPath(); c.moveTo(214, gy); c.lineTo(221, gy - 7); c.lineTo(228, gy); c.lineTo(221, gy + 7); c.fill(); }
  c.restore();
};

/* =====================================================================
 * 5. PILOT AUTOMAT ȘI AUTOMANETĂ
 * ===================================================================== */
const AP = { on: false, at: false, app: false, hdg: 0, alt: 3000, vs: 0, spd: 120, lat: 'HDG', vert: 'ALT', lastKt: 0 };
const apEl = document.createElement('div'); apEl.id = 'ap'; apEl.className = 'hud glass'; apEl.hidden = true;
apEl.innerHTML = `
  <button class="apb" data-a="ap">AP</button>
  <span class="apg"><button data-a="hdg-">−</button><span><i>HDG</i><b id="apHdg">000</b></span><button data-a="hdg+">+</button></span>
  <span class="apg"><button data-a="alt-">−</button><span><i>ALT</i><b id="apAlt">3000</b></span><button data-a="alt+">+</button></span>
  <span class="apg"><button data-a="vs-">−</button><span><i>V/S</i><b id="apVs">0</b></span><button data-a="vs+">+</button></span>
  <span class="apg"><button data-a="spd-">−</button><span><i>SPD</i><b id="apSpd">120</b></span><button data-a="spd+">+</button></span>
  <button class="apb" data-a="at">A/THR</button><button class="apb" data-a="app">APP</button>
  <span id="apFma"></span>`;
document.body.appendChild(apEl);
const apUnitAlt = () => C.metric() ? 'm' : 'ft';
function apEngage(on) {
  if (on && (S.frozen || S.crashed)) return;
  if (on && C.AC.cat === 'planor') { C.showMsg('Planorul nu are pilot automat', '', 2000); return; }
  if (on && !AP.on) {
    AP.hdg = Math.round(headingDeg()); AP.alt = Math.round(altMSL() * FT / 100) * 100; AP.vs = 0; AP.lat = 'HDG'; AP.vert = 'ALT';
    if (!AP.at) AP.spd = Math.round(S.ias * KT / 5) * 5;
  }
  if (!on && AP.on) apBeep();
  AP.on = on; S.apOn = on; if (!on) AP.app = false;
}
function apBeep() { // „cavaleria” la decuplare: trei bipuri
  const A = C.AU; if (!A || !C.soundOn) return;
  const t = A.ctx.currentTime, o = A.ctx.createOscillator(), g = A.ctx.createGain();
  o.type = 'square'; o.frequency.value = 880; o.connect(g); g.connect(A.master); g.gain.value = 0;
  for (let i = 0; i < 3; i++) { g.gain.setValueAtTime(.06, t + i * .22); g.gain.setValueAtTime(0, t + i * .22 + .14); }
  o.start(t); o.stop(t + .8);
}
apEl.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const a = b.dataset.a;
  const step = C.AC.cat === 'mic' ? 100 : 500;
  if (a === 'ap') apEngage(!AP.on);
  else if (a === 'at') { AP.at = !AP.at; AP.thrBase = undefined; AP.lastKt = 0; if (AP.at) AP.spd = Math.round(S.ias * KT / 5) * 5; }
  else if (a === 'app') { AP.app = !AP.app; if (AP.app && !AP.on) apEngage(true); }
  else if (a === 'hdg-' || a === 'hdg+') { AP.hdg = (AP.hdg + (a.endsWith('+') ? 5 : -5) + 360) % 360; if (AP.lat === 'LOC') AP.lat = 'HDG'; }
  else if (a === 'alt-' || a === 'alt+') AP.alt = Math.max(0, AP.alt + (a.endsWith('+') ? step : -step));
  else if (a === 'vs-' || a === 'vs+') { AP.vs += a.endsWith('+') ? 100 : -100; AP.vert = AP.vs ? 'VS' : 'ALT'; }
  else if (a === 'spd-' || a === 'spd+') AP.spd = Math.max(40, AP.spd + (a.endsWith('+') ? 5 : -5));
  b.blur();
});
function apUI() {
  apEl.hidden = !C.started || S.crashed || S.frozen || C.AC.cat === 'planor';
  if (apEl.hidden) return;
  $('apHdg').textContent = String(AP.hdg).padStart(3, '0'); $('apAlt').textContent = AP.alt; $('apVs').textContent = (AP.vs > 0 ? '+' : '') + AP.vs; $('apSpd').textContent = AP.spd;
  apEl.querySelector('[data-a=ap]').classList.toggle('on', AP.on);
  apEl.querySelector('[data-a=at]').classList.toggle('on', AP.at);
  apEl.querySelector('[data-a=app]').classList.toggle('on', AP.app);
  $('apFma').textContent = (AP.at ? 'SPEED ' : '') + (AP.on ? `${AP.lat} · ${AP.vert}` : '') + (AP.app && AP.lat !== 'LOC' ? ' · LOC arm' : '') + (AP.app && AP.vert !== 'GS' ? ' · G/S arm' : '');
}
HX.afterInput = function (dt) {
  if (S.crashed) return;
  const AC = C.AC;
  // mișcarea manșei decuplează pilotul automat (ca în realitate)
  if (AP.on && (keys.ArrowUp || keys.ArrowDown || keys.ArrowLeft || keys.ArrowRight)) { apEngage(false); C.showMsg('Pilot automat decuplat', 'Ai mișcat manșa.', 2500); }
  const kt = S.ias * KT, e = att(), pitch = e.x / D2R, bank = -e.z / D2R, hdg = headingDeg();
  const V = Math.max(S.vel.length(), 15), gam = Math.asin(clamp(S.vel.y / V, -1, 1)) / D2R;
  const p = -S.w.z / D2R, q = S.w.x / D2R;
  if (AP.at && AC.engine) {
    // ca la o automanetă reală: din diferența de viteză alege o accelerație dorită,
    // apoi mișcă maneta până când avionul accelerează exact atât (merge bine și cu motoarele lente de jet)
    const raw = AP.lastKt ? (kt - AP.lastKt) / Math.max(dt, 1e-3) : 0; AP.lastKt = kt;
    AP.accel = (AP.accel || 0) + (raw - (AP.accel || 0)) * (1 - Math.exp(-dt / .8)); // kt/s, netezită
    const max = AC.engine.Tab ? .88 : 1, jet = AC.engine.type === 'jet', err = AP.spd - kt;
    const accCmd = clamp(err * .08, -1.5, 1.5);
    S.thr = clamp(S.thr + (accCmd - AP.accel) * (jet ? .05 : .12) * dt, jet ? 0 : .05, max);
    if (ILS && AP.vert === 'GS' && ILS.hAbove < 9) { S.thr = 0; AP.at = false; C.showMsg('RETARD', 'Automaneta a redus motorul. Rotunjește și aterizează.', 3000); }
  }
  if (!AP.on) return;
  if (S.onGround) { apEngage(false); return; }
  // moduri: LOC/GS se prind singure când APP e armat și ești aproape de fascicul
  if (AP.app && ILS && ILS.along > 0) {
    if (AP.lat !== 'LOC' && Math.abs(ILS.loc) < 2.5) AP.lat = 'LOC';
    if (AP.lat === 'LOC' && AP.vert !== 'GS' && Math.abs(ILS.gs) < .25) AP.vert = 'GS';
  }
  const minH = AC.cat === 'comercial' ? 45 : 60; // minimele: sub ~150–200 ft aterizezi manual
  if (AP.vert === 'GS' && ILS && ILS.hAbove < minH) { apEngage(false); C.showMsg('MINIME', 'Pilotul automat s-a decuplat. Aterizează manual.', 3500); return; }
  // lateral
  let bankCmd;
  if (AP.lat === 'LOC' && ILS) { const want = ILS.course + clamp(-ILS.loc * 7, -30, 30); bankCmd = clamp(wrap180(want - trackDeg()) * 1.4, -20, 20); }
  else bankCmd = clamp(wrap180(AP.hdg - hdg) * 1.2, -25, 25);
  const fbw = AC.ctl.fbw, pmax = fbw === 'fighter' ? AC.ctl.pmax : fbw === 'airbus' ? 15 : fbw === 'boeing' ? 18 : AC.aero.roll * clamp(S.ias / (AC.aero.rollRef / KT), .3, 1.5);
  const want = clamp((bankCmd - bank) * .6, -8, 8);
  inp.roll = clamp(fbw ? want / pmax : (want + (want - p) * .8) / pmax, -1, 1);
  inp.yaw = clamp(S.beta / D2R * .2, -1, 1);
  // vertical
  const altFt = altMSL() * FT, vsMax = AC.cat === 'mic' ? 500 : AC.cat === 'militar' && fbw ? 4000 : 2000;
  let vsCmd;
  if (AP.vert === 'GS' && ILS) vsCmd = -V * Math.sin(3 * D2R) * FPM - ILS.gs * 1600;
  else if (AP.vert === 'VS') { vsCmd = AP.vs; if ((AP.vs > 0 && altFt >= AP.alt - 50) || (AP.vs < 0 && altFt <= AP.alt + 50)) { AP.vert = 'ALT'; AP.vs = 0; } }
  else vsCmd = clamp((AP.alt - altFt) * 3, -vsMax, vsMax);
  // protecție de viteză: dacă în urcare viteza scade mult sub cea aleasă, urcă mai încet
  const vRef = AP.at ? AP.spd : (AC.speeds.vapp * 1.15);
  if (vsCmd > 0 && AP.vert !== 'GS') vsCmd *= clamp((kt - (vRef - 15)) / 10, 0, 1);
  const gCmd = Math.asin(clamp(vsCmd / FPM / V, -.35, .35)) / D2R;
  if (fbw) {
    const nmax = fbw === 'fighter' ? AC.ctl.nmaxC : 2.5;
    inp.pitch = clamp(V * .5 * (gCmd - gam) * D2R / 9.81 / (nmax - 1), -.25, .3);
  } else {
    const tCmd = gCmd + S.alpha / D2R;
    let c = (tCmd - pitch) * .07 - q * .09;
    c = clamp(c, -.5, .5);
    S.trim = clamp(S.trim + c * .35 * dt, -1, 1); // servomotorul de trim preia efortul
    inp.pitch = c;
  }
};

/* =====================================================================
 * 6. COMBUSTIBIL
 * ===================================================================== */
let fuelWarned = 0;
function burnFuel(dt) {
  const E = C.AC.engine; if (!E || !S.fuelCap || S.crashed) return;
  let ff; // kg/s
  if (E.type === 'jet') { const f = clamp((S.N - .18) / .82, .04, 1); ff = (E.Tdry * f * (E.Tab ? .08 : .058) + (E.Tab ? (E.Tab - E.Tdry) * S.ab * .2 : 0)) / 3600; }
  else ff = (E.snd === 'turboprop' ? .3 : .26) * E.P / 1000 * clamp(S.N, .03, 1) / 3600;
  S.ff = ff;
  S.fuel = Math.max(0, S.fuel - ff * dt);
  S.mass = S.massBase + S.fuel;
  const k = S.mass / C.AC.mass; S.I = C.AC.I.map(v => v * k);
  if (S.fuel < S.fuelCap * .1 && fuelWarned < 1) { fuelWarned = 1; C.showMsg('Combustibil puțin', 'Mai ai sub 10% în rezervoare. Caută un aeroport.', 5000); }
  if (S.fuel <= 0 && fuelWarned < 2) { fuelWarned = 2; C.showMsg('Motorul s-a oprit', 'Nu mai ai combustibil. Planează până la cel mai apropiat teren.', 7000); }
}
HX.navExtra = function () {
  let h = '';
  if (S.fuelCap) {
    const min = S.ff > 0 ? Math.round(S.fuel / S.ff / 60) : null;
    h += `<br><span class="muted">Combustibil ${Math.round(S.fuel)} kg${min !== null && min < 600 ? ` (≈ ${min >= 60 ? Math.floor(min / 60) + ' h ' + (min % 60) + ' min' : min + ' min'})` : ''} · masă ${Math.round(S.mass)} kg</span>`;
  }
  if (ILS && !S.onGround && ILS.along < 30000 && ILS.along > -500) h += `<br><span class="muted">ILS ${ILS.ap.icao} ${ILS.name} · ${(Math.max(0, ILS.along) / 1852).toFixed(1)} NM</span>`;
  if (Math.abs(RG.ridge) > .4 && G.agl < 900) h += `<br><span class="muted">${RG.ridge > 0 ? 'Ascendență de pantă' : 'Descendență (spatele crestei)'} ${RG.ridge > 0 ? '+' : ''}${RG.ridge.toFixed(1)} m/s</span>`;
  return h;
};

/* =====================================================================
 * 7. MISIUNI
 * ===================================================================== */
const MISSIONS = {
  liber: { name: 'Zbor liber', desc: 'Alegi tu avionul, aeroportul și vremea.' },
  tur: { name: 'Tur de pistă', desc: 'Decolezi, treci prin cele 5 porți ale turului de pistă (vânt de față, travers, vânt de spate, bază, finală) și aterizezi. Se notează altitudinea și aterizarea. Merge cu orice avion; recomandat Cessna 172 la Brașov.' },
  vant: { name: 'Aterizare cu vânt lateral', desc: 'Vânt de 18 kt cu rafale aproape perpendicular pe pistă. Ține axul cu aripa în vânt și palonierul opus, iar la contact aliniază botul cu pista. Se notează abaterea și unghiul la contact.' },
  planor: { name: 'Circuit de planor Ghimbav', desc: 'IS-28B2 la 1000 m deasupra Ghimbavului. Treci prin cilindrii de la Sânpetru și Prejmer folosind termicii de sub nori, apoi aterizezi înapoi la Ghimbav. Dacă nu ajungi, aterizezi „în teren”, ca în competiții.' },
  intercept: { name: 'Interceptare cu F-16', desc: 'Pleci în aer de la Baza 86 Fetești. Un avion nu răspunde la apeluri. Găsește-l (pătratul de pe ecran), apropie-te la sub 600 m și potrivește-i viteza 8 secunde.' },
  scurt: { name: 'Aterizare scurtă cu Wilga', desc: 'Aerodromul Măgura: 600 m de iarbă. Aterizează și oprește-te în cel mult 250 m de la prag, cu flaps 44° și viteză mică.' },
  remorcaj: { name: 'Remorcaj de planor', desc: 'IS-28B2 tras de un Wilga de pe pista de la Ghimbav. Ține planorul în spatele și puțin deasupra remorcherului, iar peste 500 m eliberează cablul (L). Dacă te abați prea mult, cablul se rupe.' }
};
let M = null; // misiunea curentă
let ringPL = null, cylEnts = [];
function clearMission() {
  if (ringPL) { scene.primitives.remove(ringPL); ringPL = null; }
  cylEnts.forEach(e => viewer.entities.remove(e)); cylEnts = [];
  if (TGT) { TGT.models.body.show = false; if (TGT.models.gear) TGT.models.gear.show = false; TGT.models.props.forEach(p => p.m.show = false); TGT = null; }
  if (M && MISSIONS[M.id] && MISSIONS[M.id].ext && MISSIONS[M.id].ext.clear) MISSIONS[M.id].ext.clear(M);
  M = null;
}
HX.cancelMission = () => { clearMission(); pendingMission = null; };
let pendingMission = null;
function ringPositions(cE, n, R) { // inel vertical în fața avionului, perpendicular pe direcția n (în coordonate ECEF)
  const up = Cesium.Cartesian3.normalize(cE, new Cesium.Cartesian3());
  const side = Cesium.Cartesian3.normalize(Cesium.Cartesian3.cross(n, up, new Cesium.Cartesian3()), new Cesium.Cartesian3());
  const pts = [];
  for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 2; const p = Cesium.Cartesian3.clone(cE); Cesium.Cartesian3.add(p, Cesium.Cartesian3.multiplyByScalar(side, Math.cos(a) * R, new Cesium.Cartesian3()), p); Cesium.Cartesian3.add(p, Cesium.Cartesian3.multiplyByScalar(up, Math.sin(a) * R, new Cesium.Cartesian3()), p); pts.push(p); }
  return pts;
}
function addGates(list, R) {
  ringPL = scene.primitives.add(new Cesium.PolylineCollection());
  list.forEach((g, i) => {
    g.R = R; g.line = ringPL.add({ positions: ringPositions(g.e, g.n, R), width: 6, material: Cesium.Material.fromType('PolylineGlow', { color: i === 0 ? Cesium.Color.LIME : Cesium.Color.YELLOW.withAlpha(.6), glowPower: .25 }) });
    const c = Cesium.Cartographic.fromCartesian(g.e); g.lat = c.latitude / D2R; g.lon = c.longitude / D2R; g.h = c.height;
  });
}
function localDirECEF(d) { const v = d.clone().applyMatrix4(C.R_L2E); return new Cesium.Cartesian3(v.x, v.y, v.z); }
// aeroporturile se caută după codul ICAO (codul intern din date poate fi altul, ex. Fetești = LR80)
const apByIcao = icao => AIRPORTS.find(a => a.icao === icao || a.id === icao);
function setRunwaySelection(icao, rwIdx) {
  C.selAp.value = apByIcao(icao).id; C.fillRunways();
  if (rwIdx !== undefined) C.selRw.value = rwIdx;
}
function launchMission(id) {
  clearMission();
  const mis = id;
  ENV.windRel = undefined;
  if (mis === 'planor' || mis === 'remorcaj') { C.selAc.value = 'is28'; setRunwaySelection('LRBV', '0:0'); $('selWx').value = 'cumulus'; $('selTime').value = 'zi'; C.selDest.value = ''; C.selWind.value = mis === 'planor' ? '5' : 'calm'; }
  if (mis === 'intercept') { C.selAc.value = 'f16'; setRunwaySelection('LRFT', '0:1'); C.selDest.value = ''; }
  if (mis === 'scurt') { C.selAc.value = 'wilga'; setRunwaySelection('LRCD', '0:0'); C.selDest.value = ''; C.selWind.value = 'calm'; }
  if (mis === 'vant') { C.selWind.value = '15g'; ENV.windRel = (Math.random() < .5 ? -1 : 1) * (70 + Math.random() * 20); }
  if (mis === 'tur') C.selDest.value = '';
  const ext = MISSIONS[mis] && MISSIONS[mis].ext;
  if (ext && ext.setup) ext.setup(MH);
  C.acInfo();
  pendingMission = mis;
  const mode = ext ? ext.mode : { tur: 'runway', vant: 'final', planor: 'air', intercept: 'air', scurt: 'final', remorcaj: 'tow' }[mis];
  C.startFlight(mode).then(() => { if (mis === 'vant') ENV.windKt = 18; });
}
// pornirea propriu-zisă a misiunii, după ce avionul a fost pus pe poziție
function initMission(ctx) {
  const id = pendingMission; pendingMission = null;
  if (!id || id === 'liber') return;
  M = { id, step: 0, t0: S.simT, gates: [], score: [], text: '', done: false };
  const AC = C.AC, A = ctx.A, dir = ctx.dir, right = new V3(-dir.z, 0, dir.x), left = right.clone().negate();
  if (id === 'tur') {
    const s = clamp(AC.speeds.vapp / 65, 1, 2.6), h = (AC.cat === 'comercial' || AC.cat === 'militar' ? 450 : 300);
    const loc = [
      [A.clone().addScaledVector(dir, ctx.rwLen + 900 * s).setY(A.y + h * .55), dir, 'urcare pe axul pistei'],
      [A.clone().addScaledVector(dir, ctx.rwLen + 900 * s).addScaledVector(left, 1300 * s).setY(A.y + h), left, 'virajul de travers'],
      [A.clone().addScaledVector(dir, ctx.rwLen * .5).addScaledVector(left, 1300 * s).setY(A.y + h), dir.clone().negate(), 'vânt de spate'],
      [A.clone().addScaledVector(dir, -1500 * s).addScaledVector(left, 1300 * s).setY(A.y + h * .75), right, 'bază'],
      [A.clone().addScaledVector(dir, -2000 * s).setY(A.y + 2000 * s * Math.tan(3 * D2R) + 10), dir, 'finală']
    ];
    M.gates = loc.map(([p, n, name]) => ({ e: C.localToECEF(p), n: localDirECEF(n), name, altLocal: p.y }));
    addGates(M.gates, 70 * s);
    M.rwy = { ap: ctx.ap, name: ctx.rwName };
  } else if (id === 'planor') {
    const tps = [apByIcao('LRSP'), apByIcao('RO-0011')].filter(Boolean);
    M.tps = tps.map(a => ({ lat: a.lat, lon: a.lon, name: a.short, R: 600 }));
    M.tps.forEach(t => cylEnts.push(viewer.entities.add({ position: Cesium.Cartesian3.fromDegrees(t.lon, t.lat, 1500), cylinder: { length: 3000, topRadius: t.R, bottomRadius: t.R, material: Cesium.Color.YELLOW.withAlpha(.12), outline: true, outlineColor: Cesium.Color.YELLOW.withAlpha(.6), numberOfVerticalLines: 12 } })));
    M.home = ctx.ap;
  } else if (id === 'intercept') {
    spawnTarget(ctx);
  } else if (id === 'scurt') {
    M.rwy = { ap: ctx.ap, name: ctx.rwName };
  } else if (id === 'vant') {
    M.rwy = { ap: ctx.ap, name: ctx.rwName };
  } else if (id === 'remorcaj') {
    M.text = 'Remorcaj: ține poziția în spatele Wilgăi.';
  } else if (MISSIONS[id] && MISSIONS[id].ext && MISSIONS[id].ext.init) MISSIONS[id].ext.init(ctx, M, MH);
}
function missionUpdate(dt) {
  if (!M || M.done || S.crashed) return;
  const t = S.simT - M.t0, mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  if (M.id === 'tur') {
    const g = M.gates[M.step];
    if (g) {
      const pe = C.localToECEF(S.pos), d = Cesium.Cartesian3.distance(pe, g.e);
      M.text = `Poarta ${M.step + 1}/5: ${g.name} · ${(d / 1000).toFixed(1)} km`;
      if (d < g.R * 1.3) {
        const dAlt = (G.ell - g.h); M.score.push(Math.abs(dAlt));
        g.line.material = Cesium.Material.fromType('PolylineGlow', { color: Cesium.Color.GRAY.withAlpha(.3), glowPower: .1 });
        M.step++; const nx = M.gates[M.step];
        if (nx) nx.line.material = Cesium.Material.fromType('PolylineGlow', { color: Cesium.Color.LIME, glowPower: .25 });
        C.showMsg(`Poarta ${M.step}/5 ✔`, `Abatere de altitudine ${Math.round(Math.abs(dAlt) * (C.metric() ? 1 : FT))} ${apUnitAlt()}.`, 2000);
      }
    } else M.text = `Aterizează pe ${M.rwy.ap.icao} ${M.rwy.name}.`;
  } else if (M.id === 'planor') {
    const [la, lo] = C.planeLatLon(), tp = M.tps[M.step];
    if (tp) {
      const d = C.haversine(la, lo, tp.lat, tp.lon);
      M.text = `Punct de întoarcere ${M.step + 1}/${M.tps.length}: ${tp.name} · ${(d / 1000).toFixed(1)} km · ${mmss(t)}`;
      if (d < tp.R) { M.step++; C.showMsg(`${tp.name} ✔`, M.step < M.tps.length ? 'Mergi la următorul punct.' : 'Întoarce-te și aterizează la Ghimbav.', 3000); }
    } else M.text = `Aterizează la Ghimbav · ${(C.haversine(la, lo, M.home.lat, M.home.lon) / 1000).toFixed(1)} km · ${mmss(t)}`;
  } else if (M.id === 'intercept' && TGT) {
    const d = TGT.pos.distanceTo(S.pos), dv = Math.abs(S.vel.length() - TGT.spd) * KT;
    M.text = `Țintă: ${(d / 1000).toFixed(1)} km · diferență de viteză ${Math.round(dv)} kt`;
    if (d < 600 && dv < 40) { M.hold = (M.hold || 0) + dt; M.text += ` · păstrează poziția ${Math.max(0, 8 - M.hold).toFixed(0)} s`; }
    else M.hold = 0;
    if (M.hold >= 8) finishMission(true, 'Interceptare reușită!', `În ${mmss(t)}. Ținta a fost identificată. Întoarce-te și aterizează la Fetești.`, { v: t, lower: true, fmt: mmss(t) });
  } else if (M.id === 'scurt') M.text = 'Aterizează și oprește-te în 250 m de la prag.';
  else if (M.id === 'vant') M.text = `Vânt lateral ${ENV.windKt} kt cu rafale. Aterizează pe ${M.rwy.ap.icao} ${M.rwy.name}.`;
  else if (M.id === 'remorcaj' && TOW) {
    if (TOW.attached) M.text = `Remorcaj · ${Math.round(G.agl)} m · eliberează peste 500 m (L)`;
  }
  const ext = MISSIONS[M.id] && MISSIONS[M.id].ext;
  if (ext && ext.update) { ext.update(dt, M, t, MH); if (M.done) return; }
  // oprirea pe pistă după aterizare încheie misiunile de aterizare
  if (M.landed && S.onGround && Math.hypot(S.vel.x, S.vel.z) < 1.5) {
    const L = M.landed, rr = L.ap ? C.runwayRelative(L.ap) : { along: 1e9, across: 99, on: false };
    if (ext && ext.stopped) ext.stopped(M, L, rr, MH);
    else if (M.id === 'scurt') { const stop = rr.along; finishMission(stop < 250, stop < 250 ? 'Aterizare scurtă reușită!' : 'Prea lung', `Oprit la ${Math.round(stop)} m de prag · ${L.rating}`, { v: stop, lower: true, fmt: `${Math.round(stop)} m` }); }
    else if (M.id === 'vant') finishMission(L.on && Math.abs(L.across) < 8, L.on ? 'Aterizare cu vânt lateral' : 'Ai ieșit de pe pistă', `${L.rating} · ${Math.abs(L.across).toFixed(1)} m de ax · botul la ${Math.abs(L.crab).toFixed(0)}° față de pistă la contact`, { v: Math.abs(L.across) + Math.abs(L.crab) / 2, lower: true, fmt: `${Math.abs(L.across).toFixed(1)} m · ${Math.abs(L.crab).toFixed(0)}°` });
    else if (M.id === 'tur') { const avg = M.score.length ? M.score.reduce((a, b) => a + b, 0) / M.score.length : 0; finishMission(M.step >= 5 && L.on, M.step >= 5 ? 'Tur de pistă complet' : 'Tur incomplet', `${M.step}/5 porți · abatere medie ${Math.round(avg * (C.metric() ? 1 : FT))} ${apUnitAlt()} · ${L.rating} · ${mmss(t)}`, { v: avg, lower: true, fmt: `${Math.round(avg * (C.metric() ? 1 : FT))} ${apUnitAlt()} · ${mmss(t)}` }); }
    else if (M.id === 'planor') { const home = L.ap && L.ap.id === M.home.id; finishMission(home && M.step >= M.tps.length, home && M.step >= M.tps.length ? 'Circuit încheiat!' : 'Aterizare în teren', `${M.step}/${M.tps.length} puncte · ${mmss(t)} · ${L.rating}`, { v: t, lower: true, fmt: mmss(t) }); }
  }
}
function finishMission(ok, title, text, score) { if (!M || M.done) return; M.done = true; M.text = (ok ? '✔ ' : '✘ ') + title; C.showMsg(title, text, 15000); if (HX.missionEnd) HX.missionEnd(M.id, ok, ok ? score : null); }
HX.touchdown = function (info) {
  if (!M || M.done) return;
  const vt = Math.atan2(S.vel.x, -S.vel.z) / D2R, crab = wrap180(headingDeg() - vt);
  M.landed = { ap: info.ap, rating: info.rating, on: info.rr && info.rr.on, across: info.rr ? info.rr.across : 99, crab, sink: info.sink };
  const ext = MISSIONS[M.id] && MISSIONS[M.id].ext; if (ext && ext.touchdown) ext.touchdown(M, info, MH);
};
HX.nav = function () {
  if (!M || M.done) return null;
  if (M.id === 'tur' && M.gates[M.step]) { const g = M.gates[M.step]; return { lat: g.lat, lon: g.lon, text: `<span class="mis">${M.text}</span>` }; }
  if (M.id === 'planor') { const tp = M.tps[M.step] || { lat: M.home.lat, lon: M.home.lon }; return { lat: tp.lat, lon: tp.lon, text: `<span class="mis">${M.text}</span>` }; }
  if (M.id === 'intercept' && TGT) { const c = C.localToCarto(TGT.pos); return { lat: c.latitude / D2R, lon: c.longitude / D2R, text: `<span class="mis">${M.text}</span>` }; }
  const ext = MISSIONS[M.id] && MISSIONS[M.id].ext;
  if (ext && ext.nav) { const n = ext.nav(M); if (n) return { lat: n.lat, lon: n.lon, text: `<span class="mis">${M.text}</span>` }; }
  return M.text ? { lat: G.lat, lon: G.lon, text: `<span class="mis">${M.text}</span>` } : null;
};

// ținta interceptării: un avion de linie care zboară drept, fără să răspundă
let TGT = null;
async function spawnTarget(ctx) {
  const def = FLEET.find(a => a.id === 'b738');
  const models = await C.getModels(def);
  const hdg0 = Math.random() * 360, start = S.pos.clone();
  const brg = (hdg0 + 70) * D2R, dist = 28000;
  const pos = start.clone().add(new V3(Math.sin(brg) * dist, 0, -Math.cos(brg) * dist)); pos.y = S.pos.y + 1200 + Math.random() * 1500;
  const th = ((Math.atan2(start.x - pos.x, -(start.z - pos.z)) / D2R) + 360 + 50) % 360; // traversează prin fața ta
  TGT = { models, pos, hdg: th * D2R, spd: 250 / KT };
  models.body.show = true; if (models.gear) models.gear.show = false;
}
function updateTarget(dt) {
  if (!TGT) return;
  TGT.pos.x += Math.sin(TGT.hdg) * TGT.spd * dt; TGT.pos.z += -Math.cos(TGT.hdg) * TGT.spd * dt;
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(.03, -TGT.hdg, 0, 'YXZ'));
  TGT.models.body.modelMatrix = C.modelMatrix(TGT.pos, q);
}

/* =====================================================================
 * 8. REMORCAJ DE PLANOR CU WILGA
 * ===================================================================== */
let TOW = null, ropePL = null;
const ROPE = 40;
async function spawnTug(ctx) {
  const def = FLEET.find(a => a.id === 'wilga');
  const models = await C.getModels(def);
  const pos = S.pos.clone().addScaledVector(ctx.dir, ROPE + 9); pos.y = S.pos.y + .9;
  TOW = { models, def, pos, hdg: ctx.hdg, spd: 0, vs: 0, bank: 0, pitch: 9 * D2R, phase: 'wait', t: 0, attached: true, groundY: pos.y, lastL: null, propA: 0 };
  models.body.show = true; if (models.gear) models.gear.show = true; models.props.forEach(p => p.m.show = true);
  if (!ropePL) ropePL = scene.primitives.add(new Cesium.PolylineCollection());
  ropePL.removeAll(); TOW.rope = ropePL.add({ positions: [new Cesium.Cartesian3(), new Cesium.Cartesian3(1, 1, 1)], width: 2, material: Cesium.Material.fromType('Color', { color: Cesium.Color.fromCssColorString('#222') }) });
}
function tugHook() { const q = tugQ(); return new V3(0, -.3, 4.2).applyQuaternion(q).add(TOW.pos); }
function tugQ() { return new THREE.Quaternion().setFromEuler(new THREE.Euler(TOW.pitch, -TOW.hdg, -TOW.bank, 'YXZ')); }
const gliderHookB = () => new V3(0, -.15, C.AC.geo.fus.zN + .35);
function updateTug(dt) {
  if (!TOW) return;
  const T = TOW; T.t += dt;
  const turnTarget = T.attached && T.t > 70 && G.agl > 120 ? -2.6 : (!T.attached ? 4 : 0);
  if (T.phase === 'wait') { if (T.t > 3) T.phase = 'roll'; }
  else if (T.phase === 'roll') {
    T.spd = Math.min(26, T.spd + 1.3 * dt); T.pitch = lerp(9 * D2R, 0, clamp(T.spd / 18, 0, 1));
    if (T.spd >= 25.5) { T.phase = 'climb'; }
  } else if (T.phase === 'climb') {
    T.spd += (30 - T.spd) * dt * .3; T.vs += ((T.attached ? 2.4 : -4) - T.vs) * dt * .4; T.pitch += ((T.attached ? 7 : -3) * D2R - T.pitch) * dt;
    T.bank += (turnTarget * 8 * D2R - T.bank) * dt * .8;
    T.hdg += turnTarget * D2R * dt;
    T.pos.y += T.vs * dt;
  }
  T.pos.x += Math.sin(T.hdg) * T.spd * dt; T.pos.z += -Math.cos(T.hdg) * T.spd * dt;
  T.propA += (T.phase === 'wait' ? 10 : 70) * dt;
  const q = tugQ();
  T.models.body.modelMatrix = C.modelMatrix(T.pos, q);
  if (T.models.gear) T.models.gear.modelMatrix = T.models.body.modelMatrix;
  T.models.props.forEach(p => p.m.modelMatrix = C.modelMatrix(T.pos, q, p.pos, T.propA));
  // cablul
  const a = C.localToECEF(tugHook());
  const b = T.attached ? C.localToECEF(gliderHookB().applyQuaternion(S.q).add(S.pos)) : C.localToECEF(tugHook().add(new V3(Math.sin(T.hdg), .15, -Math.cos(T.hdg)).multiplyScalar(-ROPE)));
  T.rope.positions = [a, b];
  if (T.attached && G.agl > 900) HX.release(true);
  if (!T.attached && T.t > T.relT + 60) { T.models.body.show = false; if (T.models.gear) T.models.gear.show = false; T.models.props.forEach(p => p.m.show = false); T.rope.show = false; TOW = null; }
}
HX.force = function (F, Mb, dt) {
  if (!TOW || !TOW.attached || TOW.phase === 'wait') return;
  const hook = gliderHookB().applyQuaternion(S.q).add(S.pos), d = tugHook().sub(hook), L = d.length();
  const Wg = S.mass * 9.81, Ld = TOW.lastL === null ? 0 : clamp((L - TOW.lastL) / dt, -20, 20); TOW.lastL = L;
  if (L <= ROPE) return;
  const ten = clamp(Wg * .8 * (L - ROPE) / 1.5 + Wg * .05 * Math.max(Ld, 0), 0, Wg * 3); // cablul e elastic (frânghie de nailon)
  if (ten > Wg * 2.4 || L > ROPE + 12) { TOW.attached = false; TOW.relT = TOW.t; C.showMsg('Cablul s-a rupt!', 'Ai tras prea tare de cablu. Revino la pistă.', 5000); if (M && M.id === 'remorcaj') finishMission(false, 'Cablul s-a rupt', 'Încearcă să ții planorul mai lin în spatele remorcherului.'); return; }
  d.divideScalar(L);
  F.addScaledVector(d, ten);
  const rel = hook.clone().sub(S.pos), tq = rel.cross(d.multiplyScalar(ten));
  Mb.add(tq.applyQuaternion(S.q.clone().invert()));
};
HX.release = function (auto) {
  if (!TOW || !TOW.attached) return;
  TOW.attached = false; TOW.relT = TOW.t;
  const h = Math.round(G.agl);
  C.showMsg(auto ? 'Cablul s-a eliberat automat' : 'Ai eliberat cablul', `Înălțime ${h} m. Remorcherul virează la dreapta și coboară.`, 4000);
  if (M && M.id === 'remorcaj') finishMission(h >= 500, h >= 500 ? 'Remorcaj reușit!' : 'Eliberat prea jos', `Eliberat la ${h} m deasupra solului.`, { v: h, lower: false, fmt: `${h} m` });
};

/* =====================================================================
 * 9. PANOURI DE BORD ÎN CABINĂ ȘI HUD
 * ===================================================================== */
const cock = document.createElement('canvas'); cock.id = 'cockpit'; cock.className = 'hud'; cock.hidden = true; document.body.appendChild(cock);
const ovl = document.createElement('canvas'); ovl.id = 'ovl'; ovl.className = 'hud'; document.body.appendChild(ovl);
const cx = cock.getContext('2d'), ox = ovl.getContext('2d');
function fitCanvas(cv) { const r = window.devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight; if (cv.width !== Math.round(w * r) || cv.height !== Math.round(h * r)) { cv.width = Math.round(w * r); cv.height = Math.round(h * r); } return [w, h, r]; }
const PANEL = '#14181c', BEZEL = '#2a3036', WHITE = '#f2f2ec', DIM = '#9aa4ad';
function vSpeeds() {
  const AC = C.AC, a = AC.aero, m = S.mass * 9.81, rho = 1.225;
  const clMax = a.CL0 + a.CLa * a.alphaStall, flapMax = AC.flaps && AC.flaps.cl && AC.flaps.cl.length ? AC.flaps.cl[AC.flaps.cl.length - 1] : (AC.flaps && AC.flaps.auto ? AC.flaps.cl : 0);
  const vs1 = Math.sqrt(2 * m / (rho * AC.S * clMax)) * KT, vs0 = Math.sqrt(2 * m / (rho * AC.S * (clMax + flapMax))) * KT;
  const vfe = AC.flaps && AC.flaps.vfe ? AC.flaps.vfe[AC.flaps.vfe.length - 1] : vs1 * 1.6;
  return { vs0, vs1, vfe, vno: AC.limits.vne * .87, vne: AC.limits.vne };
}
function dial(x, y, r, label) {
  cx.save(); cx.translate(x, y);
  cx.fillStyle = BEZEL; cx.beginPath(); cx.arc(0, 0, r * 1.08, 0, 7); cx.fill();
  cx.fillStyle = '#0b0d0f'; cx.beginPath(); cx.arc(0, 0, r, 0, 7); cx.fill();
  cx.fillStyle = DIM; cx.font = `${Math.round(r * .14)}px "B612", sans-serif`; cx.textAlign = 'center'; cx.fillText(window.I18N ? I18N.tr(label) : label, 0, r * .45);
  cx.restore();
}
function scaleTicks(x, y, r, a0, a1, v0, v1, major, minor, labelFn) {
  cx.save(); cx.translate(x, y); cx.strokeStyle = WHITE; cx.fillStyle = WHITE; cx.font = `${Math.round(r * .15)}px "B612 Mono", monospace`; cx.textAlign = 'center'; cx.textBaseline = 'middle';
  for (let v = v0; v <= v1 + 1e-6; v += minor) {
    const a = a0 + (v - v0) / (v1 - v0) * (a1 - a0), isM = Math.abs(v / major - Math.round(v / major)) < 1e-6;
    cx.lineWidth = isM ? 2 : 1; cx.beginPath(); cx.moveTo(Math.sin(a) * r * .95, -Math.cos(a) * r * .95); cx.lineTo(Math.sin(a) * r * (isM ? .8 : .87), -Math.cos(a) * r * (isM ? .8 : .87)); cx.stroke();
    if (isM && labelFn) { const t = labelFn(v); if (t !== null) cx.fillText(t, Math.sin(a) * r * .65, -Math.cos(a) * r * .65); }
  }
  cx.restore();
}
function arc(x, y, r, a0, a1, color, w) { cx.save(); cx.strokeStyle = color; cx.lineWidth = w; cx.beginPath(); cx.arc(x, y, r, a0 - Math.PI / 2, a1 - Math.PI / 2); cx.stroke(); cx.restore(); }
function needle(x, y, r, a, color, w, len) { cx.save(); cx.translate(x, y); cx.rotate(a); cx.strokeStyle = color || WHITE; cx.lineWidth = w || 3; cx.lineCap = 'round'; cx.beginPath(); cx.moveTo(0, r * .15); cx.lineTo(0, -r * (len || .85)); cx.stroke(); cx.fillStyle = '#333'; cx.beginPath(); cx.arc(0, 0, r * .07, 0, 7); cx.fill(); cx.restore(); }
function attitude(x, y, r, pitch, bank, glass) {
  cx.save(); cx.translate(x, y); cx.beginPath(); glass ? cx.rect(-r, -r, 2 * r, 2 * r) : cx.arc(0, 0, r, 0, 7); cx.clip();
  cx.rotate(-bank); cx.translate(0, pitch / D2R * r / 25);
  cx.fillStyle = glass ? '#1f7fd6' : '#3b84c9'; cx.fillRect(-3 * r, -6 * r, 6 * r, 6 * r); cx.fillStyle = glass ? '#8a5a2b' : '#6e4a26'; cx.fillRect(-3 * r, 0, 6 * r, 6 * r);
  cx.strokeStyle = '#fff'; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(-3 * r, 0); cx.lineTo(3 * r, 0); cx.stroke();
  cx.lineWidth = 1.2; cx.fillStyle = '#fff'; cx.font = `${Math.round(r * .11)}px "B612 Mono", monospace`; cx.textAlign = 'left'; cx.textBaseline = 'middle';
  for (let d = -30; d <= 30; d += 5) { if (!d) continue; const yy = -d * r / 25, w = d % 10 ? r * .12 : r * .28; cx.beginPath(); cx.moveTo(-w, yy); cx.lineTo(w, yy); cx.stroke(); if (d % 10 === 0) cx.fillText(Math.abs(d), w + 4, yy); }
  cx.restore();
  cx.save(); cx.translate(x, y); cx.strokeStyle = '#ffcf33'; cx.lineWidth = 4; cx.lineCap = 'round';
  cx.beginPath(); cx.moveTo(-r * .55, 0); cx.lineTo(-r * .2, 0); cx.lineTo(-r * .1, r * .08); cx.moveTo(r * .55, 0); cx.lineTo(r * .2, 0); cx.lineTo(r * .1, r * .08); cx.stroke();
  cx.fillStyle = '#ffcf33'; cx.beginPath(); cx.arc(0, 0, 3, 0, 7); cx.fill();
  cx.rotate(-bank); cx.beginPath(); cx.moveTo(0, -r * .92); cx.lineTo(-6, -r * .8); cx.lineTo(6, -r * .8); cx.fill();
  cx.restore();
}
// panoul clasic cu 6 ceasuri (avioane mici)
function drawSixPack(w, h) {
  const AC = C.AC, met = C.metric(), e = att(), r = Math.min(h * .2, w * .075);
  cx.fillStyle = PANEL; cx.fillRect(0, 0, w, h);
  const xs = [w * .5 - r * 2.5, w * .5, w * .5 + r * 2.5], ys = [h * .3, h * .74];
  const V = vSpeeds(), u = met ? 1.852 : 1, kt = S.ias * KT;
  const vmax = Math.ceil(V.vne * 1.15 / 20) * 20, ang = v => -2.6 + clamp(v / vmax, 0, 1) * 5.2;
  // vitezometru
  dial(xs[0], ys[0], r, met ? 'km/h' : 'KNOTS');
  arc(xs[0], ys[0], r * .9, ang(V.vs0), ang(V.vfe), '#e9e9e9', 4); arc(xs[0], ys[0], r * .95, ang(V.vs1), ang(V.vno), '#2fbf4f', 5); arc(xs[0], ys[0], r * .95, ang(V.vno), ang(V.vne), '#f2c230', 5);
  scaleTicks(xs[0], ys[0], r, -2.6, 2.6, 0, vmax, 20, 10, v => v ? Math.round(v * u) : null);
  cx.save(); cx.translate(xs[0], ys[0]); cx.rotate(ang(V.vne)); cx.strokeStyle = '#e8322c'; cx.lineWidth = 3; cx.beginPath(); cx.moveTo(0, -r * .98); cx.lineTo(0, -r * .78); cx.stroke(); cx.restore();
  needle(xs[0], ys[0], r, ang(kt));
  // orizont artificial
  cx.fillStyle = BEZEL; cx.beginPath(); cx.arc(xs[1], ys[0], r * 1.08, 0, 7); cx.fill(); attitude(xs[1], ys[0], r, e.x, -e.z, false);
  // altimetru
  const alt = altMSL() * (met ? 1 : FT);
  dial(xs[2], ys[0], r, met ? 'METRI' : 'FEET'); scaleTicks(xs[2], ys[0], r, 0, Math.PI * 2 - .001, 0, 1000, 100, 20, v => v < 1000 ? v / 100 : null);
  needle(xs[2], ys[0], r, (alt / 10000) % 1 * Math.PI * 2, WHITE, 2, .45); needle(xs[2], ys[0], r, (alt / 1000) % 1 * Math.PI * 2, WHITE, 5, .55); needle(xs[2], ys[0], r, (alt % 1000) / 1000 * Math.PI * 2, WHITE, 2.5, .88);
  // coordonator de viraj
  dial(xs[0], ys[1], r, 'VIRAJ'); const tr = -S.w.y / D2R;
  cx.save(); cx.translate(xs[0], ys[1] - r * .08); cx.strokeStyle = WHITE; cx.lineWidth = 2;
  [-20, 20].forEach(a => { cx.save(); cx.rotate(a * D2R); cx.beginPath(); cx.moveTo(-r * .78, 0); cx.lineTo(-r * .62, 0); cx.moveTo(r * .62, 0); cx.lineTo(r * .78, 0); cx.stroke(); cx.restore(); });
  cx.rotate(clamp(tr / 3, -1.6, 1.6) * 20 * D2R); cx.lineWidth = 4; cx.beginPath(); cx.moveTo(-r * .6, 0); cx.lineTo(r * .6, 0); cx.moveTo(0, 0); cx.lineTo(0, -r * .18); cx.stroke(); cx.restore();
  cx.fillStyle = '#222'; cx.fillRect(xs[0] - r * .45, ys[1] + r * .22, r * .9, r * .16); cx.fillStyle = '#eee'; cx.beginPath(); cx.arc(xs[0] + clamp(-S.beta / D2R * .06, -.38, .38) * r, ys[1] + r * .3, r * .07, 0, 7); cx.fill();
  // girocompas cu reper (cap ales la pilotul automat)
  dial(xs[1], ys[1], r, ''); const hd = headingDeg();
  cx.save(); cx.translate(xs[1], ys[1]); cx.rotate(-hd * D2R); cx.strokeStyle = WHITE; cx.fillStyle = WHITE; cx.font = `${Math.round(r * .16)}px "B612 Mono", monospace`; cx.textAlign = 'center'; cx.textBaseline = 'middle';
  for (let d = 0; d < 360; d += 5) { cx.save(); cx.rotate(d * D2R); cx.lineWidth = d % 30 ? 1 : 2; cx.beginPath(); cx.moveTo(0, -r * .95); cx.lineTo(0, -r * (d % 10 ? .88 : .8)); cx.stroke(); if (d % 30 === 0) cx.fillText({ 0: 'N', 90: 'E', 180: 'S', 270: (window.I18N ? I18N.west : 'V') }[d] || d / 10, 0, -r * .64); cx.restore(); }
  cx.save(); cx.rotate(AP.hdg * D2R); cx.fillStyle = '#ff7a1a'; cx.fillRect(-6, -r * .99, 12, r * .12); cx.restore();
  cx.restore(); cx.fillStyle = '#ffcf33'; cx.beginPath(); cx.moveTo(xs[1], ys[1] - r * .55); cx.lineTo(xs[1] - 8, ys[1] - r * .3); cx.lineTo(xs[1] + 8, ys[1] - r * .3); cx.fill();
  // variometru
  const vmaxV = met ? 5 : 2000, vsv = met ? S.vel.y : S.vel.y * FPM, va = v => -Math.PI / 2 + clamp(v / vmaxV, -1, 1) * Math.PI * .85;
  dial(xs[2], ys[1], r, met ? 'm/s' : 'FT/MIN ×100'); scaleTicks(xs[2], ys[1], r, va(-vmaxV), va(vmaxV), -vmaxV, vmaxV, met ? 1 : 500, met ? .5 : 100, v => Math.abs(met ? v : v / 100));
  needle(xs[2], ys[1], r, va(vsv));
  // motor și combustibil (dreapta)
  const ex = w * .5 + r * 4.4;
  cx.fillStyle = DIM; cx.font = `${Math.round(r * .15)}px "B612", sans-serif`; cx.textAlign = 'left';
  if (AC.engine) {
    const E = AC.engine, rpm = (E.rpm[0] + (E.rpm[1] - E.rpm[0]) * Math.sqrt(clamp(S.N, 0, 1))) * (S.crashed || S.fuel <= 0 ? 0 : 1);
    dial(ex, ys[0], r * .75, 'RPM ×100'); scaleTicks(ex, ys[0], r * .75, -2.3, 2.3, 0, Math.ceil(E.rpm[1] / 500) * 500, 500, 100, v => v / 100);
    needle(ex, ys[0], r * .75, -2.3 + rpm / (Math.ceil(E.rpm[1] / 500) * 500) * 4.6);
  }
  if (S.fuelCap) { dial(ex, ys[1], r * .75, 'FUEL kg'); const ff = S.fuel / S.fuelCap; scaleTicks(ex, ys[1], r * .75, -1.6, 1.6, 0, 1, .25, .125, v => v === 0 ? 'E' : v === 1 ? 'F' : null); needle(ex, ys[1], r * .75, -1.6 + ff * 3.2, ff < .15 ? '#ff4d3d' : WHITE); }
  // flaps și trim (stânga)
  const lx = w * .5 - r * 4.4; cx.fillStyle = DIM; cx.textAlign = 'center';
  cx.fillText('FLAPS', lx, ys[0] - r * .7);
  if (AC.flaps && AC.flaps.names) { const n = AC.flaps.names.length - 1; cx.fillStyle = '#222'; cx.fillRect(lx - 6, ys[0] - r * .55, 12, r * 1.1); cx.fillStyle = '#fff'; cx.fillRect(lx - 14, ys[0] - r * .55 + S.flapPos / n * r * 1.1 - 3, 28, 6); AC.flaps.names.forEach((nm, i) => { cx.fillStyle = DIM; cx.fillText(nm, lx + 30, ys[0] - r * .55 + i / n * r * 1.1 + 4); }); }
  cx.fillStyle = DIM; cx.fillText('TRIM', lx, ys[1] - r * .7); cx.fillStyle = '#222'; cx.fillRect(lx - 6, ys[1] - r * .55, 12, r * 1.1); cx.fillStyle = '#fff'; cx.fillRect(lx - 14, ys[1] - S.trim * r * .55 - 3, 28, 6);
}
// panoul planorului: vitezometru (km/h), variometru mare, altimetru (m), busolă
function drawGliderPanel(w, h) {
  const r = Math.min(h * .3, w * .1), y = h * .52, xs = [w * .5 - r * 2.4, w * .5, w * .5 + r * 2.4, w * .5 + r * 4.6];
  cx.fillStyle = '#e7e9ea'; cx.fillRect(0, 0, w, h); cx.fillStyle = '#cfd3d6'; cx.fillRect(0, 0, w, 6);
  const V = vSpeeds(), kmh = S.ias * 3.6, vmax = 250, ang = v => -2.6 + clamp(v / vmax, 0, 1) * 5.2;
  dial(xs[0], y, r, 'km/h'); arc(xs[0], y, r * .95, ang(V.vs1 * 1.852), ang(V.vno * 1.852), '#2fbf4f', 5); arc(xs[0], y, r * .95, ang(V.vno * 1.852), ang(V.vne * 1.852), '#f2c230', 5);
  scaleTicks(xs[0], y, r, -2.6, 2.6, 0, vmax, 50, 10, v => v ? v : null); needle(xs[0], y, r, ang(kmh));
  const vs = S.vel.y, va = v => -Math.PI / 2 + clamp(v / 5, -1, 1) * Math.PI * .85;
  dial(xs[1], y, r * 1.1, 'VARIO m/s'); scaleTicks(xs[1], y, r * 1.1, va(-5), va(5), -5, 5, 1, .5, v => Math.abs(v)); arc(xs[1], y, r * 1.0, va(0), va(5), 'rgba(47,191,79,.6)', 6); arc(xs[1], y, r * 1.0, va(-5), va(0), 'rgba(232,50,44,.5)', 6); needle(xs[1], y, r * 1.1, va(vs), '#ffcf33', 4);
  const alt = altMSL();
  dial(xs[2], y, r, 'METRI'); scaleTicks(xs[2], y, r, 0, Math.PI * 2 - .001, 0, 1000, 100, 20, v => v < 1000 ? v / 100 : null);
  needle(xs[2], y, r, (alt / 1000) % 1 * Math.PI * 2, WHITE, 5, .55); needle(xs[2], y, r, (alt % 1000) / 1000 * Math.PI * 2, WHITE, 2.5, .88);
  dial(xs[3], y, r * .7, 'BUSOLĂ'); cx.fillStyle = WHITE; cx.font = `bold ${Math.round(r * .3)}px "B612 Mono", monospace`; cx.textAlign = 'center'; cx.fillText(String(Math.round(headingDeg())).padStart(3, '0'), xs[3], y + r * .1);
}
// ecrane „glass cockpit”: PFD și ND (avioane de linie, ATR, C-130, avioane de vânătoare în jos)
function drawGlass(w, h) {
  const AC = C.AC, e = att(), kt = S.ias * KT;
  cx.fillStyle = '#0c0f12'; cx.fillRect(0, 0, w, h);
  const s = Math.min(h * .92, w * .3), px = w * .5 - s * 1.05, py = (h - s) / 2, nx = w * .5 + s * .05;
  // PFD
  cx.fillStyle = '#000'; cx.fillRect(px, py, s, s);
  attitude(px + s * .5, py + s * .48, s * .3, e.x, -e.z, true);
  // bandă de viteză
  cx.save(); cx.beginPath(); cx.rect(px + 4, py + s * .12, s * .14, s * .72); cx.clip(); cx.fillStyle = '#2b3238'; cx.fillRect(px + 4, py + s * .12, s * .14, s * .72);
  cx.fillStyle = '#fff'; cx.font = `${Math.round(s * .035)}px "B612 Mono", monospace`; cx.textAlign = 'right'; const mid = py + s * .48, sc = s * .006;
  for (let v = Math.floor((kt - 50) / 10) * 10; v < kt + 50; v += 10) { if (v < 0) continue; const yy = mid - (v - kt) * sc * 1.2; cx.fillRect(px + s * .15, yy, s * .03, 1.5); if (v % 20 === 0) cx.fillText(v, px + s * .14, yy + 4); }
  if (AP.at) { const yy = mid - (AP.spd - kt) * sc * 1.2; cx.fillStyle = '#ff4fd8'; cx.fillRect(px + s * .14, yy - 4, s * .04, 8); }
  const V = vSpeeds(); const ys = mid - (V.vs1 * 1.13 - kt) * sc * 1.2; cx.fillStyle = '#e8322c'; cx.fillRect(px + s * .16, ys, s * .02, s);
  cx.restore();
  cx.fillStyle = '#000'; cx.strokeStyle = '#ffcf33'; cx.lineWidth = 2; cx.fillRect(px + 2, mid - s * .03, s * .16, s * .06); cx.strokeRect(px + 2, mid - s * .03, s * .16, s * .06);
  cx.fillStyle = '#fff'; cx.textAlign = 'center'; cx.font = `bold ${Math.round(s * .04)}px "B612 Mono", monospace`; cx.fillText(Math.round(kt), px + s * .1, mid + s * .015);
  // bandă de altitudine
  const ft = altMSL() * FT;
  cx.save(); cx.beginPath(); cx.rect(px + s * .8, py + s * .12, s * .16, s * .72); cx.clip(); cx.fillStyle = '#2b3238'; cx.fillRect(px + s * .8, py + s * .12, s * .16, s * .72);
  cx.fillStyle = '#fff'; cx.textAlign = 'left'; cx.font = `${Math.round(s * .033)}px "B612 Mono", monospace`;
  for (let a = Math.floor((ft - 600) / 100) * 100; a < ft + 600; a += 100) { const yy = mid - (a - ft) * s * .0006; cx.fillRect(px + s * .8, yy, s * .02, 1.5); if (a % 500 === 0) cx.fillText(a, px + s * .825, yy + 4); }
  if (AP.on) { const yy = mid - (AP.alt - ft) * s * .0006; cx.fillStyle = '#4fd0ff'; cx.fillRect(px + s * .8, yy - 3, s * .05, 6); }
  cx.restore();
  cx.fillStyle = '#000'; cx.strokeStyle = '#ffcf33'; cx.fillRect(px + s * .8, mid - s * .03, s * .18, s * .06); cx.strokeRect(px + s * .8, mid - s * .03, s * .18, s * .06);
  cx.fillStyle = '#7dff7a'; cx.font = `bold ${Math.round(s * .038)}px "B612 Mono", monospace`; cx.fillText(Math.round(ft), px + s * .81, mid + s * .015);
  // viteză verticală
  cx.fillStyle = '#fff'; cx.font = `${Math.round(s * .03)}px "B612 Mono", monospace`; cx.fillText((S.vel.y * FPM > 0 ? '+' : '') + Math.round(S.vel.y * FPM / 50) * 50, px + s * .8, py + s * .9);
  // ILS
  if (ILS && ILS.along < 30000) { cx.fillStyle = '#ff4fd8'; const lx = px + s * .5 + clamp(-ILS.loc / 1.25, -2.3, 2.3) * s * .08, gy = mid + clamp(ILS.gs / .35, -2.3, 2.3) * s * .08; cx.fillRect(lx - 5, py + s * .86, 10, 10); if (ILS.along > -100) cx.fillRect(px + s * .74, gy - 5, 10, 10); cx.fillStyle = '#fff'; cx.fillText(`ILS ${ILS.name}`, px + s * .32, py + s * .97); }
  // anunțurile modurilor (FMA)
  cx.fillStyle = '#000'; cx.fillRect(px, py, s, s * .09); cx.font = `${Math.round(s * .032)}px "B612 Mono", monospace`; cx.textAlign = 'center';
  const fma = [AP.at ? 'SPEED' : '', AP.on ? AP.vert === 'GS' ? 'G/S' : AP.vert === 'VS' ? 'V/S' : 'ALT' : '', AP.on ? AP.lat : '', AP.on ? 'AP1' : '', AP.at ? 'A/THR' : ''];
  fma.forEach((t, i) => { cx.fillStyle = i >= 3 ? '#fff' : '#7dff7a'; cx.fillText(t, px + s * (.1 + i * .2), py + s * .06); });
  // ND: harta cu direcția
  cx.fillStyle = '#000'; cx.fillRect(nx, py, s, s);
  const cxN = nx + s * .5, cyN = py + s * .82, R = s * .7, hd = headingDeg();
  cx.save(); cx.beginPath(); cx.rect(nx, py, s, s); cx.clip();
  cx.strokeStyle = '#fff'; cx.lineWidth = 1.5; cx.beginPath(); cx.arc(cxN, cyN, R, Math.PI * 1.17, Math.PI * 1.83); cx.stroke();
  cx.fillStyle = '#fff'; cx.textAlign = 'center'; cx.font = `${Math.round(s * .032)}px "B612 Mono", monospace`;
  for (let d = Math.ceil((hd - 60) / 5) * 5; d <= hd + 60; d += 5) { const a = (d - hd) * D2R - Math.PI / 2; const isM = d % 10 === 0; cx.beginPath(); cx.moveTo(cxN + Math.cos(a) * R, cyN + Math.sin(a) * R); cx.lineTo(cxN + Math.cos(a) * (R - (isM ? 12 : 6)), cyN + Math.sin(a) * (R - (isM ? 12 : 6))); cx.stroke(); if (d % 30 === 0) cx.fillText(((d + 360) % 360) / 10, cxN + Math.cos(a) * (R - 24), cyN + Math.sin(a) * (R - 24) + 4); }
  const nav = HX.nav ? HX.nav() : null, tgt = nav || C.dest;
  if (tgt) { const [la, lo] = C.planeLatLon(), b = C.bearing(la, lo, tgt.lat, tgt.lon), d = C.haversine(la, lo, tgt.lat, tgt.lon), rng = 40000, rr = Math.min(1, d / rng) * R, a = (b - hd) * D2R - Math.PI / 2; cx.strokeStyle = '#ff4fd8'; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(cxN, cyN); cx.lineTo(cxN + Math.cos(a) * rr, cyN + Math.sin(a) * rr); cx.stroke(); cx.fillStyle = '#ff4fd8'; cx.fillText(`${(d / 1852).toFixed(0)} NM`, nx + s * .85, py + s * .08); }
  if (AP.on || AP.at) { const a = (AP.hdg - hd) * D2R - Math.PI / 2; cx.fillStyle = '#4fd0ff'; cx.fillRect(cxN + Math.cos(a) * R - 5, cyN + Math.sin(a) * R - 5, 10, 10); }
  if (ILS) { const a = (ILS.course - hd) * D2R - Math.PI / 2; cx.strokeStyle = '#ff4fd8'; cx.setLineDash([8, 6]); cx.beginPath(); cx.moveTo(cxN - Math.cos(a) * R * .2, cyN - Math.sin(a) * R * .2); cx.lineTo(cxN + Math.cos(a) * R, cyN + Math.sin(a) * R); cx.stroke(); cx.setLineDash([]); }
  cx.restore();
  cx.strokeStyle = '#ffcf33'; cx.lineWidth = 3; cx.beginPath(); cx.moveTo(cxN, cyN - 14); cx.lineTo(cxN, cyN + 10); cx.moveTo(cxN - 12, cyN - 2); cx.lineTo(cxN + 12, cyN - 2); cx.stroke();
  const gs = Math.hypot(S.vel.x, S.vel.z) * KT, tas = (S.vel.clone().sub(G.wind).length()) * KT;
  cx.fillStyle = '#fff'; cx.textAlign = 'left'; cx.font = `${Math.round(s * .032)}px "B612 Mono", monospace`;
  cx.fillText(`GS ${Math.round(gs)}  TAS ${Math.round(tas)}`, nx + 8, py + s * .06);
  if (ENV.windKt) cx.fillText(`${String(Math.round(ENV.windDir)).padStart(3, '0')}°/${ENV.windKt}`, nx + 8, py + s * .12);
  cx.fillText(`HDG ${String(Math.round(hd)).padStart(3, '0')}`, nx + s * .4, py + s * .06);
  // motoare și combustibil
  const E = AC.engine, ex = nx + s * 1.06;
  if (E && ex + s * .35 < w) {
    const n = E.n || 1; cx.fillStyle = '#fff'; cx.fillText(E.type === 'jet' ? 'N1 %' : 'TQ %', ex, py + s * .1);
    for (let i = 0; i < n; i++) { const v = clamp(S.N, 0, 1.05); cx.strokeStyle = '#888'; cx.strokeRect(ex + i * s * .08, py + s * .15, s * .05, s * .5); cx.fillStyle = S.ab > .05 ? '#ff9a30' : '#7dff7a'; cx.fillRect(ex + i * s * .08, py + s * .65 - v * s * .5, s * .05, v * s * .5); }
    if (S.fuelCap) { cx.fillStyle = '#fff'; cx.fillText(`FOB ${(S.fuel / 1000).toFixed(1)} t`, ex, py + s * .78); cx.fillText(`FF ${Math.round((S.ff || 0) * 3600)} kg/h`, ex, py + s * .85); }
  }
}
// HUD-ul avioanelor de vânătoare (verde, proiectat în fața pilotului)
function drawFighterHUD(w, h) {
  const fov = viewer.camera.frustum.fov, f = (w > h ? w : h) / 2 / Math.tan(fov / 2);
  const e = att(), pitch = e.x / D2R, bank = -e.z / D2R, hd = headingDeg();
  const bx = w / 2, by = h / 2 - Math.tan(.08) * f; // linia de vizare a avionului (camera e înclinată 4,6° în jos)
  const P = deg => Math.tan(deg * D2R) * f;
  ox.save(); ox.strokeStyle = ox.fillStyle = '#4dff8a'; ox.lineWidth = 1.6; ox.shadowColor = 'rgba(77,255,138,.7)'; ox.shadowBlur = 4; ox.font = '15px "B612 Mono", monospace'; ox.textAlign = 'center';
  // vectorul viteză (unde merge de fapt avionul)
  const gam = Math.asin(clamp(S.vel.y / Math.max(S.vel.length(), 1), -1, 1)) / D2R, drift = wrap180(trackDeg() - hd);
  const fx = bx + P(clamp(drift, -20, 20)), fy = by - P(gam - pitch);
  ox.beginPath(); ox.arc(fx, fy, 8, 0, 7); ox.moveTo(fx - 22, fy); ox.lineTo(fx - 8, fy); ox.moveTo(fx + 8, fy); ox.lineTo(fx + 22, fy); ox.moveTo(fx, fy - 8); ox.lineTo(fx, fy - 18); ox.stroke();
  // scara de tangaj, centrată pe vectorul viteză și rotită cu înclinarea
  ox.save(); ox.beginPath(); ox.rect(w * .25, h * .12, w * .5, h * .72); ox.clip();
  ox.translate(fx, fy); ox.rotate(-bank * D2R);
  for (let d = -90; d <= 90; d += 5) {
    if (Math.abs(d - pitch) > 30) continue;
    const wdt = d === 0 ? 220 : 90, yL = (by - P(d - pitch)) - fy; // linia de tangaj d, față de vectorul viteză
    ox.setLineDash(d < 0 ? [10, 8] : []);
    ox.beginPath(); ox.moveTo(-wdt, yL); ox.lineTo(-30, yL); ox.moveTo(30, yL); ox.lineTo(wdt, yL); ox.stroke();
    if (d) { ox.fillText(Math.abs(d), -wdt - 22, yL + 5); ox.fillText(Math.abs(d), wdt + 22, yL + 5); }
  }
  ox.setLineDash([]); ox.restore();
  // crucea de vizare
  ox.beginPath(); ox.moveTo(bx - 18, by); ox.lineTo(bx - 6, by); ox.lineTo(bx, by + 6); ox.lineTo(bx + 6, by); ox.lineTo(bx + 18, by); ox.stroke();
  // viteză, altitudine, cap, g, Mach, incidență
  const kt = Math.round(S.ias * KT), ft = Math.round(altMSL() * FT);
  ox.strokeRect(w * .3 - 40, by - 14, 80, 28); ox.fillText(kt, w * .3, by + 6);
  ox.strokeRect(w * .7 - 50, by - 14, 100, 28); ox.fillText(ft, w * .7, by + 6);
  ox.textAlign = 'left'; ox.fillText(`M ${S.mach.toFixed(2)}`, w * .3 - 40, by + 40); ox.fillText(`G ${S.nz.toFixed(1)}`, w * .3 - 40, by + 60); ox.fillText(`α ${(S.alpha / D2R).toFixed(1)}`, w * .3 - 40, by + 80);
  if (S.ab > .05) ox.fillText('AB', w * .3 - 40, by + 100);
  ox.fillText(`${(S.vel.y * FPM > 0 ? '+' : '') + Math.round(S.vel.y * FPM / 100) * 100}`, w * .7 - 50, by + 40);
  if (S.gearPos > .5) ox.fillText('GEAR', w * .7 - 50, by + 60);
  if (AP.on) ox.fillText('AP', w * .7 - 50, by + 80);
  ox.textAlign = 'center';
  for (let d = Math.ceil((hd - 25) / 5) * 5; d <= hd + 25; d += 5) { const xx = bx + (d - hd) * 9; ox.beginPath(); ox.moveTo(xx, h * .14); ox.lineTo(xx, h * .14 + (d % 10 ? 6 : 12)); ox.stroke(); if (d % 10 === 0) ox.fillText(String(((d + 360) % 360) / 10).padStart(2, '0'), xx, h * .14 + 28); }
  ox.strokeRect(bx - 28, h * .14 - 30, 56, 22); ox.fillText(String(Math.round(hd)).padStart(3, '0'), bx, h * .14 - 13);
  ox.restore();
}
// sfoara de girație (pe parbrizul planorului): arată derapajul
function drawYawString(w, h) {
  const x0 = w / 2, y0 = h * .16, a = clamp(S.beta / D2R * 4, -60, 60) * D2R;
  ox.save(); ox.strokeStyle = '#d6303a'; ox.lineWidth = 4; ox.lineCap = 'round';
  ox.beginPath(); ox.moveTo(x0, y0); ox.quadraticCurveTo(x0 + Math.sin(a) * 25, y0 + 30, x0 + Math.sin(a) * 60, y0 + 55 + Math.sin(performance.now() / 70) * 2); ox.stroke(); ox.restore();
}
// marcaje pe ecran: ținta interceptării și poarta următoare
function project(e) { const p = Cesium.SceneTransforms.wgs84ToWindowCoordinates(scene, e); return p; }
function drawMarkers() {
  if (M && !M.done && MISSIONS[M.id] && MISSIONS[M.id].ext && MISSIONS[M.id].ext.draw) MISSIONS[M.id].ext.draw(ox, project, M);
  if (M && !M.done && M.id === 'tur' && M.gates[M.step]) { const p = project(M.gates[M.step].e); if (p) { ox.save(); ox.strokeStyle = '#7dff7a'; ox.lineWidth = 2; ox.beginPath(); ox.moveTo(p.x, p.y - 14); ox.lineTo(p.x + 14, p.y); ox.lineTo(p.x, p.y + 14); ox.lineTo(p.x - 14, p.y); ox.closePath(); ox.stroke(); ox.restore(); } }
  if (TGT) {
    const e = C.localToECEF(TGT.pos), p = project(e);
    const d = TGT.pos.distanceTo(S.pos);
    if (p && p.x > 0 && p.y > 0 && p.x < ovl.clientWidth && p.y < ovl.clientHeight) { ox.save(); ox.strokeStyle = '#ffcf33'; ox.lineWidth = 2; ox.strokeRect(p.x - 18, p.y - 18, 36, 36); ox.fillStyle = '#ffcf33'; ox.font = '13px "B612 Mono", monospace'; ox.textAlign = 'center'; ox.fillText(`${(d / 1000).toFixed(1)} km`, p.x, p.y + 34); ox.restore(); }
  }
}

/* =====================================================================
 * 10. LEGĂTURILE CU JOCUL
 * ===================================================================== */
HX.preSpawn = async function (mode, ap) {
  clearMissionObjects();
  fuelWarned = 0; AP.on = false; AP.at = false; AP.app = false; S.apOn = false; ILS = null;
  applyTime(ap.lat, ap.lon);
  applyWeather(ap);
  const sun = sunElev(Cesium.JulianDate.toDate(viewer.clock.currentTime), ap.lat, ap.lon);
  ENV.thermalsOn = (ENV.weather === 'senin' || ENV.weather === 'cumulus') && sun > 12;
  buildAirportLights(ap.lat, ap.lon);
  buildAircraftLights();
};
function clearMissionObjects() {
  if (TOW) { TOW.models.body.show = false; if (TOW.models.gear) TOW.models.gear.show = false; TOW.models.props.forEach(p => p.m.show = false); if (TOW.rope) TOW.rope.show = false; TOW = null; }
  if (M) { const keep = pendingMission; clearMission(); pendingMission = keep; }
}
HX.spawn = function (ctx) {
  const tc = C.thermalClouds; if (tc) tc.show = ENV.weather === 'cumulus' && ENV.thermalsOn !== false;
  if (ctx.mode === 'tow') spawnTug(ctx);
  initMission(ctx);
};
HX.afterSpawn = function (ctx) {
  if (M) { C.showMsg(MISSIONS[M.id].name, MISSIONS[M.id].desc, 12000); return true; }
  const extra = [];
  if (ENV.time === 'noapte') extra.push('E noapte: urmărește balizajul pistei și indicatorul PAPI (2 albe + 2 roșii = pe pantă).');
  if (ENV.weather === 'ceata') extra.push('Ceață la sol: folosește ILS-ul (romburile mov de pe orizontul artificial).');
  if (extra.length) setTimeout(() => C.showMsg('Condiții', extra.join(' '), 7000), 9000);
  return false;
};
HX.frame = function (dt) {
  simClock += dt;
  burnFuel(dt);
  updateTug(dt);
  updateTarget(dt);
  ilsT -= dt; if (ilsT <= 0) { ilsT = .2; ILS = computeILS(); }
  missionUpdate(dt);
};
HX.rebase = function (oldL2E) {
  const conv = v => v.applyMatrix4(oldL2E).applyMatrix4(C.E2L);
  if (TOW) conv(TOW.pos);
  if (TGT) conv(TGT.pos);
};
HX.crash = function () { if (AP.on) apEngage(false); AP.at = false; if (M && !M.done) finishMission(false, 'Misiune eșuată', 'Avionul s-a prăbușit.'); };
// sunetul ploii și al remorcherului
let SX = null;
function initSX() {
  const A = C.AU; if (!A || SX) return;
  const ctx = A.ctx, mk = (type, f, q) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q) b.Q.value = q; return b; };
  const src = () => { const s = ctx.createBufferSource(); s.buffer = A.nb; s.loop = true; s.start(); return s; };
  const rain = ctx.createGain(); rain.gain.value = 0; const hp = mk('highpass', 1800); src().connect(hp); hp.connect(rain); rain.connect(A.master);
  const tug = ctx.createGain(); tug.gain.value = 0; const lp = mk('lowpass', 500); const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 130; o.start(); o.connect(lp); const n = src(), nl = mk('lowpass', 400); n.connect(nl); nl.connect(lp); lp.connect(tug); tug.connect(A.master);
  SX = { rain, tug, o };
}
HX.render = function (dt) {
  if (C.AU && !SX) initSX();
  tickClock();
  updateWeather();
  updateAirportLights();
  updateAircraftLights();
  apUI();
  // panouri în cabină
  const [w, h, r] = fitCanvas(ovl); ox.setTransform(r, 0, 0, r, 0, 0); ox.clearRect(0, 0, w, h);
  const inCock = C.started && C.camMode === 1 && !S.crashed && !S.frozen, AC = C.AC;
  cock.hidden = !inCock;
  C.setPanelVisible(!inCock);
  if (inCock) {
    const [cw, ch, cr] = fitCanvas(cock); cx.setTransform(cr, 0, 0, cr, 0, 0); cx.clearRect(0, 0, cw, ch);
    if (AC.cat === 'planor') drawGliderPanel(cw, ch);
    else if (AC.cat === 'mic') drawSixPack(cw, ch);
    else drawGlass(cw, ch);
    if (AC.cat === 'militar' && AC.ctl.fbw) drawFighterHUD(w, h);
    if (AC.cat === 'planor') drawYawString(w, h);
  }
  if (C.started && !S.frozen) drawMarkers();
  // sunete
  if (SX) {
    const t = C.AU.ctx.currentTime;
    SX.rain.gain.setTargetAtTime(C.soundOn && C.started && ENV.weather === 'ploaie' ? (C.camMode === 1 ? .12 : .06) : 0, t, .3);
    const td = TOW ? TOW.pos.distanceTo(S.pos) : 1e9;
    SX.tug.gain.setTargetAtTime(C.soundOn && TOW && TOW.phase !== 'wait' ? .5 * 40 / (td + 40) : (TOW ? .08 : 0), t, .2);
    if (TOW) SX.o.frequency.setTargetAtTime(TOW.phase === 'wait' ? 60 : 140, t, .5);
  }
};

/* ---------- misiuni adăugate din alte fișiere (js/extras3.js) ---------- */
const MH = {
  get M() { return M; }, finishMission, addGates, localDirECEF, apByIcao, setRunwaySelection, project, ringPositions,
  mmss: s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`,
  get ringPL() { return ringPL; }, set ringPL(v) { ringPL = v; }, cylEnts, apUnitAlt: () => apUnitAlt()
};
HX.addMission = (id, def) => {
  MISSIONS[id] = { name: def.name, desc: def.desc, ext: def };
  const o = document.createElement('option'); o.value = id; o.textContent = def.name; $('selMis').appendChild(o);
};

/* ---------- meniul misiunilor ---------- */
const selMis = $('selMis'), misInfo = $('misInfo'), bMis = $('bMis');
Object.entries(MISSIONS).forEach(([k, v]) => { const o = document.createElement('option'); o.value = k; o.textContent = v.name; selMis.appendChild(o); });
function misUI() {
  const k = selMis.value; misInfo.textContent = MISSIONS[k].desc;
  const free = k === 'liber'; document.querySelector('.starts').hidden = !free; bMis.hidden = free;
  if (!free) bMis.textContent = `Pornește: ${MISSIONS[k].name}`;
}
selMis.addEventListener('change', misUI); misUI();
bMis.addEventListener('click', () => launchMission(selMis.value));
// încărcătura: eticheta se schimbă după avion
function payUI() { const a = FLEET.find(x => x.id === C.selAc.value); $('bTow').hidden = !(a && a.cat === 'planor'); $('payLbl').textContent = a && a.pay ? `Încărcătură (${a.payName}, max ${a.pay} kg)` : 'Încărcătură (nu are)'; $('selPay').disabled = !(a && a.pay); $('selFuel').disabled = !(a && a.fuel); }
C.selAc.addEventListener('change', payUI); payUI();
// tastele pilotului automat
window.addEventListener('keydown', e => {
  if (!C.started || e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.repeat) return;
  if (e.code === 'KeyK') apEngage(!AP.on);
  if (e.code === 'KeyJ') { AP.at = !AP.at; AP.thrBase = undefined; AP.lastKt = 0; if (AP.at) AP.spd = Math.round(S.ias * KT / 5) * 5; }
  if (e.code === 'KeyN') { AP.app = !AP.app; if (AP.app && !AP.on) apEngage(true); }
  if (e.code === 'Comma') AP.hdg = (AP.hdg + 355) % 360;
  if (e.code === 'Period') AP.hdg = (AP.hdg + 5) % 360;
});

window.__X = { MISSIONS, applyTime, applyWeather, MH, AP, W, RG, rainStage, get pendingMission() { return pendingMission; }, apEngage, get ILS() { return ILS; }, get M() { return M; }, get TOW() { return TOW; }, get TGT() { return TGT; }, launchMission, computeILS };
return HX;
};
