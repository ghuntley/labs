// Menus: chapters, archive, manual, settings and credits.
import { CHAPTERS, PARTS, label } from './story/index.js';
import { grade, found } from './rules.js';
import { ACTIONS, keyName, defaultKeys, PAD_NAMES } from './input.js';
import { TIERS, TIER_NAMES } from './gfx/quality.js';
import { LIVERY } from './live.js';

const $ = id => document.getElementById(id);
export const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(k => k != null)); return e; };
export const GRADES = ['', 'D', 'C', 'B', 'A', 'S'];
export const VERDICTS = ['', 'Referred for further diagnostics.', 'Serviceable, with reservations.', 'Satisfactory in most respects.', 'Exemplary conduct.', 'Impeccable. Beyond reproach.'];
const bits = n => [1, 2, 4, 8].filter(b => n & b).length;
export const unlocked = (d, i) => d.open === 1 || i === 0 || i <= d.ch || grade(d, i) > 0 || grade(d, i - 1) > 0;

export function openDlg(id) { const d = $(id); if (!d.open) d.showModal(); d.querySelector('.scroll').scrollTop = 0; return d; }
export const anyDlg = () => document.querySelector('dialog[open]');

export function chapters(d, pick, unlock) {
  const body = $('chbody'); body.replaceChildren();
  const u = $('unlock'); u.textContent = d.open ? 'All chapters open' : 'Open all chapters'; u.disabled = !!d.open; u.onclick = () => { unlock(); chapters({ ...d, open: 1 }, pick, unlock); };
  let cur = null;
  PARTS.forEach((P, pi) => {
    const grid = el('div', { className: 'chs' });
    for (const c of CHAPTERS) if (c.part === pi) {
      const g = grade(d, c.idx), ok = unlocked(d, c.idx), r = bits(found(d, c.idx));
      const b = el('button', { className: 'ch' + (c.idx === d.ch ? ' cur' : ''), disabled: !ok, onclick: () => { $('dlg-chapters').close(); pick(c.idx); } },
        el('span', { className: 'n', textContent: c.n === 'E' ? '∞' : c.n }), el('b', { textContent: ok ? c.title : 'Not yet reached' }),
        el('em', { textContent: g ? `${c.idx === d.ch && d.st ? 'Resume · ' : ''}${GRADES[g]} · ◆${r}/4` : ok ? (c.idx === d.ch ? (d.st ? 'Resume' : 'Next') : '') : '🔒︎' }),
        el('small', { textContent: ok ? c.blurb : label(c) }));
      b.dataset.ch = c.id; b.setAttribute('aria-label', `${label(c)}: ${ok ? c.title : 'locked'}${g ? `, grade ${GRADES[g]}` : ''}`);
      if (c.idx === d.ch) cur = b; grid.append(b);
    }
    body.append(el('section', { className: 'part' }, el('h3', {}, `Part ${P.n} · ${P.title}`, el('span', { textContent: P.code })), grid));
  });
  openDlg('dlg-chapters'); cur?.scrollIntoView({ block: 'center' });
}

const recEl = (c, r, i, mask, listen) => mask & (1 << i)
  ? el('div', { className: 'rec' }, el('b', { textContent: r.title }), el('p', { textContent: r.text }), listen ? el('button', { textContent: 'Listen', onclick: () => listen(c, r) }) : null)
  : el('div', { className: 'rec missing' }, el('b', { textContent: 'Unfiled record' }));

export function archive(d, listen) {
  const body = $('logbody'); body.replaceChildren(); $('log-h').textContent = 'Archive';
  let n = 0;
  for (const c of CHAPTERS) { const m = found(d, c.idx); if (!m) continue; n += bits(m); body.append(el('h3', { textContent: `${label(c)} · ${c.title}` }), ...c.rec.map((r, i) => recEl(c, r, i, m, listen))); }
  body.prepend(el('p', { textContent: n ? `${n} of ${CHAPTERS.length * 4} records filed.` : 'Nothing filed yet. Records glint blue in out-of-the-way places. Scan to reveal them.' }));
  openDlg('dlg-log');
}
export function taskLog(g, hud, listen, others = []) {
  const body = $('logbody'), c = g.ch; $('log-h').textContent = 'Task log';
  const goal = g.goalText || g.S?.s.text || 'Attend to the conversation.';
  body.replaceChildren(el('h3', { textContent: `${label(c)} · ${c.title}` }), el('p', {}, el('i', { textContent: c.blurb })),
    el('h3', { textContent: 'Current task' }), el('p', { textContent: goal }),
    ...(others.length ? [el('h3', { textContent: 'On the rota' }), ...others.map(q => el('div', { className: 'rec' }, el('b', { textContent: q.name }), el('p', { textContent: `${label(CHAPTERS[q.c])} · ${CHAPTERS[q.c].title}` }),
      q.c === g.idx ? null : el('button', { textContent: 'Join them', onclick: () => { hud.joining = q; $('dlg-log').close(); } })))] : []),
    el('h3', { textContent: 'Records' }), ...c.rec.map((r, i) => recEl(c, r, i, g.found, listen)));
  if (hud.tasks.length) body.append(el('h3', { textContent: 'Completed' }), el('ul', {}, ...hud.tasks.slice(-8).map(t => el('li', { textContent: t }))));
  if (hud.log.length) body.append(el('h3', { textContent: 'Recent conversation' }), el('div', { className: 'tx' }, ...hud.log.slice(-20).reverse().map(l => { const b = el('b', { textContent: l.name || 'Narration' }); if (l.col) b.style.color = l.col; return el('p', {}, b, l.text); })));
  openDlg('dlg-log');
}

export function manual(prefs, device) {
  const k = a => device === 'pad' ? PAD_NAMES[a] || '—' : (prefs.keys[a] || []).map(keyName).join(' / ');
  const rows = device === 'touch' ? [['Left thumb', 'Walk. Push past the ring to hurry.'], ['Drag right side', 'Look around'], ['Use', 'Interact, work, continue a conversation'], ['Dodge', 'Sidestep danger'], ['Scan', 'Reveal records and the path; stun pursuers'], ['Wave', 'Greet other valets']]
    : [[device === 'pad' ? PAD_NAMES.move : k('up') + ' ' + ['left', 'down', 'right'].map(a => keyName(prefs.keys[a][0])).join(' '), 'Walk'], [device === 'pad' ? PAD_NAMES.cam : 'Drag mouse', 'Look around'], ...ACTIONS.slice(4).filter(([a]) => device !== 'pad' || PAD_NAMES[a]).map(([a, n]) => [k(a), n]), ...(device === 'pad' ? [] : [['1 – 9', 'Choose a response']])];
  const P = t => el('p', { textContent: t });
  $('helpbody').replaceChildren(el('h3', { textContent: 'Controls' }), el('dl', { className: 'keys' }, ...rows.flatMap(([a, b]) => [el('dt', {}, el('kbd', { textContent: a, style: 'display:inline-grid' })), el('dd', { textContent: b })])),
    el('h3', { textContent: 'Duties' }), P('The golden diamond marks your current task. Follow it, and interact when prompted. For careful work, press as the needle crosses the band; the bright centre is impeccable.'),
    P('When questioned, choose the answer a valet\'s logic supports. A wrong answer costs a little standing and nothing more.'),
    P('Hold the interact button, or press Skip, to pass over a scene. Progress is saved automatically as you play. Continue on the title screen picks up where you left off.'),
    el('h3', { textContent: 'Hazards' }), P('Valets are not built for combat. Red circles fill before something lands: sidestep out of them. A scan pulse briefly stuns nearby pursuers. If your chassis fails you restart at the beginning of that task.'),
    el('h3', { textContent: 'Records' }), P('Each chapter hides four records, marked in blue. Scanning reveals those nearby.'),
    el('h3', { textContent: 'The duty rota' }), P('Up to six valets share a live rota. Finishing tasks, doing odd jobs (green rings) and assisting a colleague all fill the shared mutual-aid meter. When it is full, everyone earns half again as many points for thirty seconds. Odd jobs are shared: once one valet has done a job it rests for a while. You can join a colleague in their chapter from the roster. Offline, household staff keep you company.'));
  openDlg('dlg-help');
}

export function settings(prefs, change, input) {
  const body = $('setbody'); body.replaceChildren();
  const row = (name, ctl, note) => body.append(el('label', { className: 'opt' }, el('span', {}, name, note ? el('small', { textContent: note }) : null), ctl));
  const range = (k, name, min = 0, max = 1, step = 0.05, note) => { const i = el('input', { type: 'range', min, max, step, value: prefs[k], id: 'set-' + k }); i.oninput = () => { prefs[k] = +i.value; change(k); }; row(name, i, note); };
  const check = (k, name, note) => { const i = el('input', { type: 'checkbox', checked: prefs[k], id: 'set-' + k }); i.onchange = () => { prefs[k] = i.checked; change(k); }; row(name, i, note); };
  const pick = (k, name, opts, note) => { const s = el('select', { id: 'set-' + k }, ...opts.map(([v, t]) => el('option', { value: v, textContent: t, selected: String(prefs[k]) === String(v) }))); s.onchange = () => { prefs[k] = typeof prefs[k] === 'number' ? +s.value : s.value; change(k); }; row(name, s, note); };
  const h = t => body.append(el('h3', { textContent: t }));
  h('Sound');
  range('voice', 'Voices'); range('music', 'Music'); range('sfx', 'Effects'); check('muted', 'Mute everything');
  h('Story');
  check('subs', 'Subtitles', 'Shown for voiced lines. Unvoiced lines always appear.');
  check('follow', 'Continue automatically', 'Move on when a voiced line ends.');
  check('autoText', 'Auto-advance unvoiced text');
  check('captions', 'Captions for sounds');
  range('subbg', 'Subtitle background', 0, 1); range('scale', 'Interface size', 0.8, 1.5, 0.05);
  h('Picture');
  pick('quality', 'Graphics quality', ['auto', ...TIERS].map(t => [t, TIER_NAMES[t]]));
  range('shake', 'Screen shake'); range('flash', 'Flashes'); range('motion', 'Camera motion'); range('fov', 'Field of view', 0.8, 1.25); check('dof', 'Depth of field');
  h('Play');
  check('assist', 'Gentle mode', 'Wider timing, half damage, slower pursuers.');
  pick('speed', 'Game speed in danger', [[1, '100%'], [0.9, '90%'], [0.8, '80%'], [0.7, '70%'], [0.6, '60%'], [0.5, '50%']]);
  check('holdAssist', 'Hold instead of tapping'); check('guide', 'Always show the guiding trail'); check('hints', 'Hints');
  pick('runMode', 'Hurrying', [['hold', 'Hold'], ['toggle', 'Toggle'], ['always', 'Always']]);
  range('sens', 'Camera sensitivity', 0.3, 2.5, 0.1); check('invert', 'Invert camera'); check('autoCam', 'Camera follows automatically'); check('rumble', 'Vibration');
  pick('livery', 'Rota colour', LIVERY.map(([n], i) => [i, n]), 'How other valets see you.');
  h('Keys');
  for (const [a, n] of ACTIONS) {
    const b = el('button', { className: 'chip', textContent: prefs.keys[a].map(keyName).join(' / ') });
    b.onclick = e => { e.preventDefault(); b.textContent = 'Press a key'; input.capture = code => { input.capture = null; if (code !== 'Escape' || a === 'pause') { for (const o in prefs.keys) if (o !== a) prefs.keys[o] = prefs.keys[o].filter(c => c !== code); prefs.keys[a] = [code, ...prefs.keys[a].filter(c => c !== code)].slice(0, 2); if (a === 'pause' && !prefs.keys[a].includes('Escape')) prefs.keys[a] = [code, 'Escape']; change('keys'); } const y = body.scrollTop; settings(prefs, change, input); body.scrollTop = y; }; };
    row(n, b);
  }
  body.append(el('p', {}, el('button', { className: 'chip', textContent: 'Restore default keys', onclick: () => { prefs.keys = defaultKeys(); change('keys'); const y = body.scrollTop; settings(prefs, change, input); body.scrollTop = y; } })));
  $('dlg-settings').addEventListener('close', () => { input.capture = null; }, { once: true });
  openDlg('dlg-settings');
}

export async function credits() {
  const body = $('crbody'); openDlg('dlg-credits');
  if (body.childElementCount) return;
  try {
    const t = await (await fetch('assets/CREDITS.txt')).text();
    for (const block of t.split('\n\n').slice(1)) {
      const ls = block.trim().split('\n');
      if (/^[A-Z ,]+$/.test(ls[0])) body.append(el('h3', { textContent: ls.shift() }));
      body.append(el('p', { textContent: ls.join(' ') }));
    }
    body.append(el('p', {}, el('a', { href: 'assets/CREDITS.txt', target: '_blank', textContent: 'Full credits' }), ' · ', el('a', { href: 'assets/MIT-rocketbox.txt', target: '_blank', textContent: 'Rocketbox licence' }), ' · ', el('a', { href: 'assets/font/OFL.txt', target: '_blank', textContent: 'Font licence' })));
  } catch { body.append(el('p', { textContent: 'After the novel Service Model by Adrian Tchaikovsky.' })); }
}
