/* Open Wings: România — introducerea studioului (CGS Studios), la deschiderea jocului.
 * Ține ~4 secunde; orice click sau tastă o închide. Se încarcă prima, deci acoperă și încărcarea hărții.
 * Nu apare când jocul își reîncarcă singur pagina (schimbarea limbii, a pilotului sau a cheii Cesium).
 */
(function () {
"use strict";
const KEY = 'geo-ro-skip-intro';
window.introSkipNext = () => { try { sessionStorage.setItem(KEY, '1'); } catch (e) {} };
try { if (sessionStorage.getItem(KEY)) { sessionStorage.removeItem(KEY); return; } } catch (e) {}

let lang = 'ro'; try { lang = localStorage.getItem('geo-ro-lang') || 'ro'; } catch (e) {}
const BY = { ro: 'Dezvoltat de', en: 'Developed by', de: 'Entwickelt von', hu: 'Fejlesztő:' }[lang] || 'Developed by';
const still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
const DUR = still ? 2000 : 4000; // ms, de la începutul animației

const css = document.createElement('style');
css.textContent = `
#intro{position:fixed;inset:0;z-index:1000;display:grid;place-items:center;overflow:hidden;cursor:pointer;background:radial-gradient(60% 55% at 78% 18%, #43213f, transparent 70%),radial-gradient(70% 60% at 25% 85%, #2b2a63, transparent 70%),#10122a;transition:opacity .5s}
#intro.out{opacity:0;pointer-events:none}
#intro canvas{position:absolute;inset:0;width:100%;height:100%}
#intro .box{position:relative;display:flex;flex-direction:column;align-items:center;gap:clamp(14px,3vh,28px)}
#intro .by{font-family:"Segoe UI",system-ui,sans-serif;font-size:clamp(13px,2.2vh,18px);letter-spacing:.32em;margin-right:-.32em;text-transform:uppercase;color:#c9c6e6;opacity:0}
#intro svg{width:min(52vh,72vw);height:auto;display:block;overflow:visible}
#intro .ring{fill:none;stroke:url(#cgsG);stroke-width:7;stroke-linecap:round;stroke-dasharray:1;stroke-dashoffset:1;filter:drop-shadow(0 0 9px rgba(255,93,160,.65))}
#intro .cgs{font:900 116px "Segoe UI Black","Segoe UI","Arial Black",system-ui,sans-serif;fill:url(#cgsT);opacity:0;transform-box:fill-box;transform-origin:center;filter:drop-shadow(0 0 14px rgba(255,93,160,.6))}
#intro .ln{stroke:#b9a9d8;stroke-width:1.5;opacity:0}
#intro .st{font:600 27px "Segoe UI",system-ui,sans-serif;fill:#fff;opacity:0}
#intro.go .by{animation:inFade .6s .1s forwards}
#intro.go .ring{animation:inRing 1.2s .2s cubic-bezier(.5,0,.2,1) forwards}
#intro.go .cgs{animation:inPop .55s 1.1s cubic-bezier(.2,1.5,.4,1) forwards}
#intro.go .ln{animation:inFade .4s 1.5s forwards}
#intro.go .st{animation:inFade .25s forwards;animation-delay:calc(1.6s + var(--i) * .09s)}
#intro.still .by,#intro.still .cgs,#intro.still .ln,#intro.still .st{animation:none;opacity:1}
#intro.still .ring{animation:none;stroke-dashoffset:0}
@keyframes inFade{to{opacity:1}}
@keyframes inRing{to{stroke-dashoffset:0}}
@keyframes inPop{from{opacity:0;transform:scale(.6)}to{opacity:1;transform:scale(1)}}
`;
document.head.appendChild(css);

const el = document.createElement('div'); el.id = 'intro';
el.innerHTML = `<canvas aria-hidden="true"></canvas><div class="box"><div class="by">${BY}</div>
<svg viewBox="0 0 400 400" role="img" aria-label="CGS Studios">
  <defs>
    <linearGradient id="cgsG" gradientUnits="userSpaceOnUse" x1="200" y1="20" x2="200" y2="380"><stop offset="0" stop-color="#7a5cff"/><stop offset=".5" stop-color="#ff5fa8"/><stop offset="1" stop-color="#ffb13d"/></linearGradient>
    <linearGradient id="cgsT" gradientUnits="userSpaceOnUse" x1="80" y1="0" x2="320" y2="0"><stop offset="0" stop-color="#a06bff"/><stop offset=".5" stop-color="#ff5fae"/><stop offset="1" stop-color="#ff9a5c"/></linearGradient>
  </defs>
  <circle class="ring" cx="200" cy="200" r="180" pathLength="1" transform="rotate(-90 200 200)"/>
  <text class="cgs" x="200" y="228" text-anchor="middle" textLength="244" lengthAdjust="spacingAndGlyphs">CGS</text>
  <path class="ln" d="M130 250H270"/>
  ${[...'STUDIOS'].map((c, i) => `<text class="st" style="--i:${i}" x="${104 + i * 32}" y="288" text-anchor="middle">${c}</text>`).join('')}
</svg></div>`;
document.body.prepend(el);

// stelele din fundal, ca în logo-ul animat al studioului
const cv = el.querySelector('canvas');
function stars() {
  const r = Math.min(window.devicePixelRatio || 1, 2), w = cv.width = innerWidth * r, h = cv.height = innerHeight * r, c = cv.getContext('2d');
  const n = Math.round(innerWidth * innerHeight / 9000);
  for (let i = 0; i < n; i++) { c.fillStyle = `rgba(214,220,255,${.2 + Math.random() * .6})`; c.beginPath(); c.arc(Math.random() * w, Math.random() * h, (.5 + Math.random() * 1.1) * r, 0, 7); c.fill(); }
}
stars(); window.addEventListener('resize', stars);

let closed = false, started = false;
function close() {
  if (closed) return; closed = true;
  el.classList.add('out');
  window.removeEventListener('keydown', onKey, true); window.removeEventListener('resize', stars);
  setTimeout(() => { el.remove(); css.remove(); }, 520);
}
function onKey(e) { if (['F5', 'F11', 'F12'].includes(e.key) || e.ctrlKey || e.metaKey || e.altKey) return; e.preventDefault(); e.stopImmediatePropagation(); close(); }
function start() {
  if (started || closed) return; started = true;
  requestAnimationFrame(() => el.classList.add(still ? 'still' : 'go'));
  setTimeout(close, DUR);
}
el.addEventListener('click', close);
window.addEventListener('keydown', onKey, true);
// animația pornește după ce s-a încărcat jocul (altfel ar sacada), dar nu așteaptă mai mult de 2,5 s
window.addEventListener('load', () => setTimeout(start, 150));
setTimeout(start, 2500);
})();
