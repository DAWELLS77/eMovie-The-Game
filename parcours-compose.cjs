'use strict';
/* Parcours UI simulé Compose Five/Trio, trois univers. */
class El {
  constructor(tag) { this.tagName = tag.toUpperCase(); this.children = []; this.attrs = {};
    this.classList = { _s: new Set(), add(c){this._s.add(c);}, remove(c){this._s.delete(c);},
      contains(c){return this._s.has(c);}, toggle(c,f){f?this._s.add(c):this._s.delete(c);} };
    this.style = {}; this.dataset = {}; this._html = ''; this.textContent = ''; this.value = '';
    this.checked = false; this.disabled = false; this.scrollTop = 0; }
  set className(v) { this.classList._s = new Set(String(v).split(/\s+/).filter(Boolean)); }
  get className() { return [...this.classList._s].join(' '); }
  set id(v) { this.attrs.id = v; } get id() { return this.attrs.id || ''; }
  setAttribute(k, v) { this.attrs[k] = v; }
  appendChild(c) { this.children.push(c); return c; }
  set innerHTML(html) { this._html = html; this.children = parse(html); }
  get innerHTML() { return this._html; }
  _all(out = []) { for (const c of this.children) { out.push(c); c._all(out); } return out; }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  querySelectorAll(sel) { return this._all().filter(el => {
    if (sel.startsWith('#')) return el.attrs.id === sel.slice(1);
    if (sel.startsWith('.')) return el.classList.contains(sel.slice(1));
    const m = sel.match(/^\[data-([a-z-]+)\]$/);
    if (m) return el.attrs['data-' + m[1]] != null;
    return el.tagName === sel.toUpperCase(); }); }
}
function parse(html) {
  const els = []; const re = /<(button|input|select|option|label|details|summary|article|div|p|h2|h3|h4|ol|ul|li|span|small|b)\b([^>]*)>/g;
  let m; const stack = [];
  while ((m = re.exec(html))) {
    const el = new El(m[1]);
    for (const a of m[2].matchAll(/([a-zA-Z-]+)(?:="([^"]*)")?/g)) {
      el.attrs[a[1]] = a[2] == null ? '' : a[2];
      if (a[1] === 'class') el.className = a[2] || '';
      if (a[1] === 'value') el.value = a[2];
      if (a[1] === 'checked') el.checked = true;
      if (a[1] === 'selected') el._selected = true;
      if (a[1].startsWith('data-')) el.dataset[a[1].slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = a[2];
    }
    if (stack.length) stack[stack.length - 1].children.push(el); else els.push(el);
    if (m[1] !== 'input') stack.push(el);
    const cm = html.slice(re.lastIndex).match(/^[^<]*<\/([a-z0-9]+)>/);
    if (cm && stack.length && stack[stack.length - 1].tagName === cm[1].toUpperCase()) stack.pop();
  }
  const walk = list => list.forEach(el => { walk(el.children);
    if (el.tagName === 'SELECT') { const opts = el._all().filter(o => o.tagName === 'OPTION');
      const sel = opts.find(o => o._selected) || opts[0]; el.value = sel ? sel.value : ''; } });
  walk(els); return els;
}
const fond = new El('div'); fond.id = 'fond';
global.document = { createElement: t => new El(t), body: new El('body'),
  querySelector: sel => sel === '#fond' ? fond : global.document.body.querySelector(sel) };
global.localStorage = { _d: {}, getItem(k){return this._d[k]||null;}, setItem(k,v){this._d[k]=v;} };
global.window = global;
const fs = require('fs'), vm = require('vm'), path = require('path');
const APP = path.join(__dirname, 'app');
global.EMOVIE_COMPOSE = require(path.join(APP, 'compose.js'));
global.QIDUEL_FOOT = require(path.join(APP, 'football.js'));
for (const [f, k] of [['data-anime.js','EMOVIE_DATA_ANIME'],['data-cinema.js','EMOVIE_DATA_CINEMA']]) {
  const w = {}; vm.runInNewContext(fs.readFileSync(path.join(APP, f), 'utf8'), { window: w, module: {} });
  global[k] = w[k];
}
const S = require(path.join(APP, 'soiree.js'));
const assert = (c, m) => { if (!c) { console.error('FAIL', m); process.exit(1); } console.log('ok', m); };
const feuille = () => global.document.body.children.find(e => e.id === 'feuille-soiree');
const html = () => { const f = feuille(); return f.innerHTML + f._all().map(e => e._html || '').join(' '); };
const click = sel => { const b = feuille().querySelector(sel); assert(b && b.onclick, 'bouton ' + sel); b.onclick(); };

for (const univers of ['football', 'anime', 'cinema']) {
  S.ouvrir();
  feuille().querySelectorAll('[data-soiree-univers]').find(b => b.dataset.soireeUnivers === univers).onclick();
  const formats = feuille().querySelectorAll('[data-soiree-format]').map(b => b.dataset.soireeFormat);
  assert(formats[0] === 'trio-encheres' && formats[1] === 'compose5-stats',
    'Compose Trio puis Five en tête ' + univers + ' : ' + formats.slice(0, 3).join(','));
  assert(formats.filter(f => f === 'trio-encheres' || f === 'compose5-stats').length === 2,
    'aucun doublon Compose ' + univers);
  feuille().querySelectorAll('[data-soiree-format]').find(b => b.dataset.soireeFormat === 'compose5-stats').onclick();
  assert(html().includes('▶ Jouer Compose ton Five'), 'réglages Five ' + univers);
  feuille().querySelector('#compose-mode').value = 'draft';
  feuille().querySelector('#compose-critere').value = 'duel';
  click('#compose-lancer');
  let t = 0, surencheri = false;
  while (!html().includes('gagne au critère') && t++ < 40) {
    if (html().includes('joueur contesté')) {
      const btns = feuille().querySelectorAll('[data-compose-surenchere]').filter(b => !b.disabled);
      if (!surencheri && btns.length) { btns[0].onclick(); surencheri = true; }
      click('#compose-passer'); continue;
    }
    const sugg = feuille().querySelector('#compose-suggestions');
    const choix = sugg.querySelectorAll('[data-compose-joueur]').filter(b => !b.disabled);
    assert(choix.length > 0, 'suggestions ' + univers);
    choix[0].onclick();
  }
  assert(surencheri, 'surenchère exercée ' + univers);
  assert(html().includes('Grille sans complaisance'), 'Five ' + univers + ' terminé');
  console.log('PARCOURS FIVE', univers, 'COMPLET');
}
console.log('PARCOURS TROIS UNIVERS OK');
