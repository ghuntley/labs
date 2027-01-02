// Menus: chapters, free play, live play, set pieces, lesser games, codex and settings.
import { h, btn, fill, icon, fmt } from './ui.js';
import { CHAPTERS, DIFFICULTY } from './campaign.js';
import { PUZZLES } from './puzzles.js';
import { LESSONS } from './tutorial.js';
import { LESSER } from '../core/lesser.js';
import { LEVELS } from '../core/ai.js';
import { BOARDS, PREMISES, KINDS, K, CARDS, TERRAIN, ELEMENTS, BEATS, STRAINS, SENSES, BLOOMS, GROUNDS } from '../core/data.js';
import { bits } from '../core/record.js';
import { VENUE_NAMES } from './gfx/venues.js';
import { QUALITY } from './gfx/renderer.js';
import { ACTIONS, keyFor, keyName, DEFAULTS } from './prefs.js';
import { LORE, RULES } from './codex.js';
import { alias } from './net.js';
import { cardFace } from './hud.js';

export function seg(label, opts, val, set, id) {
  return h('div.field', h('span.fl', label), h('div.seg', { role: 'radiogroup', 'aria-label': label, id }, opts.map(([v, t]) => btn(t, () => set(v), '', { role: 'radio', 'aria-checked': String(v === val), data: { v } }))));
}
function sheet(app, name, title, back, ...kids) {
  const el = h('div.sheet#' + name + '-sheet', h('header', h('h2', title), btn('Back', app.click(back, 'back'), '', { id: 'back', 'data-back': '1' })), h('div.body', kids));
  app.go(name, el); return el;
}
const home = app => () => app.drawTitle();
const row = (app, attrs, title, sub, f, done) => h('button.row' + (done ? '.done' : ''), { type: 'button', onclick: app.click(f, 'open'), ...attrs }, h('span.rt', h('b', title), sub ? h('small', sub) : null), done ? icon('check') : icon('next'));

export function chapters(app) {
  const d = app.rec();
  const draw = () => sheet(app, 'chapters', 'The Main Series', home(app),
    h('p.lead', 'Eight matches, from a public hall in Groasnachek to the fire at Castle Klaff. Every chapter is open.'),
    seg('Challenge', DIFFICULTY.map((t, i) => [i, t]), app.prefs.diff, v => { app.prefs.diff = v; app.savePrefs(); draw(); }, 'diff'),
    h('div.list#chaplist', row(app, { id: 'ch-learn' }, 'Prologue · Lessons in Azad', 'Learn the game aboard the Limiting Factor.', () => app.learn(0), d.learn > LESSONS.length),
      CHAPTERS.map((c, i) => row(app, { data: { ch: c.id } }, `${i + 1}. ${c.title}`, `${c.sub}. ${c.blurb}`, () => app.story(i), d.done & (1 << i)))));
  draw();
}

const HALLS = ['prow', 'castle', 'palace', 'hall', 'marquee', 'complex', 'conference', 'ship'];
export function free(app) {
  const c = app.prefs.sk;
  const fix = () => { if (!BOARDS[c.board]) c.board = 0; if (![2, 3, 4, 6, 10].includes(c.n)) c.n = 2; if (!LEVELS[c.lv]) c.lv = 1; if (!PREMISES[c.pr]) c.pr = 1; if (!HALLS.includes(c.venue)) c.venue = 'prow'; if (![6, 8, 10, 12].includes(c.rounds)) c.rounds = 10; };
  fix();
  const set = k => v => { c[k] = v; app.savePrefs(); app.sound.play('click'); const y = document.querySelector('#free-sheet .body')?.scrollTop; draw(); document.querySelector('#free-sheet .body').scrollTop = y; };
  const draw = () => sheet(app, 'free', 'Free play', home(app),
    h('div.cols', h('div',
      seg('Board', BOARDS.map((b, i) => [i, b.short]), c.board, set('board'), 'f-board'), h('p.fine', BOARDS[c.board].text),
      seg('Players', [2, 3, 4, 6, 10].map(n => [n, n]), c.n, set('n'), 'f-n'),
      seg('Rivals', LEVELS.map((l, i) => [i, l.name]), c.lv, set('lv'), 'f-lv'),
      seg('Rounds', [6, 8, 10, 12].map(n => [n, n]), c.rounds, set('rounds'), 'f-rounds'),
      seg('Lesser games first', [[false, 'No'], [true, 'Three games']], !!c.lesser, set('lesser'), 'f-lesser'),
      h('label.field', h('span.fl', 'Hall'), h('select#f-venue', { onchange: e => set('venue')(e.target.value) }, HALLS.map(v => h('option', { value: v, selected: v === c.venue }, VENUE_NAMES[v]))))),
    h('div', creed(c.pr, set('pr')))),
    h('div.btns.stick', btn('Begin', app.click(() => app.skirmish({ ...c }), 'open'), 'primary', { id: 'f-go' }), app.rec().best ? h('span.fine', `Best ranked score ${fmt(app.rec().best)}`) : h('span.fine', 'Wins over 8 rounds or more can be ranked.')));
  draw();
}
function creed(val, set) {
  return h('div.field', h('span.fl', 'Your premise'), h('div.creeds', { role: 'radiogroup', 'aria-label': 'Your premise' }, PREMISES.map((p, i) => h('button.creed', { type: 'button', role: 'radio', 'aria-checked': String(i === val), data: { pr: i }, onclick: () => set(i) }, h('b', p.name), h('i', p.creed), h('small', p.text)))));
}

export function puzzles(app) {
  const d = app.rec();
  sheet(app, 'puzzles', 'Set pieces', home(app), h('p.lead', `One turn, no dice, one right idea. Take back as many moves as you like. ${bits(d.solved)} of ${PUZZLES.length} solved.`),
    h('div.list', PUZZLES.map((p, i) => row(app, { data: { pz: p.id } }, `${i + 1}. ${p.name}`, p.text, () => app.puzzle(i), d.solved & (1 << i)))));
}
export function lesser(app) {
  const d = app.rec(), lv = app.lesserLv ?? 1;
  sheet(app, 'lessers', 'Lesser games', home(app), h('p.lead', 'The six short games that open a match of Azad.'),
    seg('Rival', LEVELS.map((l, i) => [i, l.name]), lv, v => { app.lesserLv = v; lesser(app); }),
    h('div.list', LESSER.map((g, i) => row(app, { data: { lg: g.id } }, g.name, g.text.split('. ')[0] + '.', () => app.practise(g.id, lv), d.won & (1 << i)))));
}

// ------------------------------------------------------------ live
export function live(app) {
  const o = app.lo ||= { pr: app.prefs.sk.pr ?? 1, b: 3, k: 0 };
  const set = k => v => { o[k] = v; app.sound.play('click'); const y = document.querySelector('#live-sheet .body').scrollTop; live(app); document.querySelector('#live-sheet .body').scrollTop = y; };
  const ok = !!app.lobby;
  const code = h('input#code', { type: 'text', maxLength: 8, placeholder: 'Table code', autocomplete: 'off', autocapitalize: 'characters', spellcheck: false, 'aria-label': 'Table code', value: app.invite || '' });
  const join = () => { const c = code.value.trim().toUpperCase(); if (!/^[A-Z2-9]{8}$/.test(c)) return app.toast('A table code has eight letters and digits.'); app.invite = ''; app.enterLive({ ...o, code: c }); };
  code.addEventListener('keydown', e => { if (e.key === 'Enter') join(); });
  sheet(app, 'live', 'Live play', home(app),
    h('p.lead', ok ? 'Sit down against other players. The house keeps the true board, so traps and hidden pieces stay secret. Each turn has 90 seconds.' : app.offline ? 'The live halls cannot be reached right now. Solo play still works.' : 'Connecting to the live halls…'),
    h('div.cols', h('div',
      h('div.btns', btn('Quick match', app.click(() => app.enterLive({ ...o, k: 0, quick: true }), 'open'), 'primary', { id: 'lv-quick', disabled: !ok }), btn('Open a private table', app.click(() => app.enterLive({ ...o }), 'open'), '', { id: 'lv-host', disabled: !ok })),
      h('div.btns', code, btn('Join', app.click(join, 'open'), '', { id: 'lv-join', disabled: !ok })),
      seg('Board', [[3, 'Any'], ...BOARDS.map((b, i) => [i, b.short])], o.b, set('b')),
      seg('Fill a private table with house players', [[0, 'No'], [3, 'To 3'], [4, 'To 4']], o.k, set('k')),
      seg('See other players while playing solo', [[true, 'On'], [false, 'Off']], app.prefs.hall, v => { app.prefs.hall = v; app.savePrefs(); live(app); }),
      h('p.fine', `Live wins: ${app.rec().live}`)),
    h('div', creed(o.pr, set('pr')))));
}
export function lobby(app, v, L, o) {
  const leave = btn(v ? 'Leave' : 'Cancel', app.click(app.title, 'back'), '', { id: 'lb-leave', 'data-back': '1' });
  let body;
  if (!v) body = [h('h2', 'Finding a seat…'), h('div.btns', leave)];
  else if (v.phase !== 'lobby') body = [h('h2', 'The board is being set'), h('p', v.members.map(m => alias(m.name)).join(' · ')), h('div.btns', leave)];
  else if (o.quick) body = [h('h2', 'Looking for a rival'), h('p', 'If no one comes within twenty seconds you can play the house instead.'), h('div.spin'), h('div.btns', leave)];
  else {
    const n = v.members.length, ready = n >= 2 && v.members.every(m => m.online);
    body = [h('h2', 'Private table'), h('p', 'Share this code with up to three friends.'), h('output#lb-code', v.code),
      h('ul.seats', v.members.map(m => h('li', alias(m.name) + (m.playerId === app.client.playerId ? ' (you)' : '') + (m.playerId === v.ownerId ? ' · host' : '') + (m.online ? '' : ' · away')))),
      h('div.btns', L.host ? btn(ready ? 'Begin' : 'Waiting for players', app.click(() => L.start(), 'open'), 'primary', { id: 'lb-start', disabled: !ready }) : h('span.fine', 'Waiting for the host to begin.'),
        btn('Copy invite link', () => navigator.clipboard?.writeText(`${location.origin}${location.pathname}?table=${v.code}`).then(() => app.toast('Invite link copied.'), () => app.toast(`Code: ${v.code}`)), '', { id: 'lb-copy' }), leave)];
  }
  app.go('lobby', h('div.sheet.center#lobby', body));
}
export function noRival(app, o) {
  app.go('lobby', h('div.sheet.center#lobby', h('h2', 'No rival came'), h('p', 'The halls are quiet. Play the house while you wait?'),
    h('div.btns', btn('Play the house', app.click(() => app.skirmish({ ...app.prefs.sk, n: 2, pr: o.pr, board: o.b < 3 ? o.b : Math.floor(Math.random() * 3), lesser: false }), 'open'), 'primary', { id: 'lb-house' }), btn('Search again', app.click(() => app.enterLive(o)), '', { id: 'lb-retry' }), btn('Back', app.click(app.title, 'back'), '', { id: 'lb-leave', 'data-back': '1' }))));
}

// ------------------------------------------------------------ codex
const TABS = [['rules', 'Rules'], ['pieces', 'Pieces'], ['bio', 'Biotechs'], ['cards', 'Cards'], ['ground', 'Ground'], ['elements', 'Elements'], ['creeds', 'Premises'], ['lore', 'Lore'], ['controls', 'Controls']];
export function codex(app, back, tab = 'rules') {
  const prose = list => list.map(([t, x]) => h('section', h('h3', t), h('p', x)));
  const piece = k => h('div.entry', h('h3', icon(k.id), k.name), h('p.fine', `Move ${k.mv} · Attack ${k.atk} · Defence ${k.def} · Morale ${k.mor} · Worth ${k.val} · ${ELEMENTS[k.el].name}`), h('p', k.text),
    Object.keys(k.harm).length ? h('p.fine', 'Harmonics: ' + Object.entries(k.harm).map(([t, v]) => `${TERRAIN[t].name} ${v > 0 ? '+' : '−'}${Math.abs(v)}`).join(', ')) : null);
  const B = {
    rules: () => [prose(RULES), prose(BOARDS.map(b => [b.name, b.text]))],
    pieces: () => h('div.entries', KINDS.filter(k => !k.bio).map(piece)),
    bio: () => [h('div.scrollx', h('table.stand', h('thead', h('tr', h('th', 'Strain'), SENSES.map(s => h('th', s.name)), Object.values(GROUNDS).map(g => h('th', g)))), h('tbody', STRAINS.map((s, i) => h('tr', h('td', h('b', s.name)), SENSES.map(x => h('td', x.v[s[x.id]])), Object.keys(GROUNDS).map(g => h('td', KINDS[K[BLOOMS[i][g]]].name))))))), h('div.entries', KINDS.filter(k => k.bio).map(piece))],
    cards: () => h('div.cards', CARDS.map((_, i) => { const c = cardFace(i, { tabIndex: -1 }); c.disabled = true; return c; })),
    ground: () => prose(TERRAIN.map(t => [t.name, t.text])),
    elements: () => h('ul.beats', BEATS.map(([a, , t]) => h('li', { style: { '--c': ELEMENTS[a].color } }, icon(ELEMENTS[a].id), t))),
    creeds: () => PREMISES.map(p => h('section', h('h3', p.name), h('p', h('i', p.creed)), h('p', p.text))),
    lore: () => [prose(LORE), h('p.fine', h('a', { href: 'assets/CREDITS.txt', target: '_blank', rel: 'noopener' }, 'Credits and licences'))],
    controls: () => prose([['Touch', 'Tap a piece, then a lit cell to move or an enemy to see the odds. Tap the enemy again or press Strike. Drag to look around or, from the high seat, to pan. Pinch to zoom and twist to turn. Walk with the stick.'],
      ['Mouse', 'Click to choose and move. Drag to look or pan; right-drag turns the high seat. The wheel zooms. Right-click cancels.'],
      ['Keys', Object.entries(ACTIONS).map(([a, [l]]) => `${keyName(keyFor(app.prefs, a))}: ${l}`).join(' · ') + ' · 1–7: cards · Esc: cancel or menu'],
      ['Gamepad', 'A strike · B cancel · X spare · Y next piece · LB take back · RB ability · D-pad: up view, down end turn, left approach, right threats.']]),
  };
  sheet(app, 'codex', 'Codex', back, h('div.tabs', { role: 'tablist' }, TABS.map(([k, t]) => btn(t, app.click(() => codex(app, back, k)), '', { role: 'tab', 'aria-selected': String(k === tab), data: { tab: k } }))), h('div.page', B[tab]()));
}

// ------------------------------------------------------------ settings
export function settings(app, back) {
  const P = app.prefs, set = (k, v, re) => { P[k] = v; app.applyPrefs(); if (re) { const y = document.querySelector('#settings-sheet .body').scrollTop; settings(app, back); document.querySelector('#settings-sheet .body').scrollTop = y; } };
  const slider = (k, label, min = 0, max = 1, step = 0.05) => { const out = h('output', Math.round(P[k] * 100) + '%'); return h('label.field.sl', h('span.fl', label), h('input', { type: 'range', id: 's-' + k, min, max, step, value: P[k], oninput: e => { out.textContent = Math.round(e.target.value * 100) + '%'; set(k, +e.target.value); } }), out); };
  const tog = (k, label) => seg(label, [[true, 'On'], [false, 'Off']], P[k], v => set(k, v, true), 's-' + k);
  const keys = h('div.keys', Object.entries(ACTIONS).map(([a, [label]]) => { const b = btn(keyName(keyFor(P, a)), () => { b.textContent = 'Press a key'; app.input.capture = code => { if (code !== 'Escape') { const clash = Object.keys(ACTIONS).find(x => x !== a && keyFor(P, x) === code); if (clash) { P.keys[clash] = keyFor(P, a); app.toast(`Swapped with “${ACTIONS[clash][0]}”.`); } P.keys[a] = code; } set('keys', P.keys, true); }; }, '', { 'aria-label': `Key for ${label}` }); return h('div.field', h('span.fl', label), b); }));
  sheet(app, 'settings', 'Settings', () => { app.input.capture = null; back(); }, h('div.cols',
    h('div', h('h3', 'Sound'), slider('voice', 'Voices'), slider('music', 'Music'), slider('sfx', 'Effects'), tog('muted', 'Mute all'), tog('subs', 'Subtitles'), tog('auto', 'Advance dialogue automatically'), tog('chatter', 'Remarks during play'),
      h('h3', 'Picture'), seg('Quality', [['auto', 'Auto'], ...Object.entries(QUALITY).map(([k, q]) => [k, q.name])], P.quality, v => set('quality', v, true), 's-quality'),
      slider('ui', 'Interface size', 0.85, 1.3), slider('shake', 'Screen shake'), slider('flash', 'Flashes'), tog('sway', 'Camera sway and slow motion'), seg('Colours', [['standard', 'Standard'], ['clear', 'High contrast']], P.palette, v => set('palette', v, true))),
    h('div', h('h3', 'Play'), seg('Speed of rivals', [[1, '1×'], [2, '2×'], [4, '4×']], P.speed, v => set('speed', v, true), 's-speed'), seg('Challenge in the story', DIFFICULTY.map((t, i) => [i, t]), P.diff, v => set('diff', v, true)),
      seg('Starting view', [['walk', 'On foot'], ['seat', 'High seat']], P.view, v => set('view', v, true)), tog('confirmMove', 'Confirm each move'), tog('hints', 'Offer advice when idle'), tog('follow', 'Camera follows the action'), tog('hall', 'Other players in the halls'),
      slider('look', 'Look speed', 0.3, 2.5, 0.1), tog('invert', 'Invert vertical look'), tog('haptics', 'Vibration'), tog('runToggle', 'Toggle hurrying'),
      h('details', h('summary', 'Key bindings'), keys, btn('Restore default keys', () => set('keys', { ...DEFAULTS.keys }, true))))));
}
