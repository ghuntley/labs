// Dialogs: chapters, codex, rules, settings and the pause menu.
import * as A from '../core/azad.js';
import * as P from '../core/profile.js';
import { GAMES, GAME_IDS } from '../core/games/index.js';
import { STORY_LEVELS, MATCHES, LESSER } from '../core/campaign.js';
import { SCENARIOS } from '../core/scenarios.js';
import { CHAPTERS, PARTS, CODEX } from './story/index.js';
import { QUALITY } from './gfx/stage.js';
import { EL_COLS } from './gfx/board.js';
import { ACTIONS, DEFAULT_KEYS, keyName } from './input.js';
import { $, h, fill, btn, icon, dialog, closeDialog, CARD_ICONS, EL_ICONS } from './ui.js';
import { tabs, seg } from './panels.js';

function tabbed(title, list, first, body, o = {}) {
  const box = h('div'); let cur = first;
  const draw = (keep) => { const sc = $('dlg-body'), t = sc.scrollTop; fill(box, tabs(list, cur, v => { cur = v; draw(); }), h('div.tabbody', body(cur, () => draw(true)))); sc.scrollTop = keep ? t : 0; };
  draw(); return dialog(title, box, o);
}
const playName = b => (b.kind === 'azad' ? MATCHES[b.id].title : b.kind === 'game' ? GAMES[LESSER[b.id].id].name : b.kind === 'tac' ? SCENARIOS[b.id].title : null);

export function chapters(app) {
  const d = app.data, cur = d.ch;
  tabbed('Chapters', PARTS.map((p, i) => [i, `${p.n}: ${p.title}`]), CHAPTERS[cur]?.part || 0, i => [
    h('div.fields', seg('Difficulty', STORY_LEVELS.map((l, k) => [k, l.name]), app.prefs.level, v => { app.setPref('level', v); chapters(app); }, 'story')),
    h('p.note', 'Every chapter is open. Story difficulty eases opponents and lets you skip any game.'),
    h('div.chapters', CHAPTERS.filter(c => c.part === i).map(c => {
      const done = P.isDone(d, c.i), plays = [...new Set(c.plays.map(playName).filter(Boolean))];
      return h('button.chap', { cls: (done ? 'done ' : '') + (c.i === cur && (d.ch || d.beat) ? 'now' : ''), data: { ch: c.id }, onclick: () => { closeDialog(); app.story(c.i, 0); } },
        h('span.num', done ? icon('check') : String(c.i + 1)), h('div', h('b', c.title), h('small', plays.length ? plays.join(' · ') : 'Story')));
    }))], { kind: 'chapters', cls: 'wide' });
}

export function codex(app) {
  const d = app.data, cats = [...new Set(CODEX.map(c => c.cat))], n = CODEX.filter(c => P.knows(d, c.i)).length;
  tabbed(`Codex · ${n}/${CODEX.length}`, cats.map(c => [c, c]), cats[0], (cat, redraw) => [
    h('div.codex', CODEX.filter(c => c.cat === cat).map(c => (app.allLore || P.knows(d, c.i) ? h('article', h('h4', c.title), h('p', c.text)) : h('article.dim', h('h4', icon('lock'), ' Undiscovered'))))),
    !app.allLore && n < CODEX.length ? btn('Reveal every page (spoilers)', () => { app.allLore = true; redraw(); }, { cls: 'ghost sm' }) : null], { kind: 'codex', cls: 'wide' });
}

const entry = (ic, name, text, extra, col) => h('div.entry', { style: col ? { '--c': col } : null }, ic ? icon(ic) : null, h('div', h('b', name), extra ? h('em', extra) : null, h('p', text)));
const PIECE_ICONS = ['crown', 'shield', 'fist', 'stride', 'eye', 'ambush', 'seed'];

export function help(app, topic = 'azad') {
  const k = a => (app.prefs.keys[a] || []).map(c => h('kbd', keyName(c)));
  const ul = l => h('ul.rules', l.map(x => h('li', x)));
  const pages = {
    azad: () => [ul([
      'Hold the most points when the last round ends. Every hex you own is worth points, and captures earn glory.',
      'Each turn you have three orders. An order moves one piece, and each piece moves once. Moves claim the ground crossed and the open ground around the end.',
      'Move onto an enemy to attack. Attack must beat defence. On Origin and Form each side adds a die of 0 to 2. A tie costs both sides 1 morale; losing by 3 destroys the attacker.',
      'Allies beside the target add support. Surround before you strike.',
      'Morale runs from 1 to 3 and adds to or takes from strength. At 0 a piece is lost. Power sources restore it.',
      'Play one card a turn at no cost. Guard your Premise: lose it and you are out.']),
    h('div.entries', A.BOARDS.map(b => entry('hex', b.name, b.text)))],
    pieces: () => h('div.entries', A.PIECES.map((p, i) => entry(PIECE_ICONS[i], p.name, p.text, `Move ${p.move} · Strength ${p.str} · Worth ${p.val}`)), A.GROUND.map(g => entry('map', g.name, g.text, `${g.pts} points · grows ${A.PIECES[g.grows].name}`))),
    cards: () => [h('div.entries', A.CARDS.map((c, i) => entry(CARD_ICONS[i], c.name, c.text, '', c.el !== undefined ? EL_COLS[c.el] : null))), h('h3', 'Elements'), h('div.entries', A.EL_WHY.map((w, i) => entry(EL_ICONS[i], A.EL[i], `${w}: +2 in a fight.`, '', EL_COLS[i])))],
    meta: () => [ul(['Between matches, spend preparation days to gain an edge on the next board.', 'Focus below 30 costs 1 attack. Focus of 90 or more softens bad dice.', 'Standing below 25 turns group games against you. Standing of 70 or more earns glory.', 'Insight buys studies that last for the whole tournament.', 'Renown from the Grand Cycle, laurels and victories unlocks doctrines, armies, decks and studies in your career.']),
      h('div.entries', A.DOCTRINES.map(d => entry('crown', d.name, d.text)))],
    games: () => GAME_IDS.map(id => h('details', h('summary', GAMES[id].name), h('ol.rules', GAMES[id].rules.map(r => h('li', r))))),
    keys: () => h('table.keys', h('tr', ['', 'Mouse & keyboard', 'Touch', 'Gamepad'].map(t => h('th', t))), [
      ['Select / act', ['Click ', k('confirm')], 'Tap', 'A'], ['Move cursor', [k('up'), k('left'), k('down'), k('right')], '—', 'D-pad'], ['Next piece', k('next'), 'Tap', 'L3'], ['Cards & abilities', h('kbd', '1–5'), 'Tap', 'R3'],
      ['End turn', k('end'), 'End turn', 'Y'], ['Undo', k('undo'), 'Undo', 'Back'], ['Hint', k('hint'), 'Hint', 'X'], ['Faster play', k('fast'), '»', '—'],
      ['Pan', 'Drag', 'Drag', '—'], ['Turn view', ['Right-drag ', k('rotl'), k('rotr')], 'Twist', 'LB / RB'], ['Zoom', ['Wheel ', k('zin'), k('zout')], 'Pinch', 'LT / RT'], ['Reset view', k('home'), '—', '—'], ['Cancel / menu', ['Right-click ', k('cancel')], 'Menu', 'B / Start']].map(r => h('tr', r.map(c => h('td', c))))),
    about: () => [h('p', 'An unofficial, non-commercial fan adaptation of Iain M. Banks\'s novel The Player of Games (1988). The novel never gives the full rules of Azad or of Gurgeh\'s other games, so the rules here are inventions built around what it describes. Dialogue is paraphrased.'),
      h('p.note', 'Pieces, drones, ships, creatures and scenery modelled in Blender for this game. Scanned textures, lighting and props from Poly Haven (CC0). Characters built from MakeHuman and MPFB assets (CC0). Animation from the Quaternius Universal Animation Library (CC0). Original music rendered with the FluidR3 GM soundfont. Fonts: Cinzel and Alegreya Sans (SIL Open Font License). Rendering with three.js (MIT).'),
      h('p.note', 'Voices: Built with Fish Audio. Every line was directed and performed with Fish Audio Drama 3 (drama3-small, Fish Audio Community License). The cast\'s voices are original, designed with Qwen3-TTS VoiceDesign (Apache 2.0).')],
  };
  tabbed('How to play', [['azad', 'Azad'], ['pieces', 'Pieces'], ['cards', 'Cards'], ['meta', 'Tournament'], ['games', 'Other games'], ['keys', 'Controls'], ['about', 'About']], pages[topic] ? topic : 'azad', t => pages[t](), { kind: 'help', cls: 'wide' });
}

export function settings(app, back) {
  const p = app.prefs, box = h('div.opts');
  const row = (label, ctl, note, id) => h('div.opt', h('label', { for: id }, label, note ? h('small', note) : null), h('div.ctl', ctl));
  const slider = (k, label, lo = 0, hi = 1, note) => { const out = h('output', Math.round(p[k] * 100) + '%'); return row(label, [h('input', { type: 'range', id: 'o-' + k, min: lo, max: hi, step: 0.05, value: p[k], oninput: e => { out.textContent = Math.round(e.target.value * 100) + '%'; app.setPref(k, +e.target.value); } }), out], note, 'o-' + k); };
  const toggle = (k, label, note) => { const b = btn(p[k] ? 'On' : 'Off', () => { app.setPref(k, !p[k]); b.textContent = p[k] ? 'On' : 'Off'; b.setAttribute('aria-pressed', String(p[k])); }, { id: 'o-' + k, pressed: p[k], aria: label }); return row(label, b, note); };
  const select = (k, label, opts, note) => { const s = h('select', { id: 'o-' + k, onchange: e => app.setPref(k, typeof p[k] === 'number' ? +e.target.value : e.target.value) }, opts.map(([v, t]) => h('option', { value: v }, t))); s.value = p[k]; return row(label, s, note, 'o-' + k); };
  const draw = () => fill(box,
    h('h3', 'Play'),
    select('level', 'Story difficulty', STORY_LEVELS.map((l, i) => [i, l.name]), 'Story eases rivals and allows skipping any game.'),
    select('confirm', 'Confirm moves', [['auto', 'Risky moves on touch'], ['always', 'Always'], ['never', 'Never']]),
    toggle('hints', 'Hints'), toggle('fast', 'Faster play'), toggle('marks', 'Team symbols on pieces', 'Tells sides apart without colour.'),
    select('text', 'Text speed', [[0.6, 'Slow'], [1, 'Normal'], [1.8, 'Fast'], [0, 'Instant']]),
    h('h3', 'Display'),
    select('quality', 'Graphics quality', [['auto', `Auto (${QUALITY[app.stage.auto].label})`], ...Object.entries(QUALITY).map(([k, q]) => [k, q.label])], 'Use Low or Minimal on phones.'),
    slider('ui', 'Interface size', 0.85, 1.3), slider('shake', 'Screen shake'), slider('flash', 'Flashes'), slider('motion', 'Camera motion'),
    h('h3', 'Sound'),
    toggle('muted', 'Mute'), slider('voice', 'Voices', 0, 1, 'Narration and dialogue. Subtitles always stay on screen.'), toggle('auto', 'Auto-advance voiced lines'), slider('music', 'Music'), slider('sfx', 'Effects'), toggle('captions', 'Sound captions'), toggle('rumble', 'Vibration'),
    matchMedia('(pointer: coarse)').matches ? null : [h('h3', 'Keys'), ACTIONS.map(([a, label]) => {
      const b = btn(p.keys[a].map(keyName).join(' / ') || '—', () => { b.textContent = 'Press a key…'; app.input.capture = code => {
        if (code !== 'Escape') { const keys = JSON.parse(JSON.stringify(p.keys)); for (const x in keys) keys[x] = keys[x].filter(c => c !== code); keys[a] = [code]; if (!keys.cancel.length) keys.cancel = ['Escape']; app.setPref('keys', keys); }
        draw(); }; }, { id: 'k-' + a, cls: 'sm' });
      return row(label, b);
    }), btn('Reset keys', () => { app.setPref('keys', JSON.parse(JSON.stringify(DEFAULT_KEYS))); draw(); }, { cls: 'ghost sm' })]);
  draw();
  dialog('Settings', box, { kind: 'settings', onclose: back });
}

export function pauseMenu(app, items, note) {
  dialog('Paused', [note ? h('p.note', note) : null, h('nav.menu', items.filter(Boolean).map(([id, label, fn, ic], i) => btn(label, () => { if (id !== 'p-settings' && id !== 'p-help' && id !== 'p-codex') closeDialog(); fn(); }, { id, icon: ic, cls: i ? '' : 'primary' })))], { kind: 'pause', cls: 'narrow', onclose: () => app.resume() });
}
