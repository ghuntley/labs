// Chart, tinker, memories, settings and manual.
import { $ } from './hud.js';
import { world, W, H, REGIONS, FLOOR, GHOST, keysIn } from './world.js';
import { UPGRADES } from './tuning.js';
import { MEMORIES } from './story.js';
import { drawArt } from './art.js';
import { ACTIONS, DEFAULT_KEYS, keyName } from './input.js';

const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const ICONS = {
  mirror: '<path d="M4 20L20 4M14 4h6v6M4 10l4 4M10 4L4 10" /><path d="M15 15l5 5m0-5v5h-5"/>',
  lunge: '<path d="M3 12h18M15 6l6 6-6 6M3 7h6M3 17h6"/>',
  spin: '<path d="M12 3a9 9 0 1 0 9 9"/><path d="M21 4v8h-8"/>',
  chain: '<path d="M2 6l6 6-6 6M9 6l6 6-6 6M16 6l6 6-6 6"/>',
  veil: '<path d="M12 2l8 4v6c0 5-4 8-8 10-4-2-8-5-8-10V6z"/><circle cx="12" cy="11" r="3"/>',
  cell: '<path d="M12 5v14M5 12h14"/>',
  capacitor: '<path d="M13 2L5 14h6l-1 8 9-12h-6z"/>',
  heart: '<path d="M12 21C5 15 3 12 3 8.5A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 9 1.5C21 12 19 15 12 21z"/>',
};

// ------------------------------------------------------------------ chart
let base = null;
const RC = ['#6d7a90', '#b09a70', '#5f86a8', '#6f9a58', '#b04050'];
function mapBase() {
  if (base) return base;
  base = el('canvas', { width: W, height: H });
  const g = base.getContext('2d'), img = g.createImageData(W, H);
  const cols = RC.map(c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)));
  for (let k = 0; k < W * H; k++) {
    const c = world.cell[k]; if (!c || c === GHOST || c === 5) continue;
    const col = cols[world.reg[k]], edge = !world.cell[k + 1] || !world.cell[k - 1] || !world.cell[k + W] || !world.cell[k - W];
    const m = c === FLOOR ? (edge ? 1.25 : 0.55) : 0.3;
    img.data.set([col[0] * m, col[1] * m, col[2] * m, 255], k * 4);
  }
  g.putImageData(img, 0, 0);
  return base;
}
export function drawMap(game, t = 0) {
  const cv = $('mapc'), g = cv.getContext('2d'), S = 2, prog = game.R.prog;
  g.imageSmoothingEnabled = false;
  g.fillStyle = '#08070a'; g.fillRect(0, 0, cv.width, cv.height);
  g.fillStyle = '#17141a'; for (let i = 0; i < W; i += 20) g.fillRect(i * S, 0, 1, H * S); for (let j = 0; j < H; j += 20) g.fillRect(0, j * S, W * S, 1);
  g.drawImage(mapBase(), 0, 0, W * S, H * S);
  const dia = (x, z, r, c, fill = true) => { g.beginPath(); g.moveTo(x * S, z * S - r); g.lineTo(x * S + r, z * S); g.lineTo(x * S, z * S + r); g.lineTo(x * S - r, z * S); g.closePath(); if (fill) { g.fillStyle = c; g.fill(); g.strokeStyle = '#000'; g.lineWidth = 1.5; g.stroke(); } else { g.strokeStyle = c; g.lineWidth = 2; g.stroke(); } };
  for (const gt of world.gates) if (gt.kind !== 'seal') { g.fillStyle = game.open[gt.id] ? '#3c6' : gt.kind === 'bridge' ? '#234' : '#ff3b30'; g.fillRect(gt.x * S - 1, gt.z * S - 1, gt.w * S + 2, gt.h * S + 2); }
  g.font = '11px Pix, monospace'; g.textAlign = 'center';
  for (const [r, x, z] of [[0, 150, 260], [1, 150, 152], [2, 60, 212], [3, 240, 204], [4, 196, 30]]) { g.fillStyle = RC[r]; g.fillText(REGIONS[r].name.toUpperCase(), x * S, Math.min(H * S - 4, z * S + (r === 1 ? 6 : 0))); }
  for (const k of world.keys) { const got = prog.keys & (1 << k.id); if (got) continue; const e = world.encs[k.enc]; const at = game.keyReady(k) ? k : { x: e.cx, z: e.cz }; dia(at.x, at.z, 7, '#62e6e0', game.keyReady(k)); }
  for (const e of world.encs) if (e.boss) {
    const i = ['harbour', 'reel', 'queen'].indexOf(e.boss), dead = prog.bosses & (1 << i);
    g.strokeStyle = dead ? '#ffcf70' : '#ff3b30'; g.lineWidth = 3; g.beginPath(); g.arc(e.cx * S, e.cz * S, 13, 0, 7); g.stroke();
    g.fillStyle = g.strokeStyle; g.font = '800 18px Cond, sans-serif'; g.fillText(dead ? '✓' : '!', e.cx * S, e.cz * S + 6);
  }
  for (const p of world.pads) { const on = prog.pads & (1 << p.id); g.fillStyle = on ? '#80d8ff' : '#445'; g.fillRect(p.x * S - 5, p.z * S - 5, 10, 10); g.strokeStyle = '#000'; g.lineWidth = 1; g.strokeRect(p.x * S - 5, p.z * S - 5, 10, 10); }
  for (const m of world.memories) if (game.save.mem & (1 << m.id)) { g.fillStyle = '#ff8090'; g.fillRect(m.x * S - 3, m.z * S - 3, 6, 6); }
  const goal = game.goal();
  if (goal) { g.strokeStyle = '#ffcf70'; g.lineWidth = 2; g.setLineDash([4, 4]); g.beginPath(); g.arc(goal.x * S, goal.z * S, 16 + Math.sin(t * 5) * 3, 0, 7); g.stroke(); g.setLineDash([]); }
  for (const a of game.allies.values()) if (!a.bot) dia(a.x, a.z, 7, '#c78cff');
  const p = game.p; g.save(); g.translate(p.x * S, p.z * S); g.rotate(p.a);
  g.fillStyle = '#fff'; g.strokeStyle = '#ff3b30'; g.lineWidth = 3; g.beginPath(); g.moveTo(12, 0); g.lineTo(-8, -8); g.lineTo(-4, 0); g.lineTo(-8, 8); g.closePath(); g.stroke(); g.fill(); g.restore();
}

export function canTravel(game) { return !game.activeEnc && game.p.st !== 'down' && game.p.st !== 'dead'; }
export function canForge(game) {
  if (!canTravel(game)) return false;
  const near = (o, r) => Math.hypot(o.x - game.p.x, o.z - game.p.z) < r;
  return game.region === 1 || near(world.forge, 8) || world.pads.some(p => near(p, 7));
}

export function buildChart(game, tab, act) {
  for (const b of document.querySelectorAll('.tabs button')) { const on = b.dataset.tab === tab; b.setAttribute('aria-selected', on); $('body-' + b.dataset.tab).hidden = !on; }
  if (tab === 'map') {
    drawMap(game);
    const ok = canTravel(game);
    $('padlist').replaceChildren(...world.pads.map(p => {
      const on = !!(game.R.prog.pads & (1 << p.id));
      const b = el('button', { disabled: !on || !ok, onclick: () => act.travel(p.id) }, el('span', { textContent: on ? p.name : '· · · · ·' }), el('small', { textContent: on ? REGIONS[p.reg].code : '' }));
      b.dataset.pad = p.id; return b;
    }));
    const k = r => `${keysIn(game.R.prog.keys, r)}/3`;
    $('mapnote').textContent = (ok ? 'Choose a lit waylamp to travel. ' : 'Waylamps are silent during a fight. ') + `Sigils: west ${k(2)}, east ${k(3)}. Two open each gate.`;
  } else if (tab === 'forge') {
    const ok = canForge(game);
    $('fil2').textContent = game.wallet;
    $('forgenote').textContent = ok ? 'The Tinker’s line is open.' : 'Stand at a waylamp or in the Lantern Court to install.';
    $('uplist').replaceChildren(...UPGRADES.map((u, i) => {
      const own = !!(game.save.up & (1 << i));
      const b = el('button', { className: 'up' + (own ? ' own' : ''), disabled: own || !ok || game.wallet < u.cost, onclick: () => { act.buy(i); buildChart(game, 'forge', act); ($('uplist').querySelector('button:enabled') || $('tab-forge')).focus({ preventScroll: true }); } });
      b.dataset.up = u.id;
      b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[u.id]}</svg>`;
      const cost = el('em'); if (own) cost.textContent = 'INSTALLED'; else cost.append(el('i', { className: 'ic fil' }), String(u.cost));
      b.append(el('b', { textContent: u.name }), cost, el('span', { textContent: u.text }));
      return b;
    }));
  } else {
    $('memlist').replaceChildren(...MEMORIES.map((m, i) => {
      if (!(game.save.mem & (1 << i))) return el('div', { className: 'mem locked' }, el('small', { textContent: 'NO SIGNAL' }), el('span', { textContent: REGIONS[world.memories[i].reg].name }));
      const c = el('canvas'); drawArt(c, m.art, 1);
      return el('div', { className: 'mem' }, c, el('small', { textContent: m.code }), el('b', { textContent: m.title }), el('p', { textContent: m.text }));
    }));
  }
}

// ------------------------------------------------------------------ settings
export const defaultPrefs = () => {
  const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  return { music: 0.7, sfx: 0.8, muted: false, shake: calm ? 0 : 0.8, flash: calm ? 0.3 : 1, glitch: calm ? 0.2 : 1, motion: !calm, quality: 'auto', crt: true, text: 1,
    hints: true, guide: true, captions: false, rumble: true, aim: true, mouseAim: true, hold: true, echo: true, speed: 1, extraHp: 0, god: false, keys: JSON.parse(JSON.stringify(DEFAULT_KEYS)) };
};
export function loadPrefs(raw) {
  const d = defaultPrefs();
  if (!raw || typeof raw !== 'object') return d;
  for (const k in d) if (k !== 'keys' && typeof raw[k] === typeof d[k]) d[k] = raw[k];
  for (const k of ['music', 'sfx', 'shake', 'flash', 'glitch']) d[k] = Math.min(1, Math.max(0, d[k] || 0));
  if (raw.keys && typeof raw.keys === 'object') for (const a in DEFAULT_KEYS) if (Array.isArray(raw.keys[a])) d.keys[a] = raw.keys[a].filter(c => typeof c === 'string').slice(0, 3);
  if (!d.keys.pause.length) d.keys.pause = ['Escape'];
  return d;
}

export function buildSettings(prefs, input, changed) {
  const root = $('setlist'), y = root.scrollTop; root.replaceChildren();
  const head = t => root.append(el('h3', { textContent: t }));
  const row = (label, ctl, note) => { const s = el('span', { textContent: label }); if (note) s.append(el('small', { textContent: note })); ctl.setAttribute('aria-label', label); root.append(el('div', { className: 'opt' }, s, ctl)); return ctl; };
  const range = (k, label) => row(label, el('input', { type: 'range', id: 'o-' + k, min: 0, max: 1, step: 0.1, value: prefs[k], oninput: e => { prefs[k] = +e.target.value; changed(k); } }));
  const toggle = (k, label, note) => { const b = row(label, el('button', { className: 'btn', id: 'o-' + k, type: 'button' }), note); const paint = () => { b.textContent = prefs[k] ? 'On' : 'Off'; b.setAttribute('aria-pressed', prefs[k]); }; paint(); b.onclick = () => { prefs[k] = !prefs[k]; paint(); changed(k); }; };
  const pick = (k, label, opts, note) => { const s = row(label, el('select', { id: 'o-' + k, onchange: e => { prefs[k] = typeof prefs[k] === 'number' ? +e.target.value : e.target.value; changed(k); } }), note); for (const [v, t] of opts) s.append(new Option(t, v, false, prefs[k] === v)); };
  head('Sound');
  toggle('muted', 'Mute all'); range('music', 'Music'); range('sfx', 'Effects'); toggle('captions', 'Sound captions', 'Name important sounds on screen');
  head('Picture & comfort');
  pick('quality', 'Resolution', [['auto', 'Auto'], ['low', 'Low'], ['mid', 'Standard'], ['high', 'Sharp']], 'Shadow detail applies after reloading');
  range('shake', 'Screen shake'); range('flash', 'Flashes'); range('glitch', 'Glitch distortion');
  toggle('motion', 'Camera look-ahead'); toggle('crt', 'Scanlines');
  pick('text', 'Text size', [[1, '100%'], [1.15, '115%'], [1.3, '130%']]);
  head('Controls');
  toggle('mouseAim', 'Aim with mouse'); toggle('aim', 'Aim assist', 'For keys, sticks and touch'); toggle('hold', 'Hold to keep attacking'); toggle('rumble', 'Vibration');
  toggle('hints', 'Hints'); toggle('guide', 'Mote shows the way');
  toggle('echo', 'Echo companion', 'A sister signal fights beside you while no one else is on the tide');
  head('Assist');
  root.append(el('p', { className: 'note', textContent: 'Shape the crossing to suit you. Progress and upgrades are kept; assisted sessions stay off the leaderboard.' }));
  pick('speed', 'Game speed', [[1, '100%'], [0.9, '90%'], [0.8, '80%'], [0.7, '70%'], [0.6, '60%']], 'Applies when playing without live company');
  pick('extraHp', 'Extra light', [[0, 'None'], [2, '+2'], [5, '+5']]);
  toggle('god', 'Unbreakable', 'Take no damage');
  head('Key bindings');
  for (const [a, label] of ACTIONS) {
    const b = row(label, el('button', { className: 'btn', type: 'button', id: 'k-' + a, textContent: prefs.keys[a].map(keyName).join(' / ') || '—' }));
    b.setAttribute('aria-label', `Rebind ${label}`);
    b.onclick = () => {
      b.textContent = 'Press a key'; b.classList.add('wait');
      input.capture = code => {
        if (code !== 'Escape') {
          for (const o in prefs.keys) if (o !== a && prefs.keys[o].includes(code)) { prefs.keys[o] = prefs.keys[o].filter(c => c !== code); root.dataset.moved = o; }
          prefs.keys[a] = [code, ...prefs.keys[a].filter(c => c !== code)].slice(0, 3);
          if (!prefs.keys.pause.length) prefs.keys.pause = ['Escape'];
          changed('keys');
        }
        const moved = root.dataset.moved; delete root.dataset.moved;
        buildSettings(prefs, input, changed);
        const nb = $('k-' + a); nb.focus({ preventScroll: true });
        if (moved) nb.parentNode.firstChild.append(el('small', { textContent: `Taken from “${ACTIONS.find(x => x[0] === moved)[1]}”` }));
      };
    };
  }
  row('Restore default keys', el('button', { className: 'btn', type: 'button', textContent: 'Reset', onclick: () => { prefs.keys = JSON.parse(JSON.stringify(DEFAULT_KEYS)); changed('keys'); buildSettings(prefs, input, changed); } }));
  root.scrollTop = y;
}

export function buildHelp(label) {
  const rows = [['Move', 'move'], ['Slash (hold to repeat)', 'slash'], ['Flicker', 'dash'], ['Fire sidearm', 'shoot'], ['Use a repair cell', 'heal'], ['Interact', 'use'], ['Change sidearm', 'swap'], ['Release Chorus', 'burst'], ['Chart & Tinker', 'map'], ['Regroup with sisters', 'regroup'], ['Pause', 'pause']];
  const tb = el('table'); for (const [n, a] of rows) tb.append(el('tr', {}, el('td', { textContent: n }), el('td', {}, el('kbd', { textContent: label(a) }))));
  const ul = items => el('ul', {}, ...items.map(([b, t]) => el('li', {}, el('b', { textContent: b + ' ' }), t)));
  $('helpbody').replaceChildren(
    el('h3', { textContent: 'Controls' }), tb,
    el('h3', { textContent: 'How to fight' }), ul([
      ['Cut in threes.', 'The third stroke hits hardest, knocks foes into the sea and cuts their shots out of the air.'],
      ['Flicker.', 'You cannot be harmed mid-dash, and dashes cross gaps. Press again just as one ends to chain it cheaply. Dashing through a blow at the last instant refunds it.'],
      ['Trade steel for light.', 'Every cut that lands recharges your sidearm. Blue crystals do too.'],
      ['Read the red.', 'Each attack is drawn on the floor before it lands. Step out, then punish.'],
      ['Mend in the gaps.', 'A repair cell takes a moment. A blow interrupts it.'],
      ['Bulwarks', 'block from the front. Get behind them or wait for the lunge.'],
    ]),
    el('h3', { textContent: 'The crossing' }), ul([
      ['Two shores,', 'west and east of the Lantern Court. Each hides three sigils; two open the way to its warden.'],
      ['Filament', 'buys new techniques from the Tinker, in the Court or at any waylamp.'],
      ['Mote,', 'your lantern moth, points the way and drifts toward secrets. Some paths only look like water.'],
      ['Falling', 'returns you to the last waylamp or the edge of the fight. Nothing earned is lost.'],
    ]),
    el('h3', { textContent: 'Together' }), ul([
      ['Live tide', 'holds up to four. Joining someone brings you to their side; if they are further along, you visit as a guest and your own crossing waits for you.'],
      ['Resonance.', 'Strike what a sister just struck for 50% more damage.'],
      ['Chorus', 'fills as you fight together. Anyone can release it to blast the area and mend the whole company.'],
      ['Relight', 'a fallen sister by standing beside her.'],
    ]),
  );
}
