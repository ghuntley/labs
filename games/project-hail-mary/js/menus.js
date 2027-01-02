// Dialogs: chapters, the notebook, rules, settings and the pause menu.
import { has, count } from '../core/save.js';
import { WORDS, WORD_IDS, ROOT_IDS, DIGITS, spell, rootOf } from '../core/eridian.js';
import { PUZZLES, PUZZLE_IDS } from '../core/puzzles/index.js';
import { CHAPTERS, ACTS } from './story/index.js';
import { CODEX } from './story/codex.js';
import { QUALITY } from './gfx/stage.js';
import { ACTIONS, DEFAULT_KEYS, keyName } from './input.js';
import { $, h, fill, btn, icon, dialog, closeDialog, chordGlyph, wordIcon, TONE_COL } from './ui.js';

export const LEVELS = [['Relaxed', 'No timing checks, and hints come sooner.'], ['Standard', 'Timing checks that ease off after misses.'], ['Strict', 'Tighter timing, and no translations beside joint-mission calls.']];
export const KIND_ICON = { talk: 'note', lab: 'flask', dial: 'gauge', scan: 'eye', path: 'map', fly: 'ship', beat: 'time', grow: 'life' };

export const head = (kicker, title, text) => h('header.head', kicker ? h('div.kicker', kicker) : null, h('h2', title), text ? h('p', text) : null);
export const tabs = (list, cur, fn) => h('div.tabs', { role: 'tablist' }, list.map(([v, label]) => btn(label, () => fn(v), { cls: v === cur ? 'on' : '', pressed: v === cur, data: { tab: v } })));

function tabbed(title, list, first, body, o = {}) {
  const box = h('div'); let cur = first;
  const draw = keep => { const sc = $('dlg-body'), t = sc.scrollTop; fill(box, tabs(list, cur, v => { cur = v; draw(); }), h('div.tabbody', body(cur, () => draw(true)))); sc.scrollTop = keep ? t : 0; };
  draw(); return dialog(title, box, o);
}

export function chapters(app) {
  const d = app.data, going = d.ch > 0 || d.beat > 0;
  tabbed('Chapters', ACTS.map((a, i) => [i, `${i + 1}. ${a.title}`]), CHAPTERS[d.ch]?.act || 0, i => [
    h('p.note', `${ACTS[i].sub}. Every chapter is open.`),
    h('div.chapters', CHAPTERS.filter(c => c.act === i).map(c => {
      const done = has(d, 'done', c.i);
      return h('button.chap', { cls: (done ? 'done ' : '') + (c.i === d.ch && going ? 'now' : ''), data: { ch: c.id }, onclick: () => { closeDialog(); app.story(c.i, 0); } },
        h('span.num', done ? icon('check') : String(c.i + 1)),
        h('div', h('b', c.title), h('small', c.blurb), h('span.kinds', c.plays.map(p => { const P = PUZZLES[p.id]; return P ? h('i', { cls: has(d, 'solved', PUZZLE_IDS.indexOf(p.id)) ? 'ok' : '', title: P.title }, icon(KIND_ICON[P.stages[0].k])) : null; }))));
    }))], { kind: 'chapters', cls: 'wide' });
}

export function codex(app, first) {
  const d = app.data, n = count(d, 'lore'), nw = count(d, 'words');
  const kinds = [...new Set(CODEX.map(c => c.kind))];
  const knows = w => app.allLore || has(d, 'words', WORDS[w].i);
  const reveal = redraw => (!app.allLore && (n < CODEX.length || nw < WORD_IDS.length) ? btn('Reveal everything (spoilers)', () => { app.allLore = true; redraw(); }, { cls: 'ghost sm', id: 'reveal' }) : null);
  const sing = w => app.sound.sing([w]);
  tabbed('Notebook', [['words', `Eridian ${nw}/${WORD_IDS.length}`], ['keys', 'Keyboard'], ...kinds.map(k => [k, k])], first || (nw ? 'words' : kinds[0]), (t, redraw) => {
    if (t === 'words') {
      const card = w => knows(w) ? h('button.wordcard', { onclick: () => sing(w), snd: 'none', data: { w } }, wordIcon(w), h('span', h('b', WORDS[w].gloss), WORDS[w].parts ? h('small', WORDS[w].parts.map(p => WORDS[p].gloss).join(' + ')) : null), chordGlyph(WORDS[w].chords)) : h('div.wordcard.dim', icon('lock'), h('span', '· · ·'));
      return [h('p.note', 'Every Eridian root is one chord of six tones. Tap a word to hear it. Longer ideas are built from roots sung in a row.'),
        h('h3', 'Roots'), h('div.words', ROOT_IDS.map(card)), h('h3', 'Compounds'), h('div.words', WORD_IDS.filter(w => WORDS[w].parts).map(card)),
        h('h3', 'Numbers'), h('p.note', 'Eridians count in sixes. Each place is worth six of the one to its right.'), h('div.legend.big', DIGITS.map((c, i) => h('span', h('b', c), String(i)))), reveal(redraw)];
    }
    if (t === 'keys') return keyboard(app);
    return [h('div.codex', CODEX.map((c, i) => (c.kind !== t ? null : app.allLore || has(d, 'lore', i) ? h('article', h('h4', c.title), h('p', c.text)) : h('article.dim', h('h4', icon('lock'), ' Not yet written'))))), reveal(redraw)];
  }, { kind: 'codex', cls: 'wide' });
}

/** A free keyboard for trying out chords. */
function keyboard(app) {
  let m = 0, run = [];
  const out = h('div.kbout'), keys = TONE_COL.map((c, i) => h('button.key', { style: { '--c': c }, 'aria-label': `Tone ${i + 1}`, snd: 'none', onclick: () => { m ^= 1 << i; if (m & (1 << i)) app.sound.chord([i], { len: 0.35 }); draw(); } }, h('i', { style: { height: 30 + i * 14 + '%' } })));
  const tones = () => [0, 1, 2, 3, 4, 5].filter(i => m & (1 << i));
  const draw = () => {
    keys.forEach((k, i) => { k.classList.toggle('on', !!(m & (1 << i))); k.setAttribute('aria-pressed', String(!!(m & (1 << i)))); });
    const r = rootOf(tones()), whole = run.length > 1 && spell(run);
    fill(out, h('div.now', m ? chordGlyph([tones()], { cls: 'big' }) : null, h('b', r ? WORDS[r].gloss : m ? 'No such word' : 'Choose some tones')),
      h('div.phrase', run.map(w => h('span.w', wordIcon(w), h('span', WORDS[w].gloss))), whole ? h('b.whole', '= ', WORDS[whole].gloss) : null));
  };
  draw();
  return [h('p.note', 'Build a chord and add it to a phrase. Some runs of roots spell a compound.'), out, h('div.keys', keys),
    h('div.row', btn('Add', () => { const r = rootOf(tones()); app.sound.chord(tones()); if (r) { run = [...run, r].slice(-6); const w = spell(run); if (w && run.length > 1) app.sound.sing([w], { at: 0.6 }); } m = 0; draw(); }, { cls: 'primary', icon: 'plus', snd: 'none' }), btn('Clear', () => { m = 0; run = []; draw(); }, { cls: 'ghost', icon: 'undo' }))];
}

const RULES = {
  talk: ['Conversation', ['Eridian words are chords. Each chord is drawn as six rungs, lowest tone at the bottom.', 'To echo a chord, pick its keys and play them, or press several keys at once on a touch screen.', 'To understand, compare what was sung with the chords beside each answer.', 'To speak, choose the words that carry your meaning. Order does not matter.', 'Eridian numbers are base six: each rotor is worth six of the one to its right.']],
  lab: ['Experiments', ['Pick a tool, then the thing to use it on. Some benches need no tool.', 'What you learn is kept in Findings. Procedures with a fixed order show a checklist.', 'When the evidence is in, answer the question it raises.']],
  dial: ['Calibration', ['Turn the dials until every needle sits in its band. One dial can move several gauges.', 'In a blind calibration each of you reads only some gauges. Call up or down for the dials your partner holds.']],
  scan: ['Search', ['Find the things that matter and leave the rest.', 'In a guided search only one of you can sense the targets. That one marks, the other takes.']],
  path: ['Expeditions', ['Move one step at a time, or tap a distant spot to walk there.', 'On a tether, clip on before the line runs out.', 'In the dark the walker sees nothing. Follow the directions your guide calls.']],
  fly: ['Piloting', ['Each burn changes your velocity, and then you coast. The rings show where each burn will take you.', 'To stop, burn against your motion. Some arrivals must be slow.', 'When flying by voice, one of you calls each burn in Eridian and the other fires the engine with that chord.']],
  beat: ['Steady hands', ['Press as the marker crosses the band, or hold and let go inside it.', 'For signals, tap for short and hold for long.', 'Relaxed difficulty removes the timing.']],
  grow: ['Breeding', ['Give each tank a dose and run a generation. Survivors adapt by the size of the dose.', 'Stronger doses kill more often. The odds are shown on every tank.', 'Reseed dead tanks from your best survivor. Your partner can tend two tanks a generation.']],
};

export function help(app, topic) {
  const k = a => (app.prefs.keys[a] || []).map(c => h('kbd', keyName(c)));
  const ul = l => h('ul.rules', l.map(x => h('li', x)));
  const pages = {
    play: () => [ul(['Play through the whole story as Ryland Grace. Between scenes you solve the problems he faces.', 'Any puzzle in the story can be skipped. Fewer mistakes and hints earn more stars.', 'Progress saves automatically, even halfway through a puzzle.']),
      Object.entries(RULES).map(([id, [name, l]]) => h('details', { open: id === topic }, h('summary', icon(KIND_ICON[id]), name), ul(l)))],
    crew: () => ul(['Joint missions are an endless run of problems for two: Grace and Rocky.', 'You start at once with a computer partner. When another player arrives, you are paired and the shared run begins.', 'Each of you sees and controls different things, so talk in chords and use the six call-outs.', 'Seats swap every three problems. A partner who goes quiet for forty seconds gets help from the computer.', 'Solve quickly and cleanly for a higher score.']),
    keys: () => h('table.keymap', h('tr', ['', 'Keyboard & mouse', 'Touch', 'Gamepad'].map(t => h('th', t))), [
      ['Act / continue', ['Click ', k('confirm')], 'Tap', 'A'], ['Move', [k('up'), k('left'), k('down'), k('right')], 'Pad or swipe', 'D-pad'], ['Choose directly', h('kbd', '1–9'), 'Tap', '—'],
      ['Use / send / run', k('use'), 'Button', 'Y'], ['Next', k('next'), '—', 'RB'], ['Undo', k('undo'), 'Button', 'LB'], ['Hint', k('hint'), 'Bulb', 'X'], ['Hear again', k('again'), 'Button', 'LT'], ['Back / menu', k('cancel'), 'Menu', 'B']].map(r => h('tr', r.map(c => h('td', c))))),
    about: () => [h('p', 'An unofficial, non-commercial fan adaptation of Andy Weir\'s novel Project Hail Mary (2021). Dialogue is paraphrased. The Eridian chords, their dictionary and the puzzles are inventions built around what the novel describes.'),
      h('p.note', 'Ships, Rocky, equipment and furnishings modelled in Blender for this game. Human characters and animation adapted from the Microsoft Rocketbox Avatar Library (MIT, © 2020 Microsoft). Scanned surfaces, lighting and props from Poly Haven (CC0). Original music rendered with the FluidR3 GM soundfont. Fonts: Jost and DM Mono (SIL Open Font License). Rendering with three.js (MIT).'),
      h('p.note', 'Voices: Built with Fish Audio. Every line was directed and performed with Fish Audio Drama 3 (drama3-small, Fish Audio Community License). The cast\'s voices are original, designed with Qwen3-TTS VoiceDesign (Apache 2.0).'),
      h('p.note', h('a', { href: 'assets/CREDITS.txt', target: '_blank', rel: 'noopener' }, 'Full credits and licences'))],
  };
  tabbed('How to play', [['play', 'Puzzles'], ['crew', 'Joint missions'], ['keys', 'Controls'], ['about', 'About']], pages[topic] ? topic : 'play', t => pages[t](), { kind: 'help', cls: 'wide' });
}

export function settings(app) {
  const p = app.prefs, box = h('div.settings');
  const row = (label, ctl, note, id) => h('div.set', h('label', { for: id }, label, note ? h('small', note) : null), h('div.ctl', ctl));
  const slider = (k, label, lo = 0, hi = 1, note) => { const out = h('output', Math.round(p[k] * 100) + '%'); return row(label, [h('input', { type: 'range', id: 'o-' + k, min: lo, max: hi, step: 0.05, value: p[k], oninput: e => { out.textContent = Math.round(e.target.value * 100) + '%'; app.setPref(k, +e.target.value); } }), out], note, 'o-' + k); };
  const toggle = (k, label, note) => { const b = btn(p[k] ? 'On' : 'Off', () => { app.setPref(k, !p[k]); b.textContent = p[k] ? 'On' : 'Off'; b.setAttribute('aria-pressed', String(p[k])); }, { id: 'o-' + k, pressed: p[k], aria: label }); return row(label, b, note); };
  const select = (k, label, opts, note) => { const s = h('select', { id: 'o-' + k, onchange: e => app.setPref(k, typeof p[k] === 'number' ? +e.target.value : e.target.value) }, opts.map(([v, t]) => h('option', { value: v }, t))); s.value = p[k]; return row(label, s, note, 'o-' + k); };
  const draw = () => fill(box,
    h('h3', 'Play'),
    select('level', 'Difficulty', LEVELS.map((l, i) => [i, l[0]]), LEVELS.map(l => `${l[0]}: ${l[1]}`).join(' ')),
    toggle('hints', 'Offer hints', 'The hint button glows when you have been stuck a while.'),
    select('text', 'Text speed', [[0.6, 'Slow'], [1, 'Normal'], [1.8, 'Fast'], [0, 'Instant']]),
    h('h3', 'Sound'),
    toggle('muted', 'Mute'), slider('voice', 'Voices', 0, 1, 'Subtitles always stay on screen.'), toggle('auto', 'Auto-advance voiced lines'), slider('music', 'Music'), slider('sfx', 'Effects'), toggle('captions', 'Sound captions'), toggle('rumble', 'Vibration'),
    h('h3', 'Display'),
    select('quality', 'Graphics quality', [['auto', `Auto (${QUALITY[app.stage.auto].label})`], ...Object.entries(QUALITY).map(([k, q]) => [k, q.label])], 'Use Low or Minimal on phones.'),
    slider('ui', 'Interface size', 0.85, 1.3), slider('shake', 'Screen shake'), slider('flash', 'Flashes'), slider('motion', 'Camera motion'),
    matchMedia('(pointer: coarse)').matches ? null : [h('h3', 'Keys'), ACTIONS.map(([a, label]) => {
      const b = btn(p.keys[a].map(keyName).join(' / ') || '—', () => { b.textContent = 'Press a key…'; app.input.capture = code => {
        if (code !== 'Escape') { const keys = JSON.parse(JSON.stringify(p.keys)); for (const x in keys) keys[x] = keys[x].filter(c => c !== code); keys[a] = [code]; if (!keys.cancel.length) keys.cancel = ['Escape']; app.setPref('keys', keys); }
        draw(); }; }, { id: 'k-' + a, cls: 'sm' });
      return row(label, b);
    }), btn('Reset keys', () => { app.setPref('keys', JSON.parse(JSON.stringify(DEFAULT_KEYS))); draw(); }, { cls: 'ghost sm' })]);
  draw();
  dialog('Settings', box, { kind: 'settings' });
}

export function pauseMenu(app, items, note) {
  dialog('Paused', [note ? h('p.note', note) : null, h('nav.menu', items.filter(Boolean).map(([id, label, fn, ic], i) => btn(label, () => { if (!id.startsWith('p-')) closeDialog(); fn(); }, { id, icon: ic, cls: i ? '' : 'primary' })))], { kind: 'pause', cls: 'narrow', onclose: () => app.resume() });
}
