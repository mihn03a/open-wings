/* Open Wings: România — piloți (conturi locale) și copii de siguranță.
 * Fiecare pilot are cariera, carnetul de zbor, recordurile și ultimele alegeri din meniu ale lui.
 * Datele pilotului activ stau în cheile obișnuite ale jocului (geo-ro-career etc.);
 * când schimbi pilotul, ale celui vechi se pun deoparte și ale celui nou se aduc în locul lor, apoi pagina se reîncarcă.
 * Progresul se poate salva într-un fișier sau într-un cod text și se poate încărca pe alt calculator.
 */
(function () {
"use strict";
const $ = id => document.getElementById(id);
const KEYS = ['geo-ro-career', 'geo-ro-records', 'geo-ro-sel', 'geo-ro-lessons', 'geo-ro-brief']; // ce aparține unui pilot
const IDX = 'geo-ro-pilots', DATA = id => 'geo-ro-pilot:' + id;
const ls = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { if (v === null || v === undefined) localStorage.removeItem(k); else localStorage.setItem(k, v); return true; } catch (e) { return false; } },
  json(k, fb) { try { return JSON.parse(localStorage.getItem(k)) || fb; } catch (e) { return fb; } }
};
const newId = () => 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const T = s => (window.I18N ? I18N.tr(s) : s);

// la prima pornire: pilotul „Pilot” primește progresul existent
let P = ls.json(IDX, null);
if (!P || !Array.isArray(P.list) || !P.list.length) {
  const id = newId();
  P = { active: id, list: [{ id, name: 'Pilot', created: Date.now(), backup: 0 }] };
  ls.set(IDX, JSON.stringify(P));
}
if (!P.list.some(p => p.id === P.active)) P.active = P.list[0].id;
const save = () => ls.set(IDX, JSON.stringify(P));
const active = () => P.list.find(p => p.id === P.active);

// datele unui pilot (pentru cel activ se citesc direct din cheile jocului)
function snapshot() { const o = {}; KEYS.forEach(k => { o[k] = ls.get(k); }); return o; }
function dataOf(id) { return id === P.active ? snapshot() : ls.json(DATA(id), {}); }
function switchTo(id) {
  if (id === P.active) return;
  ls.set(DATA(P.active), JSON.stringify(snapshot()));
  const d = ls.json(DATA(id), {});
  KEYS.forEach(k => ls.set(k, d[k] ?? null));
  ls.set(DATA(id), null);
  P.active = id; save();
  (window.introSkipNext && introSkipNext(), location.reload());
}
function createPilot(name, data) {
  const id = newId();
  P.list.push({ id, name: cleanName(name), created: Date.now(), backup: data ? Date.now() : 0 });
  ls.set(DATA(id), JSON.stringify(data || {}));
  save(); return id;
}
function cleanName(n) {
  n = String(n || '').replace(/[<>&"]/g, '').trim().slice(0, 24) || 'Pilot';
  let out = n, i = 2;
  while (P.list.some(p => p.name.toLowerCase() === out.toLowerCase())) out = `${n} ${i++}`;
  return out;
}
function deletePilot(id) {
  if (P.list.length < 2) return;
  P.list = P.list.filter(p => p.id !== id); ls.set(DATA(id), null);
  if (id === P.active) { P.active = P.list[0].id; const d = ls.json(DATA(P.active), {}); KEYS.forEach(k => ls.set(k, d[k] ?? null)); ls.set(DATA(P.active), null); save(); (window.introSkipNext && introSkipNext(), location.reload()); return; }
  save(); render();
}

// rezumatul carierei unui pilot (brevetul cel mai mare, ore, aterizări)
const LIC_NAMES = [['mil', 'Pilot militar'], ['atpl', 'Pilot de linie (ATPL)'], ['cpl', 'Pilot comercial (CPL)'], ['ppl', 'Pilot privat (PPL)'], ['glider', 'Pilot planorist']];
function summary(d) {
  let c = null; try { c = JSON.parse(d['geo-ro-career'] || 'null'); } catch (e) {}
  if (!c) return { lic: 'Elev pilot', hours: 0, landings: 0, missions: 0 };
  const lic = (LIC_NAMES.find(([k]) => c.lic && c.lic[k]) || [0, 'Elev pilot'])[1];
  const hours = Object.values(c.hours || {}).reduce((a, b) => a + b, 0);
  return { lic, hours, landings: c.landings || 0, missions: Object.keys(c.missions || {}).length };
}
const hrs = h => `${Math.floor(h)} h ${Math.round((h % 1) * 60)} min`;
function ago(t) {
  if (!t) return 'niciodată';
  const d = Math.floor((Date.now() - t) / 86400000);
  return d <= 0 ? 'azi' : d === 1 ? 'ieri' : `acum ${d} zile`;
}

// copia de siguranță: fișier JSON sau cod text
function packOf(id) {
  const p = P.list.find(x => x.id === id);
  return { app: 'open-wings', v: 1, name: p.name, date: new Date().toISOString(), data: dataOf(id) };
}
const toCode = o => 'AL1-' + btoa(unescape(encodeURIComponent(JSON.stringify(o))));
function fromAny(txt) {
  txt = String(txt || '').trim();
  let o = null;
  try { o = txt.startsWith('AL1-') ? JSON.parse(decodeURIComponent(escape(atob(txt.slice(4).replace(/\s+/g, ''))))) : JSON.parse(txt); } catch (e) { return null; }
  if (!o || !['open-wings', 'aripi-libere-romania'].includes(o.app) || !o.data || typeof o.data !== 'object') return null;
  const d = {}; KEYS.forEach(k => { const v = o.data[k]; if (typeof v === 'string') { try { JSON.parse(v); d[k] = v; } catch (e) {} } });
  return { name: o.name, data: d };
}
function markBackup(id) { const p = P.list.find(x => x.id === id); if (p) { p.backup = Date.now(); save(); } }
function exportFile(id) {
  const pk = packOf(id), blob = new Blob([JSON.stringify(pk, null, 1)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = `open-wings-${pk.name.replace(/[^\w\-]+/g, '_')}-${pk.date.slice(0, 10)}.json`;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  markBackup(id); render();
}
function importPack(pk) {
  const id = createPilot(pk.name, pk.data);
  note(`Pilotul „${P.list.find(p => p.id === id).name}” a fost încărcat.`, true);
  render();
  return id;
}

/* ---------- interfața ---------- */
const css = document.createElement('style');
css.textContent = `
.pilotChip{display:flex;align-items:center;gap:10px;font-family:var(--font);color:var(--ink);background:rgba(8,16,26,.62);border:1px solid var(--line);border-radius:12px;padding:8px 12px 8px 8px;cursor:pointer;text-align:left;backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}
.pilotChip:hover{border-color:var(--acc)}
.pilotChip:focus-visible{outline:2px solid var(--acc)}
.avatar{width:34px;height:34px;flex:none;border-radius:50%;display:grid;place-items:center;font-weight:700;font-size:15px;color:#06261c;background:var(--acc)}
.pilotChip span{display:flex;flex-direction:column;line-height:1.25}
.pilotChip small{color:var(--dim);font-size:11px}
.pilotChip i{font-style:normal;color:var(--dim);margin-left:4px}
#pilotModal .card{max-width:560px}
.plist{display:flex;flex-direction:column;gap:8px}
.prow{display:flex;align-items:center;flex-wrap:wrap;gap:8px 10px;padding:10px;border:1px solid var(--line);border-radius:10px}
.prow.on{border-color:var(--acc);background:rgba(86,240,192,.06)}
.prow .avatar{width:38px;height:38px}
.prow .pi{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;font-size:12px;color:var(--dim)}
.prow .pi b{font-size:14px;color:var(--ink)}
.prow .pa{display:flex;gap:6px;flex-wrap:wrap;flex-basis:100%;padding-left:48px}
@media (max-width:420px){.prow .pa{padding-left:0}}
.prow .btn{font-size:11px;padding:6px 8px}
.prow .warnTxt{color:var(--warn)}
.pnew{display:flex;gap:8px}
.pnote{font-size:12px;padding:8px 10px;border-radius:8px;border:1px solid var(--line);color:var(--dim)}
.pnote.ok{border-color:var(--acc);color:var(--acc)}
.pnote.bad{border-color:var(--crit);color:var(--crit)}
#pCode{width:100%;box-sizing:border-box;min-height:70px;font-family:var(--mono);font-size:11px;color:var(--ink);background:#0f1c2a;border:1px solid var(--line);border-radius:8px;padding:8px;resize:vertical;-webkit-user-select:text;user-select:text}
.pbox{display:flex;flex-direction:column;gap:8px;border-top:1px solid var(--line);padding-top:12px}
.pbox h3{margin:0;font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:var(--acc)}
.pbox p{margin:0;font-size:12px;color:var(--dim);line-height:1.5}
`;
document.head.appendChild(css);

const initial = n => (n.trim()[0] || 'P').toUpperCase();
// butonul din ecranul de start
const chip = document.createElement('button'); chip.type = 'button'; chip.className = 'pilotChip'; chip.id = 'bPilot';
const hb = document.querySelector('.heroBtns'); if (hb) hb.prepend(chip);
function renderChip() {
  const p = active(), s = summary(snapshot());
  chip.innerHTML = `<span class="avatar">${initial(p.name)}</span><span><b>${p.name}</b><small>${T(s.lic)} · ${hrs(s.hours)}</small></span><i>▾</i>`;
}

const modal = document.createElement('div'); modal.className = 'modal'; modal.id = 'pilotModal'; modal.hidden = true;
modal.innerHTML = `<div class="card">
  <h1 style="font-size:26px">Piloți</h1>
  <p class="muted" style="margin:0;font-size:12px;line-height:1.5">Fiecare pilot are cariera, carnetul de zbor și recordurile lui. Progresul e salvat în acest browser: fă din când în când o copie de siguranță, ca să nu-l pierzi dacă ștergi datele browserului sau treci pe alt calculator.</p>
  <div id="pNote" hidden></div>
  <div class="plist" id="pList"></div>
  <div class="pnew"><input type="text" id="pName" maxlength="24" placeholder="Numele pilotului nou" autocomplete="off"><button class="btn" type="button" id="pAdd">Pilot nou</button></div>
  <div class="pbox">
    <h3>Încarcă un pilot salvat</h3>
    <p>Din fișierul de salvare (.json) sau din codul de salvare copiat de pe alt calculator.</p>
    <div class="lnk"><button class="btn" type="button" id="pFileBtn">Alege fișierul…</button><input type="file" id="pFile" accept=".json,application/json" hidden></div>
    <textarea id="pCode" placeholder="Lipește aici codul de salvare (începe cu AL1-)" spellcheck="false"></textarea>
    <div class="lnk"><button class="btn" type="button" id="pCodeLoad">Încarcă din cod</button></div>
  </div>
  <div class="lnk"><button class="btn" type="button" id="pClose">Închide</button></div>
</div>`;
document.body.appendChild(modal);

let armDel = null, noteT = 0;
function note(txt, ok) { const n = $('pNote'); n.hidden = false; n.className = 'pnote ' + (ok ? 'ok' : 'bad'); n.textContent = txt; clearTimeout(noteT); noteT = setTimeout(() => { n.hidden = true; }, 7000); }
function render() {
  renderChip();
  const L = $('pList'); L.innerHTML = '';
  P.list.forEach(p => {
    const s = summary(dataOf(p.id)), on = p.id === P.active, old = !p.backup || Date.now() - p.backup > 7 * 86400000;
    const row = document.createElement('div'); row.className = 'prow' + (on ? ' on' : '');
    row.innerHTML = `<span class="avatar">${initial(p.name)}</span>
      <div class="pi"><b>${p.name}${on ? ' · <span style="color:var(--acc);font-weight:400">activ</span>' : ''}</b><span>${s.lic} · ${hrs(s.hours)} · ${s.landings} aterizări · ${s.missions} misiuni</span><span class="${old && (s.hours > .05 || s.landings) ? 'warnTxt' : ''}">Ultima copie de siguranță: ${ago(p.backup)}</span></div>
      <div class="pa"></div>`;
    const pa = row.querySelector('.pa');
    const btn = (txt, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.textContent = txt; b.addEventListener('click', fn); pa.appendChild(b); return b; };
    if (!on) btn('Alege', () => switchTo(p.id));
    btn('Salvează fișier', () => exportFile(p.id));
    btn('Copiază codul', () => {
      const code = toCode(packOf(p.id));
      const ta = $('pCode'); ta.value = code; ta.select();
      const done = () => { markBackup(p.id); render(); note('Codul de salvare a fost copiat. Păstrează-l undeva (de exemplu, trimite-ți-l pe mail).', true); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(done, () => { markBackup(p.id); render(); note('Codul e în căsuța de mai jos: copiază-l cu Ctrl+C.', true); });
      else { try { document.execCommand('copy'); } catch (e) {} done(); }
    });
    btn('Redenumește', () => { const n = $('pName'); n.value = p.name; n.focus(); n.dataset.rename = p.id; $('pAdd').textContent = T('Salvează numele'); });
    if (P.list.length > 1) {
      const d = btn(armDel === p.id ? 'Sigur? Apasă din nou' : 'Șterge', () => { if (armDel === p.id) { armDel = null; deletePilot(p.id); } else { armDel = p.id; render(); } });
      if (armDel === p.id) d.style.borderColor = 'var(--crit)';
    }
    L.appendChild(row);
  });
}
chip.addEventListener('click', () => { armDel = null; render(); modal.hidden = false; });
$('pClose').addEventListener('click', () => { modal.hidden = true; });
modal.addEventListener('click', e => { if (e.target === modal) modal.hidden = true; });
$('pAdd').addEventListener('click', () => {
  const n = $('pName'), name = n.value.trim();
  if (n.dataset.rename) {
    const p = P.list.find(x => x.id === n.dataset.rename); delete n.dataset.rename; $('pAdd').textContent = T('Pilot nou');
    if (p && name) { const old = p.name; p.name = ''; p.name = cleanName(name); if (!p.name) p.name = old; save(); }
    n.value = ''; render(); return;
  }
  if (!name) { n.focus(); note('Scrie un nume pentru pilotul nou.', false); return; }
  const id = createPilot(name, null); n.value = '';
  switchTo(id);
});
$('pName').addEventListener('keydown', e => { if (e.key === 'Enter') $('pAdd').click(); });
$('pFileBtn').addEventListener('click', () => $('pFile').click());
$('pFile').addEventListener('change', e => {
  const f = e.target.files && e.target.files[0]; e.target.value = '';
  if (!f) return;
  if (f.size > 2e6) { note('Fișierul e prea mare pentru o salvare a jocului.', false); return; }
  const r = new FileReader();
  r.onload = () => { const pk = fromAny(r.result); if (!pk) { note('Fișierul nu e o salvare a jocului Open Wings.', false); return; } importPack(pk); };
  r.readAsText(f);
});
$('pCodeLoad').addEventListener('click', () => {
  const pk = fromAny($('pCode').value);
  if (!pk) { note('Codul nu e valid. Verifică să-l fi copiat întreg (începe cu AL1-).', false); return; }
  $('pCode').value = ''; importPack(pk);
});
// numele pilotului apare și în carnetul de zbor
const logH = document.querySelector('#logModal h1');
const bLog = $('bLog'); if (bLog && logH) bLog.addEventListener('click', () => { logH.textContent = `${T('Carnet de zbor')} · ${active().name}`; });
renderChip();
setInterval(() => { if (!document.getElementById('start').hidden && modal.hidden) renderChip(); }, 5000);
// amintire: după un brevet nou sau la 7 zile fără copie
window.addEventListener('load', () => setTimeout(() => {
  const p = active(), s = summary(snapshot());
  if ((s.hours > .5 || s.landings >= 3) && (!p.backup || Date.now() - p.backup > 7 * 86400000) && !document.getElementById('start').hidden) {
    chip.style.borderColor = 'var(--warn)';
    chip.title = T('Fă o copie de siguranță a progresului');
  }
}, 1500));
window.PILOTS = { P, switchTo, createPilot, deletePilot, exportFile, toCode, fromAny, importPack, active, summary, snapshot };
})();
