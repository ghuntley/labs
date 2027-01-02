// The panels of the expedition: map, company, trade, shrines, evenings at camp and the making of a hero.
import { $, el, btn, tint } from './hud.js';
import * as R from './rules.js';
import { T, DIFFICULTY } from './tuning.js';
import { ABIL, CLASSES, ANCESTRY, COMPANIONS, PARTY, GIFTS, GUIDES, CHARMS, ITEMS, GODS, GENDERS, PRONOUNS, LOOK, SKILLS, XP, MAX_LEVEL, KIT_LEVEL, TRAITS, ALLIES } from './data.js';
import { SITES } from '../story/index.js';
import { chart, onChart } from './map.js';
import { nameOf } from './game.js';
import { peerColor } from './net.js';

const bar = (v, cls = '') => { const b = el('div', 'bar ' + cls), i = el('i'); i.style.setProperty('--v', Math.max(0, Math.min(1, v))); b.append(i); return b; };
const item = (title, sub, right, fn, cls = '') => { const b = fn ? btn('', fn, 'item ' + cls) : el('div', 'item ' + cls), d = el('span', 'it'); d.append(el('b', '', title)); if (sub) d.append(el('small', '', sub)); b.append(d); if (right !== undefined && right !== null) b.append(typeof right === 'string' ? el('em', '', right) : right); return b; };
const sec = (t, ...kids) => { const s = el('section'); if (t) s.append(el('h3', '', t)); s.append(...kids); return s; };
const dim = t => el('p', 'note', t);

export class Sheets {
  constructor(o) { this.o = o; this.tab = 'company'; $('sheetclose').onclick = () => this.g?.closeMenu(); $('sheet').onclick = e => { if (e.target.id === 'sheet') this.g?.closeMenu(); }; }
  open(g, m) {
    this.g = g; this.m = m; this.pick = null; this.gifting = false;
    $('sheet').dataset.kind = m.id; $('sheet').hidden = false; $('sheetbody').scrollTop = 0;
    this.draw();
    if (this.o.focus) ($('sheetbody').querySelector('button.primary:not(:disabled)') || $('sheetclose')).focus({ preventScroll: true });
  }
  close() { $('sheet').hidden = true; $('sheetbody').textContent = ''; this.m = null; }
  head(k, t, tabs) {
    $('sheetkicker').textContent = k; $('sheettitle').textContent = t;
    $('tabs').replaceChildren(...(tabs || []).map(([id, l]) => { const b = btn(l, () => { this.tab = id; this.o.sfx('page'); $('sheetbody').scrollTop = 0; this.draw(); }); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(this.tab === id)); b.dataset.tab = id; return b; }));
  }
  draw() {
    const body = $('sheetbody'), keep = body.scrollTop, f = document.activeElement?.dataset?.k;
    body.replaceChildren(...[].concat(this[this.m.id](this.g.S, this.g)));
    body.scrollTop = keep;
    if (f) body.querySelector(`[data-k="${f}"]`)?.focus({ preventScroll: true });
  }

  // ------------------------------------------------------------ map
  map(S, g) {
    const can = R.canTravel(S.site);
    this.head(`Day ${S.day} · ${S.sup} supplies`, 'Map of Chult');
    const wrap = el('div', 'mapwrap'), cv = chart(); cv.setAttribute('aria-hidden', 'true'); wrap.append(cv);
    const here = R.inCity(S.site) || S.site === 'manor' || S.site === 'bay' ? 'harbor' : R.sitePos(S.site) === SITES.omu ? 'omu' : S.site;
    const dests = ['harbor', ...R.WILD.filter(k => S.known[k])];
    const name = k => (k === 'harbor' ? 'Port Nyanzaru' : SITES[k].t);
    const side = el('div', 'mapside');
    const choose = k => { this.pick = k; this.o.sfx('click'); this.draw(); };
    for (const k of dests) {
      const [x, y] = onChart(R.sitePos(k)), b = btn('', () => choose(k), 'pin' + (k === here ? ' here' : S.seen[k] ? ' seen' : '') + (k === this.pick ? ' pick' : '') + (k === 'omu' ? ' omu' : ''));
      b.style.left = x + '%'; b.style.top = y + '%'; b.setAttribute('aria-label', name(k)); b.title = name(k); b.dataset.pin = k; b.tabIndex = -1;
      b.append(el('i')); if (k === this.pick || k === here || k === 'omu') b.append(el('span', '', name(k)));
      wrap.append(b);
    }
    for (const p of this.o.peers()) { const [x, y] = onChart(R.sitePos(p.site)), d = el('i', 'peerpin'); d.style.left = x + '%'; d.style.top = y + '%'; d.style.background = '#' + peerColor(p.id).toString(16).padStart(6, '0'); d.title = p.name; wrap.append(d); }
    if (!can) side.append(dim('There is no road out from here.'));
    const info = k => { const d = R.legDays(S, k), l = SITES[k].lvl || 1; return { d, l, risk: l > S.lvl + 1 ? 'Dangerous' : l < S.lvl - 1 ? 'Easy' : 'Fair' }; };
    if (this.pick && can) {
      const k = this.pick, { d, l, risk } = info(k), card = el('div', 'dest');
      card.append(el('h3', '', name(k)));
      if (k === here) card.append(dim('You are here.'));
      else {
        card.append(dim(`${d} day${d > 1 ? 's' : ''} on the road · level ${l} · ${risk}${d > S.sup ? ' · not enough supplies' : ''}`));
        const go = btn('Travel', () => g.travel(k), 'primary'); go.id = 'travel'; card.append(go);
      }
      side.append(card);
    }
    if (R.inCity(S.site)) side.append(sec('Around the city', ...R.CITY.filter(c => c !== S.site).map(c => { const b = item(SITES[c].t, '', '›', () => g.travel(c)); b.dataset.go = c; return b; })));
    if (can && !R.inCity(S.site)) { const f = btn('Forage for a day', () => { g.forage(); this.o.sfx('item'); this.draw(); }); f.id = 'forage'; f.dataset.k = 'forage'; side.append(f); }
    const list = dests.filter(k => k !== here).sort((a, b) => (b === 'omu') - (a === 'omu') || (!!S.seen[a] - !!S.seen[b]) || R.legDays(S, a) - R.legDays(S, b));
    if (can) side.append(sec('Destinations', ...list.map(k => { const { d, l, risk } = info(k), b = item(name(k), `Level ${l} · ${risk}${S.seen[k] ? ' · visited' : ''}`, `${d}d`, () => { choose(k); $('sheetbody').scrollTop = 0; const ms = document.querySelector('.mapside'); if (ms) ms.scrollTop = 0; $('travel')?.focus({ preventScroll: true }); }, (k === this.pick ? 'pick ' : '') + (S.seen[k] ? 'seen ' : '') + (risk === 'Dangerous' ? 'risky' : '')); b.dataset.dest = k; b.dataset.k = k; return b; })));
    const unknown = R.WILD.filter(k => !S.known[k]).length;
    if (unknown) side.append(dim(`${unknown} places remain uncharted. Ask around and explore to find them.`));
    const box = el('div', 'mapbox'); box.append(wrap, side); return box;
  }

  // ------------------------------------------------------------ company
  party(S, g) {
    this.head(`Level ${S.lvl} · ${S.lvl < MAX_LEVEL ? `${S.xp} / ${XP[S.lvl + 1]} XP` : 'Master'}`, 'The company', [['company', 'Company'], ['bonds', 'Bonds'], ['pack', 'Pack'], ['journal', 'Journal']]);
    if (this.tab === 'company') {
      const out = [dim('Three companions fight beside you. The others still lend their skills on the road.')];
      for (const id of ['hero', ...PARTY]) {
        const m = R.member(S, id), c = CLASSES[m.cls], on = id === 'hero' || S.active.includes(id), card = el('div', 'member' + (on ? ' on' : ''));
        card.style.setProperty('--c', tint(id));
        const h = el('div', 'mh'); h.append(el('b', '', m.full || m.name), el('span', '', `${m.pr} · ${ANCESTRY[m.race].name} ${c.name}`));
        card.append(h, bar(R.hpOf(S, id) / R.maxHp(S, id), 'hp'), el('small', '', `${R.hpOf(S, id)}/${R.maxHp(S, id)} health · armour ${c.ac + R.boons(S).ac} · ${c.role}`));
        const kit = el('div', 'chips'); for (const a of R.kitOf(S, id)) { const s = el('span', '', ABIL[a].name); s.title = ABIL[a].d || ''; kit.append(s); } card.append(kit);
        card.append(el('small', '', 'Skilled in ' + c.skills.map(s => SKILLS[s][0]).join(', ')));
        if (id !== 'hero') {
          const b = btn(on ? 'In the vanguard ✓' : 'Bring along', () => {
            if (on) { if (S.active.length > 1) S.active = S.active.filter(q => q !== id); else return this.o.sfx('deny'); }
            else { S.active = [...S.active, id]; if (S.active.length > 3) S.active.shift(); }
            this.o.sfx('click'); this.draw();
          }, on ? 'on' : ''); b.dataset.k = id; b.setAttribute('aria-pressed', String(on)); card.append(b);
        }
        out.push(card);
      }
      return out;
    }
    if (this.tab === 'bonds') return PARTY.map(c => this.bondCard(S, c));
    if (this.tab === 'pack') {
      const out = [sec('Supplies', item(`${S.gold} gold`, `${S.sup} days of supplies · ${S.pot} healing potions${S.sick ? ' · feverish' : ''}`))];
      if (S.guide) out.push(sec('Guide', item(GUIDES[S.guide].name, GUIDES[S.guide].d)));
      if (S.allies.length) out.push(sec('Allies', ...S.allies.map(a => item(ALLIES[a].name, 'May fight beside you'))));
      if (S.cubes.length) out.push(sec(`Puzzle cubes ${S.cubes.length}/9`, item(S.cubes.map(c => GODS[c]?.name || 'The ninth cube').join(', '))));
      if (S.gods.length) out.push(sec('Trickster gods within you', ...S.gods.map(k => item(`${GODS[k].name}, the ${GODS[k].beast}`, `${GODS[k].creed}. ${GODS[k].d}`))));
      if (S.items.length) out.push(sec('Treasures', ...S.items.map(k => item(ITEMS[k].name, ITEMS[k].d))));
      if (S.charms.length) out.push(sec('Blessings', ...S.charms.map(k => item(CHARMS[k].name, CHARMS[k].d))));
      const gifts = Object.entries(S.gifts); if (gifts.length) out.push(sec('Gifts', ...gifts.map(([k, n]) => item(GIFTS[k][0], 'Give at camp', '×' + n))));
      return out;
    }
    const tr = Object.entries(S.traits).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => TRAITS[k]);
    const st = S.stats;
    const out = [sec('Your charge', el('p', '', R.goal(S)), dim(S.flags.cured ? 'The death curse is broken.' : S.day <= T.curseDays ? `Syndra has about ${T.curseDays - S.day} days left.` : 'More than 79 days have passed. The curse must still be ended.')),
      sec('The road so far', dim(`${Object.keys(S.seen).length} places visited · ${st.fights} battles won · ${st.passed} of ${st.checks} checks passed · ${st.miles} miles travelled`), ...(tr.length ? [dim('You are known as ' + tr.join(', ').toLowerCase() + '.')] : []))];
    const L = R.leads(S);
    if (L.length) out.splice(1, 0, sec('Errands and promises', ...L.map(l => item(l.title, l.d, l.done ? '✓' : '', null, l.done ? 'seen' : ''))));
    const log = sec('Recently heard');
    for (const l of g.heard.slice(-30).reverse()) {
      const e = el('div', 'entry' + (l.w === 'n' ? ' narr' : '')), d = el('div'); e.style.setProperty('--c', tint(l.w));
      if (nameOf(l)) d.append(el('b', '', nameOf(l))); d.append(l.t); e.append(d);
      if (this.o.canSay(l)) { const b = btn('▶', () => this.o.say(l)); b.setAttribute('aria-label', 'Listen again'); e.append(b); }
      log.append(e);
    }
    if (!g.heard.length) log.append(dim('Nothing yet this session.'));
    out.push(log); return out;
  }
  bondCard(S, c) {
    const C = COMPANIONS[c], card = el('div', 'member'); card.style.setProperty('--c', C.color);
    const h = el('div', 'mh'); h.append(el('b', '', C.full), el('span', '', `${C.pr} · ${C.who}`));
    card.append(h, el('p', '', C.bio), bar(S.bond[c] / 100, 'bond'), el('small', '', `${S.romance === c ? '♥ ' : ''}${R.bondName(S, c)} · ${S.bond[c]}/100`));
    card.append(el('small', S.bond[c] >= T.bondAssistAt ? 'got' : '', `${S.bond[c] >= T.bondAssistAt ? '✓' : `At ${T.bondAssistAt}:`} ${C.perk}`), el('small', S.bond[c] >= T.bondDevotedAt || S.romance === c ? 'got' : '', `${S.bond[c] >= T.bondDevotedAt || S.romance === c ? '✓' : `At ${T.bondDevotedAt}:`} Rally, inspiring the whole party in battle`));
    if (S.bond[c] >= 15) card.append(el('small', '', `Values ${C.likes.map(k => ({ kind: 'kindness', honest: 'honesty', bold: 'boldness', free: 'freedom', wise: 'wisdom', clever: 'cleverness', greedy: 'profit' }[k])).join(', ')}. Enjoys ${C.gifts.map(k => GIFTS[k][0].toLowerCase()).join(' and ')}.`));
    return card;
  }

  // ------------------------------------------------------------ camp
  companion(S, g) {
    const c = this.m.who, C = COMPANIONS[c]; this.head(`${C.pr} · ${R.bondName(S, c)}`, C.full);
    $('sheet').style.setProperty('--c', C.color);
    const out = [bar(S.bond[c] / 100, 'bond'), dim(C.who + '. ' + C.bio)];
    const talk = R.talkFor(S, c);
    if (talk) { const b = item(talk.endsWith('4') ? '♥ A quiet evening together' : 'Talk', 'Something is on their mind', '›', () => g.campTalk(c), 'primary'); b.id = 'camptalk'; out.push(b); }
    const free = S.camp && S.camp.left > 0 && !S.camp.did.includes(c);
    if (this.gifting) {
      out.push(sec('Choose a gift', ...Object.entries(S.gifts).map(([k, n]) => { const b = item(GIFTS[k][0], '', '×' + n, () => g.campAct(c, 'gift', k)); b.dataset.gift = k; return b; }), btn('Back', () => { this.gifting = false; this.draw(); })));
      return out;
    }
    const acts = [['meal', 'Share a meal', 'Cook together and mend a few scrapes'], ['train', 'Train together', 'Spar for a little experience'], ['stars', 'Watch the stars', 'A quiet hour away from the fire']];
    const list = sec(free ? `Spend time · ${S.camp.left} left tonight` : S.camp?.did.includes(c) ? 'You have shared this evening already' : 'The night is late');
    for (const [id, t, d] of acts) { const b = item(t, d, C.fav === id && S.bond[c] >= 15 ? '♥' : '›', () => g.campAct(c, id)); b.disabled = !free; b.dataset.act = id; list.append(b); }
    const has = Object.keys(S.gifts).length > 0, gb = item('Give a gift', has ? 'Something from your pack' : 'Gifts are sold in the Market Ward', '›', () => { this.gifting = true; this.draw(); }); gb.disabled = !free || !has; gb.dataset.act = 'gift'; list.append(gb);
    out.push(list);
    if (g.canAsk(c) && S.stage[c] >= 1) { const b = item('Ask whether there could be more between you', '', '›', () => g.ask(c)); b.id = 'campask'; out.push(b); }
    return out;
  }

  // ------------------------------------------------------------ trade and shrines
  shop(S, g) {
    this.head(`${S.gold} gold · ${S.sup} supplies · ${S.pot} potions`, this.m.arcane ? 'Arcane wares' : 'Outfitter');
    return R.wares(S, this.m.arcane).map(w => {
      const have = w.id.startsWith('gift:') && S.gifts[w.id.slice(5)];
      const b = item(w.name + (have ? ` (have ${have})` : ''), w.d, `${w.price} g`, () => { if (R.buy(S, w)) { this.o.sfx('coin'); this.o.changed(); this.draw(); } });
      b.disabled = S.gold < w.price; b.dataset.k = w.id; b.dataset.buy = w.id; return b;
    });
  }
  shrines(S, g) {
    this.head(`${S.cubes.length} of 9 cubes`, 'The nine shrines');
    const grid = el('div', 'shrines');
    for (const k of R.SHRINES) {
      const G = GODS[SITES[k].god], got = S.cubes.includes(SITES[k].god), b = item(G.name, `${G.beast} · ${G.creed}`, got ? '✓' : '›', () => { g.talk = null; g.travelDirect(k); }, got ? 'seen' : '');
      b.style.setProperty('--c', G.color); b.disabled = got || S.cubes.length >= 9; b.dataset.shrine = k; grid.append(b);
    }
    return S.cubes.length >= 8 && !S.cubes.includes('ninth') ? [dim('Someone has taken the last cube. Search beneath the palace.'), grid] : [grid];
  }
}

// ------------------------------------------------------------ character creation
const FIRST = ['Rowan', 'Ash', 'Kesi', 'Marlow', 'Zuri', 'Ember', 'Tavi', 'Sol', 'Imara', 'Wren', 'Juno', 'Kofi', 'Nyx', 'Ori', 'Lark', 'Amari'];
const pickOf = a => a[Math.floor(Math.random() * a.length)];
export class Creator {
  constructor(o) {
    this.o = o; this.tab = 'self';
    $('crandom').onclick = () => { this.random(); o.sfx('dice'); this.changed(true); };
    $('cgo').onclick = () => { this.hero.name = this.hero.name.trim() || 'Rowan'; o.done(this.hero, this.diff); };
  }
  open(hero, diff) { this.hero = JSON.parse(JSON.stringify(hero)); this.diff = diff; this.tab = 'self'; this.changed(true); }
  random() {
    const h = this.hero, g = pickOf(Object.keys(GENDERS));
    Object.assign(h, { name: pickOf(FIRST), gender: g, pr: GENDERS[g][1], race: pickOf(Object.keys(ANCESTRY)), cls: pickOf(Object.keys(CLASSES)) });
    h.look = { f: pickOf(Object.keys(LOOK.frames)), skin: Math.floor(Math.random() * 7), hair: pickOf(Object.keys(LOOK.hair)), hc: Math.floor(Math.random() * LOOK.hc.length), dye: Math.floor(Math.random() * LOOK.dye.length), shape: pickOf(Object.keys(LOOK.shape)), beard: Math.random() < 0.3 ? pickOf(Object.keys(LOOK.beard)) : '', extra: Math.random() < 0.5 ? pickOf(Object.keys(LOOK.extra)) : '' };
  }
  changed(redraw = true) {
    const h = this.hero;
    $('csum').textContent = `${h.name || 'Rowan'} (${h.pr}) · ${ANCESTRY[h.race].name} ${CLASSES[h.cls].name}`;
    if (redraw) this.draw();
    this.o.preview(h);
  }
  chips(label, opts, get, set, key) {
    const box = el('div', 'pick'); box.setAttribute('role', 'radiogroup'); box.setAttribute('aria-label', label);
    for (const [v, t] of opts) { const b = btn(t, () => { set(v); this.o.sfx('click'); this.changed(); }); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(get() === v)); b.dataset.k = key + ':' + v; box.append(b); }
    return sec(label, box);
  }
  swatches(label, cols, get, set, key) {
    const box = el('div', 'pick sw'); box.setAttribute('role', 'radiogroup'); box.setAttribute('aria-label', label);
    cols.forEach((c, i) => { const b = btn('', () => { set(i); this.o.sfx('click'); this.changed(); }); b.style.background = Array.isArray(c) ? `linear-gradient(135deg, ${c[0]} 55%, ${c[2]} 55%)` : c; b.setAttribute('role', 'radio'); b.setAttribute('aria-label', `${label} ${i + 1}`); b.setAttribute('aria-checked', String(get() % cols.length === i)); b.dataset.k = key + ':' + i; box.append(b); });
    return sec(label, box);
  }
  draw() {
    const h = this.hero, L = h.look, body = $('cbody'), keep = body.scrollTop, f = document.activeElement?.dataset?.k;
    $('ctabs').replaceChildren(...[['self', 'Identity'], ['calling', 'Calling'], ['look', 'Appearance'], ['road', 'Challenge']].map(([id, t]) => { const b = btn(t, () => { this.tab = id; this.o.sfx('page'); body.scrollTop = 0; this.draw(); body.scrollTop = 0; }); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(this.tab === id)); b.dataset.tab = id; return b; }));
    const out = [];
    if (this.tab === 'self') {
      const inp = el('input'); inp.id = 'heroname'; inp.value = h.name; inp.maxLength = 18; inp.autocomplete = 'off'; inp.spellcheck = false; inp.setAttribute('aria-label', 'Name');
      inp.oninput = () => { h.name = inp.value.replace(/[<>]/g, ''); this.changed(false); }; inp.onkeydown = e => { if (e.key === 'Enter') inp.blur(); };
      const row = el('div', 'row'); row.append(inp, btn('🎲', () => { h.name = pickOf(FIRST); this.changed(); })); row.lastChild.setAttribute('aria-label', 'Random name');
      out.push(sec('Name', row), this.chips('Gender', Object.entries(GENDERS).map(([k, v]) => [k, v[0]]), () => h.gender, v => { if (h.pr === GENDERS[h.gender][1]) h.pr = GENDERS[v][1]; h.gender = v; }, 'gender'),
        this.chips('Pronouns', PRONOUNS.map(p => [p, p]), () => h.pr, v => { h.pr = v; }, 'pr'));
      const open = PARTY.filter(c => R.canLove({ hero: h }, c));
      out.push(dim(`Every companion can become a close friend. Open to romance with you: ${open.map(c => COMPANIONS[c].name).join(', ')}. Romance is always optional.`));
    } else if (this.tab === 'calling') {
      const c = CLASSES[h.cls], kit = el('div', 'kitlist');
      c.kit.forEach((a, i) => kit.append(item(ABIL[a].name, ABIL[a].d || '', KIT_LEVEL[i] > 1 ? `Lv ${KIT_LEVEL[i]}` : '')));
      out.push(this.chips('Class', Object.entries(CLASSES).map(([k, v]) => [k, v.name]), () => h.cls, v => { h.cls = v; }, 'cls'),
        sec(`${c.name} · ${c.role}`, el('p', '', c.d), dim(`Skilled in ${c.skills.map(s => SKILLS[s][0]).join(', ')}.`), kit),
        this.chips('Ancestry', Object.entries(ANCESTRY).map(([k, v]) => [k, v.name]), () => h.race, v => { h.race = v; }, 'race'), dim(ANCESTRY[h.race].d));
    } else if (this.tab === 'look') {
      const beastly = h.race === 'tabaxi' || h.race === 'dragonborn', E = o => Object.entries(o);
      out.push(this.chips('Build', E(LOOK.frames), () => L.f, v => { L.f = v; }, 'f'), this.swatches(beastly ? (h.race === 'tabaxi' ? 'Fur' : 'Scales') : 'Skin', LOOK.odd[h.race] || LOOK.skin, () => L.skin, v => { L.skin = v; }, 'skin'));
      if (!beastly) out.push(this.chips('Face', E(LOOK.shape), () => L.shape, v => { L.shape = v; }, 'shape'), this.chips('Hair', E(LOOK.hair), () => L.hair, v => { L.hair = v; }, 'hair'), this.swatches('Hair colour', LOOK.hc, () => L.hc, v => { L.hc = v; }, 'hc'), this.chips('Facial hair', E(LOOK.beard), () => L.beard, v => { L.beard = v; }, 'beard'));
      out.push(this.swatches('Colours', LOOK.dye, () => L.dye, v => { L.dye = v; }, 'dye'), this.chips('Adornment', E(LOOK.extra).filter(([k]) => !beastly || ['', 'cape', 'shortcape', 'circlet'].includes(k)), () => L.extra, v => { L.extra = v; }, 'extra'));
    } else {
      const D = { story: 'Gentler foes, kinder dice and easier challenges. For the tale and the company.', normal: 'A fair fight through a dangerous jungle.', hard: 'Tougher foes and harder odds, as the old tomb intended.' };
      out.push(sec('Difficulty', ...Object.entries(DIFFICULTY).map(([k, d]) => { const b = item(d.name, D[k], this.diff === k ? '✓' : '', () => { this.diff = k; this.o.sfx('click'); this.draw(); }, this.diff === k ? 'pick' : ''); b.dataset.k = 'd' + k; return b; }), dim('You can change this at any time in Settings.')));
    }
    body.replaceChildren(...out); body.scrollTop = keep;
    if (f) [...body.querySelectorAll('[data-k]')].find(b => b.dataset.k === f)?.focus({ preventScroll: true });
  }
}
