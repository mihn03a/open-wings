/* Aripi Libere: România — flota.
 * Fiecare avion are: date reale aproximative (masă, suprafață, anvergură, motoare, viteze),
 * coeficienți aerodinamici, legea de comandă (directă / fly-by-wire), trenul, flapsurile,
 * profilul de sunet și forma modelului 3D (construit din bucăți simple).
 * Coordonate model: x dreapta, y sus, z spre coadă (botul e spre -z), centrul de greutate în origine.
 */
(function () {
"use strict";
const D2R = Math.PI / 180;

/* ---------- culori ---------- */
const RO = { blue: 0x2b5fb8, yellow: 0xf5c518, red: 0xd6303a };

/* ---------- flota ---------- */
const A = [];

/* ======== PLANOARE ======== */
A.push({
  id: 'is28', fuel: 0, pay: 90, payName: 'al doilea pilot', name: 'IAR IS-28B2', cat: 'planor', maker: 'IAR S.A. Brașov', units: 'metric',
  desc: 'Planor biloc românesc de școală și performanță, construit la Brașov (Ghimbav).',
  mass: 560, S: 18.24, b: 17.0, c: 1.12, L: 8.45,
  aero: { CL0: .4, CLmax: 1.4, CD0: .0097, e: .9, SM: .12, Cmq: -15, Cmde: -1.1, Clp: -.6, Clb: -.08, Cnb: .05, Cnr: -.06, Cnda: -.06, Cndr: .05, roll: 30, rollRef: 28, Mcrit: .6, cdw: .1 },
  ctl: { de: .4, da: .3, dr: .5, trim: .2 },
  limits: { vne: 119, nmax: 5.3, nmin: -2.6, tdFpm: 700 },
  engine: null,
  flaps: null, spoilers: { cd: .06, cl: -.25, name: 'FRÂNE AER.' },
  gear: { retract: false, wheelR: .2, comp: .05, points: [
    { x: 0, y: -.62, z: -.15, kind: 'main' }, { x: 0, y: -.5, z: -1.9, kind: 'skid' },
    { x: 0, y: -.15, z: 5.2, kind: 'tail' }, { x: 8.5, y: .75, z: -.1, kind: 'tip' }, { x: -8.5, y: .75, z: -.1, kind: 'tip' }] },
  speeds: { vr: 40, vapp: 55, cruise: 55, winch: 55, airAlt: 1000 },
  geo: {
    fus: { zN: -2.75, L: 8.45, R: .42, nose: .22, noseR: .15, tail: .62, tailR: .12, tailUp: .25, sx: .9, sy: 1.1 },
    wing: { y: .3, z: -.55, cr: 1.4, ct: .55, sweep: -1, dih: 3, t: .14 },
    vtail: { y: .2, z: 4.55, h: 1.35, cr: 1.0, ct: .7, sweep: 25 },
    htail: { y: 1.5, z: 5.05, span: 3.0, cr: .7, ct: .45, sweep: 5 },
    canopy: { z: -1.25, y: .38, len: 2.1, r: .42, h: .38 },
    colors: { body: 0xf6f7f8, tail: 0xd6303a, accent: 0xd6303a }
  },
  eye: [0, .45, -1.7], cam: { dist: 14, h: 2.5 },
  tips: 'Lansare cu troliul: lasă manșa neutră pe rulaj, apoi trage progresiv până la ~45° de urcare. Cablul se eliberează singur (sau L). Caută ascendențe sub norii cumulus.'
});
A.push({
  id: 'is29', fuel: 0, pay: 0, payName: '', name: 'IAR IS-29D2', cat: 'planor', maker: 'IAR S.A. Brașov', units: 'metric',
  desc: 'Planor monoloc românesc de performanță, clasa standard, cu ampenaj în T.',
  mass: 360, S: 10.4, b: 15.0, c: .7, L: 7.2,
  aero: { CL0: .4, CLmax: 1.35, CD0: .0112, e: .9, SM: .12, Cmq: -15, Cmde: -1.1, Clp: -.6, Clb: -.08, Cnb: .05, Cnr: -.06, Cnda: -.055, Cndr: .05, roll: 35, rollRef: 27, Mcrit: .6, cdw: .1 },
  ctl: { de: .4, da: .3, dr: .5, trim: .2 },
  limits: { vne: 119, nmax: 5.3, nmin: -2.6, tdFpm: 700 },
  engine: null, flaps: null, spoilers: { cd: .06, cl: -.25, name: 'FRÂNE AER.' },
  gear: { retract: false, wheelR: .18, comp: .05, points: [
    { x: 0, y: -.55, z: -.12, kind: 'main' }, { x: 0, y: -.45, z: -1.7, kind: 'skid' },
    { x: 0, y: -.12, z: 4.4, kind: 'tail' }, { x: 7.5, y: .55, z: -.1, kind: 'tip' }, { x: -7.5, y: .55, z: -.1, kind: 'tip' }] },
  speeds: { vr: 38, vapp: 50, cruise: 52, winch: 55, airAlt: 1000 },
  geo: {
    fus: { zN: -2.3, L: 7.2, R: .36, nose: .2, noseR: .15, tail: .62, tailR: .12, tailUp: .2, sx: .9, sy: 1.1 },
    wing: { y: .12, z: -.42, cr: .95, ct: .4, sweep: 0, dih: 2.5, t: .14 },
    vtail: { y: .2, z: 3.9, h: 1.2, cr: .9, ct: .6, sweep: 25 },
    htail: { y: 1.35, z: 4.3, span: 2.6, cr: .6, ct: .4, sweep: 5 },
    canopy: { z: -1.0, y: .32, len: 1.4, r: .36, h: .34 },
    colors: { body: 0xf6f7f8, tail: 0x2b5fb8, accent: 0x2b5fb8 }
  },
  eye: [0, .4, -1.15], cam: { dist: 13, h: 2.3 },
  tips: 'Fineță ~37. Spiralează strâns (35–45° înclinare) în ascendențe, ține bila la mijloc cu palonierul.'
});
A.push({
  id: 'discus', fuel: 0, pay: 180, payName: 'apă de balast', name: 'Schempp-Hirth Discus-2a', cat: 'planor', maker: 'Schempp-Hirth Flugzeugbau', units: 'metric',
  desc: 'Planor monoloc de competiție, clasa standard 15 m, cu aripă în formă de seceră.',
  mass: 380, S: 10.16, b: 15.0, c: .68, L: 6.58,
  aero: { CL0: .45, CLmax: 1.45, CD0: .0077, e: .9, SM: .12, Cmq: -15, Cmde: -1.1, Clp: -.6, Clb: -.08, Cnb: .05, Cnr: -.06, Cnda: -.05, Cndr: .05, roll: 40, rollRef: 28, Mcrit: .6, cdw: .1 },
  ctl: { de: .4, da: .3, dr: .5, trim: .2 },
  limits: { vne: 146, nmax: 5.3, nmin: -2.65, tdFpm: 700 },
  engine: null, flaps: null, spoilers: { cd: .06, cl: -.25, name: 'FRÂNE AER.' },
  gear: { retract: false, wheelR: .18, comp: .05, points: [
    { x: 0, y: -.52, z: -.1, kind: 'main' }, { x: 0, y: -.42, z: -1.6, kind: 'skid' },
    { x: 0, y: -.1, z: 4.0, kind: 'tail' }, { x: 7.5, y: .55, z: .05, kind: 'tip' }, { x: -7.5, y: .55, z: .05, kind: 'tip' }] },
  speeds: { vr: 38, vapp: 52, cruise: 55, winch: 58, airAlt: 1000 },
  geo: {
    fus: { zN: -2.15, L: 6.58, R: .34, nose: .2, noseR: .15, tail: .64, tailR: .11, tailUp: .18, sx: .88, sy: 1.1 },
    wing: { y: .08, z: -.38, cr: .9, ct: .3, sweep: 3, dih: 3, t: .13 },
    vtail: { y: .2, z: 3.55, h: 1.15, cr: .85, ct: .55, sweep: 25 },
    htail: { y: 1.3, z: 3.95, span: 2.4, cr: .55, ct: .35, sweep: 8 },
    canopy: { z: -.95, y: .3, len: 1.5, r: .34, h: .32 },
    colors: { body: 0xffffff, tail: 0xffffff, accent: 0xd6303a }
  },
  eye: [0, .38, -1.1], cam: { dist: 13, h: 2.3 },
  tips: 'Fineță ~45: cel mai bun planor din joc. Viteza optimă între termici ~ 110–140 km/h.'
});

/* ======== AVIOANE MICI ======== */
A.push({
  id: 'c172', fuel: 145, pay: 300, payName: 'pasageri și bagaje', name: 'Cessna 172 Skyhawk', cat: 'mic', maker: 'Textron Aviation', units: 'imperial',
  desc: 'Cel mai răspândit avion de școală din lume. Aripă sus, tren fix.',
  mass: 1043, S: 16.2, b: 11.0, c: 1.49, L: 8.3, I: [1825, 2667, 1285],
  aero: { CL0: .25, CLmax: 1.6, CD0: .027, e: .85, SM: .185, Cmq: -12.4, Cmde: -1.28, Clp: -.47, Clb: -.089, Cnb: .065, Cnr: -.099, Cnda: -.04, Cndr: .0657, roll: 60, rollRef: 50, Mcrit: .6, cdw: .05 },
  ctl: { de: .44, da: .3, dr: .28, trim: .2 },
  limits: { vne: 163, nmax: 3.8, nmin: -1.5, tdFpm: 950 },
  engine: { type: 'prop', snd: 'piston', P: 165000, Ts: 2900, eta: .82, spool: .6, torque: 160, single: true, rpm: [600, 2700], cyl: 4, blades: 2, gearR: 1 },
  flaps: { names: ['0°', '10°', '20°', '30°'], cl: [0, .25, .45, .55], cd: [0, .005, .02, .045], vfe: [999, 110, 85, 85], to: 1, app: 2, rate: .35 },
  gear: { retract: false, wheelR: .3, comp: .08, points: [
    { x: 0, y: -1.65, z: -2.6, kind: 'nose' }, { x: -1.25, y: -1.65, z: .45, kind: 'main' }, { x: 1.25, y: -1.65, z: .45, kind: 'main' }] },
  speeds: { vr: 55, vapp: 65, cruise: 105, airAlt: 915 },
  geo: {
    fus: { zN: -4.2, L: 8.3, R: .7, nose: .18, noseR: .4, tail: .55, tailR: .18, tailUp: .25, sx: .95, sy: 1.05 },
    wing: { y: .85, z: -1.95, cr: 1.63, ct: 1.12, sweep: 0, dih: 1.7, t: .12, strut: true },
    htail: { y: .2, z: 3.0, span: 3.45, cr: 1.1, ct: .75, sweep: 5 },
    vtail: { y: .3, z: 2.65, h: 1.55, cr: 1.4, ct: .7, sweep: 35 },
    windows: 'cabin', props: [{ x: 0, y: 0, z: -4.45, r: .95 }],
    colors: { body: 0xf4f6f8, tail: 0x1d4f91, accent: 0xd6303a }
  },
  eye: [-.3, .85, -1.3], cam: { dist: 15, h: 3.2 },
  tips: 'Rotire la 55 kt, urcare la 74 kt, apropiere la 65 kt. Ține palonier dreapta la decolare.'
});
A.push({
  id: 'c182', fuel: 250, pay: 400, payName: 'pasageri și bagaje', name: 'Cessna 182T Skylane', cat: 'mic', maker: 'Textron Aviation', units: 'imperial',
  desc: 'Fratele mai puternic al lui 172: motor de 230 CP, elice cu pas variabil, 4 locuri.',
  mass: 1300, S: 16.2, b: 11.0, c: 1.5, L: 8.84,
  aero: { CL0: .27, CLmax: 1.62, CD0: .028, e: .83, SM: .17, Cmq: -12, Cmde: -1.25, Clp: -.47, Clb: -.09, Cnb: .065, Cnr: -.1, Cnda: -.04, Cndr: .065, roll: 55, rollRef: 55, Mcrit: .6, cdw: .05 },
  ctl: { de: .44, da: .3, dr: .28, trim: .22 },
  limits: { vne: 175, nmax: 3.8, nmin: -1.5, tdFpm: 950 },
  engine: { type: 'prop', snd: 'piston6', P: 192000, Ts: 3700, eta: .85, spool: .6, torque: 200, single: true, rpm: [700, 2400], cyl: 6, blades: 3, gearR: 1 },
  flaps: { names: ['0°', '10°', '20°', '30°'], cl: [0, .25, .45, .6], cd: [0, .005, .02, .05], vfe: [999, 140, 120, 100], to: 1, app: 2, rate: .35 },
  gear: { retract: false, wheelR: .32, comp: .08, points: [
    { x: 0, y: -1.7, z: -2.7, kind: 'nose' }, { x: -1.3, y: -1.7, z: .5, kind: 'main' }, { x: 1.3, y: -1.7, z: .5, kind: 'main' }] },
  speeds: { vr: 58, vapp: 70, cruise: 135, airAlt: 915 },
  geo: {
    fus: { zN: -4.45, L: 8.84, R: .72, nose: .18, noseR: .4, tail: .55, tailR: .18, tailUp: .25, sx: .95, sy: 1.05 },
    wing: { y: .9, z: -2.0, cr: 1.63, ct: 1.12, sweep: 0, dih: 1.7, t: .12, strut: true },
    htail: { y: .2, z: 3.2, span: 3.6, cr: 1.15, ct: .78, sweep: 5 },
    vtail: { y: .3, z: 2.8, h: 1.65, cr: 1.5, ct: .72, sweep: 35 },
    windows: 'cabin', props: [{ x: 0, y: 0, z: -4.7, r: 1.0 }],
    colors: { body: 0xf7f5f0, tail: 0x7a1f2b, accent: 0xc9a227 }
  },
  eye: [-.3, .88, -1.35], cam: { dist: 15.5, h: 3.3 },
  tips: 'Mai greu și mai rapid decât 172: croazieră ~140 kt. Apropiere 70 kt, flaps 30° la aterizare.'
});
A.push({
  id: 'iar46', fuel: 70, pay: 100, payName: 'pasager', name: 'IAR-46S', cat: 'mic', maker: 'IAR S.A. Brașov', units: 'metric',
  desc: 'Avion românesc biloc ușor, construit la Ghimbav, cu motor Rotax 914 turbo.',
  mass: 700, S: 14.2, b: 11.0, c: 1.3, L: 7.4,
  aero: { CL0: .3, CLmax: 1.55, CD0: .026, e: .82, SM: .18, Cmq: -12, Cmde: -1.2, Clp: -.47, Clb: -.08, Cnb: .065, Cnr: -.1, Cnda: -.035, Cndr: .065, roll: 70, rollRef: 45, Mcrit: .6, cdw: .05 },
  ctl: { de: .44, da: .3, dr: .3, trim: .2 },
  limits: { vne: 130, nmax: 4.4, nmin: -1.76, tdFpm: 950 },
  engine: { type: 'prop', snd: 'rotax', P: 95000, Ts: 2100, eta: .8, spool: .4, torque: 90, single: true, rpm: [1400, 5800], cyl: 4, blades: 3, gearR: 2.43 },
  flaps: { names: ['0°', '15°', '40°'], cl: [0, .3, .55], cd: [0, .01, .04], vfe: [999, 90, 80], to: 1, app: 2, rate: .3 },
  gear: { retract: false, wheelR: .25, comp: .07, points: [
    { x: 0, y: -1.3, z: -2.35, kind: 'nose' }, { x: -1.2, y: -1.3, z: .35, kind: 'main' }, { x: 1.2, y: -1.3, z: .35, kind: 'main' }] },
  speeds: { vr: 50, vapp: 60, cruise: 100, airAlt: 915 },
  geo: {
    fus: { zN: -3.4, L: 7.4, R: .6, nose: .2, noseR: .3, tail: .58, tailR: .15, tailUp: .2, sx: 1.0, sy: 1.0 },
    wing: { y: -.35, z: -1.05, cr: 1.55, ct: 1.03, sweep: 2, dih: 5, t: .13 },
    htail: { y: .05, z: 2.95, span: 3.0, cr: .85, ct: .55, sweep: 8 },
    vtail: { y: .3, z: 2.6, h: 1.25, cr: 1.15, ct: .6, sweep: 30 },
    canopy: { z: -.95, y: .45, len: 1.7, r: .56, h: .5 }, props: [{ x: 0, y: 0, z: -3.45, r: .85 }],
    colors: { body: 0xf6f7f8, tail: RO.blue, accent: RO.yellow, stripe: RO.red }
  },
  eye: [-.3, .62, -.9], cam: { dist: 13.5, h: 2.8 },
  tips: 'Ușor și agil. Rotire la ~90 km/h, apropiere la ~110 km/h cu flaps 40°.'
});
A.push({
  id: 'z142', fuel: 110, pay: 100, payName: 'pasager', name: 'Zlin Z-142', cat: 'mic', maker: 'ZLIN AIRCRAFT a.s.', units: 'metric',
  desc: 'Avion ceh de școală și acrobație, motor M337 cu 6 cilindri în linie, inversat.',
  mass: 950, S: 13.15, b: 9.16, c: 1.44, L: 7.33,
  aero: { CL0: .2, CLmax: 1.5, CD0: .03, e: .8, SM: .16, Cmq: -11, Cmde: -1.3, Clp: -.45, Clb: -.07, Cnb: .07, Cnr: -.11, Cnda: -.03, Cndr: .07, roll: 120, rollRef: 55, Mcrit: .6, cdw: .05 },
  ctl: { de: .45, da: .32, dr: .3, trim: .2 },
  limits: { vne: 178, nmax: 6, nmin: -3.5, tdFpm: 950 },
  engine: { type: 'prop', snd: 'piston6', P: 157000, Ts: 3300, eta: .8, spool: .5, torque: 190, single: true, rpm: [700, 2750], cyl: 6, blades: 2, gearR: 1 },
  flaps: { names: ['0°', '15°', '40°'], cl: [0, .3, .6], cd: [0, .012, .045], vfe: [999, 105, 90], to: 1, app: 2, rate: .3 },
  gear: { retract: false, wheelR: .26, comp: .07, points: [
    { x: 0, y: -1.35, z: -2.2, kind: 'nose' }, { x: -1.15, y: -1.35, z: .3, kind: 'main' }, { x: 1.15, y: -1.35, z: .3, kind: 'main' }] },
  speeds: { vr: 60, vapp: 70, cruise: 115, airAlt: 915 },
  geo: {
    fus: { zN: -3.0, L: 7.33, R: .62, nose: .22, noseR: .35, tail: .55, tailR: .15, tailUp: .2, sx: 1.0, sy: 1.0 },
    wing: { y: -.35, z: -1.05, cr: 1.75, ct: 1.1, sweep: 5, dih: 6, t: .14 },
    htail: { y: .0, z: 2.8, span: 3.2, cr: .9, ct: .6, sweep: 8 },
    vtail: { y: .3, z: 2.55, h: 1.3, cr: 1.2, ct: .6, sweep: 30 },
    canopy: { z: -.75, y: .48, len: 1.9, r: .58, h: .52 }, props: [{ x: 0, y: 0, z: -3.05, r: .95 }],
    colors: { body: 0xf4f4f4, tail: 0xc8202f, accent: 0xc8202f }
  },
  eye: [-.28, .66, -.7], cam: { dist: 13.5, h: 2.8 },
  tips: 'Acrobatic (+6 / −3,5 g). Încearcă un tonou: viteză ~250 km/h, botul puțin sus, manșa la stânga.'
});
A.push({
  id: 'wilga', fuel: 140, pay: 300, payName: 'pasageri / parașutiști', name: 'PZL-104 Wilga 35A', cat: 'mic', maker: 'PZL Warszawa-Okęcie', units: 'metric',
  desc: 'Avion polonez STOL cu motor stelat de 260 CP, faimos în aerocluburile din România pentru remorcaj și parașutism.',
  mass: 1150, S: 15.5, b: 11.14, c: 1.4, L: 8.1,
  aero: { CL0: .45, CLmax: 2.0, CD0: .07, e: .75, SM: .2, Cmq: -13, Cmde: -1.3, Clp: -.5, Clb: -.1, Cnb: .08, Cnr: -.12, Cnda: -.045, Cndr: .07, roll: 50, rollRef: 40, Mcrit: .55, cdw: .05 },
  ctl: { de: .46, da: .32, dr: .32, trim: .22 },
  limits: { vne: 145, nmax: 3.8, nmin: -1.5, tdFpm: 1000 },
  engine: { type: 'prop', snd: 'radial', P: 194000, Ts: 4600, eta: .75, spool: .7, torque: 260, single: true, rpm: [600, 2350], cyl: 9, blades: 2, gearR: .787 },
  flaps: { names: ['0°', '21°', '44°'], cl: [0, .6, 1.1], cd: [0, .03, .08], vfe: [999, 85, 75], to: 1, app: 2, rate: .3 },
  gear: { retract: false, wheelR: .33, comp: .09, points: [
    { x: -1.4, y: -1.75, z: -.85, kind: 'main' }, { x: 1.4, y: -1.75, z: -.85, kind: 'main' }, { x: 0, y: -.95, z: 4.2, kind: 'tail' }] },
  speeds: { vr: 40, vapp: 50, cruise: 90, airAlt: 915 },
  geo: {
    fus: { zN: -3.4, L: 8.1, R: .75, nose: .12, noseR: .85, tail: .55, tailR: .14, tailUp: .35, sx: .85, sy: 1.12 },
    wing: { y: 1.05, z: -1.4, cr: 1.4, ct: 1.4, sweep: 0, dih: 1, t: .13, strut: false },
    htail: { y: .45, z: 3.6, span: 3.8, cr: 1.0, ct: .9, sweep: 0 },
    vtail: { y: .5, z: 3.35, h: 1.55, cr: 1.25, ct: .8, sweep: 20 },
    windows: 'wilga', radial: true, props: [{ x: 0, y: 0, z: -3.55, r: 1.32 }],
    colors: { body: 0xf2b600, tail: 0xf2b600, accent: 0x1a1a1a, wing: 0xf7f2e4 }
  },
  eye: [-.3, .85, -1.6], cam: { dist: 15, h: 3.2 },
  tips: 'Tren clasic (roată de coadă): la decolare împinge ușor manșa ca să ridici coada, ține direcția cu palonierul. Decolează în ~120 m.'
});
A.push({
  id: 'e330', fuel: 60, pay: 0, payName: '', name: 'Extra 330SC', cat: 'mic', maker: 'Extra Flugzeugproduktions- und Vertriebs-GmbH', units: 'imperial',
  desc: 'Avion monoloc de acrobație de concurs: ±10 g, rulează cu 400°/s.',
  mass: 720, S: 10.94, b: 7.5, c: 1.46, L: 6.6,
  aero: { CL0: 0, CLmax: 1.35, CD0: .028, e: .8, SM: .1, Cmq: -10, Cmde: -1.5, Clp: -.45, Clb: -.02, Cnb: .08, Cnr: -.12, Cnda: -.01, Cndr: .08, roll: 400, rollRef: 70, Mcrit: .65, cdw: .05 },
  ctl: { de: .5, da: .4, dr: .4, trim: .15 },
  limits: { vne: 220, nmax: 10, nmin: -10, tdFpm: 950 },
  engine: { type: 'prop', snd: 'piston6', P: 235000, Ts: 5000, eta: .82, spool: .35, torque: 260, single: true, rpm: [750, 2700], cyl: 6, blades: 3, gearR: 1, loud: 1.3 },
  flaps: null,
  gear: { retract: false, wheelR: .27, comp: .07, points: [
    { x: -.95, y: -1.45, z: -1.0, kind: 'main' }, { x: .95, y: -1.45, z: -1.0, kind: 'main' }, { x: 0, y: -.75, z: 3.35, kind: 'tail' }] },
  speeds: { vr: 60, vapp: 80, cruise: 150, airAlt: 915 },
  geo: {
    fus: { zN: -2.85, L: 6.6, R: .55, nose: .2, noseR: .4, tail: .55, tailR: .14, tailUp: .15, sx: .95, sy: 1.05 },
    wing: { y: -.05, z: -1.1, cr: 1.95, ct: .95, sweep: 8, dih: 0, t: .15 },
    htail: { y: .1, z: 2.6, span: 3.2, cr: .9, ct: .6, sweep: 8 },
    vtail: { y: .3, z: 2.4, h: 1.25, cr: 1.1, ct: .55, sweep: 35 },
    canopy: { z: -.2, y: .45, len: 1.6, r: .45, h: .45 }, props: [{ x: 0, y: 0, z: -2.9, r: .97 }],
    colors: { body: 0xffffff, tail: 0xd42a2a, accent: 0xd42a2a, wing: 0xd42a2a }
  },
  eye: [0, .7, -.15], cam: { dist: 12, h: 2.5 },
  tips: 'Profil simetric: zboară la fel de bine pe spate. Tren clasic: atenție la decolare, coada se ridică repede.'
});
A.push({
  id: 'e300', fuel: 85, pay: 100, payName: 'pasager', name: 'Extra 300L', cat: 'mic', maker: 'Extra Flugzeugproduktions- und Vertriebs-GmbH', units: 'imperial',
  desc: 'Varianta biloc de acrobație, aripă jos, ±8 g cu doi oameni la bord.',
  mass: 820, S: 10.7, b: 8.0, c: 1.34, L: 6.94,
  aero: { CL0: 0, CLmax: 1.35, CD0: .028, e: .8, SM: .12, Cmq: -10, Cmde: -1.45, Clp: -.45, Clb: -.03, Cnb: .08, Cnr: -.12, Cnda: -.01, Cndr: .08, roll: 340, rollRef: 70, Mcrit: .65, cdw: .05 },
  ctl: { de: .5, da: .4, dr: .4, trim: .15 },
  limits: { vne: 219, nmax: 8, nmin: -8, tdFpm: 950 },
  engine: { type: 'prop', snd: 'piston6', P: 224000, Ts: 4800, eta: .82, spool: .35, torque: 250, single: true, rpm: [750, 2700], cyl: 6, blades: 3, gearR: 1, loud: 1.25 },
  flaps: null,
  gear: { retract: false, wheelR: .27, comp: .07, points: [
    { x: -1.0, y: -1.45, z: -1.0, kind: 'main' }, { x: 1.0, y: -1.45, z: -1.0, kind: 'main' }, { x: 0, y: -.75, z: 3.5, kind: 'tail' }] },
  speeds: { vr: 60, vapp: 80, cruise: 145, airAlt: 915 },
  geo: {
    fus: { zN: -2.95, L: 6.94, R: .56, nose: .2, noseR: .4, tail: .55, tailR: .14, tailUp: .15, sx: .95, sy: 1.05 },
    wing: { y: -.3, z: -1.05, cr: 1.85, ct: .85, sweep: 8, dih: 0, t: .15 },
    htail: { y: .1, z: 2.75, span: 3.2, cr: .9, ct: .6, sweep: 8 },
    vtail: { y: .3, z: 2.55, h: 1.25, cr: 1.1, ct: .55, sweep: 35 },
    canopy: { z: -.3, y: .45, len: 2.2, r: .46, h: .46 }, props: [{ x: 0, y: 0, z: -3.0, r: .97 }],
    colors: { body: 0xffffff, tail: 0x1f5fb5, accent: 0x1f5fb5, wing: 0xffffff }
  },
  eye: [0, .7, 0], cam: { dist: 12, h: 2.5 },
  tips: 'Ca 330SC, dar puțin mai greu. Ideal pentru looping (intră la ~150 kt) și tonouri.'
});

/* ======== COMERCIALE ======== */
const airliner = { Clp: -.42, Clb: -.1, Cnb: .1, Cnr: -.15, Cnda: -.005, Cndr: .08, Cldr: .01, CYb: -.6, CYdr: -.2 };
A.push({
  id: 'a320', fuel: 18700, pay: 18000, payName: 'pasageri și bagaje', name: 'Airbus A320neo', cat: 'comercial', maker: 'Airbus SAS', livery: 'culori în stilul Wizz Air', units: 'imperial',
  desc: 'Avion de linie cu fly-by-wire: manșa comandă factorul de sarcină, avionul își ține singur unghiul și se protejează la angajare.',
  mass: 64000, S: 122.6, b: 35.8, c: 4.29, L: 37.57, I: [3.3e6, 4.4e6, 1.28e6],
  aero: Object.assign({ CL0: .25, CLmax: 1.45, CD0: .022, e: .8, sweep: 25, SM: .12, Cmq: -22, Cmde: -1.3, roll: 15, rollRef: 130, Mcrit: .79, cdw: .1 }, airliner),
  ctl: { de: .52, da: .35, dr: .45, trim: .3, fbw: 'airbus' },
  limits: { vne: 350, mmo: .82, nmax: 2.5, nmin: -1, tdFpm: 1000, gearV: 280 },
  engine: { type: 'jet', snd: 'turbofan', n: 2, Tdry: 240000, spool: 4, lapse: .45, rev: .35, dy: -2.3 },
  flaps: { names: ['0', '1', '2', '3', 'FULL'], cl: [0, .35, .65, .85, 1.05], cd: [0, .008, .02, .035, .055], vfe: [999, 230, 200, 185, 177], to: 1, app: 4, rate: .22 },
  spoilers: { cd: .08, cl: -.45, name: 'SPOILERE', ground: true },
  gear: { retract: true, wheelR: .6, comp: .2, wheels: 'dual', points: [
    { x: 0, y: -4.45, z: -12.6, kind: 'nose' }, { x: -3.8, y: -4.45, z: 1.6, kind: 'main' }, { x: 3.8, y: -4.45, z: 1.6, kind: 'main' }] },
  speeds: { vr: 145, vapp: 135, cruise: 250, airAlt: 2500, runway: 2000 },
  geo: {
    fus: { zN: -17.0, L: 37.57, R: 1.98, nose: .1, noseR: .2, tail: .26, tailR: .14, tailUp: 1.1, sx: 1, sy: 1.05 },
    wing: { y: -1.3, z: -4.2, cr: 6.1, ct: 1.5, sweep: 27, dih: 5, t: .11, winglet: true },
    htail: { y: .9, z: 14.1, span: 12.45, cr: 3.6, ct: 1.3, sweep: 32, dih: 6 },
    vtail: { y: 1.8, z: 11.4, h: 5.9, cr: 5.5, ct: 2.2, sweep: 38 },
    pods: [{ x: 5.75, y: -2.75, z: -7.2, r: 1.05, len: 4.2 }, { x: -5.75, y: -2.75, z: -7.2, r: 1.05, len: 4.2 }],
    windows: 'airliner',
    colors: { body: 0xffffff, tail: 0xc6007e, accent: 0x2c2a6b, engine: 0xc6007e, belly: 0xc6007e }
  },
  eye: [-.55, 1.0, -15.4], cam: { dist: 62, h: 12 },
  tips: 'Fly-by-wire: manșa neutră = avionul își ține traiectoria. La decolare: CONF 1+F (F o dată), motor plin, rotire la 145 kt. Apropiere 135 kt, CONF FULL, tren jos (G). La aterizare spoilerele ies singure; Z = revers.'
});
A.push({
  id: 'b738', fuel: 20800, pay: 19000, payName: 'pasageri și bagaje', name: 'Boeing 737-800', cat: 'comercial', maker: 'The Boeing Company', livery: 'culori în stilul TAROM', units: 'imperial',
  desc: 'Avion de linie cu comenzi clasice: îl trimui des (Q/E), motoarele sub aripă ridică botul când dai motor.',
  mass: 65000, S: 124.6, b: 35.8, c: 3.96, L: 39.5, I: [3.6e6, 4.8e6, 1.3e6],
  aero: Object.assign({ CL0: .25, CLmax: 1.45, CD0: .022, e: .8, sweep: 25, SM: .12, Cmq: -22, Cmde: -1.35, roll: 30, rollRef: 140, Mcrit: .79, cdw: .1 }, airliner),
  ctl: { de: .52, da: .35, dr: .45, trim: .3, yd: true },
  limits: { vne: 340, mmo: .82, nmax: 2.5, nmin: -1, tdFpm: 1000, gearV: 270 },
  engine: { type: 'jet', snd: 'cfm', n: 2, Tdry: 242000, spool: 4, lapse: .45, rev: .35, dy: -2.4 },
  flaps: { names: ['0', '1', '5', '15', '30', '40'], cl: [0, .25, .45, .7, .95, 1.1], cd: [0, .005, .012, .025, .045, .07], vfe: [999, 250, 250, 200, 175, 162], to: 2, app: 4, rate: .22 },
  spoilers: { cd: .08, cl: -.45, name: 'SPOILERE', ground: true },
  gear: { retract: true, wheelR: .55, comp: .2, wheels: 'dual', points: [
    { x: 0, y: -4.15, z: -15.0, kind: 'nose' }, { x: -2.86, y: -4.15, z: 1.6, kind: 'main' }, { x: 2.86, y: -4.15, z: 1.6, kind: 'main' }] },
  speeds: { vr: 150, vapp: 145, cruise: 250, airAlt: 2500, runway: 2100 },
  geo: {
    fus: { zN: -18.0, L: 39.5, R: 1.88, nose: .1, noseR: .2, tail: .26, tailR: .13, tailUp: 1.1, sx: 1, sy: 1.05 },
    wing: { y: -1.2, z: -4.6, cr: 6.3, ct: 1.25, sweep: 27, dih: 6, t: .11, winglet: true },
    htail: { y: .7, z: 15.2, span: 14.35, cr: 3.8, ct: 1.2, sweep: 32, dih: 7 },
    vtail: { y: 1.7, z: 12.8, h: 6.2, cr: 6.0, ct: 2.0, sweep: 40 },
    pods: [{ x: 4.9, y: -2.45, z: -7.4, r: .95, len: 3.8 }, { x: -4.9, y: -2.45, z: -7.4, r: .95, len: 3.8 }],
    windows: 'airliner',
    colors: { body: 0xffffff, tail: 0x1b3f8b, accent: 0x1b3f8b, engine: 0xc9d0da }
  },
  eye: [-.55, .95, -16.4], cam: { dist: 64, h: 12 },
  tips: 'Flaps 5 la decolare, rotire la 150 kt, apoi trim. Apropiere 145 kt cu flaps 30. Atenție la cozi: nu ridica botul peste 10° la sol.'
});
A.push({
  id: 'b773', fuel: 145000, pay: 60000, payName: 'pasageri și marfă', name: 'Boeing 777-300ER', cat: 'comercial', maker: 'The Boeing Company', livery: 'culori în stilul Turkish Airlines', units: 'imperial',
  desc: 'Cel mai mare bimotor de linie din joc (73,9 m). Fly-by-wire Boeing, motoare GE90 de 513 kN fiecare.',
  mass: 250000, S: 436.8, b: 64.8, c: 8.0, L: 73.9, I: [4.2e7, 5.6e7, 1.9e7],
  aero: Object.assign({ CL0: .25, CLmax: 1.4, CD0: .02, e: .82, sweep: 31.6, SM: .1, Cmq: -25, Cmde: -1.3, roll: 15, rollRef: 140, Mcrit: .84, cdw: .1 }, airliner),
  ctl: { de: .5, da: .35, dr: .45, trim: .3, fbw: 'boeing' },
  limits: { vne: 330, mmo: .89, nmax: 2.5, nmin: -1, tdFpm: 1000, gearV: 270 },
  engine: { type: 'jet', snd: 'turbofanBig', n: 2, Tdry: 1026000, spool: 5, lapse: .45, rev: .35, dy: -3.2 },
  flaps: { names: ['0', '1', '5', '15', '20', '25', '30'], cl: [0, .3, .5, .75, .85, .95, 1.1], cd: [0, .006, .012, .025, .032, .045, .06], vfe: [999, 255, 235, 215, 195, 185, 170], to: 2, app: 6, rate: .2 },
  spoilers: { cd: .08, cl: -.45, name: 'SPOILERE', ground: true },
  gear: { retract: true, wheelR: .65, comp: .24, wheels: 'bogie', points: [
    { x: 0, y: -6.3, z: -28.5, kind: 'nose' }, { x: -5.5, y: -6.3, z: 3.0, kind: 'main' }, { x: 5.5, y: -6.3, z: 3.0, kind: 'main' }] },
  speeds: { vr: 165, vapp: 150, cruise: 250, airAlt: 2500, runway: 3000 },
  geo: {
    fus: { zN: -34.0, L: 73.9, R: 3.1, nose: .08, noseR: .2, tail: .24, tailR: .12, tailUp: 1.6, sx: 1, sy: 1.04 },
    wing: { y: -2.0, z: -8.5, cr: 13.0, ct: 2.7, sweep: 32, dih: 6, t: .1 },
    htail: { y: 1.2, z: 28.0, span: 21.5, cr: 6.5, ct: 2.0, sweep: 35, dih: 6 },
    vtail: { y: 2.8, z: 24.0, h: 9.3, cr: 10.0, ct: 3.2, sweep: 40 },
    pods: [{ x: 9.7, y: -3.4, z: -13.5, r: 1.95, len: 7.3 }, { x: -9.7, y: -3.4, z: -13.5, r: 1.95, len: 7.3 }],
    windows: 'airliner',
    colors: { body: 0xffffff, tail: 0xc8102e, accent: 0xc8102e, engine: 0xd7dbe0 }
  },
  eye: [-.6, 1.6, -31.5], cam: { dist: 115, h: 22 },
  tips: 'Are nevoie de pistă lungă (Otopeni, Constanța, Timișoara). Flaps 5 la decolare, rotire la 165 kt, lin: coada e la 40 m în spatele tău.'
});
A.push({
  id: 'atr72', fuel: 5000, pay: 7000, payName: 'pasageri', name: 'ATR 72-600', cat: 'comercial', maker: 'ATR', livery: 'culori în stilul TAROM', units: 'imperial',
  desc: 'Turbopropulsor regional cu aripă sus și ampenaj în T, cu elice cu 6 pale.',
  mass: 20000, S: 61.0, b: 27.05, c: 2.3, L: 27.17, I: [5.5e5, 9.0e5, 4.0e5],
  aero: Object.assign({ CL0: .35, CLmax: 1.65, CD0: .027, e: .82, sweep: 3, SM: .15, Cmq: -18, Cmde: -1.3, roll: 25, rollRef: 100, Mcrit: .65, cdw: .1 }, airliner),
  ctl: { de: .45, da: .3, dr: .4, trim: .25, yd: true },
  limits: { vne: 250, nmax: 2.5, nmin: -1, tdFpm: 1000, gearV: 185 },
  engine: { type: 'prop', snd: 'turboprop', n: 2, P: 3690000, Ts: 66000, eta: .85, spool: 1.5, rev: .4, rpm: [820, 1200], blades: 6, gearR: 1 },
  flaps: { names: ['0', '15', '30'], cl: [0, .55, .95], cd: [0, .02, .05], vfe: [999, 185, 150], to: 1, app: 2, rate: .2 },
  spoilers: null,
  gear: { retract: true, wheelR: .45, comp: .2, wheels: 'dual', points: [
    { x: 0, y: -2.35, z: -9.5, kind: 'nose' }, { x: -2.05, y: -2.35, z: 1.0, kind: 'main' }, { x: 2.05, y: -2.35, z: 1.0, kind: 'main' }] },
  speeds: { vr: 110, vapp: 115, cruise: 200, airAlt: 2000, runway: 1300 },
  geo: {
    fus: { zN: -12.0, L: 27.17, R: 1.4, nose: .12, noseR: .22, tail: .3, tailR: .14, tailUp: 1.0, sx: 1, sy: 1.08 },
    wing: { y: 1.6, z: -2.6, cr: 2.6, ct: 1.5, sweep: 3, dih: 2, t: .13 },
    vtail: { y: 1.3, z: 9.6, h: 4.2, cr: 4.5, ct: 2.0, sweep: 35 },
    htail: { y: 5.4, z: 12.6, span: 7.3, cr: 1.7, ct: 1.0, sweep: 10 },
    nacelles: [{ x: 4.05, y: 1.2, z: -4.8, r: .55, len: 4.6 }, { x: -4.05, y: 1.2, z: -4.8, r: .55, len: 4.6 }],
    props: [{ x: 4.05, y: 1.2, z: -5.1, r: 1.97 }, { x: -4.05, y: 1.2, z: -5.1, r: 1.97 }],
    windows: 'airliner', sponsons: true,
    colors: { body: 0xffffff, tail: 0x1b3f8b, accent: 0x1b3f8b, engine: 0xffffff }
  },
  eye: [-.5, .85, -10.6], cam: { dist: 48, h: 9 },
  tips: 'Flaps 15 la decolare, rotire la 110 kt. Apropiere 115 kt, flaps 30. Merge și pe piste mai scurte (Tulcea, Suceava).'
});

/* ======== MILITARE ======== */
const fighter = { Clp: -.3, Clb: -.05, Cnb: .09, Cnr: -.25, Cnda: -.005, Cndr: .06, Cldr: .005, CYb: -.8, CYdr: -.15 };
A.push({
  id: 'f16', fuel: 3200, pay: 4000, payName: 'armament', name: 'General Dynamics F-16C Fighting Falcon', cat: 'militar', maker: 'Lockheed Martin', livery: 'Forțele Aeriene Române', units: 'imperial',
  desc: 'Avionul de vânătoare al Forțelor Aeriene Române (Baza 86 Fetești). Instabil aerodinamic, ținut în aer de fly-by-wire, limită de 9 g.',
  mass: 12000, S: 27.87, b: 9.45, c: 3.45, L: 15.06, I: [75674, 85552, 12875],
  aero: Object.assign({ CL0: .05, CLmax: 1.6, CD0: .021, e: .8, sweep: 40, CLa: 3.6, SM: .03, Cmq: -5, Cmde: -.9, roll: 300, rollRef: 180, Mcrit: .9, cdw: .03, aMax: .44 }, fighter),
  ctl: { de: .44, da: .38, dr: .5, trim: .2, fbw: 'fighter', pmax: 300, nmaxC: 9 },
  limits: { vne: 800, nmax: 9, nmin: -3, tdFpm: 1000, gearV: 300 },
  engine: { type: 'jet', snd: 'fighter', n: 1, Tdry: 76000, Tab: 129000, spool: 2, lapse: .1, dy: 0, nozzles: [{ x: 0, y: .05, z: 7.65, r: .55 }] },
  flaps: { auto: true, cl: .25, cd: .02 }, spoilers: { cd: .07, cl: 0, name: 'FRÂNĂ AER.' },
  gear: { retract: true, wheelR: .35, comp: .18, points: [
    { x: 0, y: -2.1, z: -3.6, kind: 'nose' }, { x: -1.2, y: -2.1, z: .9, kind: 'main' }, { x: 1.2, y: -2.1, z: .9, kind: 'main' }] },
  speeds: { vr: 150, vapp: 150, cruise: 350, airAlt: 3000, runway: 1500 },
  geo: {
    fus: { zN: -7.0, L: 15.06, R: .85, nose: .26, noseR: .04, tail: .16, tailR: .62, tailUp: .1, sx: 1.25, sy: 1.0 },
    wing: { y: -.1, z: -1.8, cr: 5.0, ct: 1.0, sweep: 40, dih: 0, t: .05 },
    strake: { y: -.05, z: -5.0, span: 1.2, cr: 3.6, ct: .3, sweep: 72 },
    htail: { y: -.15, z: 5.4, span: 5.6, cr: 2.4, ct: .8, sweep: 40, dih: -10 },
    vtail: { y: .55, z: 4.1, h: 2.9, cr: 3.2, ct: 1.1, sweep: 47 },
    intakes: [{ x: 0, y: -1.0, z: -2.3, w: 1.0, h: .7, len: 3.0 }],
    nozzles: [{ x: 0, y: .05, z: 7.65, r: .55, len: 1.0 }],
    canopy: { z: -4.3, y: .72, len: 2.7, r: .55, h: .55 },
    colors: { body: 0x8a939a, tail: 0x8a939a, accent: 0x6c757c }, roundel: true
  },
  eye: [0, 1.0, -4.5], cam: { dist: 22, h: 4.5 },
  tips: 'Maneta peste 90% = postcombustie (AB). Rotire la ~150 kt, tren sus sub 300 kt. Manșa comandă g, nu poți depăși 9 g. X = frână aerodinamică.'
});
A.push({
  id: 'f18', fuel: 4900, pay: 5000, payName: 'armament', name: 'McDonnell Douglas F/A-18C Hornet', cat: 'militar', maker: 'The Boeing Company', units: 'imperial',
  desc: 'Bimotor de vânătoare îmbarcat: tren foarte rezistent, zboară controlat la incidențe mari datorită extensiilor de la rădăcina aripii.',
  mass: 15000, S: 37.16, b: 11.43, c: 3.51, L: 17.07, I: [205000, 230000, 31000],
  aero: Object.assign({ CL0: .05, CLmax: 1.75, CD0: .023, CLa: 3.8, e: .78, sweep: 26, SM: .04, Cmq: -6, Cmde: -.9, roll: 220, rollRef: 170, Mcrit: .88, cdw: .035, aMax: .6 }, fighter),
  ctl: { de: .44, da: .38, dr: .5, trim: .2, fbw: 'fighter', pmax: 220, nmaxC: 7.5 },
  limits: { vne: 750, nmax: 7.5, nmin: -3, tdFpm: 1500, gearV: 250 },
  engine: { type: 'jet', snd: 'fighter', n: 2, Tdry: 98000, Tab: 158000, spool: 2.2, lapse: .1, dy: 0, nozzles: [{ x: .6, y: 0, z: 8.4, r: .48 }, { x: -.6, y: 0, z: 8.4, r: .48 }] },
  flaps: { auto: true, cl: .3, cd: .025 }, spoilers: { cd: .07, cl: 0, name: 'FRÂNĂ AER.' },
  gear: { retract: true, wheelR: .38, comp: .2, points: [
    { x: 0, y: -2.3, z: -5.2, kind: 'nose' }, { x: -1.6, y: -2.3, z: .8, kind: 'main' }, { x: 1.6, y: -2.3, z: .8, kind: 'main' }] },
  speeds: { vr: 145, vapp: 140, cruise: 350, airAlt: 3000, runway: 1500 },
  geo: {
    fus: { zN: -8.5, L: 17.07, R: .9, nose: .25, noseR: .04, tail: .14, tailR: .75, tailUp: .1, sx: 1.35, sy: .95 },
    wing: { y: 0, z: -1.3, cr: 4.5, ct: 1.7, sweep: 26, dih: -3, t: .05 },
    strake: { y: 0, z: -6.2, span: 1.3, cr: 5.2, ct: .5, sweep: 75 },
    htail: { y: .1, z: 5.5, span: 6.6, cr: 2.5, ct: 1.0, sweep: 42, dih: -2 },
    vtail: { y: .6, z: 3.6, h: 3.1, cr: 2.6, ct: 1.1, sweep: 35, n: 2, x: 1.0, cant: 20 },
    intakes: [{ x: 1.05, y: -.45, z: -1.9, w: .7, h: .7, len: 3.0 }, { x: -1.05, y: -.45, z: -1.9, w: .7, h: .7, len: 3.0 }],
    nozzles: [{ x: .6, y: 0, z: 8.4, r: .48, len: .9 }, { x: -.6, y: 0, z: 8.4, r: .48, len: .9 }],
    canopy: { z: -5.0, y: .82, len: 2.8, r: .55, h: .55 },
    colors: { body: 0x9aa3aa, tail: 0x9aa3aa, accent: 0x7d868d }
  },
  eye: [0, 1.1, -5.2], cam: { dist: 24, h: 5 },
  tips: 'Poți zbura încet cu botul foarte sus (până la ~35°). Trenul suportă aterizări „de portavion” de 1500 ft/min.'
});
A.push({
  id: 'typhoon', fuel: 5000, pay: 5000, payName: 'armament', name: 'Eurofighter Typhoon', cat: 'militar', maker: 'Eurofighter Jagdflugzeug GmbH', units: 'imperial',
  desc: 'Avion de vânătoare cu aripă delta și canarde, foarte instabil, extrem de agil și cu tracțiune mare.',
  mass: 15500, S: 51.2, b: 10.95, c: 5.0, L: 15.96, I: [190000, 215000, 26000],
  aero: Object.assign({ CL0: .02, CLmax: 1.5, CD0: .02, e: .75, sweep: 53, CLa: 3.1, SM: .02, Cmq: -4, Cmde: -.8, roll: 250, rollRef: 180, Mcrit: .92, cdw: .028, aMax: .52 }, fighter),
  ctl: { de: .44, da: .4, dr: .5, trim: .2, fbw: 'fighter', pmax: 250, nmaxC: 9 },
  limits: { vne: 800, nmax: 9, nmin: -3, tdFpm: 1000, gearV: 290 },
  engine: { type: 'jet', snd: 'fighter', n: 2, Tdry: 120000, Tab: 180000, spool: 1.8, lapse: .08, dy: 0, nozzles: [{ x: .5, y: -.1, z: 7.95, r: .5 }, { x: -.5, y: -.1, z: 7.95, r: .5 }] },
  flaps: { auto: true, cl: .2, cd: .02 }, spoilers: { cd: .07, cl: 0, name: 'FRÂNĂ AER.' },
  gear: { retract: true, wheelR: .38, comp: .18, points: [
    { x: 0, y: -2.25, z: -4.6, kind: 'nose' }, { x: -1.75, y: -2.25, z: 1.0, kind: 'main' }, { x: 1.75, y: -2.25, z: 1.0, kind: 'main' }] },
  speeds: { vr: 150, vapp: 145, cruise: 350, airAlt: 3000, runway: 1500 },
  geo: {
    fus: { zN: -8.0, L: 15.96, R: .85, nose: .28, noseR: .04, tail: .14, tailR: .75, tailUp: 0, sx: 1.3, sy: 1.0 },
    wing: { y: -.25, z: -2.2, cr: 8.0, ct: .9, sweep: 53, dih: -3, t: .04 },
    canard: { y: .15, z: -5.2, span: 4.0, cr: 1.5, ct: .6, sweep: 50 },
    vtail: { y: .7, z: 3.4, h: 2.9, cr: 4.0, ct: 1.0, sweep: 50 },
    intakes: [{ x: 0, y: -1.05, z: -2.6, w: 1.2, h: .8, len: 3.6 }],
    nozzles: [{ x: .5, y: -.1, z: 7.95, r: .5, len: .9 }, { x: -.5, y: -.1, z: 7.95, r: .5, len: .9 }],
    canopy: { z: -5.6, y: .78, len: 2.5, r: .5, h: .52 },
    colors: { body: 0x8a949b, tail: 0x8a949b, accent: 0x737d84 }
  },
  eye: [0, 1.05, -5.7], cam: { dist: 23, h: 4.6 },
  tips: 'Raport tracțiune/greutate peste 1: cu AB urcă vertical. Canardele lucrează automat.'
});
A.push({
  id: 'rafale', fuel: 4700, pay: 5000, payName: 'armament', name: 'Dassault Rafale', cat: 'militar', maker: 'Dassault Aviation', units: 'imperial',
  desc: 'Avion francez multirol, delta cu canarde apropiate, foarte stabil la viteze mici de apropiere.',
  mass: 14000, S: 45.7, b: 10.9, c: 5.4, L: 15.27, I: [170000, 195000, 24000],
  aero: Object.assign({ CL0: .03, CLmax: 1.55, CD0: .021, e: .75, sweep: 48, CLa: 3.1, SM: .02, Cmq: -4, Cmde: -.8, roll: 270, rollRef: 180, Mcrit: .92, cdw: .03, aMax: .55 }, fighter),
  ctl: { de: .44, da: .4, dr: .5, trim: .2, fbw: 'fighter', pmax: 270, nmaxC: 9 },
  limits: { vne: 750, nmax: 9, nmin: -3.2, tdFpm: 1100, gearV: 280 },
  engine: { type: 'jet', snd: 'fighter', n: 2, Tdry: 100000, Tab: 150000, spool: 1.9, lapse: .1, dy: 0, nozzles: [{ x: .45, y: -.1, z: 7.6, r: .46 }, { x: -.45, y: -.1, z: 7.6, r: .46 }] },
  flaps: { auto: true, cl: .22, cd: .02 }, spoilers: { cd: .07, cl: 0, name: 'FRÂNĂ AER.' },
  gear: { retract: true, wheelR: .38, comp: .18, points: [
    { x: 0, y: -2.25, z: -4.0, kind: 'nose' }, { x: -1.35, y: -2.25, z: .9, kind: 'main' }, { x: 1.35, y: -2.25, z: .9, kind: 'main' }] },
  speeds: { vr: 140, vapp: 135, cruise: 350, airAlt: 3000, runway: 1400 },
  geo: {
    fus: { zN: -7.6, L: 15.27, R: .85, nose: .27, noseR: .04, tail: .14, tailR: .72, tailUp: 0, sx: 1.25, sy: 1.0 },
    wing: { y: -.2, z: -1.6, cr: 7.5, ct: 1.0, sweep: 48, dih: -2, t: .04 },
    canard: { y: .3, z: -3.7, span: 4.2, cr: 1.4, ct: .7, sweep: 45 },
    vtail: { y: .7, z: 3.2, h: 2.8, cr: 3.8, ct: 1.1, sweep: 47 },
    intakes: [{ x: .95, y: -.55, z: -3.0, w: .7, h: .75, len: 3.0 }, { x: -.95, y: -.55, z: -3.0, w: .7, h: .75, len: 3.0 }],
    nozzles: [{ x: .45, y: -.1, z: 7.6, r: .46, len: .9 }, { x: -.45, y: -.1, z: 7.6, r: .46, len: .9 }],
    canopy: { z: -5.0, y: .78, len: 2.5, r: .5, h: .52 },
    colors: { body: 0x5f6870, tail: 0x5f6870, accent: 0x4b535a }
  },
  eye: [0, 1.05, -5.1], cam: { dist: 23, h: 4.6 },
  tips: 'Apropiere lentă, la 135 kt, cu botul sus (~16°). Nu are frână de coadă: frânează devreme.'
});
A.push({
  id: 'c130', fuel: 20000, pay: 19000, payName: 'marfă', name: 'Lockheed C-130J Super Hercules', cat: 'militar', maker: 'Lockheed Martin', livery: 'Forțele Aeriene Române', units: 'imperial',
  desc: 'Avion de transport cu 4 turbopropulsoare și elice cu 6 pale. Forțele Aeriene Române folosesc Hercules la Baza 90 Otopeni.',
  mass: 60000, S: 162.1, b: 40.41, c: 4.16, L: 29.79, I: [2.2e6, 3.4e6, 1.6e6],
  aero: Object.assign({ CL0: .35, CLmax: 1.7, CD0: .03, e: .8, sweep: 0, SM: .15, Cmq: -18, Cmde: -1.3, roll: 25, rollRef: 100, Mcrit: .65, cdw: .1 }, airliner),
  ctl: { de: .45, da: .3, dr: .4, trim: .25, yd: true },
  limits: { vne: 250, nmax: 2.5, nmin: -1, tdFpm: 1100, gearV: 185 },
  engine: { type: 'prop', snd: 'turboprop', n: 4, P: 13800000, Ts: 220000, eta: .85, spool: 1.5, rev: .45, rpm: [700, 1020], blades: 6, gearR: 1 },
  flaps: { names: ['0', '50%', '100%'], cl: [0, .7, 1.2], cd: [0, .025, .065], vfe: [999, 190, 145], to: 1, app: 2, rate: .2 },
  spoilers: null,
  gear: { retract: true, wheelR: .6, comp: .22, wheels: 'tandem', points: [
    { x: 0, y: -2.75, z: -10.5, kind: 'nose' }, { x: -2.2, y: -2.75, z: 1.2, kind: 'main' }, { x: 2.2, y: -2.75, z: 1.2, kind: 'main' }] },
  speeds: { vr: 115, vapp: 125, cruise: 220, airAlt: 2000, runway: 1200 },
  geo: {
    fus: { zN: -13.5, L: 29.79, R: 2.2, nose: .12, noseR: .25, tail: .38, tailR: .14, tailUp: 2.0, sx: 1, sy: 1.05 },
    wing: { y: 1.9, z: -2.9, cr: 4.9, ct: 2.7, sweep: 0, dih: 2.5, t: .14 },
    htail: { y: 2.3, z: 11.6, span: 16.0, cr: 3.6, ct: 2.0, sweep: 8 },
    vtail: { y: 3.0, z: 9.8, h: 6.0, cr: 5.5, ct: 2.6, sweep: 25 },
    nacelles: [{ x: 5.2, y: 1.55, z: -5.4, r: .62, len: 5.2 }, { x: -5.2, y: 1.55, z: -5.4, r: .62, len: 5.2 }, { x: 10.2, y: 1.7, z: -5.0, r: .6, len: 5.0 }, { x: -10.2, y: 1.7, z: -5.0, r: .6, len: 5.0 }],
    props: [{ x: 5.2, y: 1.55, z: -5.7, r: 2.06 }, { x: -5.2, y: 1.55, z: -5.7, r: 2.06 }, { x: 10.2, y: 1.7, z: -5.3, r: 2.06 }, { x: -10.2, y: 1.7, z: -5.3, r: 2.06 }],
    windows: 'military', sponsons: true,
    colors: { body: 0x7d868c, tail: 0x7d868c, accent: 0x6a7378, engine: 0x7d868c }, roundel: true
  },
  eye: [-.6, 1.3, -11.8], cam: { dist: 55, h: 10 },
  tips: 'Decolare scurtă: flaps 50%, motor plin, rotire la 115 kt. Patru motoare = mult cuplu, ține direcția cu palonierul.'
});
A.push({
  id: 'f35', fuel: 8300, pay: 4000, payName: 'armament', name: 'Lockheed Martin F-35A Lightning II', cat: 'militar', maker: 'Lockheed Martin Corporation', units: 'imperial',
  desc: 'Avion de generația a 5-a, invizibil pe radar, cu un singur motor F135 de 191 kN cu postcombustie. România a comandat F-35A.',
  mass: 18000, S: 42.7, b: 10.7, c: 4.6, L: 15.67, I: [220000, 250000, 34000],
  aero: Object.assign({ CL0: .05, CLmax: 1.6, CD0: .025, CLa: 3.4, e: .78, sweep: 34, SM: .03, Cmq: -5, Cmde: -.9, roll: 200, rollRef: 170, Mcrit: .88, cdw: .04, aMax: .6 }, fighter),
  ctl: { de: .44, da: .38, dr: .5, trim: .2, fbw: 'fighter', pmax: 200, nmaxC: 9 },
  limits: { vne: 700, nmax: 9, nmin: -3, tdFpm: 1000, gearV: 300 },
  engine: { type: 'jet', snd: 'fighter', n: 1, Tdry: 125000, Tab: 191000, spool: 2.2, lapse: .1, dy: 0, nozzles: [{ x: 0, y: 0, z: 8.2, r: .62 }] },
  flaps: { auto: true, cl: .25, cd: .02 }, spoilers: { cd: .07, cl: 0, name: 'FRÂNĂ AER.' },
  gear: { retract: true, wheelR: .38, comp: .2, points: [
    { x: 0, y: -2.35, z: -4.8, kind: 'nose' }, { x: -1.6, y: -2.35, z: 1.0, kind: 'main' }, { x: 1.6, y: -2.35, z: 1.0, kind: 'main' }] },
  speeds: { vr: 155, vapp: 150, cruise: 350, airAlt: 3000, runway: 1600 },
  geo: {
    fus: { zN: -7.8, L: 15.67, R: .95, nose: .26, noseR: .04, tail: .14, tailR: .7, tailUp: 0, sx: 1.4, sy: .95 },
    wing: { y: -.1, z: -1.4, cr: 6.0, ct: 1.3, sweep: 34, dih: -2, t: .05 },
    htail: { y: -.05, z: 5.0, span: 6.5, cr: 2.4, ct: .8, sweep: 40 },
    vtail: { y: .6, z: 3.4, h: 2.3, cr: 2.6, ct: 1.0, sweep: 40, n: 2, x: 1.2, cant: 25 },
    intakes: [{ x: 1.15, y: -.15, z: -3.2, w: .65, h: .8, len: 3.0 }, { x: -1.15, y: -.15, z: -3.2, w: .65, h: .8, len: 3.0 }],
    nozzles: [{ x: 0, y: 0, z: 8.2, r: .62, len: 1.0 }],
    canopy: { z: -4.8, y: .85, len: 2.6, r: .55, h: .55 },
    colors: { body: 0x5a6066, tail: 0x5a6066, accent: 0x4c5257 }
  },
  eye: [0, 1.15, -4.9], cam: { dist: 24, h: 4.8 },
  tips: 'Greu dar puternic. Fly-by-wire foarte stabil: ideal ca prim avion de vânătoare în joc.'
});

/* ---------- valori derivate ---------- */
function prepare(d) {
  const a = d.aero;
  const AR = d.b * d.b / d.S, sw = (a.sweep || 0) * D2R;
  a.CLa = a.CLa || 2 * Math.PI * AR / (2 + Math.sqrt(4 + AR * AR * (1 + Math.tan(sw) ** 2)));
  a.K = 1 / (Math.PI * AR * a.e);
  a.alphaStall = a.aMax || (a.CLmax - a.CL0) / a.CLa;
  a.Cma = -a.SM * a.CLa;
  // trimat (manșă neutră) la viteza de croazieră
  const Vc = d.speeds.cruise / 1.944, qc = .5 * 1.1 * Vc * Vc;
  const CLc = d.mass * 9.81 / (qc * d.S), ac = (CLc - a.CL0) / a.CLa;
  a.Cm0 = -a.Cma * ac;
  a.Cmadot = a.Cmadot ?? a.Cmq * .4;
  a.Clr = a.Clr ?? .1; a.Cnp = a.Cnp ?? -.03; a.Cldr = a.Cldr ?? .012;
  a.CYb = a.CYb ?? -.35; a.CYdr = a.CYdr ?? -.15; a.CLq = a.CLq ?? 3.9; a.CLde = a.CLde ?? .4;
  // eficiența eleroanelor aleasă ca să dea rata de ruliu reală
  a.Clda = a.Clda || (-a.Clp * (a.roll * D2R) * d.b / (2 * (a.rollRef / 1.944) * d.ctl.da));
  if (!d.I) {
    const Ir = d.mass * (.115 * d.b) ** 2, Ip = d.mass * (.17 * d.L) ** 2;
    d.I = [Ip, Ip + Ir, Ir];
  }
  // arcurile trenului: fiecare roată preia partea ei din greutate
  const pts = d.gear.points, W = d.mass * 9.81;
  const front = pts.filter(p => (p.kind === 'nose' || p.kind === 'main') && p.z < 0 && !(p.kind === 'main' && pts.some(q => q.kind === 'nose')));
  const wheels = pts.filter(p => p.kind === 'nose' || p.kind === 'main' || p.kind === 'tail');
  const zs = wheels.map(p => p.z); const zf = Math.min(...zs), zr = Math.max(...zs);
  const fr = zr / (zr - zf); // partea din față
  const nF = wheels.filter(p => p.z < (zf + zr) / 2).length, nR = wheels.length - nF;
  wheels.forEach(p => {
    const share = p.z < (zf + zr) / 2 ? fr / nF : (1 - fr) / nR;
    p.k = share * W / d.gear.comp; p.c = 2 * .6 * Math.sqrt(p.k * share * d.mass);
    p.steer = p.kind === 'nose' || (p.kind === 'tail' && d.cat !== 'planor'); // roata de coadă a planorului nu e bracabilă
    p.brake = p.kind === 'main';
    p.r = p.kind === 'tail' ? d.gear.wheelR * .5 : d.gear.wheelR;
  });
  pts.filter(p => p.kind === 'skid' || p.kind === 'tip').forEach(p => { p.k = W * .4 / .08; p.c = 2 * .7 * Math.sqrt(p.k * d.mass * .2); });
  // puncte care nu au voie să atingă solul
  const g = d.geo, hp = [];
  if (g.wing && d.cat !== 'planor') {
    const half = d.b / 2, ty = g.wing.y + half * Math.tan((g.wing.dih || 0) * D2R), tz = g.wing.z + half * Math.tan((g.wing.sweep || 0) * D2R) + g.wing.ct / 2;
    hp.push({ x: half, y: ty, z: tz, why: 'Aripa dreaptă a lovit solul' }, { x: -half, y: ty, z: tz, why: 'Aripa stângă a lovit solul' });
  }
  (g.props || []).forEach(p => hp.push({ x: p.x, y: p.y - p.r, z: p.z, why: 'Elicea a lovit solul' }));
  (g.pods || []).forEach(p => hp.push({ x: p.x, y: p.y - p.r * .85, z: p.z + p.len * .3, why: 'Motorul a atins solul' }));
  const f = g.fus;
  if (d.cat !== 'planor') { // planorul stă pe roată și coadă, fuzelajul e aproape de sol
    hp.push({ x: 0, y: -f.R * f.sy * .9, z: f.zN + f.L * .25, why: 'Fuzelajul a lovit solul' });
    hp.push({ x: 0, y: -f.R * f.sy * .9, z: f.zN + f.L * .5, why: 'Fuzelajul a lovit solul' });
  }
  hp.push({ x: 0, y: -f.R * f.sy * .4, z: f.zN + .3, why: 'Botul a lovit solul' });
  d.hard = hp;
  const tz = f.zN + f.L, tUp = f.tailUp || 0;
  d.tail = { x: 0, y: tUp - f.R * f.sy * (f.tailR || .2), z: tz - f.L * .03 };
  d.flapCount = d.flaps && d.flaps.names ? d.flaps.names.length : 1;
  return d;
}
A.forEach(prepare);

/* ---------- model 3D ---------- */
const matCache = {};
function mat(color, opt) {
  const key = color + JSON.stringify(opt || {});
  if (!matCache[key]) matCache[key] = new THREE.MeshStandardMaterial(Object.assign({ color, roughness: .45, metalness: .08, side: THREE.DoubleSide }, opt || {}));
  return matCache[key];
}
function quadGeo(P, faces) {
  const pos = [];
  faces.forEach(([a, b, c, d]) => { pos.push(...P[a], ...P[b], ...P[c], ...P[a], ...P[c], ...P[d]); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
}
// suprafață portantă trapezoidală (jumătate dreaptă): anvergura pe +x, coarda pe +z
function surfaceGeo(span, cr, ct, sweepDeg, thick) {
  const tz = span * Math.tan(sweepDeg * D2R), tr = cr * thick / 2, tt = ct * thick / 2;
  const P = [[0, -tr, cr * .25], [0, -tr * .15, cr], [span, -tt * .15, tz + ct], [span, -tt, tz + ct * .25],
             [0, tr, cr * .25], [0, tr * .15, cr], [span, tt * .15, tz + ct], [span, tt, tz + ct * .25],
             [0, 0, 0], [span, 0, tz]];
  // bord de atac (8,9) ascuțit, extrados/intrados
  return quadGeo(P, [[0, 1, 2, 3], [4, 7, 6, 5], [8, 0, 3, 9], [8, 9, 7, 4], [0, 4, 5, 1], [3, 2, 6, 7]]);
}
function addMesh(parent, geo, m, x, y, z, rx, ry, rz) { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx || 0, ry || 0, rz || 0); parent.add(o); return o; }
// oglindire corectă (cu normalele întoarse), ca partea stângă să fie luminată la fel ca dreapta
function mirrorGeo(geo) {
  const g = geo.clone(); g.scale(-1, 1, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i += 3) { const x = p.getX(i + 1), y = p.getY(i + 1), z = p.getZ(i + 1); p.setXYZ(i + 1, p.getX(i + 2), p.getY(i + 2), p.getZ(i + 2)); p.setXYZ(i + 2, x, y, z); }
  g.computeVertexNormals(); return g;
}
function pairSurface(parent, s, m, opts) {
  const geo = surfaceGeo(s.span, s.cr, s.ct, s.sweep || 0, s.t || .1);
  const dih = (s.dih || 0) * D2R;
  const r = addMesh(parent, geo, m, s.x || 0, s.y, s.z, 0, 0, dih);
  const l = addMesh(parent, mirrorGeo(geo), m, -(s.x || 0), s.y, s.z, 0, 0, -dih);
  return [r, l];
}

function buildAircraft(d) {
  const g = d.geo, C = g.colors;
  const body = new THREE.Group(), gear = new THREE.Group();
  const mBody = mat(C.body), mTail = mat(C.tail || C.body), mAcc = mat(C.accent || C.body), mWing = mat(C.wing || C.body);
  const mGlass = mat(0x15232e, { roughness: .08, metalness: .3 }), mDark = mat(0x2a2d30, { roughness: .8 }), mMetal = mat(0x9aa3aa, { roughness: .3, metalness: .5 });
  const mEng = mat(C.engine || C.body);

  // fuzelaj (strung): profil nas ogival, cilindru, con de coadă ridicat
  const f = g.fus, N = 40, pts = [];
  for (let i = 0; i <= N; i++) {
    const s = i / N; let r;
    if (s < f.nose) { const t = s / f.nose; r = f.noseR + (1 - f.noseR) * Math.sqrt(1 - (1 - t) * (1 - t)); }
    else if (s > 1 - f.tail) { const t = (s - (1 - f.tail)) / f.tail; r = 1 - t * (1 - f.tailR); }
    else r = 1;
    pts.push(new THREE.Vector2(Math.max(r * f.R, .001), -(f.zN + s * f.L)));
  }
  const fg = new THREE.LatheGeometry(pts.reverse(), 24);
  fg.rotateX(-Math.PI / 2);
  const p = fg.attributes.position, zt = f.zN + (1 - f.tail) * f.L;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i) * f.sx, y = p.getY(i) * f.sy; const z = p.getZ(i);
    if (z > zt && f.tailUp) { const t = (z - zt) / (f.zN + f.L - zt); y += f.tailUp * t * t; }
    p.setXYZ(i, x, y, z);
  }
  fg.computeVertexNormals();
  addMesh(body, fg, mBody, 0, 0, 0);
  if (C.belly) { const bg = fg.clone(); const bp = bg.attributes.position; for (let i = 0; i < bp.count; i++) { if (bp.getY(i) > -f.R * .35) bp.setY(i, -f.R * .35); bp.setX(i, bp.getX(i) * 1.004); } bg.computeVertexNormals(); addMesh(body, bg, mat(C.belly), 0, -.01, 0); }
  if (C.stripe) addMesh(body, new THREE.BoxGeometry(f.R * 2 * f.sx + .02, f.R * .12, f.L * .6), mat(C.stripe), 0, -f.R * .1, f.zN + f.L * .45);

  // aripă
  if (g.wing) {
    const w = g.wing, half = d.b / 2;
    pairSurface(body, { span: half, cr: w.cr, ct: w.ct, sweep: w.sweep, dih: w.dih, t: w.t, y: w.y, z: w.z }, mWing);
    if (d.cat === 'mic' && C.tail) { // vârfuri colorate
      const tz = w.z + half * Math.tan((w.sweep || 0) * D2R), ty = w.y + half * Math.tan((w.dih || 0) * D2R);
      [1, -1].forEach(sd => addMesh(body, new THREE.BoxGeometry(.5, w.ct * (w.t || .1) * 1.1, w.ct * 1.02), mAcc, sd * (half - .25), ty, tz + w.ct / 2));
    }
    if (w.winglet) [1, -1].forEach(sd => {
      const tz = w.z + half * Math.tan(w.sweep * D2R), ty = w.y + half * Math.tan(w.dih * D2R);
      const wg = surfaceGeo(2.4, w.ct, w.ct * .4, 30, .08);
      addMesh(body, sd > 0 ? wg : mirrorGeo(wg), mTail, sd * half, ty, tz, 0, 0, sd * Math.PI / 2 * .9);
    });
    if (w.strut) [1, -1].forEach(sd => {
      const len = Math.hypot(half * .5, w.y + f.R * .6), ang = Math.atan2(w.y + f.R * .6, half * .5);
      addMesh(body, new THREE.BoxGeometry(len, .06, .12), mMetal, sd * half * .25, (w.y - f.R * .6) / 2, w.z + w.cr * .4, 0, 0, sd * ang);
    });
  }
  if (g.strake) pairSurface(body, g.strake, mBody);
  if (g.canard) pairSurface(body, g.canard, mBody);
  if (g.htail) pairSurface(body, Object.assign({ t: .08 }, g.htail), mTail);
  // derivă (una sau două, înclinate)
  if (g.vtail) {
    const v = g.vtail, geo = surfaceGeo(v.h, v.cr, v.ct, v.sweep, .08);
    if ((v.n || 1) === 1) addMesh(body, geo, mTail, 0, v.y, v.z, 0, 0, Math.PI / 2);
    else [1, -1].forEach(sd => { const m = addMesh(body, geo, mTail, sd * v.x, v.y, v.z, 0, 0, Math.PI / 2 - sd * v.cant * D2R); });
    if (C.flag !== false && d.cat === 'mic' && d.id === 'iar46') { // tricolor pe derivă la IAR-46
      [RO.blue, RO.yellow, RO.red].forEach((c, i) => addMesh(body, new THREE.BoxGeometry(.1, v.h * .6, .22), mat(c), 0, v.y + v.h * .5, v.z + v.cr * .25 + i * .22 + v.h * .5 * Math.tan(v.sweep * D2R)));
    }
  }
  // geamuri
  if (g.canopy) {
    const c = g.canopy, s = addMesh(body, new THREE.SphereGeometry(1, 20, 12), mGlass, 0, c.y, c.z);
    s.scale.set(c.r * .92, c.h, c.len / 2);
  }
  if (g.windows === 'cabin') {
    addMesh(body, new THREE.BoxGeometry(f.R * 1.7, f.R * .6, 1.0), mGlass, 0, f.R * .55, f.zN + f.L * .26, -.5, 0, 0);
    addMesh(body, new THREE.BoxGeometry(f.R * 2 * f.sx + .02, f.R * .5, 1.5), mGlass, 0, f.R * .45, f.zN + f.L * .36);
  }
  if (g.windows === 'wilga') addMesh(body, new THREE.BoxGeometry(f.R * 2 * f.sx + .04, f.R * .9, 1.9), mGlass, 0, f.R * .45, f.zN + f.L * .3);
  if (g.windows === 'airliner' || g.windows === 'military') {
    const wl = g.windows === 'airliner' ? f.L * .68 : 0;
    if (wl) addMesh(body, new THREE.BoxGeometry(f.R * 2 * f.sx + .03, f.R * .13, wl), mGlass, 0, f.R * .28, f.zN + f.L * .48);
    addMesh(body, new THREE.BoxGeometry(f.R * 1.35, f.R * .28, f.R * .6), mGlass, 0, f.R * .5, f.zN + f.R * 1.15, -.55, 0, 0);
  }
  if (g.sponsons) [1, -1].forEach(sd => { const s = addMesh(body, new THREE.SphereGeometry(1, 16, 10), mBody, sd * f.R * .85, -f.R * .55, 1.0); s.scale.set(f.R * .45, f.R * .45, f.L * .14); });
  // motoare
  (g.pods || []).forEach(pd => {
    addMesh(body, new THREE.CylinderGeometry(pd.r, pd.r * .78, pd.len, 24).rotateX(-Math.PI / 2), mEng, pd.x, pd.y, pd.z + pd.len / 2);
    addMesh(body, new THREE.CircleGeometry(pd.r * .88, 24).rotateY(Math.PI), mDark, pd.x, pd.y, pd.z - .01);
    addMesh(body, new THREE.BoxGeometry(.3, (g.wing.y - pd.y) + .2, pd.len * .7), mBody, pd.x, (g.wing.y + pd.y) / 2 + pd.r * .4, pd.z + pd.len * .45);
  });
  (g.nacelles || []).forEach(n => {
    addMesh(body, new THREE.CylinderGeometry(n.r, n.r * .7, n.len, 18).rotateX(-Math.PI / 2), mEng, n.x, n.y, n.z + n.len / 2);
    addMesh(body, new THREE.ConeGeometry(n.r * .5, n.r * 1.2, 16).rotateX(-Math.PI / 2), mMetal, n.x, n.y, n.z - .4);
  });
  if (g.props && !g.nacelles && !g.radial) addMesh(body, new THREE.ConeGeometry(.22, .45, 14).rotateX(-Math.PI / 2), mAcc, 0, 0, g.props[0].z - .1);
  if (g.radial) {
    addMesh(body, new THREE.CylinderGeometry(f.R * .9, f.R * .9, .6, 24).rotateX(-Math.PI / 2), mDark, 0, 0, f.zN + .3);
    addMesh(body, new THREE.TorusGeometry(f.R * .88, .07, 8, 24), mMetal, 0, 0, f.zN);
    addMesh(body, new THREE.ConeGeometry(.2, .4, 12).rotateX(-Math.PI / 2), mMetal, 0, 0, g.props[0].z - .1);
  }
  (g.intakes || []).forEach(it => {
    addMesh(body, new THREE.BoxGeometry(it.w, it.h, it.len), mBody, it.x, it.y, it.z + it.len / 2);
    addMesh(body, new THREE.BoxGeometry(it.w * .85, it.h * .8, .05), mDark, it.x, it.y, it.z - .01);
  });
  (g.nozzles || []).forEach(n => {
    addMesh(body, new THREE.CylinderGeometry(n.r * .9, n.r, n.len, 18).rotateX(-Math.PI / 2), mat(0x4a4f55, { metalness: .6, roughness: .4 }), n.x, n.y, n.z - n.len / 2);
    addMesh(body, new THREE.CircleGeometry(n.r * .8, 18), mDark, n.x, n.y, n.z + .01);
  });
  // cocarde românești (albastru, galben, roșu)
  if (g.roundel && g.wing) {
    const w = g.wing, sx = d.b / 2 * .62, wz = w.z + sx * Math.tan(w.sweep * D2R), chord = w.cr + (w.ct - w.cr) * .62, wy = w.y + sx * Math.tan((w.dih || 0) * D2R) + chord * (w.t || .1) * .5 + .02;
    const R = Math.min(chord * .3, 1.2);
    [1, -1].forEach(sd => [[RO.blue, 1], [RO.yellow, .66], [RO.red, .33]].forEach(([c, k], i) => addMesh(body, new THREE.CylinderGeometry(R * k, R * k, .02, 24), mat(c), sd * sx, wy + i * .015, wz + chord * .45)));
    if (g.windows === 'military') [1, -1].forEach(sd => [[RO.blue, 1], [RO.yellow, .66], [RO.red, .33]].forEach(([c, k], i) => addMesh(body, new THREE.CylinderGeometry(.9 * k, .9 * k, .02, 24).rotateZ(Math.PI / 2), mat(c), sd * (f.R * f.sx + .02 + i * .012), 0, f.zN + f.L * .7)));
  }

  // tren (model separat, ca să poată fi ascuns)
  const wr = d.gear.wheelR, mTire = mat(0x1c1c1c, { roughness: .9 });
  d.gear.points.forEach(pt => {
    if (pt.kind === 'tip') return;
    if (pt.kind === 'skid') { addMesh(d.gear.retract ? gear : body, new THREE.BoxGeometry(.08, .1, .6), mDark, pt.x, pt.y + .05, pt.z); return; }
    const r = pt.kind === 'tail' ? wr * .5 : wr, tgt = d.gear.retract ? gear : body;
    const wheelGeo = new THREE.CylinderGeometry(r, r, r * .7, 16).rotateZ(Math.PI / 2);
    const xs = (d.gear.wheels === 'dual' || d.gear.wheels === 'bogie' || d.gear.wheels === 'tandem') && pt.kind !== 'tail' ? [-r * .55, r * .55] : [0];
    const zs = d.gear.wheels === 'bogie' && pt.kind === 'main' ? [-r * 2.3, 0, r * 2.3] : d.gear.wheels === 'tandem' && pt.kind === 'main' ? [-r * 1.2, r * 1.2] : [0];
    if (d.cat === 'planor' && pt.kind === 'main') { addMesh(tgt, wheelGeo, mTire, pt.x, pt.y + r, pt.z); return; }
    xs.forEach(dx => zs.forEach(dz => addMesh(tgt, wheelGeo, mTire, pt.x + dx, pt.y + r, pt.z + dz)));
    const outer = Math.abs(pt.x) > f.R * f.sx * 1.3 && g.wing && !g.sponsons;
    const top = outer ? g.wing.y : -f.R * f.sy * .6 + (pt.kind === 'tail' ? (f.tailUp || 0) * .8 : 0);
    const h = top - (pt.y + r);
    if (h > .05) addMesh(tgt, new THREE.BoxGeometry(.1 + wr * .25, h, .12 + wr * .25), mMetal, pt.x * (d.cat === 'mic' && pt.kind === 'main' && !outer ? .85 : 1), pt.y + r + h / 2, pt.z);
  });

  // elice
  const props = (g.props || []).map((pr, i) => {
    const grp = new THREE.Group(), nb = d.engine ? (d.engine.blades || 2) : 2;
    for (let k = 0; k < nb; k++) {
      const bl = new THREE.Mesh(new THREE.BoxGeometry(pr.r * .12, pr.r, .05), mDark); bl.position.y = pr.r / 2;
      const piv = new THREE.Group(); piv.rotation.z = k * Math.PI * 2 / nb; piv.add(bl); grp.add(piv);
    }
    return { group: grp, pos: [pr.x, pr.y, pr.z], dir: i % 2 ? 1 : 1 };
  });
  // flacăra postcombustiei
  const flames = (d.engine && d.engine.nozzles || []).map(n => {
    const grp = new THREE.Group();
    const m1 = new THREE.Mesh(new THREE.ConeGeometry(n.r * .8, n.r * 5, 16).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xff9a30, emissive: 0xff7a10, emissiveIntensity: 2, transparent: true, opacity: .75 }));
    m1.position.z = n.r * 2.5; grp.add(m1);
    const m2 = new THREE.Mesh(new THREE.ConeGeometry(n.r * .5, n.r * 3, 12).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xbfe0ff, emissive: 0x9fd0ff, emissiveIntensity: 2 }));
    m2.position.z = n.r * 1.5; grp.add(m2);
    return { group: grp, pos: [n.x, n.y, n.z] };
  });
  return { body, gear, props, flames };
}

window.AIRCRAFT = A;
window.buildAircraft = buildAircraft;
})();
