// Preferences, settings and the manual.
import { BINDS, defaultKeys, keyName } from './input.js';
import { CLASSES } from './data.js';

export function loadPrefs(raw) {
  const calm = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const d = { quality: 'auto', shake: calm ? 0 : 0.8, flash: calm ? 0.4 : 1, fov: !calm, blood: true, follow: true, sens: 1, invert: false, music: 0.6, sfx: 0.85, voice: 0.9, muted: false,
    captions: true, hints: true, numbers: true, meter: true, plates: true, text: 1, rumble: true, autoTarget: true, holdCast: false, speed: 1, guard: 0, cls: 0, skin: 0, diff: 1, mode: 'live', taught: [], keys: defaultKeys() };
  if (raw && typeof raw === 'object') for (const k in d) {
    if (k === 'keys') { for (const a in d.keys) if (typeof raw.keys?.[a] === 'string') d.keys[a] = raw.keys[a]; }
    else if (k === 'taught') { if (Array.isArray(raw.taught)) d.taught = raw.taught.filter(x => typeof x === 'string').slice(0, 40); }
    else if (typeof raw[k] === typeof d[k] && (typeof d[k] !== 'number' || Number.isFinite(raw[k]))) d[k] = raw[k];
  }
  d.cls = Math.abs(d.cls | 0) % CLASSES.length; d.diff = Math.min(2, Math.max(0, d.diff | 0)); d.skin = Math.abs(d.skin | 0) % 6;
  d.speed = Math.min(1, Math.max(0.5, d.speed)); d.text = Math.min(1.4, Math.max(0.8, d.text));
  return d;
}

const pct = v => Math.round(v * 100) + '%';
export function buildSettings(body, prefs, input, apply, qualities) {
  body.replaceChildren();
  const h = t => { const e = document.createElement('h3'); e.textContent = t; body.append(e); };
  const row = (label, k, ctl, out) => {
    const r = document.createElement('label'); r.className = 'opt'; r.htmlFor = 'o-' + k;
    const s = document.createElement('span'); s.textContent = label; const c = document.createElement('div'); c.className = 'r'; ctl.id = 'o-' + k; c.append(ctl); if (out) c.append(out); r.append(s, c); body.append(r);
  };
  const range = (label, k, min = 0, max = 1, step = 0.05, f = pct) => {
    const i = document.createElement('input'); i.type = 'range'; Object.assign(i, { min, max, step, value: prefs[k] });
    const o = document.createElement('output'); o.textContent = f(prefs[k]);
    i.oninput = () => { prefs[k] = +i.value; o.textContent = f(prefs[k]); if (k !== 'text') apply(k); };
    i.onchange = () => apply(k); row(label, k, i, o);
  };
  const check = (label, k) => { const i = document.createElement('input'); i.type = 'checkbox'; i.checked = prefs[k]; i.onchange = () => { prefs[k] = i.checked; apply(k); }; row(label, k, i); };
  const select = (label, k, opts) => { const s = document.createElement('select'); for (const [v, t] of opts) s.add(new Option(t, v, false, String(prefs[k]) === String(v))); s.onchange = () => { prefs[k] = typeof prefs[k] === 'number' ? +s.value : s.value; apply(k); }; row(label, k, s); };

  h('Picture');
  select('Graphics quality', 'quality', [['auto', 'Automatic'], ...qualities]);
  range('Interface size', 'text', 0.8, 1.4, 0.05);
  range('Screen shake', 'shake'); range('Flashes', 'flash');
  check('Lens widens on charges and evades', 'fov'); check('Blood', 'blood');
  h('Sound');
  check('Mute everything', 'muted'); range('Music', 'music'); range('Effects', 'sfx'); range('Voices', 'voice'); check('Captions', 'captions');
  h('Controls');
  range('Camera sensitivity', 'sens', 0.3, 2.5, 0.05, v => v.toFixed(2) + '×'); check('Invert camera vertical', 'invert'); check('Camera follows on touch and gamepad', 'follow');
  check('Pick a target automatically', 'autoTarget'); check('Hold a key to repeat an ability', 'holdCast'); check('Vibration', 'rumble');
  h('Interface');
  check('Hints', 'hints'); check('Combat numbers', 'numbers'); check('Nameplates', 'plates'); check('Damage meter', 'meter');
  h('Assists (offline play)');
  range('Game speed', 'speed', 0.5, 1, 0.1);
  select('Damage you take', 'guard', [[0, 'Full'], [1, 'Half'], [2, 'A quarter'], [3, 'None']]);
  const n = document.createElement('p'); n.className = 'note'; n.textContent = 'Assists keep your progress and unlocks. Assisted runs are not ranked.'; body.append(n);
  h('Key bindings');
  const grid = document.createElement('div'); grid.className = 'binds'; body.append(grid);
  const paint = () => {
    grid.replaceChildren();
    for (const [a, label] of BINDS) {
      const d = document.createElement('div'), s = document.createElement('span'), b = document.createElement('button');
      s.textContent = label; b.className = 'btn'; b.id = 'k-' + a; b.textContent = keyName(prefs.keys[a]); b.setAttribute('aria-label', `${label}: ${keyName(prefs.keys[a])}`);
      b.onclick = () => {
        paint(); const me = [...grid.querySelectorAll('button')][BINDS.findIndex(x => x[0] === a)]; me.textContent = 'Press…'; me.classList.add('wait');
        input.capture = code => {
          if (code !== 'Escape') { const other = Object.keys(prefs.keys).find(k => k !== a && prefs.keys[k] === code); if (other) prefs.keys[other] = prefs.keys[a]; prefs.keys[a] = code; apply('keys'); }
          paint();
        };
      };
      d.append(s, b); grid.append(d);
    }
  };
  paint();
  const reset = document.createElement('button'); reset.className = 'btn'; reset.style.marginTop = '12px'; reset.textContent = 'Restore default keys';
  reset.onclick = () => { prefs.keys = defaultKeys(); apply('keys'); paint(); }; body.append(reset);
}

export function buildHelp(body, label, device) {
  const k = a => `<kbd>${label(a)}</kbd>`;
  const keys = device === 'touch' ? [['Left thumb', 'Move'], ['Drag right side', 'Turn the camera'], ['Pinch', 'Zoom'], ['Tap an enemy', 'Target it; tap again to charge in'], ['◎ Target', 'Next enemy'], ['Ability buttons', 'Attack. Out of range, you run in by yourself'], ['Party frames', 'Tap to target an ally']]
    : device === 'pad' ? [['Left / right stick', 'Move / camera'], [`${k('a0')} ${k('a1')} ${k('a2')}`, 'Abilities 1–3 (hold LT for 4–6)'], [k('a6'), 'Interrupt'], [k('a7'), 'Evade'], [k('tab'), 'Next target'], [k('jump'), 'Jump'], [`${k('a8')} ${k('a9')}`, 'Draught / war scroll'], [`${k('use')} ${k('shop')}`, 'Ready up / quartermaster']]
    : [[`${k('fwd')}${k('left')}${k('back')}${k('right')}`, 'Move and strafe'], ['Right-drag', 'Steer. Hold both buttons to run'], ['Left-drag · wheel', 'Look around · zoom'], [`Click · ${k('tab')}`, 'Target. Right-click to attack'], [`${k('a0')}–${k('a5')}`, 'Weapon abilities'], [k('a6'), 'Chain Lash: interrupt a cast'], [k('a7'), 'Evade'], [`${k('a8')} ${k('a9')}`, 'Draught · war scroll'], [k('jump'), 'Jump'], [`${k('shop')} ${k('talents')} ${k('use')}`, 'Quartermaster · talents · ready up'], [`${k('p1')}–${k('p4')}`, 'Target yourself or an ally'], [`${k('autorun')} ${k('emote')} <kbd>Esc</kbd>`, 'Auto-run · cheer · menu']];
  body.innerHTML = `
  <p>You were taken in chains to the Pit of Karrog, where Lord Warden Malrec sells death by the afternoon. Survive twelve waves, four champions among them, and the Warden must come down to the sand himself.</p>
  <h3>Controls</h3><table class="keys">${keys.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</table>
  <h3>Your weapon is your calling</h3>
  <ul>${CLASSES.map(c => `<li><b style="color:${c.color}">${c.name} · ${c.title}</b> (${c.role}). ${c.blurb}</li>`).join('')}</ul>
  <p>The whole party shares experience. New abilities unlock on their own as you level, and talents open at levels 4, 8 and 11.</p>
  <h3>Reading the fight</h3>
  <ul><li><b style="color:#ff6a50">Red, hatched ground</b> fills up and then hurts. Walk out or evade. Evading at the last instant grants Second Wind.</li>
  <li><b style="color:#ffd860">⚡ Gold cast bars</b> can be stopped with Chain Lash. Grey striped bars cannot.</li>
  <li><b style="color:#ffd860">A gold circle with inward chevrons</b> is a blow to share. Stand in it together.</li>
  <li>A <b>◆</b> beside a nameplate means that enemy is after you.</li></ul>
  <h3>Between waves</h3>
  <p>Fast, clean clears earn better grades and more gold. Choose one of three boons, then visit Grizzik the quartermaster for sharper steel, heavier armour, trinkets and war scrolls. Your draught never runs out.</p>
  <h3>The crowd and your kin</h3>
  <p>Kills, interrupts, evades and fighting inside the golden sigil fill the crowd meter. Standing in one spot bores them. A full meter brings the Crowd’s Roar. Fallen allies rise when you stand still beside them, or when the wave ends. If everyone falls, the run is over, though each champion you have beaten is a checkpoint.</p>`;
}
