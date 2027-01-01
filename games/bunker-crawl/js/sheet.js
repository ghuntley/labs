// The survivor sheet: gear, attributes, talents, crafting, companions, camp and codex.
import { h, ic, btn, fmt, pct, mods, cost, wallet } from './dom.js';
import * as H from './hero.js';
import { T, xpFor } from './tuning.js';
import { CLASSES, NODES, resolveSkill } from './classes.js';
import { ATTRS, ATTR_INFO, STATS, POWERS, ELEMENTS, STATUS, fmtStat } from './stats.js';
import { SLOTS, SLOT_NAMES, RARITY, SETS, item, gemInfo, gemMods, upgradeCost, rerollCost, salvageValue, reforgeCost, rollRarity } from './loot.js';
import { ORIGINS, QUIRKS, LOOK, LOOK_KEYS, PETS, PET_TRAITS, PET_MAX, IMPLANTS, IMPLANT_SLOTS, IMPLANT_COST, BREW_BASES, BREW_ADDS, CAMP, CAMP_MAX, campCost, NAMES, EPITHETS } from './content.js';
import { ENEMIES, LORE, STRATA, FOE } from './bestiary.js';
import { rng } from './util.js';

export const TABS = [
  ['gear', 'Gear', 'bag'], ['stats', 'Stats', 'person'], ['skills', 'Skills', 'tree'], ['forge', 'Forge', 'anvil'],
  ['pet', 'Companion', 'paw'], ['mods', 'Implants', 'chip'], ['brew', 'Brew', 'alchemist'],
  ['camp', 'Camp', 'tent', 1], ['shop', 'Market', 'shop', 1], ['look', 'Look', 'mirror', 1], ['codex', 'Codex', 'book'],
];
const slotIcon = s => (s === 'trinket2' ? 'trinket' : s);
export const epithet = hero => EPITHETS[(hero.name + hero.cls * 3) % EPITHETS.length];

const KIND = { arc: 'Melee', bolt: 'Projectile', lob: 'Thrown', nova: 'Burst', zone: 'Ground area', rain: 'Barrage', chain: 'Chain', dash: 'Dash', leap: 'Leap', whirl: 'Spin', cone: 'Channeled cone', beam: 'Channeled beam', summon: 'Summon', buff: 'Buff', orbit: 'Orbit', trap: 'Trap' };
export function skillFacts(sk, s) {
  const out = [KIND[sk.kind], ELEMENTS[sk.el].name];
  if (sk.dmg) out.push(`${Math.round(sk.dmg * 100)}% dmg${sk.tick ? '/tick' : sk.kind === 'summon' ? '/hit' : ''}`);
  if (sk.n > 1) out.push(`×${sk.n}`);
  if (sk.cost) out.push(`${Math.round(sk.cost * (1 - (s?.thrift || 0)))} Moxie`);
  if (sk.cd) out.push(`${(sk.cd * (1 - (s?.cdr || 0))).toFixed(1)}s cooldown`);
  if (sk.dur) out.push(`${+sk.dur.toFixed(1)}s`);
  if (sk.st && STATUS[sk.st]) out.push(STATUS[sk.st].name);
  return h('p.facts', out.map(t => h('span', t)));
}
export const skillIcon = (sk, cls = '') => h('span.skic' + cls, { style: `--c:${ELEMENTS[sk.el].color}` }, ic(sk.icon));

// Appearance editor shared by creation and the mirror.
export function lookEditor(look, onChange) {
  return h('div.looks', LOOK_KEYS.map(k => {
    const L = LOOK[k], n = L.opts.length, colour = L.opts[0][0] === '#';
    if (colour) return h('div.look', h('span.lbl', L.name), h('div.swatches', { role: 'group', 'aria-label': L.name }, L.opts.map((c, i) =>
      btn(look[k] === i ? ic('check') : '', () => onChange(k, i), { c: 'swatch', pressed: look[k] === i, aria: `${L.name} ${i + 1}`, style: `--c:${c}` }))));
    const go = d => onChange(k, (look[k] + d + n) % n);
    return h('div.look.stepper', { data: { look: k } }, h('span.lbl', L.name),
      h('div.step', btn('', () => go(-1), { i: 'left', c: 'sq', aria: `Previous ${L.name}` }), h('output', L.opts[look[k]]), btn('', () => go(1), { i: 'right', c: 'sq', aria: `Next ${L.name}` })));
  }));
}
export const card = (title, desc, extra, o = {}) => h(o.on ? 'button.card' : 'div.card', { type: o.on ? 'button' : null, on: o.on, cls: (o.sel ? 'sel ' : '') + (o.c || ''), 'aria-pressed': o.on && o.sel !== undefined ? String(!!o.sel) : null, disabled: o.off, style: o.color ? `--c:${o.color}` : null, data: o.data },
  o.i ? h('span.cic', ic(o.i)) : null, h('span.cbody', h('b', title), o.sub ? h('em', o.sub) : null, desc ? h('span.desc', desc) : null, extra));

export function itemCard(code, hero, s, o = {}) {
  const it = item(code), R = RARITY[it.r];
  const main = it.imp.dmg ? ['Damage', it.imp.dmg] : it.imp.armor ? ['Armour', it.imp.armor] : null;
  const S = it.set >= 0 ? SETS[it.set] : null, have = S ? s?.sets[it.set] || 0 : 0;
  return h('div.item', { style: `--c:${R.color}` },
    o.tag ? h('small.tag', o.tag) : null,
    h('header', h('span.iic', ic(slotIcon(it.slot))), h('div', h('b.iname', it.name + (it.up ? ` +${it.up}` : '')), h('small', `${R.mark} ${R.name} ${SLOT_NAMES[it.slot]} · ${it.base}`))),
    h('div.imain', main ? h('span', h('b', main[1]), ' ' + main[0]) : null, h('span', `Item level ${it.ilvl}`), h('span', `Score ${it.score}`)),
    h('ul.mods',
      Object.entries(it.imp).filter(([k]) => k !== 'dmg' && k !== 'armor').map(([k, v]) => h('li.imp', fmtStat(k, v))),
      it.affixes.map(([k, v, ex], i) => h('li' + (ex ? '.exo' : '') + (code[8] && code[7] === i ? '.rolled' : ''), (ex ? '✦ ' : '') + fmtStat(k, v), o.affix ? o.affix(i, it) : null))),
    it.power ? h('p.power', h('b', `★ ${POWERS[it.power].name}: `), POWERS[it.power].desc) : null,
    S ? h('div.set', h('b', `❂ ${S.name} (${have}/4)`), h('small', Object.values(S.pieces).join(' · ')),
      h('p' + (have >= 2 ? '.on' : ''), '(2) ' + Object.entries(S.two).map(([k, v]) => fmtStat(k, v)).join(', ')),
      h('p' + (have >= 4 ? '.on' : ''), `(4) ${POWERS[S.four].desc} ${Object.entries(S.fourMods).map(([k, v]) => fmtStat(k, v)).join(', ')}`)) : null,
    it.sockets ? h('ul.sockets', Array.from({ length: it.sockets }, (_, i) => { const g = it.gems[i]; return h('li', { style: g ? `--g:${gemInfo(g).color}` : null }, ic('gem'), g ? `${gemInfo(g).name}: ${Object.entries(gemMods(g, it.slot)).map(([k, v]) => fmtStat(k, v)).join(', ')}` : 'Empty socket'); })) : null,
    it.flavor ? h('p.flavor', `“${it.flavor}”`) : null);
}

// What equipping this would change.
export function delta(hero, code, s) {
  const it = item(code), slot = H.slotFor(hero, it);
  const n = H.derive({ ...hero, gear: { ...hero.gear, [slot]: code } });
  const row = (label, a, b) => { const d = b - a; return h('span' + (d > 0 ? '.pos' : d < 0 ? '.neg' : ''), `${d > 0 ? '▲ +' : d < 0 ? '▼ −' : '= '}${fmt(Math.abs(d))} ${label}`); };
  return h('p.delta', row('damage', s.dps, n.dps), row('toughness', s.toughness, n.toughness));
}

export class Sheet {
  // app: { hero, changed(), sound(n), toast(s), inCamp, built(i), shop }
  constructor(root, app) {
    this.root = root; this.app = app; this.tab = 'gear'; this.sel = null; this.node = null; this.branch = 0; this.filter = 'all'; this.page = 'foes'; this.arm = null; this.undo = null;
    this.tabs = h('nav.tabs', { 'aria-label': 'Survivor' });
    this.body = h('div.scroll.sbody');
    this.head = h('header.shead');
    this.foot = h('div.detail');
    root.replaceChildren(this.head, this.tabs, h('div.smain', this.body, this.foot));
  }
  get hero() { return this.app.hero; }
  open(tab) { if (tab) this.tab = tab; this.sel = null; this.arm = null; this.undo = null; this.render(true); }
  act(ok, snd = 'click', msg) {
    if (ok) { this.app.sound(snd); this.app.changed(); if (msg) this.app.toast(msg); } else this.app.sound('refuse');
    this.arm = null; this.render(); return ok;
  }
  pick(fn) { fn(); this.arm = null; this.app.sound('click'); this.render(); }
  // Destructive actions ask for a second tap.
  sure(key, label, fn, o = {}) { return btn(this.arm === key ? 'Tap again to confirm' : label, () => { if (this.arm === key) { this.arm = null; fn(); } else { this.arm = key; this.app.sound('click'); this.render(); } }, { ...o, c: (o.c || '') + (this.arm === key ? ' warn' : '') }); }

  render(top) {
    const hero = this.hero, s = this.s = H.derive(hero), C = CLASSES[hero.cls];
    const tabs = TABS.filter(t => !t[3] || this.app.inCamp);
    if (!tabs.some(t => t[0] === this.tab)) this.tab = 'gear';
    const keep = this.body.scrollTop, keepF = this.foot.scrollTop, focus = document.activeElement?.dataset?.k;
    const badge = { stats: H.attrFree(hero), skills: H.skillFree(hero), gear: hero.bag.filter(c => H.compare(hero, c) > 0).length, pet: H.petTraitSlots(hero.petLv) - hero.petTraits.length };
    this.head.replaceChildren(h('div.who', { style: `--c:${C.color}` }, ic(C.id), h('div', h('b', `${H.heroName(hero)} ${epithet(hero)}`), h('small', `Level ${hero.lv} ${C.name}`))), wallet(hero), btn('', () => this.app.closeSheet(), { i: 'close', c: 'sq', id: 'sheetClose', aria: 'Close' }));
    const tl = this.tabs.scrollLeft;
    this.tabs.replaceChildren(...tabs.map(([id, name, i]) => { const b = btn(h('span', name), () => { this.app.sound('click'); this.tab = id; this.sel = null; this.arm = null; this.render(true); }, { i, c: 'tab' + (id === this.tab ? ' on' : ''), pressed: id === this.tab, data: { tab: id, k: 't' + id } }); if (badge[id] > 0) b.append(h('i.badge', badge[id])); return b; }));
    this.tabs.scrollLeft = tl;
    if (top) this.tabs.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    this.detail = null;
    const content = this[this.tab](hero, s);
    this.body.replaceChildren(...[content].flat(9).filter(Boolean));
    this.foot.replaceChildren(...[this.detail || []].flat(9).filter(Boolean));
    this.root.dataset.tab = this.tab; this.root.classList.toggle('has-detail', !!this.detail);
    Object.assign(this.root.dataset, { free: H.skillFree(hero), attr: H.attrFree(hero), bag: hero.bag.length });
    this.body.scrollTop = top ? 0 : keep; this.foot.scrollTop = top || this.lastSel !== this.selKey ? 0 : keepF; this.lastSel = this.selKey;
    if (focus) this.root.querySelector(`[data-k="${focus}"]`)?.focus({ preventScroll: true });
  }
  closeDetail() { return btn('', () => this.pick(() => { this.sel = null; this.node = null; }), { i: 'close', c: 'sq dclose', aria: 'Close details' }); }

  cell(code, ref, o = {}) {
    const it = code && item(code), slot = typeof ref === 'string' ? ref : it.slot;
    const up = it && typeof ref === 'number' && !o.plain && H.compare(this.hero, code) > 0;
    return h('button.cell' + (this.sel === ref ? '.sel' : '') + (it ? '' : '.empty') + (it && it.r >= 3 ? '.hi' : ''), { type: 'button', style: it ? `--c:${RARITY[it.r].color}` : null, disabled: !it, 'aria-label': it ? `${it.name}, ${RARITY[it.r].name} ${SLOT_NAMES[slot]}${up ? ', upgrade' : ''}` : `Empty ${SLOT_NAMES[slot]}`, data: { ref: String(ref), k: 'c' + ref }, on: () => this.pick(() => { this.sel = this.sel === ref ? null : ref; this.selKey = ref; }) },
      ic(slotIcon(slot)), it && it.r ? h('i.mark', RARITY[it.r].mark) : null, it?.up ? h('i.upg', '+' + it.up) : null, up ? h('i.better', '▲') : null, typeof ref === 'string' ? h('small', SLOT_NAMES[slot]) : null);
  }
  doll(hero) { return h('div.doll', SLOTS.map(s => this.cell(hero.gear[s], s))); }
  summary(s) { return h('div.summary', [['Damage', fmt(s.dps)], ['Toughness', fmt(s.toughness)], ['Health', fmt(s.maxHp)], ['Armour', fmt(s.armor)]].map(([k, v]) => h('div', h('b', v), h('small', k)))); }

  // ---------- gear ----------
  gear(hero, s) {
    const groups = { all: null, arms: ['weapon', 'offhand'], armour: ['head', 'body', 'hands', 'feet', 'back'], trinkets: ['trinket', 'charm'] };
    const list = hero.bag.map((c, i) => [c, i]).filter(([c]) => !groups[this.filter] || groups[this.filter].includes(item(c).slot)).sort((a, b) => b[0][2] - a[0][2] || item(b[0]).score - item(a[0]).score);
    const code = this.sel != null && H.getRef(hero, this.sel);
    if (code) {
      const it = item(code), inBag = typeof this.sel === 'number', cur = inBag && hero.gear[H.slotFor(hero, it)], ref = this.sel, sv = salvageValue(it);
      const drop = (fn, snd) => { const snap = H.pack(hero); if (fn()) { this.undo = { snap, name: it.name }; this.sel = null; this.act(true, snd); } };
      const risky = (key, label, fn, o) => (it.r >= 3 ? this.sure(key, label, fn, o) : btn(label, fn, o));
      this.detail = [this.closeDetail(), itemCard(code, hero, s, { tag: inBag ? null : 'Equipped' }), inBag ? delta(hero, code, s) : null,
        h('div.row.acts',
          inBag ? btn('Equip', () => { const sl = H.slotFor(hero, it); this.undo = null; if (H.equip(hero, ref)) { this.sel = sl; this.act(true, 'equip'); } }, { c: 'primary', id: 'equip' }) : btn('Unequip', () => { if (H.unequip(hero, ref)) { this.sel = hero.bag.length - 1; this.undo = null; this.act(true, 'equip'); } else this.act(false); }),
          inBag && it.slot === 'trinket' && hero.gear.trinket && hero.gear.trinket2 ? btn('Equip in other slot', () => { const sl = H.slotFor(hero, it) === 'trinket' ? 'trinket2' : 'trinket'; H.equip(hero, ref, sl); this.sel = sl; this.act(true, 'equip'); }) : null,
          btn('Forge', () => this.pick(() => { this.tab = 'forge'; }), { i: 'anvil' }),
          inBag ? risky('salv', ['Salvage ', cost(sv)], () => drop(() => H.salvage(hero, ref), 'craft'), { id: 'salvage' }) : null,
          inBag ? risky('sell', ['Sell ', cost({ scrip: H.sellPrice(it) })], () => drop(() => H.sell(hero, ref), 'buy')) : null),
        cur ? itemCard(cur, hero, s, { tag: 'Currently equipped' }) : null];
    }
    const ups = hero.bag.some(c => H.compare(hero, c) > 0);
    return [this.summary(s), this.doll(hero),
      h('div.bar', h('h3', `Bag ${hero.bag.length}/${T.loot.bagSize}`),
        btn('Equip best', () => { let n = 0; for (let k = 0; k < 30; k++) { let bi = -1, bd = 0; hero.bag.forEach((c, i) => { const d = H.compare(hero, c); if (d > bd) { bd = d; bi = i; } }); if (bi < 0) break; H.equip(hero, bi); n++; } this.sel = null; this.undo = null; this.act(n, 'equip', `Equipped ${n} upgrade${n > 1 ? 's' : ''}`); }, { off: !ups, id: 'equipBest', i: 'up' }),
        btn('Scrap junk', () => { const snap = H.pack(hero), n = H.salvageJunk(hero, 1); if (n) this.undo = { snap, name: `${n} items` }; this.sel = null; this.act(n, 'craft', n ? `Salvaged ${n} items` : ''); if (!n) this.app.toast('No spare Junk or Salvaged gear to scrap.'); })),
      this.undo ? h('p.undo', `Removed ${this.undo.name}. `, btn('Undo', () => { const u = H.unpack(this.undo.snap); for (const k of ['bag', 'gems', 'scrip', 'scrap', 'gilt']) hero[k] = u[k]; this.undo = null; this.sel = null; this.act(true, 'back'); })) : null,
      h('div.chips', Object.keys(groups).map(g => btn(g[0].toUpperCase() + g.slice(1), () => this.pick(() => (this.filter = g)), { c: 'chip', pressed: this.filter === g }))),
      list.length ? h('div.grid', list.map(([c, i]) => this.cell(c, i))) : h('p.empty-note', hero.bag.length ? 'Nothing of that kind in your bag.' : 'Your bag is empty. The bunker is full of things nobody will miss.')];
  }

  // ---------- stats ----------
  stats(hero, s) {
    const C = CLASSES[hero.cls], free = H.attrFree(hero);
    const line = (k, v) => h('div.kv', h('span', k), h('b', v));
    const shown = new Set([...ATTRS, 'allAttr', 'dmg', 'hp', 'hpPct', 'armor', 'armorPct', 'dmgPct', 'atkSpd', 'crit', 'critDmg', 'cdr', 'dr', 'evade', 'moxie', 'moveSpd', 'dodgeCh', 'flaskCh', 'melee', 'ranged', 'elem', 'minion', 'find']);
    const extra = Object.keys(STATS).filter(k => !shown.has(k) && Math.abs(s[k] || 0) > 1e-6);
    return [this.summary(s),
      h('div.xp', h('i', { style: `width:${hero.lv >= T.hero.maxLevel ? 100 : (hero.xp / xpFor(hero.lv)) * 100}%` }), h('span', hero.lv >= T.hero.maxLevel ? 'Maximum level' : `${fmt(hero.xp)} / ${fmt(xpFor(hero.lv))} experience`)),
      h('div.bar', h('h3', `Attributes · ${free} to spend`), btn('Auto-assign', () => this.act((H.autoBuild(hero, this.branch % 3), true), 'learn'), { off: !free && !H.skillFree(hero), id: 'autoBuild' }), this.sure('respec', 'Reset build', () => { H.respec(hero); this.act(true, 'back', 'Attributes and talents refunded.'); })),
      h('div.attrs', ATTRS.map(a => h('div.attr' + (a === C.attr ? '.main' : ''), h('div', h('b', ATTR_INFO[a].name, a === C.attr ? h('em', ' favoured') : null), h('small', ATTR_INFO[a].desc)), h('output', Math.round(s[a])),
        btn('', () => this.act(H.spendAttr(hero, a, -1), 'back'), { i: 'minus', c: 'sq', off: !hero.attr[a], aria: `Less ${a}`, data: { k: a + '-' } }),
        btn('', () => this.act(H.spendAttr(hero, a, 1), 'learn'), { i: 'plus', c: 'sq', off: !free, aria: `More ${a}`, data: { k: a + '+', attr: a } }),
        btn('+5', () => this.act(H.spendAttr(hero, a, 5), 'learn'), { c: 'sq', off: free < 5, aria: `Five more ${a}`, data: { k: a + '5' } })))),
      h('h3', 'Offence'), h('div.kvs', line('Base power', fmt(s.power)), line('Bonus damage', pct(s.dmgPct)), line('Melee', pct(s.melee)), line('Ranged', pct(s.ranged)), line('Elemental', pct(s.elem)), line('Minions', pct(s.minion)), line('Attack speed', pct(s.atkSpd)), line('Critical chance', pct(s.crit)), line('Critical damage', pct(s.critDmg)), line('Cooldown recovery', pct(s.cdr))),
      h('h3', 'Defence & utility'), h('div.kvs', line('Health', fmt(s.maxHp)), line('Armour mitigation', pct(s.mitigation)), line('Damage reduction', pct(s.dr)), line('Evasion', pct(s.evade)), line('Moxie', fmt(s.maxMoxie)), line('Move speed', pct(1 + s.moveSpd)), line('Dodge charges', s.dodges), line('Flask charges', s.flasks), line('Loot quality', pct(s.find))),
      extra.length ? [h('h3', 'Other bonuses'), mods(Object.fromEntries(extra.map(k => [k, s[k]])))] : null,
      h('h3', 'Powers'), s.powers.size ? h('div.cards', [...s.powers].map(p => card(POWERS[p].name, POWERS[p].desc, null, { i: 'flare', color: '#ff8a2a' }))) : h('p.empty-note', 'Keystones, implants, sets and One-Percent gear grant rule-bending powers.'),
      h('h3', 'Background'), h('div.cards', card(C.name, C.perkText || C.blurb, null, { i: C.id, color: C.color, sub: C.role }), card(ORIGINS[hero.origin].name, ORIGINS[hero.origin].desc, mods(ORIGINS[hero.origin].mods), { sub: 'Former life' }), hero.quirks.map(q => card(QUIRKS[q].name, QUIRKS[q].desc, mods(QUIRKS[q].mods), { sub: 'Quirk' })))];
  }

  // ---------- skills ----------
  skills(hero, s) {
    const br = H.branchesOf(hero), b = br[this.branch] || br[0], free = H.skillFree(hero), C = CLASSES[hero.cls];
    const node = n => {
      const r = hero.talents[n.id] || 0, why = H.canLearn(hero, n.id), locked = !r && why && why !== 'No points left';
      return h('button.node' + (r ? '.has' : '') + (locked ? '.locked' : '') + (!why ? '.can' : '') + (n.key ? '.key' : n.kind ? '.active' : '') + (this.node === n.id ? '.sel' : ''), { type: 'button', data: { node: n.id, k: 'n' + n.id }, on: () => this.pick(() => { this.node = n.id; this.selKey = n.id; }) },
        n.kind ? skillIcon(resolveSkill(n.id, 1, hero.mods[n.id] ?? -1)) : h('span.skic', ic(n.key ? 'key' : locked ? 'lock' : 'passive')),
        h('span.nname', n.name, hero.mods[n.id] !== undefined ? h('small', n.mods[hero.mods[n.id]].name) : null), h('span.rank', `${r}/${n.max}`));
    };
    const n = NODES[this.node];
    if (n && (n.cls < 0 || n.cls === hero.cls)) {
      const r = hero.talents[n.id] || 0, why = H.canLearn(hero, n.id);
      const sk = n.kind && resolveSkill(n.id, Math.max(1, r) + (r ? s.ranks : 0), hero.mods[n.id] ?? -1);
      this.detail = [this.closeDetail(),
        h('div.ndetail', h('header', n.kind ? skillIcon(sk, '.big') : h('span.skic.big', ic(n.key ? 'key' : 'passive')), h('div', h('b', n.name), h('small', `${n.key ? 'Keystone' : n.kind ? 'Active skill' : 'Passive'} · rank ${r}/${n.max}`))),
          h('p', n.desc), sk ? skillFacts(sk, s) : null,
          !n.kind && r && Object.keys(n.per).length ? [h('small.tag', 'Now'), mods(n.per, r)] : null,
          n.kind ? h('p.muted', 'Each rank adds 14% damage and 10% to buffs and minion health.') : null),
        h('div.row.acts', btn(r ? 'Rank up' : 'Learn', () => this.act(H.learn(hero, n.id), 'learn'), { c: 'primary', i: 'plus', off: !!why, id: 'learn', data: { k: 'learn' } }), btn('Refund', () => { if (!this.act(H.forget(hero, n.id), 'back')) this.app.toast('Refund the deeper talents in this branch first.'); }, { i: 'minus', off: !r, data: { k: 'forget' } })),
        why && why !== 'Mastered' ? h('p.why', why) : null,
        n.kind ? [h('h4', 'Action bar slot'), h('div.slots', hero.bar.map((id, i) => btn(id ? [skillIcon(NODES[id]), h('small', i + 1)] : h('small', i + 1), () => this.act(H.equipSkill(hero, n.id, i), 'equip'), { c: 'slot', pressed: id === n.id, off: !r, aria: `Slot ${i + 1}${id ? ': ' + NODES[id].name : ''}` }))),
          h('h4', r >= T.hero.modRank ? 'Mutator · choose one' : `Mutators · unlock at rank ${T.hero.modRank}`),
          h('div.cards.one', n.mods.map((m, i) => card(m.name, m.desc, null, { sel: hero.mods[n.id] === i, off: r < T.hero.modRank, on: () => this.act(H.setMod(hero, n.id, hero.mods[n.id] === i ? -1 : i), 'learn'), data: { mod: i } })))] : null];
    }
    const tiers = [...new Set(H.branchNodes(b).map(H.tierReq))].sort((x, y) => x - y);
    return [
      h('div.bar', h('h3#skillPts', `${free} skill point${free === 1 ? '' : 's'}`), btn('Auto-assign', () => this.act((H.autoBuild(hero, this.branch % 3), true), 'learn'), { off: !free && !H.attrFree(hero), id: 'autoBuild' }), this.sure('respec', 'Reset build', () => { H.respec(hero); this.act(true, 'back', 'Attributes and talents refunded.'); })),
      h('div.loadout', h('div.lo', skillIcon(C.basic), h('small', C.basic.name)), hero.bar.map((id, i) => h('button.lo', { type: 'button', on: () => id && this.pick(() => { this.node = id; this.selKey = id; this.branch = NODES[id].bi; }), 'aria-label': id ? NODES[id].name : `Empty slot ${i + 1}` }, id ? skillIcon(s.skills[i]) : h('span.skic.none', i + 1), h('small', id ? NODES[id].name : 'Empty')))),
      h('div.chips', br.map((x, i) => btn(`${x.name} · ${H.branchSpent(hero, x)}`, () => this.pick(() => (this.branch = i)), { c: 'chip', pressed: i === this.branch, data: { branch: i } }))),
      h('div.tree', { style: `--c:${this.branch === 3 ? '#c8b8a0' : C.color}` }, tiers.map(t => h('div.tier', h('small.tierlbl', t ? `${t} point${t > 1 ? 's' : ''} above` : 'Open'), h('div.nodes', H.branchNodes(b).filter(x => H.tierReq(x) === t).map(node))))),
      h('p.muted', 'Refunds and resets are free. One class keystone at a time; the Street Smarts keystone stacks with it.')];
  }

  // ---------- forge ----------
  forge(hero, s) {
    const code = this.sel != null && H.getRef(hero, this.sel), ref = this.sel;
    const gems = Object.keys(hero.gems).map(Number).sort((a, b) => a - b);
    if (code) {
      const it = item(code), cap = H.upgradeCap(hero), uc = upgradeCost(it), rc = rerollCost(it), fc = reforgeCost(it);
      const canRoll = i => i >= it.fixed && !it.affixes[i][2] && (!code[8] || code[7] === i);
      this.detail = [this.closeDetail(), itemCard(code, hero, s, { affix: i => (canRoll(i) ? btn('Reroll', () => this.act(H.reroll(hero, ref, i), 'craft'), { c: 'mini', off: !H.afford(hero, rc), data: { k: 'rr' + i } }) : null) }),
        it.affixes.length ? h('p.muted', 'Reroll one affix per item: ', cost(rc, hero)) : null,
        h('div.row.acts',
          btn(it.up >= cap ? (cap < T.loot.maxUpgrade ? `Cap +${cap} · upgrade Workbench` : 'Fully upgraded') : [`Upgrade to +${it.up + 1} `, cost(uc, hero)], () => this.act(H.upgrade(hero, ref), 'craft'), { c: 'primary', off: it.up >= cap || !H.afford(hero, uc), id: 'upgrade', data: { k: 'upg' } }),
          it.r < 3 ? btn([`Reforge to ${RARITY[it.r + 1].name} `, cost(fc, hero)], () => this.act(H.reforge(hero, ref), 'rare'), { off: !H.afford(hero, fc) }) : null),
        it.sockets ? [h('h4', 'Sockets'), Array.from({ length: it.sockets }, (_, i) => h('div.sockrow', h('small', `Socket ${i + 1}`),
          it.gems[i] ? btn(`Remove ${gemInfo(it.gems[i]).name}`, () => this.act(H.socket(hero, ref, i, 0), 'back'), { i: 'gem' })
            : gems.length ? h('div.cards.one', gems.map(g => card(gemInfo(g).name, null, mods(gemMods(g, it.slot)), { i: 'gem', color: gemInfo(g).color, on: () => this.act(H.socket(hero, ref, i, g), 'equip') }))) : h('p.muted', 'No trinkets to socket. Elites and chests drop them.')))] : h('p.muted', 'This item has no sockets.')];
    }
    return [h('p.muted', `Pick an item to upgrade, reroll, reforge or socket. Upgrade cap +${H.upgradeCap(hero)}.`), this.doll(hero),
      hero.bag.length ? [h('h3', 'In your bag'), h('div.grid', hero.bag.map((c, i) => [c, i]).sort((a, b) => b[0][2] - a[0][2]).map(([c, i]) => this.cell(c, i)))] : null,
      h('h3', 'Socketables'), gems.length ? h('div.cards', gems.map(g => { const G = gemInfo(g); return card(`${G.name} ×${hero.gems[g]}`, null, [h('small', 'In weapons, hands, trinkets:'), mods(G.w), h('small', 'In armour:'), mods(G.d), G.t < 3 ? btn('Fuse 3 → 1', () => this.act(H.fuse(hero, g), 'craft'), { off: hero.gems[g] < 3 }) : null], { i: 'gem', color: G.color }); })) : h('p.empty-note', 'None yet. Three of a kind fuse into the next grade.')];
  }

  // ---------- companion ----------
  pet(hero) {
    const c = H.petCost(hero.petLv), slots = H.petTraitSlots(hero.petLv);
    return [h('div.bar', h('h3', `Training ${hero.petLv}/${PET_MAX} · +${(hero.petLv - 1) * 15}% companion damage`),
      hero.petLv < PET_MAX ? btn(['Train ', cost(c, hero)], () => this.act(H.trainPet(hero), 'learn'), { c: 'primary', off: !H.afford(hero, c), id: 'train' }) : null),
      h('p.muted', 'Training carries over when you switch companions.'),
      h('div.cards', PETS.map((p, i) => card(p.name, p.desc, mods(p.mods), { sub: p.kind, i: p.id === 'none' ? 'person' : 'paw', color: p.color, sel: hero.pet === i, on: () => this.act(((hero.pet = i), true), 'equip') }))),
      h('h3', `Traits ${hero.petTraits.length}/${slots}`), h('p.muted', 'Trait slots open at training levels 3, 6 and 9.'),
      h('div.cards', PET_TRAITS.map((t, i) => card(t.name, t.desc, null, { sel: hero.petTraits.includes(i), off: !hero.petTraits.includes(i) && hero.petTraits.length >= slots, on: () => this.act(H.togglePetTrait(hero, i), 'learn') })))];
  }
  mods(hero) {
    return [h('p.muted', 'Salvaged from the bunker’s former residents. Bosses drop one; others cost gilt. Swapping owned implants is free.'),
      IMPLANT_SLOTS.map((name, sl) => [h('h3', name), h('div.cards', IMPLANTS.map((I, i) => I.slot !== sl ? null : card(I.name, I.desc, [mods(I.mods), I.power ? h('span.power', `★ ${POWERS[I.power].name}`) : null, H.ownsImplant(hero, i) ? h('small.own', hero.implants[sl] === i ? 'Installed' : 'Owned') : cost({ gilt: IMPLANT_COST }, hero)],
        { i: 'chip', sel: hero.implants[sl] === i, off: !H.ownsImplant(hero, i) && hero.gilt < IMPLANT_COST, on: () => this.act(H.implant(hero, i), 'equip') })))])];
  }
  brew(hero) {
    const n = H.brewSlots(hero), set = (k, i) => this.act(((hero.brew[k] = i), true), 'flask');
    return [h('h3', 'Flask base'), h('div.cards', BREW_BASES.map((b, i) => card(b.name, b.desc, null, { i: 'flask', color: '#ff6a5a', sel: hero.brew[0] === i, on: () => set(0, i) }))),
      [1, 2].map(k => k > n ? h('p.muted', ic('lock'), ' A second additive opens at Soup Kitchen level 2.') : [h('h3', `Additive ${k}`), h('div.cards', BREW_ADDS.map((b, i) => card(b.name, b.desc, null, { sel: hero.brew[k] === i, off: i > 0 && n > 1 && hero.brew[3 - k] === i, on: () => set(k, i) })))])];
  }

  // ---------- camp only ----------
  camp(hero) {
    const extra = { bench: 'Raises the forge upgrade cap.', kitchen: 'Level 2 opens a second brew additive.', market: 'More stock and lower prices.' };
    return [h('p.muted', 'Everything you haul up goes back into the neighbourhood. Bonuses are permanent.'),
      h('div.cards', CAMP.map((c, i) => { const lv = hero.camp[i], k = campCost(lv); return card(c.name, c.desc, [h('span.pips', { 'aria-label': `Level ${lv} of ${CAMP_MAX}` }, Array.from({ length: CAMP_MAX }, (_, j) => h('i' + (j < lv ? '.on' : '')))), h('small', `Per level: ${c.txt}. ${extra[c.id] || ''}`),
        lv < CAMP_MAX ? btn([lv ? 'Improve ' : 'Build ', cost(k, hero)], () => { if (this.act(H.build(hero, i), 'build')) { this.app.sound('levelup'); this.app.built(i); } }, { c: 'primary', off: !H.afford(hero, k), data: { build: c.id } }) : h('small.own', 'Complete')], { sub: `Level ${lv}/${CAMP_MAX}` }); }))];
  }
  shop(hero, s) {
    const shop = this.app.shop(), full = hero.bag.length >= T.loot.bagSize;
    const code = this.sel != null && shop.stock[this.sel];
    if (code) {
      const it = item(code), p = H.buyPrice(hero, it), cur = hero.gear[H.slotFor(hero, it)], i = this.sel;
      this.detail = [this.closeDetail(), itemCard(code, hero, s), delta(hero, code, s), h('div.row.acts', btn(full ? 'Bag full' : ['Buy ', cost({ scrip: p }, hero)], () => { if (H.buy(hero, code)) { shop.stock[i] = null; this.sel = null; this.act(true, 'buy', `Bought ${it.name}`); } }, { c: 'primary', off: full || hero.scrip < p, id: 'buy' })), cur ? itemCard(cur, hero, s, { tag: 'Currently equipped' }) : null];
    }
    const gc = H.gambleCost(hero), rr = 40 + hero.lv * 10;
    return [h('div.bar', h('h3', 'Today’s stock'), btn(['Restock ', cost({ scrip: rr }, hero)], () => { hero.scrip -= rr; this.app.restock(); this.sel = null; this.act(true, 'buy'); }, { off: hero.scrip < rr })),
      h('div.stock', shop.stock.map((c, i) => c && h('div.ware', this.cell(c, i), h('span', h('b', { style: `color:${RARITY[c[2]].color}` }, item(c).name), cost({ scrip: H.buyPrice(hero, item(c)) }, hero))))),
      h('h3', 'Mystery crate'), h('p.muted', `A sealed crate of the kind you choose for `, cost({ scrip: gc }, hero), `. Roughly: ${odds()}.`),
      h('div.chips', SLOTS.filter(x => x !== 'trinket2').map(sl => btn(SLOT_NAMES[sl], () => { const c = H.gamble(hero, rng((Math.random() * 2 ** 31) >>> 0), sl); this.act(c, c && c[2] >= 3 ? 'rare' : 'chest', c && `${RARITY[c[2]].name}: ${item(c).name}`); }, { c: 'chip', i: sl, off: full || hero.scrip < gc })))];
  }
  look(hero) {
    return [h('div.bar', h('h3', 'Name'), h('div.step', btn('', () => this.act(((hero.name = (hero.name + NAMES.length - 1) % NAMES.length), true)), { i: 'left', c: 'sq', aria: 'Previous name' }), h('output', H.heroName(hero)), btn('', () => this.act(((hero.name = (hero.name + 1) % NAMES.length), true)), { i: 'right', c: 'sq', aria: 'Next name' })),
      btn('Surprise me', () => { hero.look = H.randomLook(rng((Math.random() * 1e9) >>> 0), hero.cls); this.act(true, 'equip'); }, { i: 'dice' })),
      lookEditor(hero.look, (k, v) => { hero.look = { ...hero.look, [k]: v }; this.act(true); })];
  }
  codex(hero) {
    const seen = ENEMIES.filter(e => hero.seen & (1 << e.i)).length, read = LORE.filter((_, i) => hero.lore & (1 << i)).length;
    const tabs = [['foes', `Residents ${seen}/${ENEMIES.length}`], ['lore', `Documents ${read}/${LORE.length}`], ['powers', 'Powers'], ['record', 'Record']];
    const home = e => STRATA.find(s => s.boss === e.id || s.foes[0].includes(e.id) || s.foes.some(f => f.includes(e.id)));
    let body;
    if (this.page === 'foes') body = h('div.cards', ENEMIES.map(e => { const k = hero.seen & (1 << e.i); return card(k ? e.name : '???', k ? e.desc : `Lurks in ${home(e)?.name || 'the depths'}.`, k && e.boss ? h('small', `“${e.death}”`) : null, { sub: e.boss ? 'Boss' : AI[e.ai], i: k ? (e.boss ? 'skull' : 'person') : 'help', color: home(e)?.color, c: k ? '' : 'dim' }); }));
    else if (this.page === 'lore') body = h('div.cards', LORE.map(([t, d], i) => (hero.lore & (1 << i) ? card(t, d, null, { i: 'paper' }) : card('Undiscovered', 'Look for lecterns in the bunker.', null, { i: 'paper', c: 'dim' }))));
    else if (this.page === 'powers') body = h('div.cards', Object.values(POWERS).map(p => card(p.name, p.desc, null, { i: 'flare', color: '#ff8a2a' })));
    else body = h('div.kvs', [['Deepest floor', hero.deep], ['Floors cleared', hero.runs], ['Residents evicted', fmt(hero.kills)], ['Bosses toppled', hero.bosses], ['Times knocked down', hero.deaths], ['Best haul', fmt(hero.best)], ['Next boss', FOE[STRATA[Math.min(3, Math.floor(hero.cleared / 3))].boss].name]].map(([k, v]) => h('div.kv', h('span', k), h('b', v))));
    return [h('div.chips', tabs.map(([id, n]) => btn(n, () => this.pick(() => (this.page = id)), { c: 'chip', pressed: this.page === id }))), body];
  }
}
const AI = { melee: 'Brawler', swarm: 'Swarmer', charge: 'Charger · sidestep', shoot: 'Gunner', lob: 'Lobber', tank: 'Brute · heavy slam', heal: 'Healer · kill first', blink: 'Teleporter', bomb: 'Exploder · keep away', summon: 'Summoner', turret: 'Turret' };
let oddsText;
function odds() {
  if (oddsText) return oddsText;
  const R = rng(1), n = [0, 0, 0, 0, 0, 0]; for (let i = 0; i < 4000; i++) n[rollRarity(R, 0, 1, 1.5)]++;
  return (oddsText = n.map((c, i) => (c ? `${RARITY[i].name} ${Math.round(c / 40)}%` : '')).filter(Boolean).join(', '));
}
