'use strict';
(function () {
/* ================= utilitaires ================= */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const fmtDate = v => { const d = typeof v === 'number' ? new Date(v) : new Date(v + 'T12:00:00'); return isNaN(d) ? '' : d.toLocaleDateString('fr-CH', { day: '2-digit', month: 'short', year: 'numeric' }); };
const fmtTime = ts => new Date(ts).toLocaleString('fr-CH', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
const nat = (a, b) => String(a).localeCompare(String(b), 'fr', { numeric: true });
const num = s => { const n = parseFloat(String(s).replace(',', '.')); return Number.isFinite(n) ? n : null; };
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), 2600); }

/* ================= données ================= */
const KEY = 'ruchier.v1';
const EMPTY = () => ({ apiaries: [], hives: [], supers: [], queens: [], logs: [], tasks: [], feeds: [{ id: 'f1', name: 'Sirop 50/50' }, { id: 'f2', name: 'Sirop 70/30' }, { id: 'f3', name: 'Candi' }, { id: 'f4', name: 'Pâte protéinée' }], treatments: [{ id: 't1', name: 'Dégouttement' }, { id: 't2', name: 'Lange A/O' }, { id: 't3', name: 'Sublimation' }], harvests: [], varroa: [], honeys: [{ id: 'm1', name: 'Acacia' }, { id: 'm2', name: 'Toutes fleurs' }, { id: 'm3', name: 'Tilleul' }, { id: 'm4', name: 'Châtaignier' }, { id: 'm5', name: 'Sapin' }, { id: 'm6', name: 'Forêt' }], varroaThr: { langes: [1, 5], co2: [2, 3] }, seq: 1, lastBackup: 0, homeOrder: null, homeHidden: null });
let db = load();
function load() {
  try { const d = JSON.parse(localStorage.getItem(KEY) || 'null'); if (d && Array.isArray(d.hives)) { const r = Object.assign(EMPTY(), d); (r.feeds || []).forEach(f => { if (f.name === 'Sirop 3:2') f.name = 'Sirop 70/30'; }); return r; } } catch (e) { /* ignore */ }
  return EMPTY();
}
function saveRaw() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { toast('⚠ Impossible d’enregistrer (stockage plein ?)'); } }
function save() { saveRaw(); if (typeof schedSync === 'function') schedSync(); }
const uid = () => String(db.seq++) + Math.random().toString(36).slice(2, 6);
const A = id => db.apiaries.find(x => x.id === id);
const H = id => db.hives.find(x => x.id === id);
const Q = id => db.queens.find(x => x.id === id);
const S = id => db.supers.find(x => x.id === id);
const hiveByCode = c => db.hives.find(h => h.code === String(c));
const superByCode = c => db.supers.find(s => s.code === String(c));
const queenByCode = c => db.queens.find(q => q.code === String(c));
const QCOL = { 1: ['blanc', '#f4f4f4'], 2: ['jaune', '#f2d21b'], 3: ['rouge', '#d33a2c'], 4: ['vert', '#3a9d4a'], 0: ['bleu', '#2f6fd0'] };
const qcolor = y => (y ? QCOL[(+y) % 5] : null);
const qLabel = q => q.code + (q.year ? ' (' + q.year + ')' : '');
const KINDS = [['ruche', 'Ruche'], ['ruchette', 'Ruchette'], ['nuc', 'Nuc']];
const kindLabel = h => (KINDS.find(k => k[0] === h.kind) || KINDS[0])[1];
const hn = h => kindLabel(h) + ' ' + h.code;
const STATUS = [['active', 'Active'], ['hivernage', 'Hivernage'], ['morte', 'Morte'], ['vendue', 'Vendue']];
const LOGTYPES = ['Visite', 'Ajout', 'Changement de reine', 'Perte', 'Nourrissement', 'Traitement', 'Varroa', 'Pose de hausse', 'Division / essaim', 'Reine', 'Récolte', 'Transhumance', 'Autre'];

const LOGICONS = { 'Sortie d’hivernage': '🌤️', 'Visite': '👀', 'Ajout': '➕', 'Changement de reine': '👑', 'Perte': '✖️', 'Nourrissement': '🥣', 'Traitement': '💊', 'Pose de hausse': '📦', 'Division / essaim': '🔀', 'Reine': '👑', 'Récolte': '🍯', 'Transhumance': '🚚', 'Hivernage': '❄️', 'Autre': '⋯' };
const AJOUTS = [['gaufre', 'Cadre gaufré', 'Cadres gaufrés'], ['construit', 'Cadre construit', 'Cadres construits'], ['males', 'Cadre à mâles', 'Cadres à mâles'], ['partition', 'Partition', 'Partitions']];
const pad2 = n => String(n).padStart(2, '0');
const toLocalInput = ts => { const d = new Date(ts); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + 'T' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()); };
const fromLocalInput = x => { const t = x ? new Date(x).getTime() : NaN; return Number.isFinite(t) ? t : Date.now(); };
const whenField = ts => ({ name: 'when', label: 'Date et heure', type: 'datetime-local', value: toLocalInput(ts || Date.now()), fold: !ts });
function addLog(hiveId, type, note, data, ts) {
  const l = { id: uid(), ts: ts || Date.now(), hiveId, type, note: note || '' };
  if (data) l.data = data;
  db.logs.push(l); return l;
}
const isTodo = l => l.type === 'Opération à faire';
function logDetail(l) {
  const d = l.data; if (!d) return '';
  let s = '';
  if (d.reine) s += '<span class="badge ' + (d.reine === 'ok' ? 'ok' : 'warn') + '">Reine ' + (d.reine === 'ok' ? 'OK' : 'KO') + '</span>';
  if (d.pontes) s += '<span class="badge ' + (d.pontes === 'ok' ? 'ok' : 'warn') + '">Pontes ' + (d.pontes === 'ok' ? 'OK' : 'KO') + '</span>';
  if (d.varroa) s += '<span class="badge ' + ['ok', 'warn', 'bad'][d.varroa.level || 0] + '">Varroa ' + vFmt(d.varroa) + '</span>';
  if (d.weight) s += '<span class="badge">' + KG(d.weight) + (d.honey ? ' · ' + esc(d.honey) : '') + '</span>';
  if (d.ajout) s += AJOUTS.filter(a => d.ajout[a[0]]).map(a => '+' + d.ajout[a[0]] + ' ' + (d.ajout[a[0]] > 1 ? a[2] : a[1]).toLowerCase()).join(' · ');
  return s ? '<div>' + s + '</div>' : '';
}
function newHive(code, o = {}) {
  const h = { id: uid(), code: String(code), kind: o.kind || 'ruche', apiaryId: o.apiaryId || '', status: 'active', queenId: '', flag: false, note: o.note || '', created: Date.now() };
  db.hives.push(h); return h;
}
function newSuper(code) { const s = { id: uid(), code: String(code), hiveId: '', since: '' }; db.supers.push(s); return s; }
function nextCode(list) { const n = list.map(x => parseInt(x.code, 10)).filter(Number.isFinite); return String((n.length ? Math.max(...n) : 0) + 1); }
function removeHive(h) {
  db.hives = db.hives.filter(x => x.id !== h.id);
  db.logs = db.logs.filter(l => l.hiveId !== h.id);
  db.varroa = (db.varroa || []).filter(r => r.hiveId !== h.id);
  db.supers.forEach(s => { if (s.hiveId === h.id) s.hiveId = ''; });
}

/* ================= feuilles & formulaires ================= */
function openSheet(html) { const o = $('#overlay'); o.innerHTML = '<div class="sheet">' + html + '</div>'; o.hidden = false; o.onclick = e => { if (e.target === o) closeSheet(); }; }
function closeSheet() { const o = $('#overlay'); o.hidden = true; o.innerHTML = ''; }
function fieldHtml(f) {
  const v = f.value == null ? '' : f.value;
  if (f.type === 'html') return f.html;
  if (f.type === 'hidden') return '<input type="hidden" name="' + f.name + '" value="' + esc(f.value == null ? '' : f.value) + '">';
  const nm = 'name="' + f.name + '"';
  if (f.fold) return '<div class="whenfold"><button type="button" class="whenbtn" data-act="whenOpen">🕒 Maintenant · <u>modifier</u></button><div hidden>' + fieldHtml(Object.assign({}, f, { fold: false })) + '</div></div>';
  if (f.type === 'select') return '<label>' + esc(f.label) + '</label><select ' + nm + '>' + f.options.map(o => '<option value="' + esc(o[0]) + '"' + (String(o[0]) === String(v) ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select>';
  if (f.type === 'textarea') return '<label>' + esc(f.label) + '</label><textarea ' + nm + '>' + esc(v) + '</textarea>';
  if (f.type === 'checkbox') return '<label class="chk"><input type="checkbox" ' + nm + (v ? ' checked' : '') + '> ' + esc(f.label) + '</label>';
  return '<label>' + esc(f.label) + '</label><input ' + nm + ' type="' + (f.type || 'text') + '" value="' + esc(v) + '"' + (f.inputmode ? ' inputmode="' + f.inputmode + '"' : '') + (f.min != null ? ' min="' + f.min + '"' : '') + (f.max != null ? ' max="' + f.max + '"' : '') + (f.placeholder ? ' placeholder="' + esc(f.placeholder) + '"' : '') + ' autocomplete="off">';
}
function form(o) {
  openSheet('<h3>' + esc(o.title) + '</h3><form id="f">' + o.fields.map(fieldHtml).join('') + (o.extra || '') +
    '<div class="btns"><button type="button" data-close>Annuler</button><button class="primary">' + esc(o.submit || 'Enregistrer') + '</button></div></form>');
  $('#f').onsubmit = e => {
    e.preventDefault();
    const fd = new FormData(e.target), v = {};
    o.fields.forEach(f => { if (f.type === 'html') return; v[f.name] = f.type === 'checkbox' ? fd.has(f.name) : String(fd.get(f.name) == null ? '' : fd.get(f.name)).trim(); });
    if (o.onSubmit(v) !== false) closeSheet();
  };
}
const apiaryOptions = (none = '— Aucun —') => [['', none]].concat(db.apiaries.slice().sort((a, b) => nat(a.name, b.name)).map(a => [a.id, a.name]));
const queenOptions = (none = '— Aucune —') => [['', none]].concat(db.queens.slice().sort((a, b) => nat(a.code, b.code)).map(q => [q.id, qLabel(q) + (q.lineage ? ' · ' + q.lineage : '')]));
const hiveOptions = (none = '— Aucune —') => [['', none]].concat(db.hives.slice().sort((a, b) => nat(a.code, b.code)).map(h => [h.id, hn(h)]));

function showQr(text, label) {
  const qr = qrcode(0, 'M'); qr.addData(text); qr.make();
  openSheet('<h3>' + esc(label) + '</h3><div style="text-align:center"><div class="qr">' + qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true }) + '</div><p class="hint">' + esc(text) + '</p></div><div class="btns"><button data-close>Fermer</button><button class="primary" data-act="printOne" data-text="' + esc(text) + '" data-label="' + esc(label) + '">Imprimer</button></div>');
}
const LAYOUTS = { 20: [4, 5], 15: [3, 5], 12: [3, 4], 10: [2, 5], 8: [2, 4], 6: [2, 3], 4: [2, 2], 2: [1, 2], 1: [1, 1] };
function labelsHtml(items, per, preview) {
  const lay = LAYOUTS[per] || LAYOUTS[20], n = lay[0] * lay[1], pages = [];
  for (let i = 0; i < items.length; i += n) pages.push(items.slice(i, i + n));
  return pages.map(pg => '<div class="labels" style="--cols:' + lay[0] + ';--rows:' + lay[1] + '"' + (preview ? ' data-prev="1"' : '') + '>' + pg.map(it => {
    const qr = qrcode(0, 'M'); qr.addData(it.text); qr.make();
    return '<div class="label"><div class="qrw">' + qr.createSvgTag({ cellSize: 4, margin: 1, scalable: true }) + '</div><div class="lt">' + esc(it.label) + '</div></div>';
  }).join('') + '</div>').join('');
}
function labelPer() { try { return parseInt(localStorage.getItem('ojurapi.labelPer'), 10) || 20; } catch (e) { return 20; } }
function printItems(items, per) {
  const p = $('#printSheet'); p.innerHTML = labelsHtml(items, per || labelPer()); p.hidden = false;
  setTimeout(() => { window.print(); }, 80);
}

/* ================= éléments d'interface ================= */
function statusBadge(h) {
  if (h.status === 'hivernage') return '<span class="badge ok">Hivernage</span>';
  if (h.status === 'morte') return '<span class="badge off">Morte</span>';
  if (h.status === 'vendue') return '<span class="badge off">Vendue</span>';
  return '';
}
function hiveItem(h) {
  const a = A(h.apiaryId), q = Q(h.queenId), c = q && qcolor(q.year);
  return '<a class="item" href="#/ruche/' + h.id + '"><div class="grow"><div class="t">' + esc(hn(h)) + ' ' + (h.flag ? '<span class="badge warn">⚑ à voir</span>' : '') + statusBadge(h) + '</div><div class="s">' +
    (a ? apDot(a) + esc(a.name) : 'Sans rucher') + (q ? ' · ' + (c ? '<span class="dot" style="background:' + c[1] + '"></span> ' : '') + 'reine ' + esc(qLabel(q)) : '') +
    '</div></div><span class="chev">›</span></a>';
}
const empty = (t, s) => '<div class="empty"><b>' + t + '</b>' + (s || '') + '</div>';
function mapSvg(list) {
  const pts = list.filter(a => a.lat != null && a.lng != null);
  if (!pts.length) return '';
  const k = Math.cos(pts[0].lat * Math.PI / 180);
  const xs = pts.map(a => a.lng * k), ys = pts.map(a => -a.lat);
  const minx = Math.min(...xs), maxx = Math.max(...xs), miny = Math.min(...ys), maxy = Math.max(...ys);
  const W = 600, Hh = 300, P = 60, dx = maxx - minx, dy = maxy - miny;
  const sc = Math.min(dx > 0 ? (W - 2 * P) / dx : Infinity, dy > 0 ? (Hh - 2 * P) / dy : Infinity);
  const f = Number.isFinite(sc) ? sc : 1;
  const ox = (W - dx * f) / 2, oy = (Hh - dy * f) / 2;
  const dots = pts.map((a, i) => {
    const x = ox + (xs[i] - minx) * f, y = oy + (ys[i] - miny) * f, n = db.hives.filter(h => h.apiaryId === a.id).length;
    return '<a href="#/rucher/' + a.id + '"><circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="13" fill="#d99a1c" stroke="#7a4f00" stroke-width="2"/><text x="' + x.toFixed(1) + '" y="' + (y + 4.5).toFixed(1) + '" text-anchor="middle" font-size="13" font-weight="700" fill="#2b1d00">' + n + '</text><text x="' + x.toFixed(1) + '" y="' + (y + 31).toFixed(1) + '" text-anchor="middle" font-size="14" fill="currentColor">' + esc(a.name.length > 16 ? a.name.slice(0, 15) + '…' : a.name) + '</text></a>';
  }).join('');
  return '<svg class="map" viewBox="0 0 ' + W + ' ' + Hh + '" role="img" aria-label="Plan schématique des ruchers"><text x="14" y="24" font-size="13" fill="currentColor" opacity=".6">N ↑</text>' + dots + '</svg><p class="hint">Plan schématique (fonctionne hors ligne). Le nombre indique les ruches du rucher.</p>';
}

/* ================= vues ================= */
const ui = { q: '', ap: '', st: '', homeEdit: false };
const VIEWS = {};
const MODE_ICONS = { open: ['scan', '#a86f00'], visit: ['visit', '#2f7d4f'], queen: ['queen', '#8e44ad'], harvest: ['harvest', '#d99a1c'], move: ['move', '#2f5bea'], winter: ['winter', '#1b8fb3'], feed: ['feed', '#0e9f6e'], treat: ['treat', '#be185d'], varroa: ['varroa', '#7c2d12'], loss: ['loss', '#b42318'], todo: ['todo', '#e5702a'] };

/* ================= couleurs de ruchers, icônes et tuiles ================= */
const ACOLORS = [['', 'Aucune'], ['red', 'Rouge'], ['green', 'Vert'], ['yellow', 'Jaune'], ['blue', 'Bleu']];
const ACOL = { red: '#d93025', green: '#1e9e46', yellow: '#f2c200', blue: '#2f5bea' };
const apDot = a => (a && a.color ? '<span class="dot" style="background:' + ACOL[a.color] + '"></span> ' : '');
const apBand = a => (a && a.color ? '<div class="band" style="background:' + ACOL[a.color] + ';color:' + (a.color === 'yellow' ? '#2b1d00' : '#fff') + '">' + esc(a.name) + '</div>' : '');
const ICONS = {
  scan: '<path d="M6 24H42"/><path d="M9 11V37M15 11V37M22 11V37M28 11V37M34 11V37M39 11V37" opacity=".55"/>',
  visit: '<rect x="11" y="8" width="26" height="33" rx="4"/><rect x="18" y="4" width="12" height="7" rx="2"/><path d="M17 20H31M17 27H31M17 34H25"/>',
  harvest: '<path d="M24 6C24 6 11 20 11 29a13 13 0 0 0 26 0C37 20 24 6 24 6Z"/><path d="M18 30a6 6 0 0 0 6 6" opacity=".6"/>',
  queen: '<path d="M8 35L11 16L19 25L24 12L29 25L37 16L40 35Z"/><path d="M8 41H40"/>',
  move: '<path d="M24 43C24 43 12 30 12 20a12 12 0 0 1 24 0C36 30 24 43 24 43Z"/><circle cx="24" cy="20" r="4.5"/>',
  winter: '<path d="M24 5V43M7.5 14.5L40.5 33.5M7.5 33.5L40.5 14.5"/><path d="M19 8L24 12L29 8M19 40L24 36L29 40" opacity=".7"/>',
  loss: '<circle cx="24" cy="24" r="17"/><path d="M16 16L32 32M32 16L16 32"/>',
  feed: '<path d="M17 7H31M19 7V15L12 23V39a4 4 0 0 0 4 4H32a4 4 0 0 0 4-4V23L29 15V7"/><path d="M12 30H36"/><path d="M20 37H28"/>',
  todo: '<path d="M13 43V7"/><path d="M13 9H38L32 18L38 27H13"/>',
  hives: '<path d="M24 5L40 14V34L24 43L8 34V14Z"/><path d="M8 14L24 23L40 14M24 23V43" opacity=".6"/>',
  ruchers: '<path d="M5 13L17 8L31 13L43 8V35L31 40L17 35L5 40Z"/><path d="M17 8V35M31 13V40" opacity=".6"/>',
  tasks: '<path d="M8 13L12 17L19 9M8 29L12 33L19 25"/><path d="M26 14H40M26 30H40"/>',
  supers: '<rect x="8" y="8" width="32" height="13" rx="3"/><rect x="8" y="27" width="32" height="13" rx="3"/><path d="M16 14H32M16 33H32" opacity=".6"/>',
  settings: '<circle cx="24" cy="24" r="7"/><path d="M24 5V11M24 37V43M5 24H11M37 24H43M10.6 10.6L14.8 14.8M33.2 33.2L37.4 37.4M10.6 37.4L14.8 33.2M33.2 14.8L37.4 10.6"/>',
  labels: '<rect x="7" y="7" width="13" height="13" rx="2"/><rect x="28" y="7" width="13" height="13" rx="2"/><rect x="7" y="28" width="13" height="13" rx="2"/><path d="M28 28H33V33H28ZM36 36H41V41H36ZM36 28H41M28 36V41"/>'
};
ICONS.treat = '<path d="M32 6L42 16M37 11L20 28V34H26L43 17"/><path d="M20 34L12 42"/><path d="M10 18C10 18 5.5 23.5 5.5 27a4.5 4.5 0 0 0 9 0C14.5 23.5 10 18 10 18Z"/>';
ICONS.plus = '<circle cx="24" cy="24" r="17"/><path d="M24 15V33M15 24H33"/>';
ICONS.split = '<path d="M24 42V26M24 26L12 14M24 26L36 14"/><circle cx="12" cy="10" r="4"/><circle cx="36" cy="10" r="4"/>';
ICONS.other = '<circle cx="11" cy="24" r="2.5"/><circle cx="24" cy="24" r="2.5"/><circle cx="37" cy="24" r="2.5"/>';
ICONS.varroa = '<ellipse cx="24" cy="26" rx="11" ry="8"/><path d="M13 21L6 16M13 26H5M13 31L6 36M35 21L42 16M35 26H43M35 31L42 36M19 18L17 11M29 18L31 11"/>';
ICONS.chart = '<path d="M9 41V7M9 41H42"/><path d="M17 41V28M26 41V16M35 41V22"/>';
const LOGICON = { 'Varroa': ['varroa', '#7c2d12'], 'Visite': ['visit', '#2f7d4f'], 'Ajout': ['plus', '#a86f00'], 'Changement de reine': ['queen', '#8e44ad'], 'Reine': ['queen', '#8e44ad'], 'Perte': ['loss', '#b42318'], 'Nourrissement': ['feed', '#0e9f6e'], 'Traitement': ['treat', '#be185d'], 'Pose de hausse': ['supers', '#0f766e'], 'Division / essaim': ['split', '#2f5bea'], 'Récolte': ['harvest', '#d99a1c'], 'Transhumance': ['move', '#2f5bea'], 'Hivernage': ['winter', '#1b8fb3'], 'Autre': ['other', '#57534e'] };
const logIcon = t => { const d = LOGICON[t] || LOGICON.Autre; return '<span class="ico" style="--c:' + d[1] + '"><svg viewBox="0 0 48 48" aria-hidden="true">' + ICONS[d[0]] + '</svg></span>'; };
const TILE_DEFS = [
  { k: 'open', kind: 'scan', icon: 'scan', label: 'Scanner', color: '#a86f00', target: 'open' },
  { k: 'visit', kind: 'scan', icon: 'visit', label: 'Visite', color: '#2f7d4f', target: 'visit' },
  { k: 'harvest', kind: 'scan', icon: 'harvest', label: 'Récolte', color: '#d99a1c', target: 'harvest' },
  { k: 'queen', kind: 'scan', icon: 'queen', label: 'Reine', color: '#8e44ad', target: 'queen' },
  { k: 'move', kind: 'scan', icon: 'move', label: 'Transhumer', color: '#2f5bea', target: 'move' },
  { k: 'winter', kind: 'scan', icon: 'winter', label: 'Hivernage', color: '#1b8fb3', target: 'winter' },
  { k: 'feed', kind: 'scan', icon: 'feed', label: 'Nourrissement', color: '#0e9f6e', target: 'feed' },
  { k: 'treat', kind: 'scan', icon: 'treat', label: 'Traitement', color: '#be185d', target: 'treat' },
  { k: 'varroa', kind: 'scan', icon: 'varroa', label: 'Varroa', color: '#7c2d12', target: 'varroa' },
  { k: 'loss', kind: 'scan', icon: 'loss', label: 'Perte', color: '#b42318', target: 'loss' },
  { k: 'todo', kind: 'scan', icon: 'todo', label: 'À faire', color: '#e5702a', target: 'todo' },
  { k: 'hives', kind: 'nav', icon: 'hives', label: 'Ruches', color: '#a86f00', target: '#/ruches', badge: 'flag' },
  { k: 'ruchers', kind: 'nav', icon: 'ruchers', label: 'Ruchers', color: '#3f8a4f', target: '#/ruchers' },
  { k: 'tasks', kind: 'nav', icon: 'tasks', label: 'Tâches', color: '#5b6b7a', target: '#/taches', badge: 'tasks' },
  { k: 'labels', kind: 'nav', icon: 'labels', label: 'Étiquettes', color: '#c2410c', target: '#/etiquettes' },
  { k: 'supers', kind: 'nav', icon: 'supers', label: 'Hausses', color: '#0f766e', target: '#/hausses' },
  { k: 'recoltes', kind: 'nav', icon: 'chart', label: 'Récoltes', color: '#b7791f', target: '#/recoltes' },
  { k: 'settings', kind: 'nav', icon: 'settings', label: 'Réglages', color: '#57534e', target: '#/plus' },
  { k: 'queens', kind: 'nav', icon: 'queen', label: 'Reines & lignées', color: '#7c3aed', target: '#/reines' }
];
const DEFAULT_HIDDEN = ['queens'];
const DAILY = ['open', 'visit', 'feed', 'treat', 'harvest', 'move', 'loss', 'todo'], MAIN_N = 8;
function homeKeys() {
  const all = DAILY.concat(TILE_DEFS.map(t => t.k).filter(k => !DAILY.includes(k))), ord = (Array.isArray(db.homeOrder) ? db.homeOrder : []).filter((k, i, a) => all.includes(k) && a.indexOf(k) === i);
  all.forEach(k => { if (!ord.includes(k)) ord.push(k); });
  return ord;
}
const homeHidden = () => (Array.isArray(db.homeHidden) ? db.homeHidden : DEFAULT_HIDDEN);
function tileInner(icon, label, badge) {
  return '<span class="ti"><svg viewBox="0 0 48 48" aria-hidden="true">' + ICONS[icon] + '</svg>' + (badge ? '<b class="bdg">' + badge + '</b>' : '') + '</span><span>' + esc(label) + '</span>';
}
function tile(kind, key, label, color, target, badge) {
  const inner = tileInner(key, label, badge);
  return kind === 'scan'
    ? '<button type="button" class="tile" style="--c:' + color + '" data-act="goScan" data-m="' + target + '">' + inner + '</button>'
    : '<a class="tile" style="--c:' + color + '" href="' + target + '">' + inner + '</a>';
}
const MAINLINE = '<div class="mainline">▲ Écran d’accueil · ▼ « Plus d’actions »</div>';
function tilesHtml(flaggedCount, openTasks, editing) {
  const hidden = homeHidden();
  const keys = homeKeys().filter(k => editing || !hidden.includes(k));
  let seen = 0;
  const mk = (list) => '<div class="tiles' + (editing ? ' editing' : '') + '">' + list.map(k => {
    const t = TILE_DEFS.find(x => x.k === k), off = hidden.includes(k);
    if (editing) return '<div class="tile edit' + (off ? ' off' : '') + '" data-key="' + k + '" style="--c:' + t.color + '"><span class="grip" title="Glisser pour déplacer">⠿</span><button type="button" class="tbtn" data-act="toggleTile" data-k="' + k + '" aria-label="' + (off ? 'Afficher' : 'Masquer') + '">' + (off ? '＋' : '✕') + '</button>' + tileInner(t.icon, t.label, 0) + '</div>' + (!off && ++seen === MAIN_N ? MAINLINE : '');
    return tile(t.kind, t.icon, t.label, t.color, t.target, t.badge === 'flag' ? flaggedCount : t.badge === 'tasks' ? openTasks : 0);
  }).join('') + '</div>';
  if (editing) return mk(keys);
  const daily = keys.slice(0, MAIN_N), more = keys.slice(MAIN_N);
  return mk(daily) + (more.length ? '<div class="actions"><button type="button" class="morebtn" data-act="homeMore">' + (ui.homeMore ? 'Moins d’actions ▴' : 'Plus d’actions ▾') + '</button></div>' + (ui.homeMore ? mk(more) : '') : '');
}

VIEWS.accueil = () => {
  const live = db.hives.filter(h => h.status !== 'morte' && h.status !== 'vendue');
  const flagged = live.filter(h => h.flag).sort((a, b) => nat(a.code, b.code));
  const tasks = db.tasks.filter(t => !t.done).sort((a, b) => (a.due || '9999') < (b.due || '9999') ? -1 : 1).slice(0, 5);
  const logs = db.logs.slice().sort((a, b) => b.ts - a.ts).slice(0, 6);
  if (ui.homeEdit) return { title: 'Personnaliser', html: '<p class="hint">Pour déplacer une tuile : <b>maintenez le doigt dessus</b> puis glissez-la (ou glissez la poignée ⠿). La ligne orange sépare l’écran d’accueil (au-dessus, 8 tuiles) de « Plus d’actions » (en dessous). ✕ masque une tuile, ＋ la remet.</p>' + tilesHtml(0, 0, true) + '<div class="actions"><button class="primary" data-act="homeEditDone">✓ Terminé</button><button data-act="homeReset">Rétablir l’ordre d’origine</button></div>', actions: '<button data-act="homeEditDone">✓ Terminé</button>' };
  let html = '';
  if (!db.apiaries.length && !db.hives.length) {
    html += '<div class="card"><b>Bienvenue 🐝</b><ol><li>Créez un <a href="#/ruchers">rucher</a></li><li>Ajoutez vos <a href="#/ruches">ruches</a> (plusieurs d’un coup possible)</li><li>Imprimez les <a href="#/etiquettes">étiquettes QR</a> et collez-les</li><li>Scannez-les au rucher pour tout enregistrer</li></ol><p class="hint">Tout reste enregistré sur ce téléphone, rien n’est envoyé sur internet.</p></div>';
  }
  if (flagged.length || tasks.length) {
    html += '<div class="todobar"><div class="tb-h">⚑ À faire</div>' + flagged.slice(0, 5).map(h => { const a = A(h.apiaryId); return '<a class="item" href="#/ruche/' + h.id + '"><div class="grow"><div class="t">' + esc(hn(h)) + '</div><div class="s">' + (h.todo ? '<b>' + esc(h.todo).replace(/\n/g, ' · ') + '</b>' : (a ? esc(a.name) : 'À surveiller')) + '</div></div><span class="chev">›</span></a>'; }).join('') +
      (flagged.length > 5 ? '<div class="actions"><button class="small" data-act="seeFlagged">Voir les ' + flagged.length + ' ruches à surveiller</button></div>' : '') + tasks.map(taskItem).join('') + '</div>';
  }
  html += tilesHtml(flagged.length, db.tasks.filter(t => !t.done).length);
  if (logs.length) html += '<h2>Dernières interventions</h2>' + logs.map(l => { const h = H(l.hiveId); return '<div class="log edl' + (isTodo(l) ? ' todo' : '') + '" data-act="editLog" data-id="' + l.id + '"><b>' + (h ? 'Ruche ' + esc(h.code) : '—') + '</b> · ' + esc(l.type) + (l.note ? ' — ' + esc(l.note) : '') + ' <small>(' + fmtTime(l.ts) + ')</small>' + logDetail(l) + '</div>'; }).join('');
  return { title: "O Jur'Api", html, actions: '<button data-act="homeEdit">✎ Personnaliser</button>' };
};

/* vraie carte (Leaflet + OpenStreetMap) ; plan schématique hors ligne */
function apiaryMapAfter() {
  const box = $('#apMap'); if (!box) return;
  const pts = db.apiaries.filter(a => a.lat != null && a.lng != null);
  const fallback = () => { if (ui.apMap) { try { ui.apMap.remove(); } catch (e) { /* ignore */ } ui.apMap = null; } const b = $('#apMap'); if (b) b.outerHTML = mapSvg(pts); };
  if (navigator.onLine === false) { fallback(); return; }
  ensureLeaflet().then(() => {
    if (!document.body.contains(box) || ui.apMap) return;
    const map = L.map(box, { zoomControl: true }); ui.apMap = map;
    const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
    let loaded = 0, bad = 0;
    tiles.on('tileload', () => { loaded++; });
    tiles.on('tileerror', () => { if (++bad >= 3 && !loaded) fallback(); });
    const key = pts.map(a => a.id + '|' + a.lat + '|' + a.lng).join(';');
    if (ui.apView && ui.apView.key === key) map.setView(ui.apView.c, ui.apView.z);
    else map.fitBounds(L.latLngBounds(pts.map(a => [a.lat, a.lng])), { padding: [45, 45], maxZoom: 15 });
    map.on('moveend', () => { ui.apView = { key, c: map.getCenter(), z: map.getZoom() }; });
    pts.forEach(a => {
      const n = db.hives.filter(h => h.apiaryId === a.id && h.status !== 'morte' && h.status !== 'vendue').length;
      L.marker([a.lat, a.lng], { icon: L.divIcon({ className: 'apin', html: '<div class="apin-c">' + n + '</div><div class="apin-l">' + esc(a.name) + '</div>', iconSize: [30, 30], iconAnchor: [15, 15] }), title: a.name })
        .on('click', () => { location.hash = '#/rucher/' + a.id; }).addTo(map);
    });
    setTimeout(() => { if (ui.apMap === map) { try { map.invalidateSize(); } catch (e) { /* ignore */ } } }, 60);
  }).catch(fallback);
}
VIEWS.ruchers = () => {
  const list = db.apiaries.slice().sort((a, b) => nat(a.name, b.name));
  let html = list.some(a => a.lat != null && a.lng != null) ? '<div id="apMap" class="apmap"></div><p class="hint">Touchez un rucher pour l’ouvrir. Fond de carte OpenStreetMap (internet requis ; hors ligne, un plan schématique s’affiche).</p>' : '';
  html += list.length ? '<h2>Mes ruchers</h2>' + list.map(a => {
    const n = db.hives.filter(h => h.apiaryId === a.id && h.status !== 'morte' && h.status !== 'vendue').length;
    return '<a class="item" href="#/rucher/' + a.id + '"><div class="grow"><div class="t">' + apDot(a) + esc(a.name) + '</div><div class="s">' + n + ' ruche' + (n > 1 ? 's' : '') + (a.lat != null ? ' · position enregistrée' : '') + '</div></div><span class="chev">›</span></a>';
  }).join('') : empty('Aucun rucher', 'Touchez « + Rucher » pour créer le premier.');
  return { title: 'Ruchers', html, actions: '<button data-act="addApiary">+ Rucher</button>', after: apiaryMapAfter };
};

VIEWS.rucher = id => {
  const a = A(id);
  if (!a) return { title: 'Rucher', back: '#/ruchers', html: empty('Rucher introuvable') };
  const hives = db.hives.filter(h => h.apiaryId === a.id).sort((x, y) => nat(x.code, y.code));
  const tasks = db.tasks.filter(t => t.apiaryId === a.id).sort((x, y) => (x.done - y.done));
  let html = apBand(a) + '<div class="card">' + (a.notes ? '<div>' + esc(a.notes).replace(/\n/g, '<br>') + '</div>' : '<div class="hint">Pas de notes.</div>');
  if (a.lat != null && a.lng != null) {
    html += '<div class="hint">📍 ' + a.lat.toFixed(5) + ', ' + a.lng.toFixed(5) + '</div><div class="actions"><a class="btn small" href="geo:' + a.lat + ',' + a.lng + '?q=' + a.lat + ',' + a.lng + '(' + encodeURIComponent(a.name) + ')">Ouvrir dans l’appli carte</a><a class="btn small" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=' + a.lat + ',' + a.lng + '">Itinéraire</a></div>';
  }
  html += '</div><div class="actions"><button class="primary small" data-act="addHive" data-ap="' + a.id + '">+ Ruche ici</button><button class="small" data-act="addTask" data-ap="' + a.id + '">+ Tâche</button><button class="small" data-act="editApiary" data-id="' + a.id + '">Modifier</button><button class="small danger" data-act="delApiary" data-id="' + a.id + '">Supprimer</button></div>';
  html += '<h2>Ruches (' + hives.length + ')</h2>' + (hives.length ? hives.map(hiveItem).join('') : '<div class="hint">Aucune ruche ici.</div>');
  html += '<h2>Tâches</h2>' + (tasks.length ? tasks.map(taskItem).join('') : '<div class="hint">Aucune tâche.</div>');
  return { title: a.name, back: '#/ruchers', html };
};

VIEWS.ruches = () => {
  const html = '<input id="q" type="search" placeholder="Rechercher un numéro…" value="' + esc(ui.q) + '"><div class="actions"><select id="fap" style="flex:1">' +
    [['', 'Tous les ruchers']].concat(apiaryOptions().slice(1)).concat([['__none', 'Sans rucher']]).map(o => '<option value="' + esc(o[0]) + '"' + (ui.ap === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') +
    '</select><select id="fst" style="flex:1">' + [['', 'Tous états'], ['flag', '⚑ À surveiller'], ['active', 'Actives'], ['hivernage', 'Hivernage'], ['morte', 'Mortes'], ['vendue', 'Vendues']].map(o => '<option value="' + o[0] + '"' + (ui.st === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select></div><div id="hlist"></div>';
  return {
    title: 'Ruches', html, actions: '<button data-act="addHive">+ Ruche</button>',
    after() {
      const fill = () => {
        const q = ui.q.toLowerCase();
        const list = db.hives.filter(h => (!q || h.code.toLowerCase().includes(q)) &&
          (!ui.ap || (ui.ap === '__none' ? !h.apiaryId : h.apiaryId === ui.ap)) &&
          (!ui.st || (ui.st === 'flag' ? h.flag : h.status === ui.st))).sort((a, b) => nat(a.code, b.code));
        $('#hlist').innerHTML = list.length ? '<div class="hint">' + list.length + ' ruche' + (list.length > 1 ? 's' : '') + '</div>' + list.map(hiveItem).join('') : (db.hives.length ? empty('Aucun résultat') : empty('Aucune ruche', 'Touchez « + Ruche » pour en ajouter (plusieurs d’un coup possible).'));
      };
      $('#q').oninput = e => { ui.q = e.target.value; fill(); };
      $('#fap').onchange = e => { ui.ap = e.target.value; fill(); };
      $('#fst').onchange = e => { ui.st = e.target.value; fill(); };
      fill();
    }
  };
};

VIEWS.ruche = id => {
  const h = H(id);
  if (!h) return { title: 'Ruche', back: '#/ruches', html: empty('Ruche introuvable') };
  const a = A(h.apiaryId), q = Q(h.queenId), c = q && qcolor(q.year);
  const supers = db.supers.filter(s => s.hiveId === h.id).sort((x, y) => nat(x.code, y.code));
  const logs = db.logs.filter(l => l.hiveId === h.id).sort((x, y) => y.ts - x.ts);
  let html = '<div class="card"><div class="row"><div class="grow"><div class="t">' + (a ? '<a href="#/rucher/' + a.id + '">' + esc(a.name) + '</a>' : 'Sans rucher') + '</div><div class="s hint">' + (STATUS.find(s => s[0] === h.status) || [0, h.status])[1] + '</div></div>' + (h.flag ? '<span class="badge warn">⚑ à voir</span>' : '') + '</div>';
  html += '<div style="margin-top:8px">' + (q ? (c ? '<span class="dot" style="background:' + c[1] + '"></span> ' : '') + 'Reine <b>' + esc(qLabel(q)) + '</b>' + (q.lineage ? ' · ' + esc(q.lineage) : '') : '<span class="hint">Pas de reine associée</span>') + '</div>';
  if (h.note) html += '<div style="margin-top:8px">' + esc(h.note).replace(/\n/g, '<br>') + '</div>';
  if (h.flag && h.todo) html += '<div style="margin-top:8px"><span class="badge warn">À faire</span> ' + esc(h.todo).replace(/\n/g, '<br>') + '</div>';
  html += '</div>';
  html += '<h2>Hausses (' + supers.length + ')</h2>' + (supers.length ? supers.map(s => '<div class="item"><div class="grow"><div class="t">Hausse ' + esc(s.code) + '</div><div class="s">' + (s.since ? 'depuis le ' + fmtDate(s.since) : '') + '</div></div><button class="small" data-act="unlinkSuper" data-id="' + s.id + '">Retirer</button></div>').join('') : '<div class="hint">Aucune hausse.</div>');
  html += hiveHarvestHtml(h) + hiveVarroaHtml(h);
  html += '<h2>Journal</h2>' + (logs.length ? '<div class="tl">' + logs.map(l => '<div class="e edl' + (isTodo(l) ? ' todo' : '') + '" data-act="editLog" data-id="' + l.id + '"><b>' + esc(l.type) + '</b> <small>' + fmtTime(l.ts) + '</small>' + logDetail(l) + (l.note ? '<div>' + esc(l.note).replace(/\n/g, '<br>') + '</div>' : '') + '</div>').join('') + '</div>' : '<div class="hint">Aucune intervention enregistrée.</div>');
  if (logs.length) html += '<p class="hint">Touchez une ligne pour modifier sa date, son heure ou sa note.</p>';
  html += '<div class="actions"><button class="small danger" data-act="delHive" data-id="' + h.id + '">Supprimer cette ruche</button></div>';
  const dt = (act, ic, col, label, cls) => '<button class="dt ' + (cls || '') + '" data-act="' + act + '" data-id="' + h.id + '" style="--c:' + col + '"><span class="ti"><svg viewBox="0 0 48 48" aria-hidden="true">' + ICONS[ic] + '</svg></span>' + label + '</button>';
  const dock = '<div class="dockrow">' + dt('editHive', 'settings', '#a86f00', 'Modifier') + dt('addLog', 'plus', '#d99a1c', 'Intervention', 'big') + dt('toggleFlag', 'todo', '#e5702a', h.flag ? 'Retirer' : 'À surveiller', h.flag ? 'on' : '') + '</div>';
  return { title: hn(h), back: '#/ruches', html: '<div class="hivepage">' + html + '</div>', dock };
};

function taskItem(t) {
  const a = A(t.apiaryId), late = !t.done && t.due && t.due < today();
  return '<div class="item' + (t.done ? ' done' : '') + '"><input type="checkbox" style="width:22px;height:22px" data-act="toggleTask" data-id="' + t.id + '"' + (t.done ? ' checked' : '') + '><div class="grow" data-act="editTask" data-id="' + t.id + '"><div class="t">' + esc(t.text) + '</div><div class="s">' + (a ? esc(a.name) : 'Général') + (t.due ? ' · ' + (late ? '<span class="badge warn">en retard</span> ' : '') + fmtDate(t.due) : '') + '</div></div></div>';
}
VIEWS.taches = () => {
  const open = db.tasks.filter(t => !t.done).sort((a, b) => (a.due || '9999') < (b.due || '9999') ? -1 : 1);
  const done = db.tasks.filter(t => t.done).slice(-15).reverse();
  let html = open.length ? open.map(taskItem).join('') : empty('Aucune tâche en cours');
  if (done.length) html += '<h2>Terminées</h2>' + done.map(taskItem).join('');
  return { title: 'Tâches', back: '#/plus', html, actions: '<button data-act="addTask">+ Tâche</button>' };
};

VIEWS.reines = () => {
  const list = db.queens.slice().sort((a, b) => nat(a.code, b.code));
  const html = list.length ? list.map(q => {
    const c = qcolor(q.year), h = db.hives.find(x => x.queenId === q.id), m = Q(q.motherId), n = db.queens.filter(x => x.motherId === q.id).length;
    return '<div class="item" data-act="editQueen" data-id="' + q.id + '"><div class="grow"><div class="t">' + (c ? '<span class="dot" style="background:' + c[1] + '"></span> ' : '') + esc(q.code) + (q.year ? ' · ' + q.year : '') + '</div><div class="s">' + (h ? 'Ruche ' + esc(h.code) : 'Pas en ruche') + (q.lineage ? ' · ' + esc(q.lineage) : '') + (m ? ' · mère ' + esc(m.code) : '') + (n ? ' · ' + n + ' fille' + (n > 1 ? 's' : '') : '') + '</div></div><span class="chev">›</span></div>';
  }).join('') + '<p class="hint">Code couleur international : 1/6 blanc · 2/7 jaune · 3/8 rouge · 4/9 vert · 5/0 bleu.</p>' : empty('Aucune reine', 'Ajoutez vos reines pour suivre leurs lignées.');
  return { title: 'Reines', back: '#/plus', html, actions: '<button data-act="addQueen">+ Reine</button>' };
};

VIEWS.hausses = () => {
  const list = db.supers.slice().sort((a, b) => nat(a.code, b.code));
  const html = list.length ? list.map(s => { const h = H(s.hiveId); return '<div class="item" data-act="editSuper" data-id="' + s.id + '"><div class="grow"><div class="t">Hausse ' + esc(s.code) + '</div><div class="s">' + (h ? 'sur ruche ' + esc(h.code) : 'libre') + '</div></div><span class="chev">›</span></div>'; }).join('') : empty('Aucune hausse', 'Ajoutez-les ici ou scannez-les en mode « Récolte ».');
  return { title: 'Hausses', back: '#/plus', html, actions: '<button data-act="addSupers">+ Hausses</button>' };
};

VIEWS.etiquettes = () => {
  const html = '<div class="card"><label>Type</label><select id="lt"><option value="H">Ruches</option><option value="S">Hausses</option></select><div class="grid"><div><label>Du numéro</label><input id="l1" type="number" min="1" value="1" inputmode="numeric"></div><div><label>Au numéro</label><input id="l2" type="number" min="1" value="12" inputmode="numeric"></div></div><label>Étiquettes par feuille A4 (moins = plus grosses)</label><select id="lper">'+[20,15,12,10,8,6,4,2,1].map(n=>'<option value="'+n+'"'+(labelPer()===n?' selected':'')+'>'+n+(n===20?' (petites)':n===1?' (plein page)':'')+'</option>').join('')+'</select><div class="actions"><button class="primary" data-act="makeLabels">Générer</button></div><p class="hint">Imprimez (ou « Enregistrer en PDF »), plastifiez, collez sur la ruche ou la hausse. Maximum 200 étiquettes à la fois.</p></div><div id="lprev"></div>';
  return { title: 'Étiquettes QR', back: '#/plus', html };
};

VIEWS.plus = () => {
  const days = db.lastBackup ? Math.floor((Date.now() - db.lastBackup) / 86400000) : null;
  let html = '';
  if (db.hives.length && (days === null || days > 30)) html += '<div class="card"><b>💾 Pensez à sauvegarder</b><div class="hint">' + (days === null ? 'Aucune sauvegarde faite.' : 'Dernière sauvegarde il y a ' + days + ' jours.') + ' Les données ne sont que sur ce téléphone.</div><div class="actions"><button class="primary small" data-act="backup">Sauvegarder maintenant</button></div></div>';
  html += '<h2>Compte & synchronisation</h2><div class="card" id="syncCard">' + syncCardInner() + '</div>';
  html += '<h2>Gestion</h2><a class="item" href="#/recoltes"><div class="grow t">Récoltes & statistiques</div><span class="chev">›</span></a><a class="item" href="#/varroa"><div class="grow t">Suivi Varroa</div><span class="chev">›</span></a><a class="item" href="#/taches"><div class="grow t">Tâches</div><span class="chev">›</span></a><a class="item" href="#/reines"><div class="grow t">Reines & lignées</div><span class="chev">›</span></a><a class="item" href="#/hausses"><div class="grow t">Hausses</div><span class="chev">›</span></a><a class="item" href="#/etiquettes"><div class="grow t">Étiquettes QR à imprimer</div><span class="chev">›</span></a>';
  html += '<h2>Exporter pour Excel (CSV)</h2><div class="actions">' + ['ruches', 'ruchers', 'hausses', 'reines', 'journal', 'taches', 'recoltes', 'varroa'].map(k => '<button class="small" data-act="exportCsv" data-k="' + k + '">' + k + '</button>').join('') + '</div><p class="hint">Fichiers CSV (séparateur « ; », accents conservés) : s’ouvrent directement dans Excel ou LibreOffice. Sur téléphone, le menu de partage permet de les envoyer par e-mail.</p>';
  html += '<h2>Sauvegarde complète</h2><div class="actions"><button data-act="backup">Exporter (.json)</button><button data-act="importPick">Restaurer…</button></div><input type="file" id="imp" accept=".json,application/json" hidden>';
  html += '<h2>Application</h2><div class="actions" id="inst"></div><p class="hint" id="instHint">Sur iPhone : Safari → Partager → « Sur l’écran d’accueil ». Sur Android : menu ⋮ → « Installer l’application ».</p>';
  html += '<h2>Zone dangereuse</h2><div class="actions"><button class="danger small" data-act="wipe">Effacer toutes les données</button></div>';
  return {
    title: 'Plus', html,
    after() {
      $('#imp').onchange = e => importFile(e.target.files[0]);
      if (deferredInstall) $('#inst').innerHTML = '<button class="primary" data-act="install">Installer O Jur\'Api</button>';
    }
  };
};

/* ---- scan ---- */
const scan = { weigh: true, wact: 'in', manualOff: false, mode: 'open', target: '', hive: '', pending: [], batch: [], last: '', lastT: 0, log: [], stream: null, timer: null, canvas: null };
const MODES = [['open', 'Fiche'], ['visit', 'Visite'], ['queen', 'Reine'], ['harvest', 'Récolte'], ['move', 'Transhumance'], ['winter', 'Hivernage'], ['feed', 'Nourrir'], ['treat', 'Traitement'], ['varroa', 'Varroa'], ['loss', 'Perte'], ['todo', 'À faire']];
const MODE_HELP = {
  open: 'Scannez le QR d’une ruche pour ouvrir sa fiche.',
  queen: 'Choisissez (ou scannez) une reine, puis scannez les ruches qui la contiennent.',
  harvest: 'Scannez la ruche, puis chaque hausse récoltée : elles sont reliées à cette ruche, puis le poids et le type de miel sont demandés.',
  move: 'Scannez toutes les ruches à déplacer, appuyez sur « Valider », puis choisissez le rucher de destination.',
  feed: 'Scannez toutes les ruches nourries, appuyez sur « Valider », puis choisissez le(s) nourrissement(s).',
  varroa: 'Scannez une ruche : le formulaire de comptage Varroa s’ouvre (langes ou CO₂). Le suivi est dans Plus → Varroa.',
  treat: 'Scannez toutes les ruches traitées, appuyez sur « Valider », puis choisissez le(s) traitement(s) (ou créez-en un).',
  winter: 'Choisissez « Hivernage » (avec le rucher d’hivernage) ou « Sortie d’hivernage » (rucher d’arrivée facultatif), puis scannez chaque ruche.',
  visit: 'Scannez une ruche : le formulaire d’intervention s’ouvre (reine OK/KO, pontes OK/KO, ajouts de cadres).',
  loss: 'Scannez chaque ruche perdue. Une ruche en hivernage est notée « morte en hivernage ».',
  todo: 'Scannez une ruche pour y noter une opération à faire (elle ressortira dans « À surveiller »).'
};
VIEWS.scan = () => {
  let ctx = '';
  if (scan.mode === 'queen') ctx = '<label>Reine</label><select id="scanTarget">' + queenOptions('— Choisir —').map(o => '<option value="' + esc(o[0]) + '"' + (scan.target === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select>';
  if (scan.mode === 'harvest') ctx = '<label class="chk"><input type="checkbox" id="scanWeigh"' + (scan.weigh ? ' checked' : '') + '> Demander le poids et le type de miel</label>';
  if (scan.mode === 'varroa') ctx = '<div class="actions"><a class="button small" href="#/varroa">Voir le suivi Varroa</a></div>';
  if (scan.mode === 'winter') ctx = '<label>Action</label><select id="scanAct"><option value="in"' + (scan.wact === 'in' ? ' selected' : '') + '>Hivernage</option><option value="out"' + (scan.wact === 'out' ? ' selected' : '') + '>Sortie d’hivernage</option></select><label>' + (scan.wact === 'out' ? 'Rucher d’arrivée (facultatif)' : 'Rucher d’hivernage') + '</label><select id="scanTarget">' + apiaryOptions(scan.wact === 'out' ? '— Inchangé —' : '— Choisir —').map(o => '<option value="' + esc(o[0]) + '"' + (scan.target === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select>';
  const modeName = (MODES.find(m => m[0] === scan.mode) || ['', ''])[1];
  const SINGLE = ['open', 'visit', 'varroa', 'loss', 'todo'];
  const mt = m => '<button class="tile ' + (scan.mode === m[0] ? 'on' : '') + '" data-act="scanMode" data-m="' + m[0] + '" style="--c:' + MODE_ICONS[m[0]][1] + '"><span class="ti"><svg viewBox="0 0 48 48" aria-hidden="true">' + ICONS[MODE_ICONS[m[0]][0]] + '</svg></span>' + m[1] + '</button>';
  const tilesH = '<h2>Une seule ruche</h2><p class="hint">Après le scan, la fiche de la ruche s’ouvre avec ses grosses tuiles d’action.</p><div class="tiles tiles3">' + MODES.filter(m => SINGLE.includes(m[0])).map(mt).join('') + '</div><h2>Plusieurs ruches d’un coup</h2><div class="tiles tiles3">' + MODES.filter(m => !SINGLE.includes(m[0])).map(mt).join('') + '</div>';
  const html = '<div class="modebar"><b>' + esc(modeName) + '</b></div><p class="hint">' + MODE_HELP[scan.mode] + '</p>' + ctx +
    '<div id="scanCtx" class="hint"></div><div class="video" style="margin-top:10px"><video id="cam" playsinline muted></video><div class="aim"></div></div><div class="actions"><button class="primary" id="camBtn" data-act="camToggle">Activer la caméra</button></div>' +
    '<label>Ou saisissez le numéro (12 = ruche, S12 = hausse, Q3 = reine)</label><div class="row"><input id="manual" inputmode="text" placeholder="12" autocomplete="off"><button data-act="manualGo">OK</button></div>' + tilesH + '<h2>Historique</h2><div id="scanLog"></div>';
  return {
    title: 'Scanner', html,
    after() {
      const t = $('#scanTarget'); if (t) t.onchange = e => { scan.target = e.target.value; };
      const sw = $('#scanWeigh'); if (sw) sw.onchange = e => { scan.weigh = e.target.checked; };
      const wa = $('#scanAct'); if (wa) wa.onchange = e => { scan.wact = e.target.value; scan.target = ''; render(true); };
      if (!scan.manualOff) setTimeout(() => { if (!scan.stream && (location.hash || '').startsWith('#/scan')) startCam(); }, 150);
      $('#manual').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); ACT.manualGo(); } };
      paintScan();
    }
  };
};
function paintScan() {
  const l = $('#scanLog'); if (!l) return;
  l.innerHTML = scan.log.length ? scan.log.map(x => '<div class="log">' + (x.warn ? '⚠ ' : '✓ ') + esc(x.msg) + '</div>').join('') : '<div class="hint">Rien de scanné pour l’instant.</div>';
  const c = $('#scanCtx');
  if (c) {
    if (scan.mode === 'harvest') { const h = H(scan.hive); c.innerHTML = 'Ruche courante : <b>' + (h ? h.code : '—') + '</b>' + (scan.pending.length ? ' · ' + scan.pending.length + ' hausse(s) en attente' : '') + ' <button class="small" data-act="scanReset">Réinitialiser</button>'; } else if (scan.mode === 'move' || scan.mode === 'feed' || scan.mode === 'treat') c.innerHTML = batchHtml(); else c.innerHTML = '';
  }
}
function batchHtml() {
  const hs = scan.batch.map(H).filter(Boolean);
  if (!hs.length) return '<div class="hint">Aucune ruche scannée pour l’instant.</div>';
  return '<div class="batch"><b>' + hs.length + ' ruche' + (hs.length > 1 ? 's' : '') + ' :</b><div class="chips">' + hs.map(h => '<span class="chip">' + esc(h.code) + '<button type="button" data-act="batchDel" data-id="' + h.id + '" aria-label="Retirer">✕</button></span>').join('') + '</div>' +
    '<div class="actions"><button class="primary" data-act="batchOk">Valider (' + hs.length + ')</button><button data-act="batchClear">Vider</button></div></div>';
}
function batchHives() { scan.batch = scan.batch.filter(id => H(id)); return scan.batch.map(H); }
function moveBatchForm() {
  const hs = batchHives(); if (!hs.length) { toast('Scannez d’abord des ruches'); return; }
  form({
    title: 'Déplacer ' + hs.length + ' ruche' + (hs.length > 1 ? 's' : ''), submit: 'Déplacer',
    fields: [{ type: 'html', html: '<div class="hint">Ruches : ' + hs.map(h => esc(h.code)).join(', ') + '</div>' }, whenField(), { name: 'apiaryId', label: 'Vers quel emplacement (rucher) ?', type: 'select', options: apiaryOptions('— Choisir —'), value: '' }],
    onSubmit(v) {
      const a = A(v.apiaryId); if (!a) { toast('Choisissez le rucher de destination'); return false; }
      hs.forEach(h => { h.apiaryId = a.id; if (h.status === 'hivernage') h.status = 'active'; addLog(h.id, 'Transhumance', 'Déplacée vers ' + a.name, null, fromLocalInput(v.when)); });
      scan.batch = []; scanLog(hs.length + ' ruche' + (hs.length > 1 ? 's' : '') + ' → ' + a.name); save(); paintScan();
    }
  });
}
const PRODS = {
  feed: { list: 'feeds', type: 'Nourrissement', pre: 'feed_', nw: 'newfeed', noun: 'nourrissement', given: 'Nourrissement(s) donné(s)', ph: 'ex. Sirop 1:1, Nourrisseur Boardman', key: 'feeds', delAct: 'feedDel', newAct: 'feedNew', done: 'nourrie' },
  treat: { list: 'treatments', type: 'Traitement', pre: 'trt_', nw: 'newtrt', noun: 'traitement', given: 'Traitement(s) appliqué(s)', ph: 'ex. Acide formique, Apivar', key: 'treatments', delAct: 'trtDel', newAct: 'trtNew', done: 'traitée' }
};
function prodNames(k, el, create) {
  const c = PRODS[k]; db[c.list] = db[c.list] || [];
  const names = db[c.list].filter(f => el[c.pre + f.id] && el[c.pre + f.id].checked).map(f => f.name);
  const nn = el[c.nw] ? el[c.nw].value.trim() : '';
  if (nn && create) {
    let ex = db[c.list].find(f => f.name.toLowerCase() === nn.toLowerCase());
    if (!ex) { ex = { id: uid(), name: nn }; db[c.list].push(ex); }
    if (!names.includes(ex.name)) names.push(ex.name);
  }
  return names;
}
function prodBatchForm(k, st) {
  const c = PRODS[k], hs = batchHives(); if (!hs.length) { toast('Scannez d’abord des ruches'); return; }
  st = st || {}; db[c.list] = db[c.list] || []; const chk = st.checked || [];
  const list = db[c.list].length ? db[c.list].map(f => '<div class="feedrow"><label class="chk"><input type="checkbox" name="' + c.pre + f.id + '"' + (chk.includes(f.id) ? ' checked' : '') + '> ' + esc(f.name) + '</label><button type="button" class="small danger" data-act="' + c.delAct + '" data-id="' + f.id + '" aria-label="Supprimer de la liste">🗑</button></div>').join('') : '<div class="hint">Aucun ' + c.noun + ' : créez-en un ci-dessous.</div>';
  form({
    title: c.type + ' · ' + hs.length + ' ruche' + (hs.length > 1 ? 's' : ''), submit: 'Enregistrer',
    fields: [{ type: 'html', html: '<div class="hint">Ruches : ' + hs.map(h => esc(h.code)).join(', ') + '</div><label>' + c.given + '</label><div class="feedlist">' + list + '</div><label>Créer un nouveau ' + c.noun + '</label><div class="row"><input name="' + c.nw + '" placeholder="' + esc(c.ph) + '" autocomplete="off"><button type="button" data-act="' + c.newAct + '">＋ Créer</button></div>' },
      whenField(st.when ? fromLocalInput(st.when) : 0),
      { name: 'qty', label: 'Quantité par ruche (facultatif, ex. 2 L, 500 g)', value: st.qty || '' }, { name: 'note', label: 'Note', type: 'textarea', value: st.note || '' }],
    onSubmit(v) {
      const names = prodNames(k, $('#f').elements, false);
      if (!names.length) { toast('Choisissez au moins un ' + c.noun); return false; }
      const ts = fromLocalInput(v.when);
      hs.forEach(h => addLog(h.id, c.type, names.join(' + ') + (v.qty ? ' — ' + v.qty : '') + (v.note ? '\n' + v.note : ''), { [c.key]: names, qty: v.qty }, ts));
      scan.batch = []; scanLog(hs.length + ' ruche' + (hs.length > 1 ? 's' : '') + ' ' + c.done + (hs.length > 1 ? 's' : '') + ' : ' + names.join(' + ')); save(); paintScan();
    }
  });
  const nf = $('#f').elements[c.nw]; if (nf) nf.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); ACT[c.newAct](); } };
}
function prodState(k) {
  const c = PRODS[k], el = $('#f').elements; return { checked: (db[c.list] || []).filter(f => el[c.pre + f.id] && el[c.pre + f.id].checked).map(f => f.id), qty: el.qty.value, note: el.note.value, when: el.when.value };
}
function prodNew(k) {
  const c = PRODS[k], st = prodState(k), name = $('#f').elements[c.nw].value.trim();
  if (!name) { toast('Écrivez le nom du ' + c.noun); return; }
  db[c.list] = db[c.list] || [];
  if (db[c.list].some(f => f.name.toLowerCase() === name.toLowerCase())) { toast('Ce ' + c.noun + ' existe déjà'); return; }
  const f = { id: uid(), name }; db[c.list].push(f); st.checked.push(f.id); save(); prodBatchForm(k, st);
}
function prodDel(k, el) {
  const c = PRODS[k], st = prodState(k), f = (db[c.list] || []).find(x => x.id === el.dataset.id);
  if (!f || !confirm('Supprimer « ' + f.name + ' » de la liste ? (le journal est conservé)')) return;
  db[c.list] = db[c.list].filter(x => x.id !== f.id); st.checked = st.checked.filter(i => i !== f.id); save(); prodBatchForm(k, st);
}
/* sons du scan : généré par l'app (aucun fichier), bip net = reconnu, son grave double = erreur */
const Snd = { ctx: null, log: [], okT: 0 };
function sndUnlock() {
  try { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; if (!Snd.ctx) Snd.ctx = new AC(); if (Snd.ctx.state === 'suspended') Snd.ctx.resume(); } catch (e) { /* ignore */ }
}
['pointerdown', 'touchstart', 'click'].forEach(ev => document.addEventListener(ev, sndUnlock, { passive: true }));
function sndTone(freq, start, dur, type, vol) {
  const c = Snd.ctx; if (!c) return;
  const o = c.createOscillator(), g = c.createGain(), t0 = c.currentTime + start;
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.008); g.gain.setValueAtTime(vol, t0 + dur - 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(c.destination); o.start(t0); o.stop(t0 + dur + 0.02);
}
function scanSound(kind) {
  Snd.log.push(kind); if (Snd.log.length > 50) Snd.log.shift();
  try {
    sndUnlock();
    if (kind === 'ok') { sndTone(2200, 0, 0.09, 'square', 0.12); if (navigator.vibrate) navigator.vibrate(50); }
    else { sndTone(240, 0, 0.14, 'square', 0.12); sndTone(180, 0.18, 0.2, 'square', 0.12); if (navigator.vibrate) navigator.vibrate([70, 50, 70]); }
  } catch (e) { /* ignore */ }
}
function scanLog(msg, warn) { if (warn) { clearTimeout(Snd.okT); scanSound('err'); } scan.log.unshift({ msg, warn: !!warn }); scan.log = scan.log.slice(0, 25); paintScan(); toast(msg); }
function parseCode(raw) {
  const t = String(raw).trim();
  let m = /^RCH:([HSQ]):(.+)$/i.exec(t); if (m) return { t: m[1].toUpperCase(), code: m[2].trim() };
  m = /^([HSQ])\s*[-:]?\s*(\w+)$/i.exec(t); if (m && /^[SQ]/i.test(m[1])) return { t: m[1].toUpperCase(), code: m[2] };
  if (/^\w+$/.test(t)) return { t: 'H', code: t };
  return null;
}
function linkSuper(s, h) {
  if (s.hiveId === h.id) return false;
  s.hiveId = h.id; s.since = today(); return addLog(h.id, 'Récolte', 'Hausse ' + s.code + ' récoltée');
}
function handleScan(raw, force) {
  const p = parseCode(raw);
  if (!p) { const n0 = Date.now(); if (!force && scan.last === 'x:' + raw && n0 - scan.lastT < 3000) { scan.lastT = n0; return; } scan.last = 'x:' + raw; scan.lastT = n0; scanLog('Code non reconnu : ' + raw, true); return; }
  const key = p.t + ':' + p.code, now = Date.now();
  if (!force && key === scan.last && now - scan.lastT < 3000) { scan.lastT = now; return; }
  scan.last = key; scan.lastT = now;
  clearTimeout(Snd.okT); Snd.okT = setTimeout(() => scanSound('ok'), 0);
  const m = scan.mode;
  if (p.t === 'H') {
    const needA = m === 'winter' && scan.wact === 'in';
    if (needA && !A(scan.target)) { scanLog('Choisissez d’abord le rucher', true); return; }
    if (m === 'queen' && !Q(scan.target)) { scanLog('Choisissez d’abord la reine', true); return; }
    let h = hiveByCode(p.code), created = false;
    if (!h) { h = newHive(p.code, { apiaryId: m === 'winter' ? scan.target : '' }); created = true; }
    const tag = created ? ' (nouvelle ruche)' : '';
    if (m === 'open') { save(); location.hash = '#/ruche/' + h.id; if (created) toast(hn(h) + ' créée'); return; }
    if (m === 'visit') { save(); location.hash = '#/ruche/' + h.id; setTimeout(() => logForm(h), 80); return; }
    if (m === 'todo') { save(); location.hash = '#/ruche/' + h.id; setTimeout(() => logTodo(h), 80); return; }
    if (m === 'varroa') { save(); location.hash = '#/ruche/' + h.id; setTimeout(() => varroaForm({ hive: h }), 80); return; }
    if (m === 'loss') { const wi = h.status === 'hivernage'; h.status = 'morte'; h.flag = false; h.todo = ''; addLog(h.id, wi ? 'Morte en hivernage' : 'Perte', ''); scanLog(hn(h) + (wi ? ' morte en hivernage' : ' perdue') + tag); }
    if (m === 'queen') { const q = Q(scan.target), prev = h.queenId && h.queenId !== q.id ? Q(h.queenId) : null; h.queenId = q.id; addLog(h.id, prev ? 'Changement de reine' : 'Reine', prev ? qLabel(prev) + ' → ' + qLabel(q) : 'Reine ' + qLabel(q) + ' associée'); scanLog(hn(h) + ' ← reine ' + qLabel(q) + tag); }
    if (m === 'harvest') { scan.hive = h.id; let n = 0; const lgs = [], cds = []; scan.pending.forEach(sid => { const s = S(sid), l = s && linkSuper(s, h); if (l) { n++; lgs.push(l); cds.push(s.code); } }); scan.pending = []; scanLog(hn(h) + ' sélectionnée' + (n ? ' · ' + n + ' hausse(s) liée(s)' : '') + tag); if (n && scan.weigh) { save(); harvestForm({ hive: h, supers: cds, logs: lgs }); } }
    if (m === 'move' || m === 'feed' || m === 'treat') { if (scan.batch.includes(h.id)) scanLog(hn(h) + ' déjà dans la liste', true); else { scan.batch.push(h.id); scanLog(hn(h) + ' ajoutée (' + scan.batch.length + ')' + tag); } }
    if (m === 'winter' && scan.wact === 'out') { const a = A(scan.target); if (a) h.apiaryId = a.id; h.status = 'active'; addLog(h.id, 'Sortie d’hivernage', a ? 'Sortie d’hivernage vers ' + a.name : 'Sortie d’hivernage'); scanLog(hn(h) + ' sortie d’hivernage' + (a ? ' → ' + a.name : '') + tag); }
    else if (m === 'winter') { const a = A(scan.target); h.apiaryId = a.id; h.status = 'hivernage'; addLog(h.id, 'Hivernage', 'Hivernage à ' + a.name); scanLog(hn(h) + ' hivernage à ' + a.name + tag); }
  } else if (p.t === 'S') {
    let s = superByCode(p.code); if (!s) s = newSuper(p.code);
    if (m === 'harvest') {
      const h = H(scan.hive);
      if (h) { const l = linkSuper(s, h); scanLog(l ? 'Hausse ' + s.code + ' → ruche ' + h.code : 'Hausse ' + s.code + ' déjà liée à la ruche ' + h.code); if (l && scan.weigh) { save(); harvestForm({ hive: h, supers: [s.code], logs: [l] }); } } else { scan.pending.push(s.id); scanLog('Hausse ' + s.code + ' en attente : scannez sa ruche'); }
    } else { const h = H(s.hiveId); scanLog('Hausse ' + s.code + (h ? ' sur la ruche ' + h.code : ' (libre)')); }
  } else if (p.t === 'Q') {
    const q = queenByCode(p.code) || queenByCode(String(raw).trim());
    if (!q) { scanLog('Reine ' + p.code + ' inconnue', true); return; }
    if (m === 'queen') { scan.target = q.id; const t = $('#scanTarget'); if (t) t.value = q.id; scanLog('Reine ' + qLabel(q) + ' sélectionnée'); } else { const h = db.hives.find(x => x.queenId === q.id); scanLog('Reine ' + qLabel(q) + (h ? ' dans la ruche ' + h.code : ' (pas en ruche)')); }
  }
  save(); paintScan();
}
async function startCam() {
  if (scan.stream) return;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { toast('Caméra indisponible (HTTPS requis). Utilisez la saisie manuelle.'); return; }
  try {
    scan.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    const v = $('#cam'); if (!v) { stopCam(); return; }
    v.srcObject = scan.stream; await v.play();
    const b = $('#camBtn'); if (b) b.textContent = 'Arrêter la caméra';
    tick();
  } catch (e) { scan.stream = null; toast('Caméra refusée ou absente (' + (e.name || 'erreur') + ')'); }
}
function tick() {
  if (!scan.stream) return;
  const v = $('#cam');
  if (v && v.readyState >= 2 && v.videoWidth) {
    const c = scan.canvas || (scan.canvas = document.createElement('canvas')), sc = Math.min(1, 640 / v.videoWidth);
    c.width = Math.round(v.videoWidth * sc); c.height = Math.round(v.videoHeight * sc);
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(v, 0, 0, c.width, c.height);
    const d = x.getImageData(0, 0, c.width, c.height), r = window.jsQR(d.data, c.width, c.height, { inversionAttempts: 'dontInvert' });
    if (r && r.data) handleScan(r.data);
  }
  scan.timer = setTimeout(tick, 140);
}
function stopCam() {
  clearTimeout(scan.timer);
  if (scan.stream) { scan.stream.getTracks().forEach(t => t.stop()); scan.stream = null; }
  const b = $('#camBtn'); if (b) b.textContent = 'Activer la caméra';
}
document.addEventListener('visibilitychange', () => { if (document.hidden) stopCam(); });


/* ================= récoltes ================= */
const r2 = n => Math.round(n * 100) / 100;
const KG = n => String(r2(n)).replace('.', ',') + ' kg';
const hiveLabel = r => { const h = H(r.hiveId); return h ? hn(h) : 'Ruche ' + r.hiveCode; };
const hvApiary = r => { const a = A(r.apiaryId); return a ? a.name : (r.apiary || 'Sans rucher'); };
const hvQueen = r => { const q = Q(r.queenId); return q ? qLabel(q) : (r.queen || 'Sans reine'); };
const HGROUPS = [['apiary', 'Rucher'], ['hive', 'Ruche'], ['queen', 'Reine'], ['honey', 'Type de miel'], ['month', 'Mois'], ['year', 'Année']];
function hvKey(r, g) {
  const d = new Date(r.ts);
  if (g === 'apiary') return [hvApiary(r), hvApiary(r)];
  if (g === 'hive') return [String(r.hiveCode).padStart(8, '0'), hiveLabel(r)];
  if (g === 'queen') return [hvQueen(r), hvQueen(r)];
  if (g === 'honey') return [r.honey || 'Non précisé', r.honey || 'Non précisé'];
  if (g === 'month') return [d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'), d.toLocaleDateString('fr-CH', { month: 'long', year: 'numeric' })];
  return [String(d.getFullYear()), String(d.getFullYear())];
}
function harvestForm(o) {
  o = o || {}; const rec = o.rec || null, h = o.hive || (rec && H(rec.hiveId));
  db.honeys = db.honeys || [];
  const honey0 = rec ? rec.honey : (db.lastHoney || (db.honeys[0] && db.honeys[0].name) || '');
  const hopts = db.honeys.map(m => [m.name, m.name]); if (honey0 && !db.honeys.some(m => m.name === honey0)) hopts.push([honey0, honey0]);
  const fields = [];
  if (!h) fields.push({ name: 'hiveId', label: 'Ruche', type: 'select', options: hiveOptions('— Choisir —'), value: '' });
  fields.push(whenField(rec ? rec.ts : 0),
    { name: 'honey', label: 'Type de miel', type: 'select', options: hopts, value: honey0 },
    { name: 'newhoney', label: 'Ou créer un nouveau type de miel', value: '', placeholder: 'ex. Colza, Montagne…' },
    { name: 'supers', label: 'Numéros de hausses (facultatif — avec 2 hausses ou plus, une pesée par hausse)', value: rec ? (rec.supers || []).join(', ') : (o.supers || []).join(', ') },
    { name: 'gross', label: 'Poids brut (kg) — hausse pleine', value: rec && rec.gross ? String(rec.gross).replace('.', ',') : '', inputmode: 'decimal' },
    { name: 'tare', label: 'Tare (kg) — hausse vide', value: rec ? (rec.tare ? String(rec.tare).replace('.', ',') : '') : (db.lastTare ? String(db.lastTare).replace('.', ',') : ''), inputmode: 'decimal' },
    { name: 'net', label: 'Poids net de miel (kg) — calculé si brut et tare sont remplis', value: rec ? String(rec.weight).replace('.', ',') : '', inputmode: 'decimal' },
    { type: 'html', html: '<div id="hrows" hidden></div><div class="actions"><button type="button" class="small" id="hmode" hidden></button></div>' },
    { name: 'note', label: 'Note', type: 'textarea', value: rec ? rec.note : '' });
  form({
    title: (rec ? 'Récolte' : 'Nouvelle récolte') + (h ? ' · ' + hn(h) : ''), fields,
    extra: rec ? '<div class="actions"><button type="button" class="small danger" data-act="delHarvest" data-id="' + rec.id + '">Supprimer cette récolte</button></div>' : '',
    onSubmit(v) {
      const hv = h || H(v.hiveId); if (!hv) { toast('Choisissez la ruche'); return false; }
      const many = !$('#hrows').hidden;
      let g = num(v.gross), t = num(v.tare) || 0, net = num(v.net), items = null;
      if (many) {
        items = [];
        for (const r of $('#hrows').querySelectorAll('.hr')) {
          const rg = num(r.querySelector('.hg').value), rt = num(r.querySelector('.ht').value) || 0;
          if (!(rg > 0)) { toast('Indiquez le poids brut de la hausse ' + r.dataset.code); return false; }
          if (!(rg - rt > 0)) { toast('La tare dépasse le poids brut (hausse ' + r.dataset.code + ')'); return false; }
          items.push({ code: r.dataset.code, gross: r2(rg), tare: r2(rt), net: r2(rg - rt) });
        }
        g = items.reduce((x, i) => x + i.gross, 0); t = items.reduce((x, i) => x + i.tare, 0); net = items.reduce((x, i) => x + i.net, 0);
      } else if (!(net > 0) && g > 0) net = g - t;
      if (!(net > 0)) { toast('Indiquez le poids de miel'); return false; }
      let honey = v.newhoney || v.honey;
      if (v.newhoney && !db.honeys.some(m => m.name.toLowerCase() === v.newhoney.toLowerCase())) db.honeys.push({ id: uid(), name: v.newhoney });
      const codes = v.supers.split(/[\s,;]+/).filter(Boolean);
      codes.forEach(cd => { const sp = superByCode(cd) || newSuper(cd); if (sp.hiveId !== hv.id) { sp.hiveId = hv.id; sp.since = today(); }
        const it = items && items.find(i => i.code === cd); if (it && it.tare > 0) sp.tare = it.tare; else if (!items && codes.length === 1 && t > 0) sp.tare = r2(t); });
      const ts = fromLocalInput(v.when), a = A(hv.apiaryId), q = Q(hv.queenId);
      const r = rec || { id: uid(), hiveId: hv.id, hiveCode: hv.code, apiaryId: hv.apiaryId, apiary: a ? a.name : '', queenId: hv.queenId, queen: q ? qLabel(q) : '' };
      Object.assign(r, { ts, supers: codes, gross: g > 0 ? r2(g) : 0, tare: t > 0 ? r2(t) : 0, weight: r2(net), honey, note: v.note, items: items || undefined });
      const text = (codes.length ? 'Hausse' + (codes.length > 1 ? 's' : '') + ' ' + codes.join(', ') + ' · ' : '') + KG(net) + (items ? ' (' + items.map(i => i.code + ' : ' + KG(i.net)).join(' · ') + ')' : '') + (honey ? ' · ' + honey : '') + (v.note ? '\n' + v.note : '');
      const data = { weight: r.weight, honey, supers: codes };
      let lg = rec ? db.logs.find(l => l.id === rec.logId) : (o.logs && o.logs[0]);
      if (!rec && o.logs) o.logs.slice(1).forEach(x => { db.logs = db.logs.filter(l => l.id !== x.id); });
      if (lg) { lg.ts = ts; lg.note = text; lg.data = data; } else lg = addLog(hv.id, 'Récolte', text, data, ts);
      r.logId = lg.id;
      if (!rec) { db.harvests = db.harvests || []; db.harvests.push(r); }
      const lt = items ? items[items.length - 1].tare : t; if (lt > 0) db.lastTare = r2(lt); if (honey) db.lastHoney = honey;
      save(); render(true); toast('Récolte enregistrée : ' + KG(net));
    }
  });
  const f = $('#f').elements, upd = () => { const g = num(f.gross.value), t = num(f.tare.value) || 0; if (g > 0) f.net.value = String(r2(Math.max(0, g - t))).replace('.', ','); };
  f.gross.oninput = upd; f.tare.oninput = upd;
  const box = $('#hrows'), legacy = !!rec && !rec.items, prev = new Map();
  if (rec && rec.items) rec.items.forEach(i => prev.set(String(i.code), { g: i.gross, t: i.tare }));
  const fmt = n => (n === '' || n == null || n === 0) ? '' : String(n).replace('.', ',');
  const showF = (n, on) => { const e = f[n]; e.hidden = !on; const lb = e.previousElementSibling; if (lb && lb.tagName === 'LABEL') lb.hidden = !on; };
  const calc = () => {
    let tot = 0;
    box.querySelectorAll('.hr').forEach(r => { const g = num(r.querySelector('.hg').value), t = num(r.querySelector('.ht').value) || 0, n = g > 0 ? Math.max(0, r2(g - t)) : 0; tot += n; r.querySelector('.hnet').textContent = g > 0 ? KG(n) : '—'; });
    const T = box.querySelector('.htot'); if (T) T.innerHTML = 'Total net : <b>' + KG(r2(tot)) + '</b>';
  };
  const rows = () => {
    const codes = f.supers.value.split(/[\s,;]+/).filter(Boolean), canMany = !legacy && codes.length >= 2, many = canMany && !box.dataset.one;
    const hm = $('#hmode'); hm.hidden = !canMany; hm.textContent = many ? 'Saisir un seul poids total' : '⚖ Peser chaque hausse séparément';
    ['gross', 'tare', 'net'].forEach(n => showF(n, !many)); box.hidden = !many;
    if (!many) { if (codes.length === 1 && !rec) { const sp = superByCode(codes[0]); if (sp && sp.tare) { f.tare.value = fmt(sp.tare); upd(); } } return; }
    box.querySelectorAll('.hr').forEach(r => prev.set(r.dataset.code, { g: r.querySelector('.hg').value, t: r.querySelector('.ht').value }));
    const common = box.querySelector('.hall') ? box.querySelector('.hall').value : '';
    box.innerHTML = '<label>Tare commune à toutes les hausses (kg) — facultatif</label><input class="hall" inputmode="decimal" placeholder="ex. 2,1" value="' + esc(common) + '"><div class="hint">Chaque hausse garde sa propre tare : modifiez-la ligne par ligne si elles n’ont pas le même poids.</div>' +
      codes.map(c => { const p = prev.get(c) || {}, sp = superByCode(c), t = p.t != null && p.t !== '' ? p.t : fmt(sp && sp.tare ? sp.tare : db.lastTare); return '<div class="hr" data-code="' + esc(c) + '"><b>Hausse ' + esc(c) + '</b><div class="hrr"><div><label>Brut (kg)</label><input class="hg" inputmode="decimal" value="' + esc(fmt(p.g)) + '"></div><div><label>Tare (kg)</label><input class="ht" inputmode="decimal" value="' + esc(fmt(t)) + '"></div></div><div class="hint">Net : <b class="hnet">—</b></div></div>'; }).join('') + '<div class="htot"></div>';
    calc();
  };
  box.addEventListener('input', e => {
    if (e.target.classList.contains('hall')) box.querySelectorAll('.ht').forEach(i => { i.value = e.target.value; });
    calc();
  });
  f.supers.addEventListener('input', rows);
  $('#hmode').addEventListener('click', () => { if (box.dataset.one) delete box.dataset.one; else box.dataset.one = '1'; rows(); });
  rows();
}
VIEWS.recoltes = () => {
  const all = (db.harvests || []).slice().sort((a, b) => b.ts - a.ts);
  const years = [...new Set(all.map(r => new Date(r.ts).getFullYear()))].sort((a, b) => b - a);
  if (ui.hy === undefined || (ui.hy !== 'all' && !years.includes(Number(ui.hy)))) ui.hy = years.length ? String(years[0]) : 'all';
  ui.hg = ui.hg || 'apiary';
  const recs = ui.hy === 'all' ? all : all.filter(r => new Date(r.ts).getFullYear() === Number(ui.hy));
  const total = recs.reduce((x, r) => x + r.weight, 0), hv = new Set(recs.map(r => r.hiveId + '|' + r.hiveCode));
  const groups = {};
  recs.forEach(r => { const [k, l] = hvKey(r, ui.hg); const g = groups[k] || (groups[k] = { k, label: l, kg: 0, n: 0, hives: new Set() }); g.kg += r.weight; g.n++; g.hives.add(r.hiveId + '|' + r.hiveCode); });
  let rows = Object.values(groups);
  rows = (ui.hg === 'month' || ui.hg === 'year' || ui.hg === 'hive') ? rows.sort((a, b) => nat(a.k, b.k)) : rows.sort((a, b) => b.kg - a.kg);
  const max = Math.max(1, ...rows.map(r => r.kg));
  let html = '<div class="actions"><select id="hy" style="flex:1"><option value="all"' + (ui.hy === 'all' ? ' selected' : '') + '>Toutes les années</option>' + years.map(y => '<option value="' + y + '"' + (String(y) === String(ui.hy) ? ' selected' : '') + '>' + y + '</option>').join('') + '</select></div>';
  html += '<div class="sums"><div class="sum"><b>' + KG(total) + '</b><span>total</span></div><div class="sum"><b>' + recs.length + '</b><span>récolte' + (recs.length > 1 ? 's' : '') + '</span></div><div class="sum"><b>' + hv.size + '</b><span>ruche' + (hv.size > 1 ? 's' : '') + '</span></div><div class="sum"><b>' + (hv.size ? KG(total / hv.size) : '—') + '</b><span>moyenne / ruche</span></div></div>';
  html += '<h2>Totaux par…</h2><div class="hgroups">' + HGROUPS.map(g => '<button class="small' + (ui.hg === g[0] ? ' on' : '') + '" data-act="hGroup" data-g="' + g[0] + '">' + g[1] + '</button>').join('') + '</div>';
  html += rows.length ? rows.map(r => '<div class="hrow"><div class="hl"><span>' + esc(r.label) + '</span><b>' + KG(r.kg) + '</b></div><div class="bar"><i style="width:' + Math.max(2, Math.round(r.kg / max * 100)) + '%"></i></div><div class="hint">' + r.n + ' récolte' + (r.n > 1 ? 's' : '') + (ui.hg !== 'hive' ? ' · ' + KG(r.kg / r.hives.size) + ' / ruche' : '') + '</div></div>').join('') : empty('Aucune récolte', 'Touchez « + Récolte », ou scannez la tuile Récolte de l’accueil.');
  html += '<h2>Détail (' + recs.length + ')</h2>' + recs.map(r => '<div class="item" data-act="editHarvest" data-id="' + r.id + '"><div class="grow"><div class="t">' + esc(hiveLabel(r)) + ' · ' + KG(r.weight) + '</div><div class="s">' + fmtDate(r.ts) + (r.honey ? ' · ' + esc(r.honey) : '') + ' · ' + esc(hvApiary(r)) + ((r.supers || []).length ? ' · hausse' + (r.supers.length > 1 ? 's ' : ' ') + esc(r.supers.join(', ')) : '') + '</div></div><span class="chev">›</span></div>').join('');
  html += '<div class="actions"><button class="small" data-act="exportCsv" data-k="recoltes">Exporter en CSV</button></div>';
  return { title: 'Récoltes', back: '#/plus', html, actions: '<button data-act="addHarvest">+ Récolte</button>', after() { const y = $('#hy'); if (y) y.onchange = e => { ui.hy = e.target.value; render(true); }; } };
};
function hiveHarvestHtml(h) {
  const hr = (db.harvests || []).filter(r => r.hiveId === h.id).sort((a, b) => b.ts - a.ts); if (!hr.length) return '';
  return '<h2>Récoltes · ' + KG(hr.reduce((x, r) => x + r.weight, 0)) + '</h2>' + hr.map(r => '<div class="item" data-act="editHarvest" data-id="' + r.id + '"><div class="grow"><div class="t">' + KG(r.weight) + (r.honey ? ' · ' + esc(r.honey) : '') + '</div><div class="s">' + fmtDate(r.ts) + '</div></div><span class="chev">›</span></div>').join('');
}

/* ================= varroa ================= */
const VMETH = [['langes', 'Chute naturelle (langes)'], ['co2', 'CO₂ / lavage (sur un échantillon d’abeilles)']];
const thr = m => ((db.varroaThr || {})[m]) || (m === 'co2' ? [2, 3] : [1, 5]);
const vLevel = r => { const t = thr(r.method), v = r.value; return v < t[0] ? 0 : v < t[1] ? 1 : 2; };
const vFmt = r => String(r2(r.value)).replace('.', ',') + (r.method === 'co2' ? ' %' : ' /jour');
const VLEV = ['faible', 'attention', 'élevé'], VCLS = ['ok', 'warn', 'bad'];
function varroaForm(o) {
  o = o || {}; const rec = o.rec || null, h = o.hive || (rec && H(rec.hiveId));
  db.treatments = db.treatments || [];
  const fields = [];
  if (!h) fields.push({ name: 'hiveId', label: 'Ruche', type: 'select', options: hiveOptions('— Choisir —'), value: '' });
  fields.push(whenField(rec ? rec.ts : 0), { name: 'method', label: 'Méthode de comptage', type: 'select', options: VMETH, value: rec ? rec.method : (db.lastVMethod || 'langes') },
    { name: 'count', label: 'Varroas comptés', value: rec ? rec.count : '', inputmode: 'numeric' },
    { type: 'html', html: '<div id="vr-langes"><label>Durée de pose des langes (jours)</label><input name="days" inputmode="decimal" value="' + (rec && rec.days ? rec.days : (db.lastDays || 3)) + '" autocomplete="off"></div><div id="vr-co2"><label>Nombre d’abeilles de l’échantillon</label><input name="bees" inputmode="numeric" value="' + (rec && rec.bees ? rec.bees : 300) + '" autocomplete="off"></div><div id="vr-res" class="band"></div>' });
  if (!rec) fields.push({ name: 'trt', label: 'Traitement décidé suite à ce comptage (facultatif)', type: 'select', options: [['', '— Aucun —']].concat(db.treatments.map(t => [t.name, t.name])), value: '' });
  fields.push({ name: 'note', label: 'Note', type: 'textarea', value: rec ? rec.note : '' });
  const calc = el => {
    const m = el.method.value, c = parseInt(el.count.value, 10); if (!(c >= 0)) return null;
    if (m === 'co2') { const b = num(el.bees.value); if (!(b > 0)) return null; return { method: m, count: c, bees: b, value: c / b * 100 }; }
    const d = num(el.days.value); if (!(d > 0)) return null; return { method: m, count: c, days: d, value: c / d };
  };
  form({
    title: (rec ? 'Comptage Varroa' : 'Comptage Varroa') + (h ? ' · ' + hn(h) : ''), fields, submit: 'Enregistrer',
    extra: rec ? '<div class="actions"><button type="button" class="small danger" data-act="delVarroa" data-id="' + rec.id + '">Supprimer ce comptage</button></div>' : '',
    onSubmit(v) {
      const el = $('#f').elements, hv = h || H(v.hiveId); if (!hv) { toast('Choisissez la ruche'); return false; }
      const c = calc(el); if (!c) { toast(el.method.value === 'co2' ? 'Indiquez le nombre de varroas et d’abeilles' : 'Indiquez le nombre de varroas et la durée'); return false; }
      const ts = fromLocalInput(v.when), a = A(hv.apiaryId);
      const r = rec || { id: uid(), hiveId: hv.id, hiveCode: hv.code, apiaryId: hv.apiaryId };
      Object.assign(r, c, { ts, value: r2(c.value), note: v.note }); if (c.method === 'co2') delete r.days; else delete r.bees;
      const lv = vLevel(r);
      const text = (c.method === 'co2' ? 'CO₂ / lavage : ' + c.count + ' varroa(s) sur ' + c.bees + ' abeilles = ' : 'Chute naturelle : ' + c.count + ' varroa(s) en ' + c.days + ' j = ') + vFmt(r) + ' (' + VLEV[lv] + ')' + (v.note ? '\n' + v.note : '');
      const data = { varroa: { method: c.method, count: c.count, value: r.value, level: lv } };
      let lg = rec ? db.logs.find(l => l.id === rec.logId) : null;
      if (lg) { lg.ts = ts; lg.note = text; lg.data = data; } else lg = addLog(hv.id, 'Varroa', text, data, ts);
      r.logId = lg.id;
      if (!rec) { db.varroa = db.varroa || []; db.varroa.push(r); if (v.trt) addLog(hv.id, 'Traitement', v.trt + ' (suite au comptage varroa)', { treatments: [v.trt] }, ts + 1000); }
      db.lastVMethod = c.method; if (c.days) db.lastDays = c.days;
      save(); render(true); toast('Varroa : ' + vFmt(r) + ' · ' + VLEV[lv]);
    }
  });
  const el = $('#f').elements, paint = () => {
    const m = el.method.value; $('#vr-langes').hidden = m !== 'langes'; $('#vr-co2').hidden = m !== 'co2';
    const c = calc(el), b = $('#vr-res');
    if (!c) { b.textContent = 'Résultat : —'; b.style.background = ''; b.style.color = ''; return; }
    const lv = vLevel(c); b.textContent = 'Résultat : ' + vFmt(c) + ' · ' + VLEV[lv];
    b.style.background = ['#dff1e2', '#fde4d6', '#f8c9c4'][lv]; b.style.color = ['#1e6b2e', '#a24a10', '#a3231a'][lv];
  };
  ['method', 'count', 'days', 'bees'].forEach(n => { el[n].oninput = paint; el[n].onchange = paint; });
  paint();
}
function varChart(recs, h) {
  const m = recs[0].method, [ta, tb] = thr(m), W = 320, HH = 140, L = 34, R = 10, T = 10, B = 22;
  const trts = db.logs.filter(l => l.hiveId === h.id && l.type === 'Traitement' && l.ts >= recs[0].ts - 30 * 864e5 && l.ts <= recs[recs.length - 1].ts + 90 * 864e5);
  const all = recs.map(r => r.ts).concat(trts.map(l => l.ts)), t0 = Math.min(...all), t1 = Math.max(...all), span = Math.max(t1 - t0, 1);
  const vmax = Math.max(tb * 1.3, ...recs.map(r => r.value)) * 1.05;
  const X = ts => t1 === t0 ? L + (W - L - R) / 2 : L + (ts - t0) / span * (W - L - R), Y = v => T + (1 - v / vmax) * (HH - T - B);
  const band = (a, b, c) => '<rect x="' + L + '" y="' + Y(b) + '" width="' + (W - L - R) + '" height="' + Math.max(0, Y(a) - Y(b)) + '" fill="' + c + '" opacity=".16"/>';
  let sv = '<svg class="vchart" viewBox="0 0 ' + W + ' ' + HH + '" role="img" aria-label="Évolution Varroa">' + band(0, ta, '#2f9e44') + band(ta, tb, '#e5702a') + band(tb, vmax, '#d33a2c');
  sv += '<text x="' + (L - 4) + '" y="' + (HH - B + 3) + '" font-size="10" text-anchor="end" fill="currentColor" opacity=".7">0</text><text x="' + (L - 4) + '" y="' + (T + 8) + '" font-size="10" text-anchor="end" fill="currentColor" opacity=".7">' + r2(vmax) + '</text>';
  trts.forEach(l => { sv += '<line x1="' + X(l.ts) + '" x2="' + X(l.ts) + '" y1="' + T + '" y2="' + (HH - B) + '" stroke="#e5702a" stroke-width="1.6" stroke-dasharray="4 3"/><text x="' + X(l.ts) + '" y="' + (T - 1) + '" font-size="9" text-anchor="middle" fill="#e5702a">T</text>'; });
  sv += '<polyline fill="none" stroke="currentColor" stroke-width="2" points="' + recs.map(r => X(r.ts) + ',' + Y(r.value)).join(' ') + '"/>';
  recs.forEach(r => { sv += '<circle cx="' + X(r.ts) + '" cy="' + Y(r.value) + '" r="4.5" fill="' + ['#2f9e44', '#e5702a', '#d33a2c'][vLevel(r)] + '" stroke="#fff" stroke-width="1.5"/>'; });
  const sd = ts => new Date(ts).toLocaleDateString('fr-CH', { day: '2-digit', month: 'short' });
  sv += '<text x="' + L + '" y="' + (HH - 6) + '" font-size="10" fill="currentColor" opacity=".7">' + sd(t0) + '</text>' + (t1 !== t0 ? '<text x="' + (W - R) + '" y="' + (HH - 6) + '" font-size="10" text-anchor="end" fill="currentColor" opacity=".7">' + sd(t1) + '</text>' : '') + '</svg>';
  return '<div class="card"><b>' + (VMETH.find(x => x[0] === m) || [0, m])[1] + '</b> <span class="hint">(' + (m === 'co2' ? 'en %' : 'varroas par jour') + ')</span>' + sv + '<div class="hint">Repères : vert &lt; ' + ta + ', orange jusqu’à ' + tb + ', rouge au-delà (modifiables dans Plus → Suivi Varroa → Seuils). « T » = traitement.</div></div>';
}
function hiveVarroaHtml(h) {
  const vr = (db.varroa || []).filter(r => r.hiveId === h.id).sort((a, b) => a.ts - b.ts); if (!vr.length) return '';
  let html = '<h2>Varroa (' + vr.length + ')</h2>';
  ['langes', 'co2'].forEach(m => { const rs = vr.filter(r => r.method === m); if (rs.length) html += varChart(rs, h); });
  html += vr.slice().reverse().map(r => '<div class="item" data-act="editVarroa" data-id="' + r.id + '"><div class="grow"><div class="t"><span class="badge ' + VCLS[vLevel(r)] + '">' + vFmt(r) + '</span> ' + (r.method === 'co2' ? 'CO₂' : 'Langes') + ' · ' + r.count + ' varroa' + (r.count > 1 ? 's' : '') + '</div><div class="s">' + fmtDate(r.ts) + '</div></div><span class="chev">›</span></div>').join('');
  return html;
}
VIEWS.varroa = () => {
  const vr = (db.varroa || []).slice(); ui.vap = ui.vap || '';
  const byHive = {}; vr.sort((a, b) => a.ts - b.ts).forEach(r => { (byHive[r.hiveId] = byHive[r.hiveId] || []).push(r); });
  let list = Object.keys(byHive).map(id => { const h = H(id); return h ? { h, rs: byHive[id] } : null; }).filter(Boolean).filter(x => !ui.vap || x.h.apiaryId === ui.vap);
  list.forEach(x => { x.last = x.rs[x.rs.length - 1]; x.lv = vLevel(x.last); });
  list.sort((a, b) => b.lv - a.lv || b.last.ts - a.last.ts);
  const counted = new Set(list.map(x => x.h.id)), never = db.hives.filter(h => h.status !== 'morte' && h.status !== 'vendue' && (!ui.vap || h.apiaryId === ui.vap) && !counted.has(h.id)).length;
  let html = '<div class="actions"><select id="vap" style="flex:1">' + apiaryOptions('Tous les ruchers').map(o => '<option value="' + esc(o[0]) + '"' + (ui.vap === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>').join('') + '</select></div>';
  html += '<div class="sums"><div class="sum"><b>' + list.filter(x => x.lv === 2).length + '</b><span>élevé</span></div><div class="sum"><b>' + list.filter(x => x.lv === 1).length + '</b><span>attention</span></div><div class="sum"><b>' + list.filter(x => x.lv === 0).length + '</b><span>faible</span></div><div class="sum"><b>' + never + '</b><span>jamais comptées</span></div></div>';
  html += '<h2>Dernier comptage par ruche</h2>' + (list.length ? list.map(x => {
    const prev = x.rs.filter(r => r.method === x.last.method).slice(-2, -1)[0], trend = prev ? (x.last.value > prev.value ? ' ↗' : x.last.value < prev.value ? ' ↘' : ' →') : '';
    const tl = db.logs.filter(l => l.hiveId === x.h.id && l.type === 'Traitement').sort((a, b) => b.ts - a.ts)[0];
    return '<a class="item" href="#/ruche/' + x.h.id + '"><div class="grow"><div class="t">' + esc(hn(x.h)) + ' <span class="badge ' + VCLS[x.lv] + '">' + vFmt(x.last) + trend + '</span></div><div class="s">' + fmtDate(x.last.ts) + ' · ' + (x.last.method === 'co2' ? 'CO₂' : 'langes') + (tl ? ' · dernier traitement : ' + esc(String(tl.note).split(' (suite')[0].split('\n')[0]) + ' le ' + fmtDate(tl.ts) : ' · aucun traitement noté') + '</div></div><span class="chev">›</span></a>';
  }).join('') : empty('Aucun comptage', 'Touchez « + Comptage » ou scannez la tuile Varroa.'));
  html += '<div class="actions"><button class="small" data-act="varroaThr">Seuils</button><button class="small" data-act="exportCsv" data-k="varroa">Exporter en CSV</button></div><p class="hint">Les seuils (vert / orange / rouge) sont des repères indicatifs à adapter à ta façon de travailler.</p>';
  return { title: 'Suivi Varroa', back: '#/plus', html, actions: '<button data-act="addVarroa">+ Comptage</button>', after() { const s = $('#vap'); if (s) s.onchange = e => { ui.vap = e.target.value; render(true); }; } };
};
function thrForm() {
  const a = thr('langes'), b = thr('co2'), f = n => String(n).replace('.', ',');
  form({
    title: 'Seuils Varroa (indicatifs)',
    fields: [{ type: 'html', html: '<div class="hint">En dessous du 1er seuil : faible (vert). Entre les deux : attention (orange). Au-delà du 2e : élevé (rouge).</div>' },
      { name: 'la', label: 'Langes : attention à partir de (varroas / jour)', value: f(a[0]), inputmode: 'decimal' }, { name: 'lb', label: 'Langes : élevé à partir de (varroas / jour)', value: f(a[1]), inputmode: 'decimal' },
      { name: 'ca', label: 'CO₂ / lavage : attention à partir de (%)', value: f(b[0]), inputmode: 'decimal' }, { name: 'cb', label: 'CO₂ / lavage : élevé à partir de (%)', value: f(b[1]), inputmode: 'decimal' }],
    onSubmit(v) {
      const x = [num(v.la), num(v.lb), num(v.ca), num(v.cb)]; if (x.some(n => !(n > 0)) || x[0] >= x[1] || x[2] >= x[3]) { toast('Seuils invalides (le 2e doit dépasser le 1er)'); return false; }
      db.varroaThr = { langes: [x[0], x[1]], co2: [x[2], x[3]] }; save(); render(true);
    }
  });
}

/* ================= formulaires métier ================= */
function apiaryForm(a) {
  const isNew = !a; a = a || {};
  form({
    title: isNew ? 'Nouveau rucher' : 'Modifier le rucher',
    fields: [{ name: 'name', label: 'Nom', value: a.name }, { name: 'color', label: 'Couleur du rucher', type: 'select', options: ACOLORS, value: a.color || '' }, { name: 'lat', label: 'Latitude', value: a.lat == null ? '' : a.lat, inputmode: 'decimal' }, { name: 'lng', label: 'Longitude', value: a.lng == null ? '' : a.lng, inputmode: 'decimal' }, { name: 'notes', label: 'Notes (accès, floraison…)', type: 'textarea', value: a.notes }],
    extra: '<div class="actions"><button type="button" class="small" data-act="pickMap">🗺 Choisir sur la carte</button><button type="button" class="small" data-act="geoFill">📍 Ma position</button></div>',
    onSubmit(v) {
      if (!v.name) { toast('Donnez un nom au rucher'); return false; }
      if (isNew) { a = { id: uid() }; db.apiaries.push(a); }
      Object.assign(a, { name: v.name, color: v.color, lat: num(v.lat), lng: num(v.lng), notes: v.notes });
      save(); render(true); if (isNew) toast('Rucher créé');
    }
  });
}
function hiveForm(apiaryId) {
  if (!db.apiaries.length) { toast('Créez d’abord un rucher'); location.hash = '#/ruchers'; return; }
  form({
    title: 'Nouvelle(s) ruche(s) / ruchette(s) / nuc(s)',
    fields: [{ name: 'code', label: 'Numéro (de la première)', value: nextCode(db.hives), inputmode: 'numeric' }, { name: 'count', label: 'Combien en créer ?', type: 'number', value: 1, min: 1, max: 100, inputmode: 'numeric' }, { name: 'kind', label: 'Type', type: 'select', options: KINDS, value: 'ruche' }, { name: 'apiaryId', label: 'Rucher', type: 'select', options: apiaryOptions(), value: apiaryId || '' }, { name: 'note', label: 'Note', type: 'textarea' }],
    onSubmit(v) {
      const n = Math.max(1, Math.min(100, parseInt(v.count, 10) || 1)), start = parseInt(v.code, 10);
      if (!v.code) { toast('Indiquez un numéro'); return false; }
      if (n > 1 && !Number.isFinite(start)) { toast('Numéro numérique requis pour en créer plusieurs'); return false; }
      const codes = n > 1 ? Array.from({ length: n }, (_, i) => String(start + i)) : [v.code];
      const dup = codes.find(c => hiveByCode(c)); if (dup) { toast('La ruche ' + dup + ' existe déjà'); return false; }
      codes.forEach(c => newHive(c, { apiaryId: v.apiaryId, note: v.note, kind: v.kind }));
      save(); render(true); toast(n + ' ' + (KINDS.find(k => k[0] === v.kind) || KINDS[0])[1].toLowerCase() + (n > 1 ? 's' : '') + ' créé' + (v.kind === 'nuc' ? '' : 'e') + (n > 1 ? 's' : ''));
    }
  });
}
function editHiveForm(h) {
  form({
    title: hn(h),
    fields: [{ name: 'code', label: 'Numéro', value: h.code }, { name: 'kind', label: 'Type', type: 'select', options: KINDS, value: h.kind || 'ruche' }, { name: 'apiaryId', label: 'Rucher', type: 'select', options: apiaryOptions(), value: h.apiaryId }, { name: 'status', label: 'État', type: 'select', options: STATUS, value: h.status }, { name: 'queenId', label: 'Reine', type: 'select', options: queenOptions(), value: h.queenId }, { name: 'flag', label: '⚑ À surveiller', type: 'checkbox', value: h.flag }, { name: 'note', label: 'Note', type: 'textarea', value: h.note }],
    onSubmit(v) {
      if (!v.code) { toast('Numéro requis'); return false; }
      const o = hiveByCode(v.code); if (o && o.id !== h.id) { toast('Ce numéro existe déjà'); return false; }
      Object.assign(h, { code: v.code, kind: v.kind, apiaryId: v.apiaryId, status: v.status, queenId: v.queenId, flag: v.flag, note: v.note });
      save(); render(true);
    }
  });
}
function checkQueen(h, el) {
  const code = el.qnew_code.value.trim();
  let q = null;
  if (code) { if (queenByCode(code)) { toast('La reine « ' + code + ' » existe déjà : choisissez-la dans la liste'); return false; } }
  else if (el.qpick.value) q = Q(el.qpick.value);
  if (!code && !q) { toast('Choisissez une reine ou créez-en une'); return false; }
  if (q) {
    if (q.id === h.queenId) { toast('Cette reine est déjà dans la ruche'); return false; }
    const other = db.hives.find(x => x.queenId === q.id && x.id !== h.id);
    if (other) { toast('La reine ' + q.code + ' est déjà dans la ruche ' + other.code); return false; }
  }
  return { code, q };
}
function doQueen(h, el, info, type, userNote, ts) {
  let q = info.q; const created = !q;
  if (created) { q = { id: uid(), code: info.code, year: parseInt(el.qnew_year.value, 10) || '', lineage: el.qnew_lineage.value.trim(), motherId: el.qnew_mother.value, note: '' }; db.queens.push(q); }
  const prev = Q(h.queenId);
  h.queenId = q.id;
  addLog(h.id, type, (prev ? qLabel(prev) + ' → ' : 'Reine ') + qLabel(q) + (created ? ' (nouvelle reine)' : '') + (userNote ? '\n' + userNote : ''), null, ts);
  return created;
}
const nl2 = (a, b) => (a ? a + '\n' : '') + b;
function logForm(h) {
  const tri = (name, label) => '<div class="trirow"><span>' + label + '</span><div class="tri" data-tri="' + name + '"><button type="button" data-v="ok">✓ OK</button><button type="button" data-v="ko">✕ KO</button></div><input type="hidden" name="' + name + '" value=""></div>';
  const typeTiles = '<label>Type d’intervention <small class="hint">(touchez-en plusieurs si besoin)</small></label><div class="typegrid">' + LOGTYPES.map((t, i) => '<button type="button" class="' + (i === 0 ? 'on' : '') + '" data-type="' + t + '">' + logIcon(t) + '' + t + '</button>').join('') + '</div>';
  const optsHtml = arr => arr.map(o => '<option value="' + esc(o[0]) + '">' + esc(o[1]) + '</option>').join('');
  const curQ = Q(h.queenId);
  const qbox = '<div id="lg-reine" class="lgbox" hidden>' +
    '<div class="hint" style="margin:6px 0">' + (curQ ? 'Reine actuelle : <b>' + esc(qLabel(curQ)) + '</b>' : 'Aucune reine dans cette ruche') + '</div>' +
    '<label>Reine existante</label><select name="qpick">' + optsHtml(queenOptions('— Choisir —').filter(o => o[0] !== h.queenId)) + '</select>' +
    '<button type="button" class="block addq" data-qnew="1">＋ Créer une nouvelle reine</button>' +
    '<div id="qnew" hidden><div class="hint">La nouvelle reine sera créée (elle apparaît dans « Reines & lignées ») puis placée dans cette ruche.</div>' +
    '<label>Identifiant / nom</label><input name="qnew_code" autocomplete="off">' +
    '<label>Année de naissance</label><input name="qnew_year" inputmode="numeric" value="' + new Date().getFullYear() + '">' +
    '<label>Lignée / souche</label><input name="qnew_lineage" autocomplete="off">' +
    '<label>Mère</label><select name="qnew_mother">' + optsHtml(queenOptions('— Inconnue —')) + '</select></div></div>';
  const prodList = k => { const c = PRODS[k]; db[c.list] = db[c.list] || []; return '<label>' + c.given + '</label><div class="feedlist">' + db[c.list].map(f => '<label class="chk"><input type="checkbox" name="' + c.pre + f.id + '"> ' + esc(f.name) + '</label>').join('') + '</div><label>Créer un nouveau ' + c.noun + ' (facultatif, ajouté à la liste)</label><input name="' + c.nw + '" placeholder="' + esc(c.ph) + '" autocomplete="off">'; };
  const extra = '<div id="lg-feed" class="lgbox" hidden>' + prodList('feed') + '</div><div id="lg-treat" class="lgbox" hidden>' + prodList('treat') + '</div>' +
    '<div id="lg-pqty" class="lgbox" hidden><label>Quantité (facultatif, ex. 2 L, 500 g)</label><input name="pqty" autocomplete="off"></div>' +
    '<div id="lg-move" class="lgbox" hidden><label>Vers quel rucher ?</label><select name="mv_ap">' + optsHtml(apiaryOptions('— Choisir —')) + '</select></div>' +
    '<div id="lg-winter" class="lgbox" hidden><label>Action</label><select name="wi_act"><option value="in">Hivernage</option><option value="out">Sortie d’hivernage</option></select><label>Rucher (obligatoire pour l’hivernage, facultatif pour la sortie)</label><select name="wi_ap">' + optsHtml(apiaryOptions('— Choisir —')) + '</select></div>' +
    '<div id="lg-loss" class="lgbox hint" hidden>La ruche sera marquée morte (« morte en hivernage » si elle hivernait).</div>' +
    '<div id="lg-super" class="lgbox" hidden><label>Numéros de hausses (facultatif, ex. 12, 13)</label><input name="sup_codes" autocomplete="off"></div>';
  const html = '<div id="lg-visite" class="lgbox">' + (h.status === 'morte' ? '<div class="hint" style="margin:6px 0">Cette ruche est marquée morte : enregistrer une visite la réactivera.</div>' : '') + tri('reine', 'Reine') + tri('pontes', 'Pontes') + '</div>' +
    '<div id="lg-ajout" class="lgbox" hidden>' + AJOUTS.map(a => '<div class="step"><span>' + a[1] + '</span><button type="button" data-step="-1" data-for="' + a[0] + '">−</button><input name="aj_' + a[0] + '" type="number" min="0" max="99" value="0" inputmode="numeric"><button type="button" data-step="1" data-for="' + a[0] + '">+</button></div>').join('') + '</div>' + qbox + extra;
  form({
    title: 'Intervention · ruche ' + h.code,
    fields: [{ name: 'type', type: 'hidden', value: 'Visite' }, { name: 'types', type: 'hidden', value: 'Visite' }, { type: 'html', html: typeTiles }, { type: 'html', html }, whenField(), { name: 'note', label: 'Notes (couvain, réserves, comportement…)', type: 'textarea' }, { name: 'flag', label: '⚑ Marquer à surveiller', type: 'checkbox', value: h.flag }],
    onSubmit(v) {
      const el = $('#f').elements, ts = fromLocalInput(v.when);
      const prim = (el.types.value || '').split('|').filter(Boolean);
      let types = prim.length && v.type === prim[0] ? prim : [v.type];
      types = LOGTYPES.filter(t => types.includes(t)).concat(types.filter(t => !LOGTYPES.includes(t)));
      if (!types.length || !types[0]) { toast('Choisissez au moins un type d’intervention'); return false; }
      // 1) tout vérifier avant de rien enregistrer
      const entries = [];
      for (let i = 0; i < types.length; i++) {
        const t = types[i], un = i === 0 ? v.note : '', nlx = txt => txt + (un ? '\n' + un : '');
        const e = { type: t, note: un, data: {}, run: null };
        if (t === 'Changement de reine' || t === 'Reine') { const info = checkQueen(h, el); if (!info) return false; e.queen = info; }
        if (t === 'Visite') {
          if (el.reine.value) e.data.reine = el.reine.value; if (el.pontes.value) e.data.pontes = el.pontes.value;
          if (h.status === 'morte') { e.note = nl2(un, 'Ruche réactivée (était morte)'); e.react = true; e.run = () => { h.status = 'active'; }; }
        }
        if (t === 'Ajout') {
          const aj = {}; AJOUTS.forEach(a => { const n = parseInt(el['aj_' + a[0]].value, 10) || 0; if (n > 0) aj[a[0]] = Math.min(n, 99); });
          if (!Object.keys(aj).length && !v.note) { toast('Indiquez au moins un élément ajouté'); return false; }
          if (Object.keys(aj).length) e.data.ajout = aj;
        }
        if (t === 'Nourrissement' || t === 'Traitement') {
          const k = t === 'Traitement' ? 'treat' : 'feed', c = PRODS[k], names = prodNames(k, el, true);
          if (!names.length) { toast('Choisissez ou créez un ' + c.noun); return false; }
          e.data[c.key] = names; const q = el.pqty.value.trim(); if (q) e.data.qty = q;
          e.note = nlx(names.join(' + ') + (q ? ' — ' + q : ''));
        }
        if (t === 'Transhumance') {
          const a = A(el.mv_ap.value); if (!a) { toast('Choisissez le rucher de destination'); return false; }
          e.note = nlx('Déplacée vers ' + a.name); e.run = () => { h.apiaryId = a.id; if (h.status === 'hivernage') h.status = 'active'; };
        }
        if (t === 'Hivernage') {
          const out = el.wi_act.value === 'out', a = A(el.wi_ap.value);
          if (!out && !a) { toast('Choisissez le rucher d’hivernage'); return false; }
          e.type = out ? 'Sortie d’hivernage' : 'Hivernage'; e.note = nlx(e.type + (a ? (out ? ' vers ' : ' à ') + a.name : ''));
          e.run = () => { if (a) h.apiaryId = a.id; h.status = out ? 'active' : 'hivernage'; };
        }
        if (t === 'Perte') { const wi = h.status === 'hivernage'; if (wi) e.type = 'Morte en hivernage'; e.lost = true; e.run = () => { h.status = 'morte'; h.todo = ''; }; }
        if (t === 'Pose de hausse' || t === 'Récolte') {
          const codes = el.sup_codes.value.split(/[\s,;]+/).filter(Boolean);
          if (codes.length) { e.data.supers = codes; e.note = nlx('Hausse' + (codes.length > 1 ? 's' : '') + ' ' + codes.join(', ')); e.run = () => { codes.forEach(cd => { const sp = superByCode(cd) || newSuper(cd); sp.hiveId = h.id; sp.since = today(); }); }; }
        }
        entries.push(e);
      }
      // 2) puis tout enregistrer d'un coup
      let react = false, lost = false, createdQ = false, placedQ = false;
      entries.forEach(e => {
        if (e.run) e.run();
        if (e.queen) { createdQ = doQueen(h, el, e.queen, e.type, e.note, ts); placedQ = true; return; }
        addLog(h.id, e.type, e.note, Object.keys(e.data).length ? e.data : null, ts);
        if (e.react) react = true; if (e.lost) lost = true;
      });
      h.flag = lost ? false : v.flag; save(); render(true);
      toast(entries.length > 1 ? entries.length + ' interventions enregistrées' : placedQ ? (createdQ ? 'Reine créée et placée dans la ruche' : 'Reine placée dans la ruche') : react ? 'Intervention enregistrée · ruche réactivée' : 'Intervention enregistrée');
    }
  });
  const f = $('#f');
  const PANELS = { 'Visite': ['lg-visite'], 'Ajout': ['lg-ajout'], 'Changement de reine': ['lg-reine'], 'Reine': ['lg-reine'], 'Nourrissement': ['lg-feed', 'lg-pqty'], 'Traitement': ['lg-treat', 'lg-pqty'], 'Transhumance': ['lg-move'], 'Hivernage': ['lg-winter'], 'Perte': ['lg-loss'], 'Pose de hausse': ['lg-super'], 'Récolte': ['lg-super'] };
  const sel = new Set(['Visite']);
  const sync = () => { const on = [].concat(...[...sel].map(t => PANELS[t] || [])); ['lg-visite', 'lg-ajout', 'lg-reine', 'lg-feed', 'lg-treat', 'lg-pqty', 'lg-move', 'lg-winter', 'lg-loss', 'lg-super'].forEach(id => { $('#' + id).hidden = !on.includes(id); }); };
  sync();
  f.addEventListener('click', e => {
    const tt = e.target.closest('[data-type]');
    if (tt && tt.dataset.type === 'Varroa') { closeSheet(); varroaForm({ hive: h }); return; }
    if (tt && tt.dataset.type === 'Récolte') { closeSheet(); harvestForm({ hive: h }); return; }
    if (tt) {
      const t = tt.dataset.type;
      if (sel.has(t)) sel.delete(t);
      else {
        if (t === 'Perte') sel.clear(); else sel.delete('Perte');
        if (t === 'Reine') sel.delete('Changement de reine'); if (t === 'Changement de reine') sel.delete('Reine');
        sel.add(t);
      }
      const arr = LOGTYPES.filter(x => sel.has(x));
      f.elements.types.value = arr.join('|'); f.elements.type.value = arr[0] || '';
      f.querySelectorAll('[data-type]').forEach(b => b.classList.toggle('on', sel.has(b.dataset.type)));
      sync(); return;
    }
    const tb = e.target.closest('.tri button');
    if (tb) {
      const g = tb.closest('.tri'), inp = f.elements[g.dataset.tri];
      inp.value = inp.value === tb.dataset.v ? '' : tb.dataset.v;
      g.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === inp.value));
      return;
    }
    const nq = e.target.closest('[data-qnew]');
    if (nq) { const b = $('#qnew'); b.hidden = !b.hidden; nq.textContent = b.hidden ? '＋ Créer une nouvelle reine' : '− Annuler la nouvelle reine'; if (b.hidden) f.elements.qnew_code.value = ''; else f.elements.qnew_code.focus(); return; }
    const sb = e.target.closest('[data-step]');
    if (sb) { const i = f.elements['aj_' + sb.dataset.for]; i.value = Math.max(0, Math.min(99, (parseInt(i.value, 10) || 0) + parseInt(sb.dataset.step, 10))); }
  });
}
function editLogForm(id) {
  const l = db.logs.find(x => x.id === id); if (!l) return; const h = H(l.hiveId);
  form({
    title: l.type + (h ? ' · ' + hn(h) : ''),
    fields: [whenField(l.ts), { name: 'note', label: 'Note', type: 'textarea', value: l.note }],
    extra: '<div class="actions"><button type="button" class="small danger" data-act="delLog" data-id="' + l.id + '">Supprimer cette entrée</button></div>',
    onSubmit(v) { l.ts = fromLocalInput(v.when); l.note = v.note; save(); render(true); toast('Journal mis à jour'); }
  });
}
function logTodo(h) {
  form({
    title: 'Opération à faire · ruche ' + h.code,
    fields: [{ name: 'todo', label: 'Quoi faire ? (ex. à traiter, trop de varroas)', type: 'textarea', value: h.todo || '' }, whenField()],
    onSubmit(v) { if (!v.todo) { toast('Décrivez l’opération'); return false; } h.todo = v.todo; h.flag = true; addLog(h.id, 'Opération à faire', v.todo, null, fromLocalInput(v.when)); save(); render(true); toast('Opération notée'); }
  });
}
function queenForm(q) {
  const isNew = !q; q = q || {};
  const mothers = [['', '— Inconnue —']].concat(db.queens.filter(x => x.id !== q.id).map(x => [x.id, qLabel(x)]));
  form({
    title: isNew ? 'Nouvelle reine' : 'Reine ' + q.code,
    fields: [{ name: 'code', label: 'Identifiant / nom', value: q.code }, { name: 'year', label: 'Année de naissance', value: q.year || '', inputmode: 'numeric' }, { name: 'lineage', label: 'Lignée / souche', value: q.lineage }, { name: 'motherId', label: 'Mère', type: 'select', options: mothers, value: q.motherId || '' }, { name: 'note', label: 'Note', type: 'textarea', value: q.note }],
    extra: isNew ? '' : '<div class="actions"><button type="button" class="small" data-act="queenQr" data-id="' + q.id + '">QR</button><button type="button" class="small danger" data-act="delQueen" data-id="' + q.id + '">Supprimer</button></div>',
    onSubmit(v) {
      if (!v.code) { toast('Identifiant requis'); return false; }
      const o = queenByCode(v.code); if (o && o.id !== q.id) { toast('Cet identifiant existe déjà'); return false; }
      if (isNew) { q = { id: uid() }; db.queens.push(q); }
      Object.assign(q, { code: v.code, year: parseInt(v.year, 10) || '', lineage: v.lineage, motherId: v.motherId, note: v.note });
      save(); render(true);
    }
  });
}
function taskForm(t, apiaryId) {
  const isNew = !t; t = t || {};
  form({
    title: isNew ? 'Nouvelle tâche' : 'Modifier la tâche',
    fields: [{ name: 'text', label: 'Tâche', value: t.text }, { name: 'apiaryId', label: 'Rucher', type: 'select', options: apiaryOptions('— Général —'), value: t.apiaryId || apiaryId || '' }, { name: 'due', label: 'Échéance', type: 'date', value: t.due || '' }],
    extra: isNew ? '' : '<div class="actions"><button type="button" class="small danger" data-act="delTask" data-id="' + t.id + '">Supprimer</button></div>',
    onSubmit(v) {
      if (!v.text) { toast('Décrivez la tâche'); return false; }
      if (isNew) { t = { id: uid(), done: false }; db.tasks.push(t); }
      Object.assign(t, { text: v.text, apiaryId: v.apiaryId, due: v.due });
      save(); render(true);
    }
  });
}
function superForm(s) {
  form({
    title: 'Hausse ' + s.code,
    fields: [{ name: 'code', label: 'Numéro', value: s.code }, { name: 'hiveId', label: 'Sur la ruche', type: 'select', options: hiveOptions('— Libre —'), value: s.hiveId }, { name: 'tare', label: 'Tare — poids de la hausse vide (kg)', value: s.tare ? String(s.tare).replace('.', ',') : '', inputmode: 'decimal' }],
    extra: '<div class="actions"><button type="button" class="small danger" data-act="delSuper" data-id="' + s.id + '">Supprimer</button></div>',
    onSubmit(v) {
      if (!v.code) { toast('Numéro requis'); return false; }
      const o = superByCode(v.code); if (o && o.id !== s.id) { toast('Ce numéro existe déjà'); return false; }
      const tr = num(v.tare); s.tare = tr > 0 ? r2(tr) : ''; s.code = v.code; if (s.hiveId !== v.hiveId) s.since = v.hiveId ? today() : ''; s.hiveId = v.hiveId; save(); render(true);
    }
  });
}

/* ================= choix d'une position sur la carte ================= */
let leafletP = null;
function ensureLeaflet() {
  if (window.L) return Promise.resolve();
  if (leafletP) return leafletP;
  leafletP = new Promise((res, rej) => {
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'lib/leaflet/leaflet.css'; document.head.appendChild(l);
    const s = document.createElement('script'); s.src = 'lib/leaflet/leaflet.js'; s.onload = () => res(); s.onerror = () => { leafletP = null; rej(new Error('leaflet')); };
    document.head.appendChild(s);
  });
  return leafletP;
}
async function openMapPicker() {
  const f = $('#f');
  if (!f || !f.elements.lat || $('#mapPicker')) return;
  try { await ensureLeaflet(); } catch (e) { toast('Carte indisponible'); return; }
  const lat0 = num(f.elements.lat.value), lng0 = num(f.elements.lng.value);
  let c = [46.8, 8.2], z = 7;
  if (lat0 != null && lng0 != null) { c = [lat0, lng0]; z = 15; } else {
    const a = db.apiaries.find(x => x.lat != null && x.lng != null);
    if (a) { c = [a.lat, a.lng]; z = 11; }
  }
  const box = document.createElement('div'); box.id = 'mapPicker';
  box.innerHTML = '<div class="mp-bar"><button type="button" data-mp="cancel">✕ Annuler</button><form class="mp-search"><input type="search" placeholder="Rechercher un lieu…" autocomplete="off"><button>🔍</button></form></div>' +
    '<div class="mp-wrap"><div class="mp-map" id="mpMap"></div><div class="mp-pin" aria-hidden="true"><svg viewBox="0 0 24 34" width="36" height="51"><path d="M12 1C5.9 1 1 5.9 1 12c0 8.3 11 21 11 21s11-12.700 11-21C23 5.9 18.100 1 12 1z" fill="#d93025" stroke="#7a1410" stroke-width="1.500"/><circle cx="12" cy="12" r="4.200" fill="#fff"/></svg></div></div>' +
    '<div class="mp-foot"><div class="mp-coords"></div><div class="mp-hint">Déplacez la carte : la position est celle du repère rouge. Touchez la carte pour recentrer.</div><div class="mp-btns"><button type="button" data-mp="gps">📍 Ma position</button><button type="button" class="primary" data-mp="ok">Valider cette position</button></div></div>';
  document.body.appendChild(box);
  const map = L.map('mpMap', { zoomControl: true }).setView(c, z);
  const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
  let warned = false;
  tiles.on('tileerror', () => { if (!warned) { warned = true; toast('Fond de carte indisponible (hors ligne ?). Saisissez les coordonnées à la main.'); } });
  if (navigator.onLine === false) { warned = true; toast('Hors ligne : la carte ne peut pas se charger.'); }
  const coords = box.querySelector('.mp-coords');
  const upd = () => { const p = map.getCenter(); coords.textContent = p.lat.toFixed(5) + ', ' + p.lng.toFixed(5); };
  map.on('move', upd); upd();
  map.on('click', e => map.panTo(e.latlng));
  setTimeout(() => map.invalidateSize(), 60);
  box._map = map;
  const close = () => { map.remove(); box.remove(); };
  box.querySelector('.mp-search').onsubmit = async e => {
    e.preventDefault();
    const q = e.target.querySelector('input').value.trim(); if (!q) return;
    try {
      const r = await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=' + encodeURIComponent(q));
      const j = await r.json();
      if (j && j[0]) map.setView([parseFloat(j[0].lat), parseFloat(j[0].lon)], 15); else toast('Lieu introuvable');
    } catch (err) { toast('Recherche impossible (hors ligne ?)'); }
  };
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-mp]'); if (!b) return;
    if (b.dataset.mp === 'cancel') close();
    if (b.dataset.mp === 'gps') {
      if (!navigator.geolocation) { toast('Position indisponible'); return; }
      toast('Recherche de la position…');
      navigator.geolocation.getCurrentPosition(p => map.setView([p.coords.latitude, p.coords.longitude], 17), () => toast('Position refusée ou indisponible'), { enableHighAccuracy: true, timeout: 15000 });
    }
    if (b.dataset.mp === 'ok') {
      const p = map.getCenter(), cur = $('#f');
      if (cur && cur.elements.lat) { cur.elements.lat.value = p.lat.toFixed(6); cur.elements.lng.value = p.lng.toFixed(6); }
      close(); toast('Position choisie');
    }
  });
}

/* ================= export / import ================= */
function csvText(rows) { return '﻿' + rows.map(r => r.map(c => { c = String(c == null ? '' : c); return /[;"\n\r]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(';')).join('\r\n'); }
const EXPORTS = {
  ruches: () => [['Numéro', 'Type', 'Rucher', 'État', 'À surveiller', 'Reine', 'Année reine', 'Lignée', 'Nb hausses', 'Note']].concat(db.hives.slice().sort((a, b) => nat(a.code, b.code)).map(h => { const a = A(h.apiaryId), q = Q(h.queenId); return [h.code, kindLabel(h), a ? a.name : '', (STATUS.find(s => s[0] === h.status) || [0, h.status])[1], h.flag ? 'oui' : '', q ? q.code : '', q ? q.year : '', q ? q.lineage : '', db.supers.filter(s => s.hiveId === h.id).length, h.note]; })),
  ruchers: () => [['Nom', 'Latitude', 'Longitude', 'Nb ruches', 'Notes']].concat(db.apiaries.map(a => [a.name, a.lat == null ? '' : a.lat, a.lng == null ? '' : a.lng, db.hives.filter(h => h.apiaryId === a.id).length, a.notes])),
  hausses: () => [['Numéro', 'Ruche', 'Depuis']].concat(db.supers.slice().sort((a, b) => nat(a.code, b.code)).map(s => { const h = H(s.hiveId); return [s.code, h ? h.code : '', s.since || '']; })),
  reines: () => [['Identifiant', 'Année', 'Couleur', 'Lignée', 'Mère', 'Ruche', 'Note']].concat(db.queens.map(q => { const c = qcolor(q.year), m = Q(q.motherId), h = db.hives.find(x => x.queenId === q.id); return [q.code, q.year, c ? c[0] : '', q.lineage, m ? m.code : '', h ? h.code : '', q.note]; })),
  journal: () => [['Date', 'Ruche', 'Rucher', 'Type', 'Reine', 'Pontes', 'Cadres gaufrés', 'Cadres construits', 'Cadres à mâles', 'Partitions', 'Note']].concat(db.logs.slice().sort((a, b) => a.ts - b.ts).map(l => { const h = H(l.hiveId), a = h && A(h.apiaryId), d = l.data || {}, aj = d.ajout || {}; return [new Date(l.ts).toLocaleString('fr-CH'), h ? h.code : '', a ? a.name : '', l.type, d.reine ? d.reine.toUpperCase() : '', d.pontes ? d.pontes.toUpperCase() : '', aj.gaufre || '', aj.construit || '', aj.males || '', aj.partition || '', l.note]; })),
  recoltes: () => [['Date', 'Ruche', 'Rucher', 'Reine', 'Hausses', 'Poids brut (kg)', 'Tare (kg)', 'Poids net (kg)', 'Type de miel', 'Note']].concat((db.harvests || []).slice().sort((a, b) => a.ts - b.ts).map(r => [new Date(r.ts).toLocaleDateString('fr-CH'), hiveLabel(r), hvApiary(r), hvQueen(r), (r.supers || []).join(' '), r.gross ? String(r.gross).replace('.', ',') : '', r.tare ? String(r.tare).replace('.', ',') : '', String(r.weight).replace('.', ','), r.honey || '', r.note || ''])),
  varroa: () => [['Date', 'Ruche', 'Rucher', 'Méthode', 'Comptage', 'Durée (jours)', 'Abeilles', 'Résultat', 'Unité', 'Niveau', 'Note']].concat((db.varroa || []).slice().sort((a, b) => a.ts - b.ts).map(r => { const h = H(r.hiveId), a = h && A(h.apiaryId); return [new Date(r.ts).toLocaleDateString('fr-CH'), h ? hn(h) : 'Ruche ' + r.hiveCode, a ? a.name : '', (VMETH.find(m => m[0] === r.method) || [0, r.method])[1], r.count, r.days || '', r.bees || '', String(r2(r.value)).replace('.', ','), r.method === 'co2' ? '%' : 'par jour', ['faible', 'attention', 'élevé'][vLevel(r)], r.note || '']; })),
  taches: () => [['Tâche', 'Rucher', 'Échéance', 'Faite']].concat(db.tasks.map(t => { const a = A(t.apiaryId); return [t.text, a ? a.name : '', t.due || '', t.done ? 'oui' : '']; }))
};
async function saveFile(name, text, mime) {
  const file = new File([text], name, { type: mime });
  if (navigator.canShare && navigator.canShare({ files: [file] }) && /Android|iPhone|iPad/i.test(navigator.userAgent)) {
    try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(file), a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
}
function importFile(f) {
  if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      const d = JSON.parse(r.result);
      if (!d || !Array.isArray(d.hives) || !Array.isArray(d.apiaries)) throw new Error('format');
      if (!confirm(sess ? 'Remplacer toutes les données (ici ET en ligne) par cette sauvegarde ?' : 'Remplacer toutes les données actuelles par cette sauvegarde ?')) return;
      db = Object.assign(EMPTY(), d); save(); render(true); toast('Sauvegarde restaurée');
    } catch (e) { toast('Fichier de sauvegarde invalide'); }
  };
  r.readAsText(f);
}

/* ================= actions (délégation) ================= */
let deferredInstall = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; const i = $('#inst'); if (i) i.innerHTML = '<button class="primary" data-act="install">Installer O Jur\'Api</button>'; });
const ACT = {
  addApiary() { apiaryForm(); },
  editApiary(el) { apiaryForm(A(el.dataset.id)); },
  delApiary(el) {
    const a = A(el.dataset.id); if (!a || !confirm('Supprimer le rucher « ' + a.name + ' » ? Les ruches restent, sans rucher.')) return;
    db.hives.forEach(h => { if (h.apiaryId === a.id) h.apiaryId = ''; }); db.tasks.forEach(t => { if (t.apiaryId === a.id) t.apiaryId = ''; });
    db.apiaries = db.apiaries.filter(x => x.id !== a.id); save(); location.hash = '#/ruchers';
  },
  pickMap() { openMapPicker(); },
  geoFill() {
    if (!navigator.geolocation) { toast('Position indisponible'); return; }
    toast('Recherche de la position…');
    navigator.geolocation.getCurrentPosition(p => { const f = $('#f'); if (!f) return; f.elements.lat.value = p.coords.latitude.toFixed(6); f.elements.lng.value = p.coords.longitude.toFixed(6); toast('Position renseignée'); }, () => toast('Position refusée ou indisponible'), { enableHighAccuracy: true, timeout: 15000 });
  },
  addHive(el) { hiveForm(el && el.dataset.ap); },
  editHive(el) { editHiveForm(H(el.dataset.id)); },
  delHive(el) { const h = H(el.dataset.id); if (!h || !confirm('Supprimer la ruche ' + h.code + ' et son journal ?')) return; removeHive(h); save(); location.hash = '#/ruches'; },
  whenOpen(el) { el.hidden = true; const d = el.nextElementSibling; d.hidden = false; const i = d.querySelector('input'); if (i) i.focus(); },
  homeMore() { ui.homeMore = !ui.homeMore; render(true); },
  seeFlagged() { ui.st = 'flag'; ui.ap = ''; ui.q = ''; location.hash = '#/ruches'; },
  toggleFlag(el) { const h = H(el.dataset.id); h.flag = !h.flag; if (!h.flag) h.todo = ''; save(); render(true); },
  moveHive(el) {
    const h = H(el.dataset.id);
    form({ title: 'Déplacer la ruche ' + h.code, fields: [{ name: 'apiaryId', label: 'Vers le rucher', type: 'select', options: apiaryOptions(), value: h.apiaryId }], submit: 'Déplacer', onSubmit(v) { if (v.apiaryId === h.apiaryId) return; const a = A(v.apiaryId); h.apiaryId = v.apiaryId; addLog(h.id, 'Transhumance', a ? 'Déplacée vers ' + a.name : 'Retirée du rucher'); save(); render(true); } });
  },
  hiveQr(el) { const h = H(el.dataset.id); showQr('RCH:H:' + h.code, hn(h)); },
  queenQr(el) { const q = Q(el.dataset.id); showQr('RCH:Q:' + q.code, 'Reine ' + q.code); },
  printOne(el) { closeSheet(); printItems([{ text: el.dataset.text, label: el.dataset.label }]); },
  addLog(el) { logForm(H(el.dataset.id)); },
  addSuperTo(el) {
    const h = H(el.dataset.id);
    form({ title: 'Ajouter une hausse à la ruche ' + h.code, fields: [{ name: 'code', label: 'Numéro de la hausse', inputmode: 'numeric' }], submit: 'Ajouter', onSubmit(v) { if (!v.code) { toast('Numéro requis'); return false; } let s = superByCode(v.code); if (!s) s = newSuper(v.code); s.hiveId = h.id; s.since = today(); addLog(h.id, 'Pose de hausse', 'Hausse ' + s.code); save(); render(true); } });
  },
  unlinkSuper(el) { const s = S(el.dataset.id), h = H(s.hiveId); s.hiveId = ''; s.since = ''; if (h) addLog(h.id, 'Pose de hausse', 'Hausse ' + s.code + ' retirée'); save(); render(true); },
  addSupers() {
    form({ title: 'Nouvelles hausses', fields: [{ name: 'code', label: 'Numéro de la première', value: nextCode(db.supers), inputmode: 'numeric' }, { name: 'count', label: 'Combien ?', type: 'number', value: 1, min: 1, max: 200 }], onSubmit(v) { const n = Math.max(1, Math.min(200, parseInt(v.count, 10) || 1)), s0 = parseInt(v.code, 10); if (!Number.isFinite(s0)) { toast('Numéro numérique requis'); return false; } const codes = Array.from({ length: n }, (_, i) => String(s0 + i)); const d = codes.find(c => superByCode(c)); if (d) { toast('La hausse ' + d + ' existe déjà'); return false; } codes.forEach(newSuper); save(); render(true); } });
  },
  editSuper(el) { superForm(S(el.dataset.id)); },
  delSuper(el) { const s = S(el.dataset.id); if (!confirm('Supprimer la hausse ' + s.code + ' ?')) return; db.supers = db.supers.filter(x => x.id !== s.id); save(); closeSheet(); render(true); },
  addQueen() { queenForm(); },
  editQueen(el) { queenForm(Q(el.dataset.id)); },
  delQueen(el) { const q = Q(el.dataset.id); if (!confirm('Supprimer la reine ' + q.code + ' ?')) return; db.hives.forEach(h => { if (h.queenId === q.id) h.queenId = ''; }); db.queens.forEach(x => { if (x.motherId === q.id) x.motherId = ''; }); db.queens = db.queens.filter(x => x.id !== q.id); save(); closeSheet(); render(true); },
  addTask(el) { taskForm(null, el && el.dataset && el.dataset.ap); },
  editTask(el) { taskForm(db.tasks.find(t => t.id === el.dataset.id)); },
  toggleTask(el) { const t = db.tasks.find(x => x.id === el.dataset.id); t.done = el.checked; save(); render(true); },
  delTask(el) { db.tasks = db.tasks.filter(t => t.id !== el.dataset.id); save(); closeSheet(); render(true); },
  makeLabels() {
    const type = $('#lt').value, a = parseInt($('#l1').value, 10), b = parseInt($('#l2').value, 10);
    if (!(a >= 1) || !(b >= a)) { toast('Plage invalide'); return; }
    if (b - a + 1 > 200) { toast('Maximum 200 étiquettes'); return; }
    const items = []; for (let i = a; i <= b; i++) items.push({ text: 'RCH:' + type + ':' + i, label: type === 'H' ? (hiveByCode(i) ? hn(hiveByCode(i)) : 'Ruche ' + i) : 'Hausse ' + i });
    window.__labels = items; const per = parseInt($('#lper').value, 10) || 20; try { localStorage.setItem('ojurapi.labelPer', per); } catch (e) {}
    $('#lprev').innerHTML = '<div class="actions"><button class="primary" data-act="printLabels">Imprimer / PDF (' + items.length + ')</button></div>' + labelsHtml(items.slice(0, Math.min(per, 6)), per, true) + '<p class="hint">Aperçu' + (items.length > 6 ? ' des premières étiquettes' : '') + ' — ' + per + ' par feuille A4, ' + Math.ceil(items.length / per) + ' feuille(s).</p>';
  },
  printLabels() { printItems(window.__labels || [], parseInt($('#lper') && $('#lper').value, 10) || labelPer()); },
  exportCsv(el) { const k = el.dataset.k; saveFile(k + '.csv', csvText(EXPORTS[k]()), 'text/csv'); },
  backup() { db.lastBackup = Date.now(); save(); saveFile('ojurapi-sauvegarde-' + today() + '.json', JSON.stringify(db), 'application/json'); render(true); },
  importPick() { $('#imp').click(); },
  wipe() { if (confirm(sess ? "Effacer TOUTES les données de O Jur'Api, sur ce téléphone ET en ligne (compte synchronisé) ?" : "Effacer TOUTES les données de O Jur'Api sur ce téléphone ?") && confirm('Vraiment tout effacer ? Action irréversible.')) { db = EMPTY(); save(); render(true); toast('Données effacées'); } },
  install() { if (deferredInstall) { deferredInstall.prompt(); deferredInstall = null; } },
  scanMode(el) { scan.mode = el.dataset.m; scan.target = ''; scan.pending = []; scan.batch = []; render(false); },
  homeEdit() { ui.homeEdit = true; render(false); },
  homeEditDone() { ui.homeEdit = false; render(false); },
  homeReset() { db.homeOrder = null; db.homeHidden = null; save(); render(true); toast('Ordre d’origine rétabli'); },
  toggleTile(el) { const k = el.dataset.k, a = homeHidden().slice(), i = a.indexOf(k); if (i >= 0) a.splice(i, 1); else a.push(k); db.homeHidden = a; save(); render(true); },
  goScan(el) { scan.mode = el.dataset.m; scan.target = ''; scan.pending = []; scan.batch = []; scan.hive = ''; if (location.hash === '#/scan') render(false); else location.hash = '#/scan'; },
  batchDel(el) { scan.batch = scan.batch.filter(id => id !== el.dataset.id); paintScan(); },
  batchClear() { scan.batch = []; paintScan(); },
  batchOk() { if (scan.mode === 'move') moveBatchForm(); else if (scan.mode === 'treat') prodBatchForm('treat'); else prodBatchForm('feed'); },
  syncLogin() { loginForm(); },
  syncNow() { if (!sess) { loginForm(); return; } syncNow(true); },
  syncLogout() { if (!confirm('Se déconnecter ? Les données restent sur ce téléphone, mais ne seront plus synchronisées.')) return; sess = null; saveSess(); paintSync(); toast('Déconnecté'); },
  hGroup(el) { ui.hg = el.dataset.g; render(true); },
  addHarvest() { harvestForm({}); },
  editHarvest(el) { const r = (db.harvests || []).find(x => x.id === el.dataset.id); if (r) harvestForm({ rec: r }); },
  delHarvest(el) { const r = (db.harvests || []).find(x => x.id === el.dataset.id); if (!r || !confirm('Supprimer cette récolte ?')) return; db.harvests = db.harvests.filter(x => x.id !== r.id); db.logs = db.logs.filter(l => l.id !== r.logId); save(); closeSheet(); render(true); },
  addVarroa() { varroaForm({}); },
  editVarroa(el) { const r = (db.varroa || []).find(x => x.id === el.dataset.id); if (r) varroaForm({ rec: r }); },
  delVarroa(el) { const r = (db.varroa || []).find(x => x.id === el.dataset.id); if (!r || !confirm('Supprimer ce comptage ?')) return; db.varroa = db.varroa.filter(x => x.id !== r.id); db.logs = db.logs.filter(l => l.id !== r.logId); save(); closeSheet(); render(true); },
  varroaThr() { thrForm(); },
  feedNew() { prodNew('feed'); },
  trtNew() { prodNew('treat'); },
  feedDel(el) { prodDel('feed', el); },
  trtDel(el) { prodDel('treat', el); },
  editLog(el) { editLogForm(el.dataset.id); },
  delLog(el) { const l = db.logs.find(x => x.id === el.dataset.id); if (!l || !confirm('Supprimer cette entrée du journal ?')) return; db.logs = db.logs.filter(x => x.id !== l.id); save(); closeSheet(); render(true); },
  scanReset() { scan.hive = ''; scan.pending = []; paintScan(); },
  camToggle() { if (scan.stream) { scan.manualOff = true; stopCam(); } else { scan.manualOff = false; startCam(); } },
  manualGo() { const i = $('#manual'); if (!i || !i.value.trim()) return; handleScan(i.value, true); i.value = ''; }
};
document.addEventListener('click', e => {
  if (e.target.closest('[data-close]')) { closeSheet(); return; }
  const el = e.target.closest('[data-act]');
  if (!el || el.tagName === 'INPUT') return;
  const f = ACT[el.dataset.act]; if (f) { e.stopPropagation(); f(el); }
});
document.addEventListener('change', e => { const el = e.target; if (el.tagName === 'INPUT' && el.dataset.act) ACT[el.dataset.act](el); });


/* ================= synchronisation (Supabase) ================= */
const SUPA = { url: 'https://sepjarreurokrungruab.supabase.co', key: 'sb_publishable_9WGnmqLpP9ZAL9RT14oMHQ_4Qy_N4tM' };
const SKEY = 'ojurapi.sync', BKEY = 'ojurapi.syncbase';
const COLS = ['apiaries', 'hives', 'supers', 'queens', 'logs', 'tasks', 'feeds', 'treatments', 'honeys', 'harvests', 'varroa'];
const J = x => JSON.stringify(x === undefined ? null : x);
function canon(x) {
  if (Array.isArray(x)) return '[' + x.map(canon).join(',') + ']';
  if (x && typeof x === 'object') return '{' + Object.keys(x).sort().filter(k => x[k] !== undefined).map(k => JSON.stringify(k) + ':' + canon(x[k])).join(',') + '}';
  return JSON.stringify(x === undefined ? null : x);
}
function mergeRec(b, l, r) {
  const out = {}, keys = new Set([...Object.keys(b || {}), ...Object.keys(l || {}), ...Object.keys(r || {})]);
  keys.forEach(k => {
    const bv = canon(b && b[k]), lv = canon(l && l[k]), rv = canon(r && r[k]);
    const src = lv === rv ? l : lv === bv ? r : l;
    if (src && src[k] !== undefined) out[k] = src[k];
  });
  return out;
}
function mergeCol(b, l, r) {
  const idx = a => new Map(a.map(x => [x.id, x])), B = idx(b), L = idx(l), res = [], seen = new Set();
  r.forEach(rx => {
    seen.add(rx.id); const bx = B.get(rx.id), lx = L.get(rx.id);
    if (lx) res.push(canon(lx) === canon(rx) ? lx : mergeRec(bx || {}, lx, rx));
    else if (bx) { if (canon(bx) !== canon(rx)) res.push(rx); }
    else res.push(rx);
  });
  l.forEach(lx => { if (seen.has(lx.id)) return; const bx = B.get(lx.id); if (!bx || canon(bx) !== canon(lx)) res.push(lx); });
  return res;
}
function mergeDb(base, local, remote) {
  base = base || {}; const out = {}, keys = new Set([...Object.keys(local), ...Object.keys(remote)]);
  keys.forEach(k => {
    if (COLS.includes(k)) out[k] = mergeCol(base[k] || [], local[k] || [], remote[k] || []);
    else if (k === 'seq') out[k] = Math.max(local.seq || 1, remote.seq || 1);
    else if (k === 'lastBackup') out[k] = local.lastBackup || 0;
    else { const bv = canon(base[k]), lv = canon(local[k]), rv = canon(remote[k]); out[k] = lv === rv ? local[k] : lv === bv ? remote[k] : local[k]; }
  });
  return out;
}
function applyMerged(m) {
  Object.keys(m).forEach(k => {
    if (COLS.includes(k)) {
      const cur = new Map((db[k] || []).map(x => [x.id, x]));
      db[k] = m[k].map(x => { const o = cur.get(x.id); if (!o) return x; if (o !== x) { Object.keys(o).forEach(kk => delete o[kk]); Object.assign(o, x); } return o; });
    } else db[k] = m[k];
  });
}
const isEmptyDb = d => !['hives', 'apiaries', 'queens', 'supers', 'logs', 'tasks', 'harvests', 'varroa'].some(k => (d[k] || []).length);
let sess = (() => { try { return JSON.parse(localStorage.getItem(SKEY) || 'null'); } catch (e) { return null; } })();
const saveSess = () => { try { if (sess) localStorage.setItem(SKEY, JSON.stringify(sess)); else localStorage.removeItem(SKEY); } catch (e) { /* ignore */ } };
const sync = { busy: false, dirty: false, last: 0, err: '', timer: null };
try { sync.last = parseInt(localStorage.getItem('ojurapi.synclast'), 10) || 0; } catch (e) { /* ignore */ }
const loadBase = () => { try { const b = JSON.parse(localStorage.getItem(BKEY) || 'null'); return b && sess && b.uid === sess.uid ? JSON.parse(b.data) : null; } catch (e) { return null; } };
const saveBase = d => { try { localStorage.setItem(BKEY, JSON.stringify({ uid: sess.uid, data: canon(d) })); sync.last = Date.now(); localStorage.setItem('ojurapi.synclast', String(sync.last)); } catch (e) { /* ignore */ } };
function setSess(d) { sess = { access: d.access_token, refresh: d.refresh_token, exp: Date.now() + (d.expires_in || 3600) * 1000, uid: d.user.id, email: d.user.email }; saveSess(); }
async function ensureToken() {
  if (!sess) throw new Error('Non connecté');
  if (sess.exp - Date.now() > 60000) return;
  const res = await fetch(SUPA.url + '/auth/v1/token?grant_type=refresh_token', { method: 'POST', headers: { apikey: SUPA.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: sess.refresh }) });
  if (!res.ok) { if (res.status === 400 || res.status === 401) { sess = null; saveSess(); throw new Error('Session expirée : reconnectez-vous'); } throw new Error('Erreur ' + res.status); }
  setSess(await res.json());
}
async function api(path, opt) {
  await ensureToken();
  const h = Object.assign({ apikey: SUPA.key, Authorization: 'Bearer ' + sess.access, 'Content-Type': 'application/json' }, (opt && opt.headers) || {});
  return fetch(SUPA.url + path, Object.assign({}, opt, { headers: h }));
}
async function httpErr(r) { let t = ''; try { t = (await r.json()).message || ''; } catch (e) { /* ignore */ } return new Error(r.status === 404 || /relation|schema cache/i.test(t) ? 'Table introuvable : exécutez le script SQL de configuration (voir LISEZ-MOI)' : 'Erreur serveur ' + r.status + (t ? ' : ' + t : '')); }
async function pull() {
  const r = await api('/rest/v1/ojurapi_data?select=data,version,updated_at&user_id=eq.' + sess.uid);
  if (!r.ok) throw await httpErr(r);
  const a = await r.json(); return a[0] || null;
}
async function push(row, data) {
  let r;
  if (!row) r = await api('/rest/v1/ojurapi_data', { method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ user_id: sess.uid, data, version: 1 }) });
  else r = await api('/rest/v1/ojurapi_data?user_id=eq.' + sess.uid + '&version=eq.' + row.version, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ data, version: row.version + 1, updated_at: new Date().toISOString() }) });
  if (r.status === 409) return null;
  if (!r.ok) throw await httpErr(r);
  const a = await r.json(); return a.length ? true : null;
}
async function syncNow(manual) {
  if (!sess) return;
  if (sync.busy) { sync.dirty = true; return; }
  sync.busy = true; sync.err = ''; paintSync();
  try {
    for (let i = 0; i < 4; i++) {
      const row = await pull(), local = JSON.parse(JSON.stringify(db)), base = loadBase(); let merged, pushNeeded;
      if (!row) { merged = local; pushNeeded = true; }
      else {
        const remote = row.data || {};
        if (!base) {
          if (isEmptyDb(local)) merged = remote;
          else if (isEmptyDb(remote)) merged = local;
          else {
            if (!manual) throw new Error('Données déjà en ligne : touchez « Synchroniser maintenant » pour choisir');
            try { localStorage.setItem('ojurapi.prelink', JSON.stringify(db)); } catch (e) { /* ignore */ }
            merged = confirm('Des données existent déjà EN LIGNE et sur CE TÉLÉPHONE.\n\nOK : garder les données EN LIGNE (celles de ce téléphone sont remplacées).\nAnnuler : garder celles de CE TÉLÉPHONE (les données en ligne sont remplacées).\n\nUne copie de sécurité de ce téléphone est conservée.') ? remote : local;
          }
        } else merged = mergeDb(base, local, remote);
        pushNeeded = canon(merged) !== canon(remote);
      }
      if (canon(merged) !== canon(local)) { applyMerged(merged); saveRaw(); if ($('#overlay').hidden) render(true); }
      if (pushNeeded && (await push(row, merged)) === null) continue;
      saveBase(merged); break;
    }
  } catch (e) { sync.err = (e && e.message) || 'Erreur'; if (/Failed to fetch|NetworkError|Load failed|fetch/i.test(sync.err)) sync.err = 'Hors ligne : synchronisation en attente'; }
  sync.busy = false; paintSync();
  if (sync.dirty) { sync.dirty = false; schedSync(); }
}
function schedSync() { if (!sess) return; paintSync(); clearTimeout(sync.timer); sync.timer = setTimeout(() => syncNow(), 2500); }
async function login(email, pw) {
  const r = await fetch(SUPA.url + '/auth/v1/token?grant_type=password', { method: 'POST', headers: { apikey: SUPA.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: pw }) });
  if (!r.ok) throw new Error(r.status === 400 ? 'E-mail ou mot de passe incorrect' : 'Erreur ' + r.status);
  setSess(await r.json());
}
function loginForm() {
  form({
    title: 'Se connecter', submit: 'Se connecter',
    fields: [{ type: 'html', html: '<div class="hint">Le même compte sur tous vos téléphones. Il se crée une seule fois sur le site Supabase (voir LISEZ-MOI).</div>' }, { name: 'email', label: 'E-mail', type: 'email', value: '' }, { name: 'password', label: 'Mot de passe', type: 'password', value: '' }],
    onSubmit(v) {
      if (!v.email || !v.password) { toast('E-mail et mot de passe requis'); return false; }
      toast('Connexion…');
      login(v.email, v.password).then(() => { closeSheet(); paintSync(); toast('Connecté'); return syncNow(true); }).catch(e => toast(/fetch|Network|Load failed/i.test(e.message) ? 'Pas de réseau' : e.message));
      return false;
    }
  });
}
function syncCardInner() {
  if (!sess) return '<div class="hint">Non connecté : les données restent uniquement sur ce téléphone.</div><div class="actions"><button class="primary" data-act="syncLogin">Se connecter</button></div>';
  const st = sync.busy ? 'Synchronisation en cours…' : sync.err ? '⚠ ' + esc(sync.err) : sync.last ? '✓ Synchronisé le ' + fmtTime(sync.last) : 'Pas encore synchronisé';
  return 'Connecté : <b>' + esc(sess.email) + '</b><div class="hint" style="margin-top:4px">' + st + '</div><div class="actions"><button class="primary small" data-act="syncNow">Synchroniser maintenant</button><button class="small" data-act="syncLogout">Se déconnecter</button></div>';
}
function paintSync() {
  const c = $('#syncCard'); if (c) c.innerHTML = syncCardInner();
  const d = $('#syncDot'); if (!d) return;
  d.hidden = !sess; d.className = 'syncdot ' + (sync.err ? 'err' : sync.busy || sync.timer ? 'busy' : 'ok'); d.title = sync.err || (sync.busy ? 'Synchronisation…' : 'Synchronisé');
}

/* ================= routeur ================= */
const TABS = { recoltes: 'plus', varroa: 'plus', accueil: 'accueil', ruchers: 'ruchers', rucher: 'ruchers', ruches: 'ruches', ruche: 'ruches', scan: 'scan', plus: 'plus', taches: 'plus', reines: 'plus', hausses: 'plus', etiquettes: 'plus' };
function render(keepScroll) {
  stopCam();
  if (ui.apMap) { try { ui.apMap.remove(); } catch (e) { /* ignore */ } ui.apMap = null; }
  const parts = (location.hash || '#/accueil').replace(/^#\//, '').split('/');
  const route = VIEWS[parts[0]] ? parts[0] : 'accueil';
  const out = VIEWS[route](parts[1]) || {};
  const y = window.scrollY;
  $('#title').innerHTML = (out.back ? '<a class="back" href="' + out.back + '">‹</a> ' : '') + esc(out.title || "O Jur'Api");
  $('#topActions').innerHTML = out.actions || '';
  $('#view').innerHTML = out.html || '';
  let dk = $('#dock'); if (!dk) { dk = document.createElement('div'); dk.id = 'dock'; dk.className = 'dock'; document.body.appendChild(dk); }
  dk.innerHTML = out.dock || ''; dk.hidden = !out.dock; document.body.classList.toggle('hasdock', !!out.dock);
  document.querySelectorAll('#tabs a').forEach(a => a.classList.toggle('on', a.dataset.tab === TABS[route]));
  if (out.after) out.after();
  paintSync();
  window.scrollTo(0, keepScroll === true ? y : 0);
}
window.addEventListener('hashchange', () => { closeSheet(); scan.manualOff = false; render(false); });
window.addEventListener('afterprint', () => { const p = $('#printSheet'); p.hidden = true; p.innerHTML = ''; });

if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
/* glisser-déposer des tuiles (poignée ⠿, souris ou doigt) */
let drag = null;
function placeLine(box) {
  const d = box.querySelector('.mainline'); if (!d) return; let n = 0, last = null;
  for (const t of box.querySelectorAll('.tile.edit')) { if (!t.classList.contains('off') && ++n === MAIN_N) { last = t; break; } }
  if (last) last.after(d); else box.appendChild(d);
}
let press = null;
const startDrag = (t, el, pid) => { drag = { t, box: t.parentNode }; t.classList.add('dragging'); try { el.setPointerCapture(pid); } catch (err) { /* ignore */ } };
document.addEventListener('pointerdown', e => {
  const tl = e.target.closest && e.target.closest('.tiles.editing .tile.edit'); if (!tl || (e.target.closest('.tbtn'))) return;
  if (e.target.closest('.grip')) { startDrag(tl, e.target.closest('.grip'), e.pointerId); e.preventDefault(); return; }
  // appui long n'importe où sur la tuile
  press = { t: tl, x: e.clientX, y: e.clientY, id: e.pointerId, timer: setTimeout(() => { if (!press) return; startDrag(press.t, press.t, press.id); try { if (navigator.vibrate) navigator.vibrate(25); } catch (err) { /* ignore */ } press = null; }, 280) };
});
const cancelPress = () => { if (press) { clearTimeout(press.timer); press = null; } };
document.addEventListener('touchmove', e => { if (drag && e.cancelable) e.preventDefault(); }, { passive: false });
document.addEventListener('contextmenu', e => { if (e.target.closest && e.target.closest('.tiles.editing')) e.preventDefault(); });
document.addEventListener('pointermove', e => {
  if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) cancelPress();
  if (!drag) return;
  if (e.clientY > window.innerHeight - 120) window.scrollBy(0, 14); else if (e.clientY < 130) window.scrollBy(0, -14);
  const el = document.elementFromPoint ? document.elementFromPoint(e.clientX, e.clientY) : null, over = el && el.closest ? el.closest('.tile.edit') : null;
  if (!over || over === drag.t || over.parentNode !== drag.box) return;
  const kids = [...drag.box.children];
  if (kids.indexOf(drag.t) < kids.indexOf(over)) over.after(drag.t); else over.before(drag.t);
  placeLine(drag.box);
});
function endDrag() {
  cancelPress();
  if (!drag) return;
  drag.t.classList.remove('dragging');
  db.homeOrder = [...drag.box.querySelectorAll('.tile.edit')].map(x => x.dataset.key);
  drag = null; save();
}
document.addEventListener('pointerup', endDrag);
document.addEventListener('pointercancel', endDrag);
window.addEventListener('online', () => syncNow());
document.addEventListener('visibilitychange', () => { if (!document.hidden) syncNow(); });
setInterval(() => { if (!document.hidden && sess) syncNow(); }, 60000);
if (sess) setTimeout(() => syncNow(), 900);

window.Ruchier = { mergeDb, canon, SUPA, syncNow, login, sync, get sess() { return sess; }, homeKeys, get db() { return db; }, ACT, handleScan, scan, render, EXPORTS, csvText, parseCode, Snd };
render(false);
})();
