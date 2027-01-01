// Preferences, settings and the field manual.
import { ACTIONS, defaultKeys, keyName } from './input.js';
import { ROLES, T, LEVELS } from './tuning.js';
import { TIERS, TIER_NAMES, validQuality } from './gfx/quality.js';

const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
export const DEFAULTS = { music: 0.7, sfx: 0.8, muted: false, shake: calm ? 0 : 0.8, flash: calm ? 0.3 : 1, motion: !calm, roll: true, quality: 'auto', hints: true, captions: false, text: 1, vibrate: true, repeat: false, assist: 'none', speed: 1, role: 0, contract: 0, totem: 0, seen: [] };

export function loadPrefs(raw) {
  const p = { ...DEFAULTS, keys: defaultKeys(), seen: [] };
  if (!raw || typeof raw !== 'object') return p;
  for (const k in DEFAULTS) if (typeof raw[k] === typeof DEFAULTS[k]) p[k] = raw[k];
  for (const k of ['music', 'sfx', 'shake', 'flash']) p[k] = Math.min(1, Math.max(0, p[k] || 0));
  p.text = Math.min(1.3, Math.max(0.85, p.text)); p.speed = Math.min(1, Math.max(0.6, p.speed));
  if (!Array.isArray(p.seen)) p.seen = [];
  if (!validQuality(p.quality)) p.quality = 'auto';
  if (raw.keys) for (const [a] of ACTIONS) if (Array.isArray(raw.keys[a]) && typeof raw.keys[a][0] === 'string') p.keys[a] = raw.keys[a].slice(0, 2).filter(k => typeof k === 'string');
  return p;
}

const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

export function buildSettings(body, prefs, input, changed, tier) {
  body.replaceChildren();
  const h = t => body.append(el('h3', { textContent: t }));
  const row = (label, input_, sub) => { const s = el('span', { textContent: label }); if (sub) s.append(el('small', { textContent: sub })); body.append(el('label', { className: 'opt' }, s, input_)); return input_; };
  const range = (k, label, min = 0, max = 1, step = 0.05, sub) => { const i = row(label, el('input', { type: 'range', id: 'o-' + k, min, max, step, value: prefs[k] }), sub); i.oninput = () => { prefs[k] = +i.value; changed(k); }; };
  const check = (k, label, sub) => { const i = row(label, el('input', { type: 'checkbox', id: 'o-' + k, checked: prefs[k] }), sub); i.onchange = () => { prefs[k] = i.checked; changed(k); }; };
  const select = (k, label, opts, sub) => { const s = row(label, el('select', { id: 'o-' + k }), sub); for (const [v, t] of opts) s.add(new Option(t, v, false, prefs[k] === v)); s.onchange = () => { prefs[k] = s.value; changed(k); }; };
  h('Graphics');
  select('quality', 'Graphics quality', ['auto', ...TIERS].map(q => [q, q === 'auto' && prefs.quality === 'auto' && tier ? `Automatic (${TIER_NAMES[tier]})` : TIER_NAMES[q]]), 'Low suits phones. High adds reflections, depth of field and sharper textures');
  h('Sound');
  range('music', 'Music'); range('sfx', 'Effects'); check('muted', 'Mute everything', 'M toggles this in play'); check('captions', 'Captions for key sounds');
  h('Picture and comfort');
  range('shake', 'Screen shake'); range('flash', 'Flashes');
  check('roll', 'Camera turns with gravity', 'Off keeps the hotel still while you walk its walls');
  check('motion', 'Camera sway and dream distortion');
  check('vibrate', 'Vibration');
  range('text', 'Interface size', 0.85, 1.3, 0.05);
  h('Play');
  check('hints', 'Hints'); check('repeat', 'Hold strike to keep attacking');
  select('assist', 'Resilience', [['none', 'Standard'], ['sturdy', 'Sturdier (half damage)'], ['lucid', 'Untouchable']], 'Assisted runs are not ranked. Applies from the next contract');
  range('speed', 'Game speed when alone', 0.6, 1, 0.1, 'Below full speed, runs are not ranked');
  const again = el('button', { className: 'btn', textContent: 'Show all hints again', id: 'o-rehint' }); again.onclick = () => { prefs.seen = []; changed('seen'); again.textContent = 'Hints will show again'; }; body.append(again);
  h('Keyboard');
  body.append(el('p', { textContent: 'Left click also strikes and right click dodges. Esc pauses.' }));
  const grid = el('div', { className: 'keys' }); body.append(grid);
  const note = el('p'); 
  const paint = () => {
    grid.replaceChildren();
    for (const [a, name] of ACTIONS) {
      const b = el('button', { id: 'k-' + a, textContent: keyName(prefs.keys[a][0]) }); b.setAttribute('aria-label', `${name}: ${keyName(prefs.keys[a][0])}`);
      b.onclick = () => {
        b.textContent = 'Press a key'; b.classList.add('wait');
        input.capture = code => {
          if (code !== 'Escape') {
            const clash = ACTIONS.find(([o]) => o !== a && prefs.keys[o].includes(code));
            const old = prefs.keys[a][0];
            if (clash) { prefs.keys[clash[0]] = prefs.keys[clash[0]].map(k => (k === code ? old : k)); note.textContent = `${keyName(code)} was bound to ${clash[1]}; the two were swapped.`; } else note.textContent = '';
            prefs.keys[a] = [code, ...prefs.keys[a].slice(1).filter(k => k !== code)];
            changed('keys');
          }
          paint(); document.getElementById('k-' + a)?.focus();
        };
      };
      grid.append(el('div', {}, el('span', { textContent: name }), b));
    }
  };
  paint(); body.append(note);
  const reset = el('button', { className: 'btn', textContent: 'Restore default keys' }); reset.onclick = () => { prefs.keys = defaultKeys(); changed('keys'); paint(); }; body.append(reset);
}

export function buildHelp(body, label) {
  const k = a => `<kbd>${label(a)}</kbd>`;
  body.innerHTML = `
  <h3>The job</h3>
  <p>Sink through three nested dreams, plant one idea in the vault at the bottom, and ride a single kick back up with your whole crew.</p>
  <dl>
    <dt>Whispers</dt><dd>On the first two levels, gather ${T.whisperNeed} whispers to open the way down. The optional third destroys one of the decoy vaults waiting at the bottom.</dd>
    <dt>Time</dt><dd>${LEVELS.map((l, i) => `${l.name} runs at ×${T.dilation[i]}`).join(', ')}. The sedative burns in waking time, set by the deepest level your crew has opened, so minutes up top are precious and minutes below are cheap. Anything sent down from above lasts ${T.dilation[1]} times longer when it lands.</dd>
    <dt>Suspicion</dt><dd>Folding, fighting and calling draw stares. Watched crowds turn hostile; once hunted, subsecurity keeps coming. Lie low to cool off.</dd>
    <dt>Limbo</dt><dd>Fall in a dream and you wake on the shore of Limbo. Leap from the edge to return. Each fall costs sedative.</dd>
    <dt>The kick</dt><dd>When the idea takes, run for the cliff. As the van falls, press ${k('use')} the instant the rings meet. Everyone on every level kicks on the same beat.</dd>
  </dl>
  <h3>Controls</h3>
  <dl>
    <dt>${k('move')}</dt><dd>Move</dd><dt>${k('jump')}</dt><dd>Jump; hold for height, press again in mid-air</dd>
    <dt>${k('strike')}</dt><dd>Three-hit combo. Strike an unaware guard for a takedown</dd>
    <dt>${k('dash')}</dt><dd>Dodge. Dodging just as a blow lands is a perfect dodge</dd>
    <dt>${k('skill')}</dt><dd>Your role’s skill</dd><dt>${k('use')}</dt><dd>Fold, gather, descend, plant</dd>
    <dt>${k('totem')}</dt><dd>Spin your totem: dissolves false walls, reveals hidden paths, unmasks mimics and staggers nearby projections, who then take extra damage</dd>
    <dt>${k('call')}</dt><dd>Call the crewmate holding the level above</dd>
  </dl>
  <h3>Between levels</h3>
  <dl>
    <dt>Roll</dt><dd>In ${LEVELS[1].name}, the van above swerves and your room’s gravity turns. Floors become walls.</dd>
    <dt>Quake</dt><dd>In ${LEVELS[2].name}, charges in the hotel bring down ice, fell bridges and floor your enemies.</dd>
    <dt>Holding</dt><dd>One crewmate stays with the sleepers on each upper level. Stay yourself to guard them in person; ${k('call')} there steadies and heals everyone below, for longer the deeper they are. Trouble above falls on those below as debris.</dd>
    <dt>Rigging</dt><dd>Each upper level hides one job that weakens the level beneath it.</dd>
  </dl>
  <h3>The crew</h3>
  <dl>${ROLES.map(r => `<dt style="color:${r.color}">${r.name}</dt><dd><b>${r.skill}.</b> ${r.blurb} ${r.passive}</dd>`).join('')}</dl>
  <p>Crewmates you don’t play fight beside you and hold the upper levels. In a live crew, other players take their places. If your role is taken you are given a free one.</p>
  <h3 id="credits">Credits</h3>
  <div class="credits">
    <p>Characters and motion capture from the Microsoft Rocketbox Avatar Library, © 2020 Microsoft, MIT License.</p>
    <p>Animation from the Universal Animation Library by Quaternius (CC0). The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.</p>
    <p>Textures, models and lighting from Poly Haven and ambientCG (CC0).</p>
    <p>Mountain backdrop from Mapzen terrain tiles. Contains information licensed under the Open Government Licence – Canada. GMTED2010 and SRTM data courtesy of the U.S. Geological Survey.</p>
    <p>Typefaces Jost and Cormorant Garamond, SIL Open Font License.</p>
    <details id="licences"><summary>Full credits and licences</summary><pre></pre></details>
  </div>`;
  const more = body.querySelector('#licences');
  more.ontoggle = async () => {
    const pre = more.querySelector('pre'); if (!more.open || pre.textContent) return;
    try { pre.textContent = (await Promise.all(['CREDITS.txt', 'MIT-rocketbox.txt'].map(n => fetch('assets/' + n).then(r => { if (!r.ok) throw new Error(n); return r.text(); })))).join('\n\n'); }
    catch { pre.textContent = 'The credits could not be loaded. See assets/CREDITS.txt.'; }
  };
}
