// Shared panels: preparation, loadout, drafts, results, the ladder.
import * as A from '../core/azad.js';
import * as M from '../core/meta.js';
import { fxText } from '../core/script.js';
import { TEAM_COLS, TEAM_MARKS } from './gfx/board.js';
import { $, ui, h, fill, btn, icon, meter, sheet, roll, CARD_ICONS } from './ui.js';

export const DOC_ICONS = ['layers', 'crown', 'book', 'eye', 'fire'];
export const fxLabel = fx => fxText(fx, id => M.perk(id)?.name || id);
export const head = (kicker, title, sub) => h('header.sh', kicker ? h('div.kicker', kicker) : null, h('h2', title), sub ? h('p.lead', sub) : null);

/** A sheet whose body can redraw itself and whose body buttons can resolve it. */
export function liveSheet(build, actions, o = {}) {
  const body = h('div.live');
  let api = null;
  const redraw = () => {
    const sc = body.parentElement, top = sc ? sc.scrollTop : 0, f = document.activeElement?.dataset?.f;
    fill(body, build(redraw, v => api?.done(v)));
    if (sc) sc.scrollTop = top;
    if (f) body.querySelector(`[data-f="${f}"]`)?.focus({ preventScroll: true });
  };
  redraw();
  const p = sheet(body, actions, o); api = ui.sheet;
  return p;
}

export function profileBar(p) {
  const f = p.focus < 30 ? 'Weary: −1 attack' : p.focus >= 90 ? 'Keen: kinder dice' : 'Steady';
  const s = p.standing < 25 ? 'Disliked: rivals gang up on you' : p.standing >= 70 ? 'Admired: +4 glory' : 'Tolerated';
  return h('div.pbar', { data: { focus: p.focus, standing: p.standing, insight: p.insight } },
    h('div', meter('Focus', p.focus, 100, p.focus < 30 ? 'bad' : 'focus', 'focus'), h('small', f)),
    h('div', meter('Standing', p.standing, 100, p.standing < 25 ? 'bad' : 'stand', 'press'), h('small', s)),
    h('div.ins', h('div.ml', icon('book'), h('span', 'Insight'), h('b', String(p.insight))), h('small', `${p.perks.length} stud${p.perks.length === 1 ? 'y' : 'ies'} mastered`)));
}
export function boons(p) {
  const fx = {}; for (const k in p.prep) if (k[0] === '_' && p.prep[k]) fx[k.slice(1)] = p.prep[k];
  return Object.keys(fx).length ? h('div.boons', Object.entries(fx).map(([k, v]) => h('span.chip', fxLabel({ [k]: v }).replace(' next match', '')))) : null;
}
export const perkChips = p => (p.perks.length ? h('div.boons', p.perks.map(id => M.perk(id)).filter(Boolean).map(k => h('span.chip.perk', { title: k.text, tabindex: '0', role: 'button', onclick: e => { const c = e.currentTarget, on = c.classList.toggle('open'); c.textContent = on ? `${k.name}: ${k.text}` : k.name; } }, k.name))) : null);

export function tile(o) {
  return h('button.tile', { cls: (o.on ? 'on ' : '') + (o.cls || ''), disabled: o.off, onclick: o.fn, snd: o.snd, 'aria-pressed': o.on === undefined ? undefined : String(o.on), data: { f: o.id, ...(o.data || {}) }, title: o.title, style: o.style },
    o.icon ? icon(o.icon) : null, h('div.tt', h('b', o.name), o.text ? h('small', o.text) : null, o.extra || null), o.tag ? h('span.tagc', o.tag) : null);
}
export function seg(label, opts, cur, fn, id = label) {
  return h('div.field', h('span.fl', label), h('div.seg', { role: 'group', 'aria-label': label }, opts.map(([v, t]) => btn(t, () => fn(v), { cls: v === cur ? 'on' : '', pressed: v === cur, data: { f: `${id}-${v}` } }))));
}
export function tabs(list, cur, fn) {
  return h('div.tabs', { role: 'tablist' }, list.map(([v, t]) => h('button', { role: 'tab', cls: v === cur ? 'on' : '', 'aria-selected': String(v === cur), onclick: () => fn(v), data: { f: 'tab-' + v, tab: v } }, t)));
}

/** Doctrine, army and deck pickers. open: { doc(i), tier } */
export function loadoutPicker(p, open, redraw, changed = () => {}) {
  const set = (k, v) => { p[k] = v; changed(); redraw(); };
  const row = (k, list) => h('div.tiles.sm', list.map(x => { const lock = x.tier > open.tier; return tile({ id: k + x.id, name: x.name, text: lock ? 'Unlock in your career' : x.text, icon: lock ? 'lock' : k === 'deck' && x.deck ? CARD_ICONS[x.deck[0]] : k === 'deck' ? 'cards' : 'shield', on: p[k] === x.id, off: lock, fn: () => set(k, x.id) }); }));
  return [
    h('h3', 'Doctrine'), open.fixedDoc !== undefined ? h('div.tiles.sm', tile({ id: 'docfix', name: A.DOCTRINES[open.fixedDoc].name, text: A.DOCTRINES[open.fixedDoc].text, icon: DOC_ICONS[open.fixedDoc], on: true, fn: () => {} })) :
      h('div.tiles.sm', A.DOCTRINES.map((d, i) => { const lock = !open.doc(i); return tile({ id: 'doc' + i, name: d.name, text: lock ? 'Unlock in your career' : d.text, icon: lock ? 'lock' : DOC_ICONS[i], on: p.doc === i, off: lock, fn: () => set('doc', i) }); })),
    h('h3', 'Army'), row('army', M.ARMIES), h('h3', 'Opening hand'), row('deck', M.DECKS),
  ];
}

export function foeList(foes, known) {
  return h('div.foes', foes.map((f, i) => h('div.foe', { style: { '--c': TEAM_COLS[i + 1] } }, h('span.mark', TEAM_MARKS[i + 1]),
    h('div', h('b', f.name), h('small', [f.title, A.DOCTRINES[f.doc ?? 1].name, known ? M.STYLE_NAMES[f.style ?? 0] : 'Style unknown', f.team === 0 ? 'Ally' : ''].filter(Boolean).join(' · '))))));
}

/**
 * The preparation room. c: { kicker, title, text, p, days(), spend(id), group, foes, board, tier, open, top, side, changed }
 */
export function prepRoom(c) {
  let tab = 'prep';
  const p = c.p, changed = () => c.changed?.();
  return liveSheet((redraw, done) => {
    const days = c.days(), body = [];
    if (tab === 'prep') {
      body.push(h('div.days', { data: { days } }, icon('hourglass'), days ? `${days} day${days === 1 ? '' : 's'} to prepare` : 'No days left. The board awaits.'),
        h('div.tiles', M.prepOptions(p, { group: c.group }).map(a => tile({ id: 'prep-' + a.id, data: { prep: a.id }, icon: a.icon, name: a.name, text: a.text, off: !a.ok || days <= 0, tag: a.used ? '✓'.repeat(Math.min(3, a.used)) : '', snd: 'learn',
          fn: () => { if (c.spend(a.id)) { changed(); redraw(); } } }))), boons(p));
    } else if (tab === 'study') {
      const list = M.PERKS.filter(k => k.tier <= c.tier || p.perks.includes(k.id));
      body.push(h('p.note', `Spend insight on studies that last. You have ${p.insight}.`), h('div.tiles', list.map(k => { const own = p.perks.includes(k.id);
        return tile({ id: 'perk-' + k.id, data: { perk: k.id }, icon: own ? 'check' : 'book', name: k.name, text: k.text, on: own, off: !own && p.insight < k.cost, tag: own ? 'Mastered' : `${k.cost} insight`, snd: own ? 'hover' : 'learn', fn: () => { if (M.learn(p, k.id)) { changed(); redraw(); } } }); })));
    } else if (tab === 'kit') body.push(loadoutPicker(p, c.open, redraw, changed));
    else body.push(c.side(redraw, done));
    return [c.top?.(), head(c.kicker, c.title, c.text), profileBar(p),
      h('div.versus', h('div', h('div.kicker', 'Next'), h('b', c.next)), foeList(c.foes, M.prepped(p, 'scout') > 0)),
      tabs([['prep', 'Prepare'], ['study', `Studies (${p.insight})`], ['kit', 'Loadout'], ...(c.side ? [['side', c.sideName]] : [])], tab, v => { tab = v; redraw(); }),
      h('div.tabbody', body)];
  }, c.actions || [{ label: 'To the board', v: 'go', icon: 'next' }], { kind: 'prep', cls: 'wide', label: 'Preparation' });
}

export function draft(ids, o = {}) {
  return liveSheet((_, done) => [head(o.kicker || 'A lesson learned', 'Choose a study', 'It stays with you for the rest of this tournament.'),
    h('div.draft', ids.map(id => { const k = M.perk(id); return h('button.dcard', { cls: 't' + k.tier, onclick: () => done(id), snd: 'learn', data: { draft: id } }, h('div.kicker', ['Study', 'Advanced study', 'Master study'][k.tier]), icon(['book', 'eye', 'crown'][k.tier]), h('b', k.name), h('p', k.text)); }))],
  [{ label: 'Take 2 insight instead', v: 'skip', cls: 'ghost' }], { kind: 'draft', cls: 'mid', label: 'Choose a study', nofocus: true });
}

export function ladder(steps, cur, o = {}) {
  return h('ol.ladder', steps.map((s, i) => h('li', { cls: i < cur ? 'done' : i === cur ? 'now' : '' }, h('span.dot', i < cur ? icon('check') : i === steps.length - 1 ? icon('crown') : String(i + 1)), h('div', h('b', s.name), h('small', o.sub ? o.sub(s, i) : s.text || s.where)))));
}

export function standings(r, me = 0, totals) {
  const top = Math.max(1, ...r.scores);
  const order = totals ? r.scores.map((_, i) => i).sort((a, b) => totals[b] - totals[a]) : r.rank;
  return h('ol.standings', order.map((i, n) => {
    const v = h('b', '0'); setTimeout(() => roll(v, totals ? totals[i] : r.scores[i]), 50);
    return h('li', { cls: i === me ? 'me' : '', style: { '--c': TEAM_COLS[i] } }, h('span.pos', String(n + 1)), h('span.mark', TEAM_MARKS[i]),
      h('div.who', h('span', r.names[i]), h('small', totals ? `${r.scores[i]} this board` : r.out[i] ? 'Eliminated' : `${r.kills[i]} taken · ${r.glory[i]} glory`), h('div.bar', h('i', { style: { width: (r.scores[i] / top * 100) + '%' } }))), v);
  }));
}
export const gains = list => { list = list.filter(Boolean); return list.length ? h('div.boons.center', list.map(t => h('span.chip', t))) : null; };

export function result(o) {
  const box = $('sheet'); box.dataset.won = o.good ? '1' : '0';
  return sheet([head(o.kicker, o.title, o.text), o.body, gains(o.gains || [])], o.actions, { kind: 'result', cls: 'result ' + (o.good ? 'good' : 'bad'), label: o.title });
}
