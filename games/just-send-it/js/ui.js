// Menus: settings, help, crew and results.
import { $, fmt, ordinal, clock } from './hud.js';
import { icon } from './gfx/icons.js';
import { ACTIONS, DEFAULT_BINDS, keyName } from './input.js';
import { SKINS, MEDALS, PERKS, epithet } from './content.js';
import { medalCount, hasMedal, unlocked } from './records.js';

const KEY = 'just-send-it.prefs-v1';
export function loadPrefs() {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const def = { music: 0.7, sfx: 0.9, muted: false, shake: calm ? 0 : 1, flash: calm ? 0.3 : 1, motion: !calm, haptics: true, quality: 'auto', hints: true, captions: false, big: false, assist: '0', binds: structuredClone(DEFAULT_BINDS), skin: 0, seen: [] };
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { /* defaults */ }
  const p = { ...def };
  for (const k in def) if (typeof saved[k] === typeof def[k] && saved[k] !== null) p[k] = saved[k];
  for (const k of ['music', 'sfx', 'shake', 'flash']) p[k] = Math.min(1, Math.max(0, +p[k] || 0));
  p.binds = Object.fromEntries(Object.keys(DEFAULT_BINDS).map(a => [a, Array.isArray(p.binds[a]) ? [0, 1].map(i => (typeof p.binds[a][i] === 'string' ? p.binds[a][i] : '')) : [...DEFAULT_BINDS[a]]]));
  if (!Array.isArray(p.seen)) p.seen = [];
  if (!SKINS[p.skin]) p.skin = 0;
  return p;
}
export function savePrefs(p) { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* private mode */ } }

const h = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(k => k != null)); return n; };

export function renderSettings(p, input, change, inRace) {
  const body = $('settings-body'); body.replaceChildren();
  const row = (label, note, ctl, id) => { const l = h('label', {}, label, note ? h('small', { textContent: note }) : null); if (id) { l.htmlFor = id; ctl.id = id; } body.append(h('div', { className: 'set' }, l, ctl)); };
  const range = (k, label, note) => { const i = h('input', { type: 'range', min: 0, max: 100, step: 5, value: Math.round(p[k] * 100) }); i.oninput = () => { p[k] = i.value / 100; change(k); }; row(label, note, i, `s-${k}`); };
  const tog = (k, label, note) => { const b = h('button', { className: 'tog', type: 'button' }); b.setAttribute('role', 'switch'); const paint = () => { b.setAttribute('aria-checked', p[k]); b.textContent = p[k] ? 'ON' : 'OFF'; }; paint(); b.onclick = () => { p[k] = !p[k]; paint(); change(k); }; row(label, note, b, `s-${k}`); };
  const sel = (k, label, note, opts) => { const s = h('select'); for (const [v, t] of opts) s.add(new Option(t, v, false, p[k] === v)); s.onchange = () => { p[k] = s.value; change(k); }; row(label, note, s, `s-${k}`); };
  range('music', 'Music'); range('sfx', 'Sound effects');
  range('shake', 'Screen shake'); range('flash', 'Flashes and glows');
  tog('motion', 'Camera motion', 'Speed zoom, swoops and slow motion');
  tog('haptics', 'Vibration', 'On phones and controllers that support it');
  sel('quality', 'Graphics', 'Shadows change after a reload', [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']]);
  tog('hints', 'Hints'); tog('captions', 'Sound captions', 'Describe important sounds in text'); tog('big', 'Larger HUD text');
  sel('assist', 'Assist (solo)', inRace ? 'Applies from the next solo race. Assisted runs stay off the leaderboard.' : 'Assisted runs stay off the leaderboard', [['0', 'Off'], ['1', 'Wider timing'], ['2', 'Wider timing, auto-send'], ['slow', 'Wider timing, 80% speed']]);

  body.append(h('h3', { textContent: 'Controls' }));
  const grid = h('div', { id: 'binds' }), warn = h('p', { id: 'bind-warn' }); warn.setAttribute('role', 'status');
  const paint = () => {
    grid.replaceChildren();
    for (const a in ACTIONS) {
      grid.append(h('span', { textContent: ACTIONS[a] }));
      for (const i of [0, 1]) {
        const b = h('button', { type: 'button', textContent: keyName(p.binds[a][i]) }); b.setAttribute('aria-label', `${ACTIONS[a]} key ${i + 1}: ${keyName(p.binds[a][i])}`);
        b.onclick = () => {
          b.textContent = 'Press a key'; b.classList.add('wait');
          input.capture = code => {
            warn.textContent = '';
            if (code !== 'Escape') {
              for (const o in p.binds) p.binds[o] = p.binds[o].map((c, j) => { if (c === code && !(o === a && j === i)) { if (o !== a) warn.textContent = `${keyName(code)} moved here from “${ACTIONS[o]}”.`; return ''; } return c; });
              p.binds[a][i] = code;
              for (const o in p.binds) if (!p.binds[o][0] && p.binds[o][1]) p.binds[o] = [p.binds[o][1], ''];
              change('binds');
            }
            paint();
          };
        };
        grid.append(b);
      }
    }
  };
  paint();
  const reset = h('button', { className: 'btn ghost', type: 'button', textContent: 'Reset controls' });
  reset.onclick = () => { p.binds = structuredClone(DEFAULT_BINDS); warn.textContent = ''; change('binds'); paint(); };
  body.append(grid, warn, reset);
}

export function renderHelp(p) {
  const k = a => p.binds[a].filter(Boolean).map(c => `<kbd>${keyName(c)}</kbd>`).join('');
  const cards = [
    ['bolt', '#ffd23f', 'Send first, think never', 'When the prompt pops, hit SEND. The faster you commit, the bigger the glory. Dawdle and you’ll stop to overthink.'],
    ['up', '#ff9a3d', 'Trust the ramp', 'Line up with the orange ramp. In mid-air, press again as the rings meet to grab whatever the universe provides.'],
    ['smash', '#ff6a7a', 'Red tape is for smashing', 'Crates, paperwork and dithering clerks go flying. The queue beside them is the slow way.'],
    ['door', '#7fd8ff', 'Every door is right', 'Pick any door quickly. Changing your mind again and again is the only wrong answer.'],
    ['shield', '#b8a8ff', 'Dodge the dull stuff', 'Heavy purple obstacles, meeting zones, rolling hazards and red stamp targets all hurt. Hop the low barriers.'],
    ['star', '#7CFFC0', 'Fill your vibes', 'Bold moves build vibes and your combo. Top out the bar for eight seconds of unstoppable FULL SEND.'],
    ['crown', '#ffc21a', 'Glory wins', 'Most glory takes the race. Crowns go to whoever grabs them first, and crossing the line early pays a big bonus.'],
    ['people', '#a8c8ff', 'Better together', 'Send alongside a rival for a Send Train, tail them to draft, or barge past an overthinker to shove them in. In the last leg, everyone wears Iffy down together.'],
  ];
  $('help-body').innerHTML = `<div class="how">${cards.map(([i, c, t, d]) => `<div><i style="--c:${c}">${icon(i)}</i><p><b>${t}</b>${d}</p></div>`).join('')}</div>
  <h3>Controls</h3><dl class="keys"><dt>${k('left')} ${k('right')}</dt><dd>Steer</dd><dt>${k('send')}<kbd>CLICK</kbd></dt><dd>Send it · hop · grab in mid-air</dd><dt>${k('cheer')}</dt><dd>Cheer at your rivals</dd><dt>${k('pause')}</dt><dd>Pause · <kbd>M</kbd> mutes</dd>
  <dt>Touch</dt><dd>Left thumb steers on the arrows or by dragging. Right thumb sends.</dd><dt>Gamepad</dt><dd>Stick steers, A sends, Y cheers, Start pauses.</dd></dl>
  <h3>Perks on the road</h3><div class="how">${Object.values(PERKS).map(q => `<div><i style="--c:#d8ccff">${icon(q.icon)}</i><p><b>${q.name}</b>${q.text}</p></div>`).join('')}</div>`;
}

export function renderGarage(rec, p, portraits, choose) {
  $('skins').replaceChildren(...SKINS.map((s, i) => {
    const open = unlocked(rec, i);
    const b = h('button', { className: `skin${open ? '' : ' locked'}`, type: 'button' });
    b.style.setProperty('--c', s.cape); b.setAttribute('aria-pressed', i === p.skin); b.dataset.skin = i;
    if (!open) b.setAttribute('aria-disabled', 'true');
    const img = portraits[i] ? h('img', { src: portraits[i], alt: '' }) : h('i', { className: 'ph' });
    b.append(img, h('b', { textContent: s.name }), h('span', { textContent: open ? s.blurb : `Earn ${s.need} medals (${medalCount(rec)}/${s.need})` }));
    b.onclick = () => { if (open) choose(i); else { b.classList.remove('no'); void b.offsetWidth; b.classList.add('no'); choose(-1); } };
    return b;
  }));
  $('medal-n').textContent = `${medalCount(rec)}/${MEDALS.length}`;
  $('medals').replaceChildren(...MEDALS.map((m, i) => { const li = h('li', { className: hasMedal(rec, i) ? 'got' : '' }); li.innerHTML = `<i>${icon(hasMedal(rec, i) ? 'star' : 'lock')}</i><div><b>${m.name}</b>${m.text}</div>`; return li; }));
}

const PARTS = { sends: 'Bold sends', air: 'Mid-air grabs', style: 'Style and smashing', sparks: 'Sparks', crowns: 'Crowns', team: 'Teamwork and Iffy', finish: 'Finish bonus' };
export function renderTable(table) {
  $('r-table').replaceChildren(...table.slice(0, 8).map(r => h('li', { className: (r.me ? 'me' : '') + (r.remote ? ' live' : '') }, h('span', { textContent: r.name }), h('b', { textContent: fmt(r.score) }))));
}
export function renderPlace(run, place, of) {
  const won = run.finished && place === 1;
  $('r-place').textContent = run.finished ? ordinal(place) : '—';
  $('r-place').dataset.p = !run.finished ? 'n' : place <= 3 ? place : 'n';
  $('r-title').textContent = !run.finished ? 'Out of time' : won ? 'Absolute legend!' : place <= 3 ? 'Podium stuff!' : 'You sent it!';
  $('r-kicker').textContent = run.finished ? `Finished in ${clock(Math.floor(run.time))} · ${of} racers` : `${Math.round((run.dist / run.length) * 100)}% of the way there`;
}
export function renderResults(run, res) {
  renderPlace(run, run.place, run.of);
  $('r-epithet').textContent = `Title earned: ${epithet(run)}`;
  $('r-score').textContent = '0'; $('r-score').dataset.v = run.score;
  $('r-best').hidden = !(res.best && run.score > 0);
  $('r-parts').replaceChildren(...Object.entries(PARTS).filter(([k]) => run.parts[k] > 0).flatMap(([k, t]) => [h('dt', { textContent: t }), h('dd', { textContent: fmt(run.parts[k]) })]));
  renderTable(run.table);
  $('r-stats').replaceChildren(...[[run.fearless, 'fearless sends'], [run.chains, 'mid-air grabs'], [run.bestCombo, 'best streak'], [run.stalls, run.stalls === 1 ? 'overthink' : 'overthinks']].map(([n, t]) => h('li', {}, h('b', { textContent: n }), t)));
  const aw = [...res.skins.map(s => [`${s.name} joined the crew!`, 'Pick them from the Crew menu', 'people']), ...res.earned.map(m => [m.name, m.text, 'star'])];
  $('r-awards').replaceChildren(...aw.map(([t, d, i], n) => { const a = h('div', { className: 'award' }); a.style.animationDelay = `${0.8 + n * 0.25}s`; a.innerHTML = `<i>${icon(i)}</i><div><b>${t}</b>${d}</div>`; return a; }));
  $('over').querySelector('.scroll').scrollTop = 0;
}
