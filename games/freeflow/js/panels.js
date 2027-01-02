// Help, settings, content packs and the tuning bench.
import { ACTIONS, DEFAULTS, keysFor, keyName } from './records.js';
import { RULES, RULE_SWITCHES, FEEL } from '../engine/js/tuning.js';
import { QUALITY } from '../engine/js/renderer.js';
import { GLYPH } from './input.js';
import { esc } from './hud.js';
import { BUILTIN, builtin, custom, template, savedCustom, saveCustom } from './packs.js';

const $ = id => document.getElementById(id);
let opener = null;
function open(app, title, html) {
  if ($('panel').hidden) opener = document.activeElement;
  $('panel-title').textContent = title; const b = $('panel-body'); b.innerHTML = html; b.scrollTop = 0; $('panel').hidden = false;
  $('panel-close').focus({ preventScroll: true });
  return b;
}
export function close(app) { app.input.capture = null; $('panel').hidden = true; $('panel-body').replaceChildren(); app.audio.play('back'); if (opener?.isConnected) opener.focus({ preventScroll: true }); }
export function message(app, title, text) { open(app, title, `<p class="pre">${esc(text)}</p>`); }

export function help(app) {
  const k = a => `<kbd>${esc(app.input.device === 'key' ? app.input.label(a) : GLYPH[app.input.device][a] ?? a)}</kbd>`;
  const rows = [['move', 'Move', 'Steer as you strike to choose your target.'], ['strike', 'Strike', 'Leap to the foe you point at. Press once per hit, just after the last one lands, for critical strikes that knock foes flat.'],
    ['counter', 'Counter', 'Answer blue warnings by catching the blow and throwing the attacker down. One press handles two attackers at once. Also bats energy bolts back.'], ['evade', 'Evade', 'Roll clear of red attacks. Evade toward a foe to vault over them, or out of a combo to break free. Hold to boost.'],
    ['heavy', 'Stun', 'Daze a foe in a crowd, even through armour, then keep striking for a beatdown. In a duel this is a heavy blow that sends the rival through the scenery.'], ['ki', 'Energy', 'Tap for a stunning bolt. Hold to charge a beam. Meet a beam with your own to start a struggle.'],
    ['special', 'Special', 'A takedown after a long combo, your ultimate at full power, or a shockwave otherwise.'], ['charge', 'Charge', 'Hold to gather energy. At full power, transform.'],
    ['rise', 'Fly up', 'Take to the air.'], ['sink', 'Fly down', 'Descend and land.'], ['lock', 'Lock on', 'Keep the camera on one foe.']];
  open(app, 'How to play', `
    <p class="lead">Three clean hits put you in <b>flow</b>: your reach grows and every strike hits hard enough to floor a foe. Keep moving from one to the next. Getting hit, swinging at air or countering nothing breaks the chain.</p>
    <div class="legend"><span class="l1">ϟ Counter</span><span class="l2">✸ Evade</span><span class="l3">◎ Deflect or dodge</span></div>
    <table class="keys">${rows.map(([a, n, d]) => `<tr><th>${k(a)}</th><td><b>${n}</b> ${d}</td></tr>`).join('')}</table>
    <p>Mix different moves for a variety bonus. On a keyboard, click the scene to steer the camera with the mouse and press Esc to pause. A locked camera stays on its target. On touch, drag the open scene to look around. Gamepads work too.</p>
    <p>Live duels and co-op drop you straight in. Scores are casual and only full, unassisted runs can be published.</p>`);
}

const range = (k, label, min, max, step, pct = true) => `<label class="set"><span>${label}</span><input type="range" data-k="${k}" min="${min}" max="${max}" step="${step}" data-pct="${pct ? 1 : ''}"><output></output></label>`;
const check = (k, label, note = '') => `<label class="set"><span>${label}${note ? `<small>${note}</small>` : ''}</span><input type="checkbox" data-k="${k}"></label>`;

export function settings(app) {
  const P = app.prefs;
  const b = open(app, 'Settings', `
    <h3>Sound</h3>${check('muted', 'Mute')}${range('music', 'Music', 0, 1, 0.05)}${range('sfx', 'Effects', 0, 1, 0.05)}
    <h3>Picture</h3>
    <label class="set"><span>Quality<small id="q-note">Now ${esc(app.R.qname)} · ray tracing: ${esc({ webgpu: 'WebGPU compute', webgl: 'WebGL', off: 'off' }[app.R.backend])}</small></span>
      <select data-k="quality">${['auto', ...Object.keys(QUALITY)].map(q => `<option value="${q}">${q[0].toUpperCase() + q.slice(1)}</option>`).join('')}</select></label>
    ${check('rays', 'Ray-traced lighting', 'Traced sun shadows, bounced light and water reflections on Medium and above')}
    <button id="q-apply" hidden>Reload to apply</button>
    ${range('ui', 'Interface size', 0.8, 1.5, 0.05)}
    <h3>Comfort</h3>${range('shake', 'Screen shake', 0, 1, 0.05)}${range('flash', 'Flashes', 0, 1, 0.05)}
    ${check('motion', 'Motion effects', 'Camera swings, speed blur, lens kicks and distortion')}${check('cinematic', 'Cinematic cutaways')}${check('haptics', 'Vibration')}${check('captions', 'Sound captions')}${check('hints', 'Hints')}
    <h3>Assists</h3><p class="note">Assisted runs keep your records but are not ranked.</p>
    ${check('autoCounter', 'Automatic counters and evades')}${check('generous', 'Longer counter windows')}${check('tough', 'Take half damage')}${range('speed', 'Game speed', 0.5, 1, 0.1)}
    <h3>Controls</h3>${range('sens', 'Camera sensitivity', 0.3, 2.5, 0.1)}${check('invertY', 'Invert camera')}${check('mouseLook', 'Capture the mouse for camera control')}
    ${check('toggleCharge', 'Toggle charging instead of holding')}${check('holdStrike', 'Hold strike to keep attacking')}
    <div class="binds">${Object.entries(ACTIONS).map(([a, [n]]) => `<button class="bind" data-a="${a}"><span>${n}</span><kbd></kbd></button>`).join('')}</div>
    <p class="note" id="bind-note">Choose an action, then press a key.</p>
    <button id="reset-prefs">Restore defaults</button>`);
  const show = el => { const o = el.nextElementSibling; if (o?.tagName === 'OUTPUT') o.textContent = `${Math.round(el.value * 100)}%`; };
  for (const el of b.querySelectorAll('[data-k]')) {
    const k = el.dataset.k;
    if (el.type === 'checkbox') el.checked = P[k]; else el.value = P[k]; show(el);
    el.oninput = () => {
      P[k] = el.type === 'checkbox' ? el.checked : el.type === 'range' ? +el.value : el.value; show(el); app.save();
      if (k === 'quality' || k === 'rays') $('q-apply').hidden = false;
      if (['autoCounter', 'generous', 'tough'].includes(k) && app.run && !app.run.live) app.retune();
    };
    if (k === 'sfx') el.onchange = () => app.audio.play('hit');
  }
  $('q-apply').onclick = () => location.reload();
  const binds = () => { for (const el of b.querySelectorAll('.bind')) el.lastChild.textContent = keysFor(P, el.dataset.a).map(keyName).join(' / '); };
  binds();
  for (const el of b.querySelectorAll('.bind')) el.onclick = () => {
    el.lastChild.textContent = 'Press a key…';
    app.input.capture = code => {
      const a = el.dataset.a;
      if (code !== 'Escape') {
        const other = Object.keys(ACTIONS).find(o => o !== a && keysFor(P, o).includes(code));
        if (other) P.keys[other] = keysFor(P, a)[0];
        P.keys[a] = code; $('bind-note').textContent = other ? `Swapped with “${ACTIONS[other][0]}”.` : 'Saved.';
        app.input.rebind(); app.hud.S && app.hud.buildActs(); app.save();
      }
      binds();
    };
  };
  $('reset-prefs').onclick = () => { const keep = { enc: P.enc, hero: P.hero, level: P.level, seen: P.seen }; Object.assign(P, structuredClone(DEFAULTS), keep); app.input.rebind(); app.save(); settings(app); };
}

let draft = '';
export async function packs(app) {
  const b = open(app, 'Content packs', `
    <p class="lead">Freeflow keeps its engine apart from its content. Fighters, moves, looks, arenas and encounters are plain JSON. </p><div class="actions left"><button id="pk-guide">Read the modding guide</button></div>
    <div class="seg" id="pk-list">${Object.entries(BUILTIN).map(([id, n]) => `<button data-p="${id}" aria-checked="${app.packId === id}">${esc(n)}</button>`).join('')}</div>
    <h3>Make your own</h3>
    <p class="note">Edit the pack below or open a file. Set <code>"extends": "dbz"</code> or <code>"starter"</code> to layer changes over a built-in pack. Custom packs stay in this browser.</p>
    <div class="actions left"><button id="pk-new">New from template</button><button id="pk-full">Copy starter kit</button><label class="btn">Open file<input type="file" id="pk-file" accept=".json,application/json" hidden></label><button id="pk-save">Download</button></div>
    <textarea id="pk-text" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="Pack JSON"></textarea>
    <pre id="pk-err" role="alert"></pre>
    <div class="actions left"><button id="pk-load" class="big">Load and play</button></div>
    <h3>Credits</h3><p class="note">The showcase is an unofficial fan tribute. Dragon Ball and its characters belong to their respective owners.</p><button id="pk-credits">Asset credits and licences</button>`);
  const T = $('pk-text'), err = $('pk-err'), base = () => (BUILTIN[app.packId] ? app.packId : 'starter');
  const doc = (t, u) => () => { draft = T.value; docs(app, t, u); };
  $('pk-guide').onclick = doc('Modding guide', 'engine/GUIDE.md'); $('pk-credits').onclick = doc('Credits', 'CREDITS.md');
  const fresh = async () => { T.value = JSON.stringify(template(base(), await builtin(base())), null, 1); err.textContent = ''; };
  const kept = draft || savedCustom(); draft = '';
  if (kept) T.value = kept; else await fresh();
  if (!T.isConnected) return;
  for (const el of b.querySelectorAll('[data-p]')) el.onclick = () => { close(app); if (el.dataset.p !== app.packId) app.usePack(el.dataset.p); };
  $('pk-new').onclick = fresh;
  $('pk-full').onclick = async () => { T.value = JSON.stringify({ ...(await builtin('starter')), base: undefined }, null, 1); };
  $('pk-file').onchange = async e => { const f = e.target.files[0]; if (f) { if (f.size > 2e6) err.textContent = 'That pack is larger than 2 MB'; else { T.value = await f.text(); err.textContent = ''; } } };
  $('pk-save').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([T.value], { type: 'application/json' })); a.download = 'freeflow-pack.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
  $('pk-load').onclick = async () => {
    const btn = $('pk-load'); btn.disabled = true; err.textContent = 'Checking…';
    await new Promise(r => setTimeout(r, 30));
    try { const c = await custom(T.value, app.kit); saveCustom(T.value); close(app); await app.usePack('custom', c); }
    catch (e) { err.textContent = e.message; btn.disabled = false; }
  };
}

const KNOBS = ['tempo', 'chainGapSec', 'reachOpenM', 'reachFlowM', 'lungeSpeedMps', 'lungeBaseSec', 'tossScale', 'downTimeSec', 'ringMinM', 'ringMaxM', 'pairChance', 'vaultTimeSec', 'beatdownHits', 'coneDeg', 'flowAt', 'comboTimeoutSec', 'critWindowSec', 'bufferTimeSec', 'perfectWindowSec', 'evadeIframesSec', 'evadeDistM', 'hitstopScale',
  'boostMult', 'gravityMps2', 'meleeTokens', 'rangedTokens', 'attackGapSec', 'aggression', 'telegraphScale', 'dmgDealt', 'dmgTaken', 'kiRegenPerSec', 'finisherAt', 'craterScale'];
export function tuning(app) {
  const cur = app.S.core.rules;
  const b = open(app, 'Tuning bench', `<p class="note">Change the combat rules while you play. Tuned runs are unranked. Every value lives in <code>engine/js/tuning.js</code>.</p>
    <label class="set"><span>Slow motion</span><select id="tn-slow">${[1, 0.5, 0.25, 0.1].map(v => `<option value="${v}" ${(app.slowmo ?? 1) === v ? 'selected' : ''}>${v * 100}%</option>`).join('')}</select></label>
    <h3>Rules</h3><div class="knobs">${KNOBS.map(k => `<label><span>${k}</span><input type="number" step="any" data-r="${k}" value="${+(cur[k] ?? RULES[k]).toFixed(3)}"></label>`).join('')}</div>
    <h3>Simulation switches</h3><div class="knobs">${Object.keys(RULE_SWITCHES).map(k => `<label><span>${k}</span><input type="checkbox" data-s="${k}" ${app.switches[k] === false ? '' : 'checked'}></label>`).join('')}</div>
    <h3>Presentation switches</h3><div class="knobs">${Object.keys(FEEL.on).map(k => `<label><span>${k}</span><input type="checkbox" data-f="${k}" ${FEEL.on[k] ? 'checked' : ''}></label>`).join('')}</div>
    <div class="actions left"><button id="tn-reset">Reset all</button><button id="tn-copy">Copy as pack rules</button></div>`);
  $('tn-slow').onchange = e => { app.slowmo = +e.target.value === 1 ? undefined : +e.target.value; if (app.slowmo) app.run.ranked = false; };
  b.onchange = e => {
    const d = e.target.dataset;
    if (d.r && Number.isFinite(+e.target.value) && e.target.value !== '') { app.tune[d.r] = +e.target.value; app.retune(); }
    if (d.s) { if (e.target.checked) delete app.switches[d.s]; else app.switches[d.s] = false; app.retune(); }
    if (d.f) { (app.feel ??= {})[d.f] = e.target.checked; app.applyPrefs(); }
  };
  $('tn-reset').onclick = () => { app.tune = {}; app.switches = {}; app.feel = {}; app.slowmo = undefined; app.retune(); app.applyPrefs(); tuning(app); };
  $('tn-copy').onclick = e => { navigator.clipboard?.writeText(JSON.stringify({ rules: app.tune }, null, 2)).then(() => { e.target.textContent = 'Copied'; }, () => {}); };
}

/** Just enough Markdown for the bundled documents. */
export function markdown(src) {
  const inline = s => esc(s).replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, u) => (/^https?:/.test(u) ? `${t} <small>(${u})</small>` : t));
  const out = [], L = src.split('\n');
  for (let i = 0; i < L.length; i++) {
    const l = L[i];
    if (l.startsWith('```')) { const c = []; while (++i < L.length && !L[i].startsWith('```')) c.push(L[i]); out.push(`<pre>${esc(c.join('\n'))}</pre>`); }
    else if (/^#{1,4} /.test(l)) { const n = l.indexOf(' '); if (n > 1) out.push(`<h${n + 1}>${inline(l.slice(n + 1))}</h${n + 1}>`); }
    else if (l.startsWith('|')) { const rows = []; for (; i < L.length && L[i].startsWith('|'); i++) if (!/^\|[\s:|-]+\|$/.test(L[i])) rows.push(L[i].slice(1, -1).split(/(?<!\\)\|/)); i--;
      out.push(`<table>${rows.map((r, k) => `<tr>${r.map(c => `<${k ? 'td' : 'th'}>${inline(c.trim())}</${k ? 'td' : 'th'}>`).join('')}</tr>`).join('')}</table>`); }
    else if (/^\s*([-*]|\d+\.) /.test(l)) { const tag = /^\d/.test(l) ? 'ol' : 'ul', it = []; for (; i < L.length && /^\s*([-*]|\d+\.) /.test(L[i]); i++) it.push(`<li>${inline(L[i].replace(/^\s*([-*]|\d+\.) /, ''))}</li>`); i--; out.push(`<${tag}>${it.join('')}</${tag}>`); }
    else if (l.trim()) { let p = l; while (i + 1 < L.length && L[i + 1].trim() && !/^(#|```|\||\s*[-*] |\d+\. )/.test(L[i + 1])) p += ' ' + L[++i]; out.push(`<p>${inline(p)}</p>`); }
  }
  return out.join('');
}
async function docs(app, title, url) {
  const b = open(app, title, '<button id="doc-back">Back to packs</button><article class="doc">Loading…</article>');
  $('doc-back').onclick = () => packs(app);
  try { const r = await fetch(url); if (!r.ok) throw new Error(r.status); b.lastChild.innerHTML = markdown(await r.text()); } catch { b.lastChild.textContent = `Could not load ${url}.`; }
}
