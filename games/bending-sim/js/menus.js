// Field guide and settings dialogs.
import { TECH, UNITS, UNIT_IDS, B } from './tuning.js';
import { RX } from './sim.js';
import { ELEMENTS, TECH_TEXT, RX_TEXT, UNIT_TEXT } from './content.js';
import { ACTIONS, DEFAULT_KEYS, keyLabel } from './input.js';
import { icon } from './icons.js';
import { $, fmt } from './hud.js';

const entry = (c, ic, title, text, cls = '') => `<div class="entry ${cls}" style="--c:${c}">${ic ? icon(ic) : ''}<div><b>${title}</b><span>${text}</span></div></div>`;

export function showHelp(tab, codex, keys) {
  for (const b of document.querySelectorAll('#helpMenu [data-tab]')) b.setAttribute('aria-selected', String(b.dataset.tab === tab));
  const K = a => `<kbd>${keyLabel(keys[a])}</kbd>`, body = $('helpBody');
  if (tab === 'basics') body.innerHTML = `
    <h3>Your charge</h3>
    <p>The Iron Concord is marching on the last temple. You have no army. You have the valley. Break every foundry before the temple falls.</p>
    <ul><li><b>Foundries</b> shrug off raw bending. Destroy them with consequences: flood them, burn the forest around them, drown them in lava, mire them in mud, or freeze them and strike with fire.</li>
    <li>Each foundry has layers of armour. When one breaks it raises a <b>ward</b>, clears its surroundings, sends reinforcements and <b>hardens</b> against whatever hurt it most. Change your approach.</li>
    <li><b>Chi</b> fuels bending and returns when you rest. Bending an element where it already lives costs up to half: water by a lake, fire in a blaze, earth on rock, air on the heights.</li>
    <li><b>Reactions</b> refund chi and build Harmony. Chain different ones. When Harmony is full, <b>Ascend</b> for ${B.ascendS} seconds of free, amplified power.</li>
    <li>In co-op, bend a different element beside an ally to trigger <b>Resonance</b>.</li></ul>
    <h3>Techniques</h3><div class="grid">${TECH.map((t, i) => entry(ELEMENTS[t.el].col, t.id, `${t.name} · ${keyLabel(keys['t' + i])}`, TECH_TEXT[t.id][1])).join('')}</div>
    <h3>Controls</h3><div class="keys">
    <b>Drag / hold</b><span>Bend with the chosen technique. Tap for a single burst.</span>
    <b>Right-drag</b><span>Bend with its sister technique.</span>
    <b>Wheel, middle-drag</b><span>Zoom and pan. Two fingers do the same on touch; so does Shift-drag.</span>
    <span>${K('t0')}–${K('t7')} ${K('prev')} ${K('nextT')}</span><span>Choose a technique</span>
    <span>${K('up')}${K('left')}${K('down')}${K('right')} + ${K('bend')}</span><span>Move the cursor and bend from the keyboard</span>
    ${K('ascend')}<span>Ascend</span>${K('wave')}<span>Call the next wave early</span>${K('fast')}<span>Double speed</span>${K('ping')}<span>Ping allies (or Alt-click)</span>${K('zin')} <span>Zoom in (${keyLabel(keys.zout)} zooms out)</span><kbd>Esc</kbd><span>Pause</span></div>`;
  else if (tab === 'codex') {
    const n = RX.filter((_, i) => codex & (1 << i)).length;
    body.innerHTML = `<h3>Reactions · ${n} of ${RX.length} discovered</h3><div class="grid">${RX.map((r, i) => entry(RX_TEXT[r][2], '', RX_TEXT[r][0], RX_TEXT[r][1], codex & (1 << i) ? '' : 'unknown')).join('')}</div>`;
  } else body.innerHTML = `<h3>The Iron Concord</h3><div class="grid">${UNIT_IDS.map(k => entry('#ff8a5a', '', `${UNITS[k].name} · ${fmt(UNITS[k].hp)}`, UNIT_TEXT[k])).join('')}</div>
    <h3>Reading a fight</h3><ul><li>Soaked invaders freeze instantly and share every lightning strike.</li><li>Frozen invaders shatter under a pillar, a quake, a fall or flame.</li><li>Invaders path around walls, floods and fire. Wall them out completely and they dig through.</li><li>Hurl them off the edge of the world.</li><li>Raise through lava, or hold Smelt in one place, and the ground erupts, hurling magma at nearby foes.</li><li>While Ascended, Raise hurls boulders and Frost hurls shards of ice.</li></ul>`;
  body.scrollTop = 0;
}

export function buildSettings(prefs, changed) {
  const body = $('setBody');
  const range = (k, label, min = 0, max = 1, step = 0.05) => `<label class="set"><span>${label}</span><input type="range" id="o-${k}" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${prefs[k]}"></label>`;
  const check = (k, label, note = '') => `<label class="set"><span>${label}${note ? `<small>${note}</small>` : ''}</span><input type="checkbox" id="o-${k}" data-k="${k}" ${prefs[k] ? 'checked' : ''}></label>`;
  const pick = (k, label, opts, note = '') => `<label class="set"><span>${label}${note ? `<small>${note}</small>` : ''}</span><select id="o-${k}" data-k="${k}">${opts.map(([v, t]) => `<option value="${v}" ${String(prefs[k]) === String(v) ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;
  body.innerHTML = `<h3>Sound</h3>${check('muted', 'Mute all')}${range('music', 'Music')}${range('sfx', 'Effects')}${check('captions', 'Captions for important sounds')}
    <h3>Display</h3>${pick('quality', 'Graphics', [['auto', 'Automatic'], ['2', 'High'], ['1', 'Medium'], ['0', 'Low']], 'Applies on reload')}
    ${range('ui', 'Interface size', 0.8, 1.4, 0.1)}${range('shake', 'Screen shake')}${range('flash', 'Flashes')}${check('haptics', 'Vibration')}${check('rings', 'Mark invaders with rings')}
    <h3>Play</h3>${check('hints', 'Guidance and hints')}${check('toggle', 'Toggle bending', 'Press once to start, again to stop')}${check('snap', 'Touch aim assist', 'Taps near an invader land on it')}
    ${pick('assist', 'Challenge', [['1', 'Standard'], ['1.5', 'Relaxed']], 'Relaxed: sturdier temple, fewer invaders. Campaign only, unranked.')}
    ${pick('speed', 'Game speed', [1, 0.9, 0.8, 0.7, 0.6, 0.5].map(v => [v, Math.round(v * 100) + '%']), 'Campaign only. Below 100% is unranked.')}
    <h3>Keyboard</h3><details id="binds"><summary>Remap keys</summary><p id="bindNote" role="status"></p><div id="bindList"></div><p><button id="bindReset">Restore defaults</button></p></details>`;
  body.oninput = body.onchange = e => {
    const k = e.target.dataset?.k; if (!k) return;
    const el = e.target; prefs[k] = el.type === 'checkbox' ? el.checked : el.type === 'range' || k === 'assist' || k === 'speed' ? +el.value : el.value;
    changed(k);
  };
  const list = $('bindList'); let wait = null;
  const draw = () => { list.innerHTML = ACTIONS.map(([a, label]) => `<span>${label}</span><button data-a="${a}" aria-label="Rebind ${label}">${keyLabel(prefs.keys[a])}</button>`).join(''); };
  draw();
  list.onclick = e => { const b = e.target.closest('button'); if (!b) return; draw(); wait = b.dataset.a; const nb = list.querySelector(`[data-a=${wait}]`); nb.classList.add('wait'); nb.textContent = 'Press a key'; nb.focus(); };
  $('bindReset').onclick = () => { prefs.keys = { ...DEFAULT_KEYS }; draw(); $('bindNote').textContent = 'Default keys restored.'; changed('keys'); };
  const dlg = $('settingsMenu');
  dlg.onkeydown = e => {
    if (!wait) return;
    e.preventDefault(); e.stopPropagation();
    if (e.code !== 'Escape') {
      const clash = ACTIONS.find(([a]) => a !== wait && prefs.keys[a] === e.code);
      if (clash) prefs.keys[clash[0]] = prefs.keys[wait];
      prefs.keys[wait] = e.code;
      $('bindNote').textContent = `${ACTIONS.find(a => a[0] === wait)[1]} is now ${keyLabel(e.code)}.` + (clash ? ` ${clash[1]} moved to ${keyLabel(prefs.keys[clash[0]])}.` : '');
      changed('keys');
    }
    wait = null; draw();
  };
}
