import { createProgress, lifecycle, read, storage } from '../../progress.js';
import { T } from './tuning.js';
import { clamp } from './rng.js';
import { Watch } from './sim.js';
import { Link } from './link.js';
import { Live } from './live.js';
import { Bot } from './bot.js';
import { View } from './gfx/view.js';
import { Sound } from './audio.js';
import { Hud, keyName } from './hud.js';
import { titleScene, endScene, clearCine } from './scenes.js';
import { epilogue } from './story.js';
import { blank, validRecord, bank, describe, FATES } from './records.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const body = document.body;

const DEFAULT_KEYS = { front: 'KeyW', left: 'KeyA', right: 'KeyD', dugout: 'KeyS', duck: 'KeyC', act: 'KeyE', fire: 'Space', reload: 'KeyR', flare: 'KeyF', mask: 'KeyG', notes: 'KeyN' };
const KEY_LABELS = { front: 'Parapet / forward', left: 'Turn west', right: 'Turn east', dugout: 'Shelter / back', duck: 'Duck or rise', act: 'Act', fire: 'Fire', reload: 'Reload', flare: 'Flare', mask: 'Respirator', notes: 'Field notes' };
const ALT = { ArrowUp: 'front', ArrowLeft: 'left', ArrowRight: 'right', ArrowDown: 'dugout', KeyX: 'duck', ControlLeft: 'duck', Enter: 'act', KeyJ: 'notes' };

function fail(msg) { const l = $('loading'); l.classList.remove('gone'); l.hidden = false; l.querySelector('p').textContent = msg; body.dataset.screen = 'error'; }

function pickQuality(pref) {
  const q = params.get('q');
  if (q !== null) return { min: 0, low: 0, mid: 1, high: 2 }[q] ?? clamp(+q || 0, 0, 2);
  if (pref !== 'auto' && pref !== undefined) return +pref;
  if (softwareGL()) return 0;
  const touch = matchMedia('(pointer: coarse)').matches;
  return touch ? 1 : 2;
}
// Without a graphics card the full picture is far too heavy.
let soft;
function softwareGL() {
  if (soft !== undefined) return soft;
  soft = false;
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (gl) {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      soft = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER)));
      gl.getExtension('WEBGL_lose_context')?.lose_context();
    }
  } catch {}
  return soft;
}

// Let the loading line paint before the world is built.
requestAnimationFrame(() => setTimeout(() => {
  try {
    if (params.has('trailer')) {
      body.dataset.screen = 'trailer';
      const view = new View($('view'), { quality: params.has('q') ? pickQuality() : 2 });
      $('loading').hidden = true;
      import('./trailer.js').then(m => m.boot(view));
    } else boot();
  } catch (err) {
    console.error(err);
    fail('This browser could not start WebGL 2, which Until First Light needs to draw the night.');
  }
}, 30));

function boot() {
  // ---------- preferences ----------
  const PREF = 'trench-dawn.prefs-v1';
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const prefs = { sfx: 0.9, music: 0.7, shake: calm ? 0.2 : 0.8, flash: calm ? 0.3 : 0.8, bright: 1, motion: !calm, captions: true, large: false, hints: true, toggle: false, buzz: true, assist: false, muted: false, quality: 'auto', keys: {} };
  const saved = read(PREF);
  if (saved && typeof saved === 'object') for (const k in prefs) if (typeof saved[k] === typeof prefs[k] && saved[k] !== null) prefs[k] = saved[k];
  for (const k of ['sfx', 'music', 'shake', 'flash']) prefs[k] = clamp(+prefs[k] || 0);
  prefs.bright = clamp(+prefs.bright || 1, 0.6, 1.8);
  if (!['auto', '0', '1', '2'].includes(prefs.quality)) prefs.quality = 'auto';
  const keys = { ...DEFAULT_KEYS };
  for (const k in keys) if (typeof prefs.keys[k] === 'string' && prefs.keys[k].length < 20) keys[k] = prefs.keys[k];
  const savePrefs = () => { prefs.keys = { ...keys }; storage.set(PREF, JSON.stringify(prefs)); };

  const coarse = matchMedia('(pointer: coarse)').matches;
  body.classList.toggle('touch', coarse);

  const view = new View($('view'), { quality: pickQuality(prefs.quality) });
  const sound = new Sound(prefs);
  const progress = createProgress('trench-dawn', { initial: blank(), valid: validRecord, legacy: () => null });
  const live = new Live();

  let screen = 'title', w = null, link = null, scene = null, mode = 'live', gen = 0;
  let acc = 0, last = performance.now(), endT = 0, overAt = 0, assisted = false, stopT = 0, speed = clamp(+params.get('speed') || 1, 0.25, 20);
  let taught = {}, pilot = null;
  // ?quick=1 is for automated flow tests: once the officer has been heard, a
  // stand-in sentry keeps the rest of the night at speed.
  const quick = params.has('quick');
  const seedParam = params.has('seed') ? (+params.get('seed') >>> 0) : quick ? 11 : null;
  // Chosen seeds, chosen callers and altered speed stay off the board.
  const fixed = quick || !params.has('debug') && (seedParam !== null || params.has('kind') || params.has('auto') || speed !== 1);

  // ---------- layout & adaptive resolution ----------
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const lean = params.get('q') === 'min' || (!params.has('q') && prefs.quality === 'auto' && softwareGL());
  const maxScale = lean ? 0.35 : [0.6, 0.8, 1][view.q] * Math.min(dpr, view.q === 2 ? 1.5 : 1.25);
  let scale = Math.min(maxScale, Math.sqrt(2.4e6 / (innerWidth * innerHeight)));
  const minScale = Math.min(scale, 0.5);
  function layout() { view.resize(innerWidth, innerHeight, scale); }
  addEventListener('resize', layout); layout();
  let perfT = 0, perfN = 0, perfLock = params.has('q');
  function adapt(dt) {
    if (perfLock || document.hidden) return;
    perfT += dt; perfN++;
    if (perfT < 2.5) return;
    const avg = perfT / perfN; perfT = perfN = 0;
    if (avg > 1 / 26 && scale > minScale) { scale = Math.max(minScale, scale * (avg > 1 / 12 ? 0.65 : 0.82)); layout(); if (scale < maxScale * 0.7 || avg > 1 / 15) view.noRefl = true; }
    else if (avg > 1 / 22 && !view.noShadow) view.noShadow = true;
  }

  // ---------- input state ----------
  const input = { x: innerWidth / 2, y: innerHeight / 2, aiming: false, mouse: false };
  const held = new Map(); // code → action id
  let mouseLook = false;
  let moveKeys = { f: false, b: false }, drag = null, strikeHold = 0, strikeOn = false;

  const hud = new Hud({ prefs, keys, onAct: (id, how, at) => actPress(id, how, at), onRelease: (id, at) => actRelease(id, at) });

  function applyPrefs() {
    view.prefs.shake = prefs.shake; view.prefs.flash = prefs.flash; view.prefs.motion = prefs.motion ? 1 : 0;
    view.expMul = prefs.bright;
    body.classList.toggle('large', prefs.large);
    $('mute').setAttribute('aria-pressed', String(prefs.muted));
    $('mute').setAttribute('aria-label', prefs.muted ? 'Unmute' : 'Mute');
    $('mute').querySelector('use').setAttribute('href', prefs.muted ? '#i-mute' : '#i-sound');
    sound.mix();
    for (const f in hud.faces) hud.faces[f].querySelector('kbd').textContent = keyName(keys[f]);
    for (const [id, k] of [['bReload', 'reload'], ['bFlare', 'flare'], ['bMask', 'mask'], ['bStance', 'duck'], ['bNotes', 'notes'], ['mvFwd', 'front'], ['mvBack', 'dugout']]) $(id).querySelector('kbd').textContent = keyName(keys[k]);
    hud.actSig = '';
  }
  const buzz = p => { if (prefs.buzz && body.classList.contains('touch') && navigator.vibrate) try { navigator.vibrate(p); } catch {} };

  // ---------- commands ----------
  const playing = () => screen === 'play' && w && !w.over;
  function cmd(c, a) { if (!playing()) return false; const r = w.cmd(c, a); drain(); return r; }
  function go(f) {
    if (!playing() || w.out) return;
    if (f === w.p.facing && f === 'front' && !w.p.up) return cmd('up');
    if (cmd('face', f)) { recentre(); teach('moved'); }
  }
  function recentre() { view.look.yaw = view.look.pitch = 0; if (!input.mouse) { input.x = innerWidth / 2; input.y = innerHeight / 2; } }
  function actPress(id, how, at = performance.now()) {
    if (!playing()) return;
    const a = w.actions().find(a => a.id === id) ?? hud.acts?.find(a => a.id === id);
    if (!a) return;
    if (id === 'strike') { strikeOn = true; strikeHold = 0.4; cmd('act', id); return; }
    if (w.p.act?.id === id) { if (prefs.toggle || how === 'click') cmd('release'); return; }
    if (cmd('act', id)) { latch = prefs.toggle || how === 'click'; pressedAt = at; teach('acted'); }
  }
  let latch = false, pressedAt = 0;
  function actRelease(id, at = performance.now()) {
    if (id === 'strike') { strikeOn = false; return; }
    if (latch || w?.p.act?.id !== id) return;
    // A quick tap means "do this"; letting go of a long hold means "stop".
    if (at - pressedAt < T.tapLatchMs) {
      if (id !== 'goout') { latch = true; if (id === 'pump') w.p.act.until = T.tapPumpSec; return; }
      hud.toast('Keep holding to go over the top');
    }
    cmd('release', id);
  }
  function fire(keyed = false) {
    if (!playing()) return;
    if (w.struggle) { if (w.struggle.side !== w.p.facing) go(w.struggle.side); else cmd('fire'); return; }
    if (w.out) return;
    if (!w.p.up) { if (w.p.facing === 'front') cmd('up'); else nope('bFire', 'Go to the parapet to fire'); return; }
    const touch = !input.mouse;
    let dir = view.ray(input.x, input.y);
    if (keyed && !mouseLook) {
      // Keyboard alone: take the nearest figure that can be made out.
      const t = w.targets().filter(t => t.kind === 'raider' && t.ref.state !== 'back' && w.visibility(t.ref) > 0.2).sort((a, b) => b.z - a.z)[0];
      if (t) dir = Watch.dirTo(t.x, t.y, t.z);
    }
    cmd('fire', { dir, assist: touch || prefs.assist, steady: prefs.assist });
  }
  function nope(id, why) { const b = $(id); b.classList.remove('no'); void b.offsetWidth; b.classList.add('no'); if (why) hud.toast(why); sound.ui('refuse', 0.4); }
  function tool(c, id) {
    if (!playing()) return;
    let arg;
    if (c === 'flare') {
      const v = w.voice;
      arg = input.mouse && w.p.up ? { dir: view.ray(input.x, input.y) } : { x: -Math.sin(view.camYaw) * 34 * (w.p.facing === 'front' ? 1 : 0) };
      if (!input.mouse && v.state === 'calling' && Math.abs(view.look.yaw) < 0.05) arg = { x: v.x };
    }
    if (!cmd(c, arg) && id) nope(id);
    if (c === 'mask') teach('mask');
  }
  function setMove() {
    if (!w?.out) return;
    const m = (moveKeys.f ? 1 : 0) - (moveKeys.b ? 1 : 0);
    w.cmd('move', m);
    $('mvFwd').classList.toggle('on', m > 0); $('mvBack').classList.toggle('on', m < 0);
  }
  function clearInput() {
    held.clear(); moveKeys = { f: false, b: false }; drag = null; strikeOn = false;
    if (w) { if (w.p.act) w.cmd('release'); if (w.out) w.cmd('move', 0); }
    for (const b of hud.actEls) b.held = false;
    $('mvFwd').classList.remove('on'); $('mvBack').classList.remove('on');
  }

  // ---------- pointer ----------
  const stage = $('game');
  const setTouch = on => { if (body.classList.contains('touch') !== on) { body.classList.toggle('touch', on); recentre(); } input.mouse = !on; };
  input.mouse = !coarse;
  stage.addEventListener('pointerdown', e => {
    if (!playing()) return;
    e.preventDefault();
    setTouch(e.pointerType !== 'mouse');
    if (e.pointerType === 'mouse') {
      input.x = e.clientX; input.y = e.clientY; input.aiming = true;
      if (e.button === 2) { if (!w.out) cmd(w.p.up ? 'down' : 'up'); return; }
      if (e.button !== 0) return;
      if (w.struggle || (w.p.up && !w.out)) return fire();
      // Pressing on a man or a piece of kit works it directly.
      const id = pickAct(e.clientX, e.clientY);
      if (id) { try { stage.setPointerCapture(e.pointerId); } catch {} drag = { id: e.pointerId, act: id }; actPress(id, 'click'); return; }
      if (w.p.facing === 'front' && !w.out && e.clientY < innerHeight * 0.6) cmd('up');
      return;
    }
    if (drag) return;
    try { stage.setPointerCapture(e.pointerId); } catch {}
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), yaw: view.look.yaw, pitch: view.look.pitch };
  });
  addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse') {
      if (!playing()) return;
      if (!input.mouse && (Math.abs(e.movementX) + Math.abs(e.movementY) > 0)) setTouch(false);
      input.x = e.clientX; input.y = e.clientY; input.aiming = e.composedPath().includes(stage); mouseLook = true;
      return;
    }
    if (!drag || drag.id !== e.pointerId || !playing()) return;
    const k = (view.cam.fov * Math.PI / 180) / innerHeight * 1.25;
    const lim = lookLimit();
    // Dragging the world, except when aiming, where the sight follows the thumb.
    const sgn = w.p.up && !w.out ? -1 : 1;
    view.look.yaw = clamp(drag.yaw + sgn * (e.clientX - drag.x0) * k, -lim, lim);
    view.look.pitch = clamp(drag.pitch + sgn * (e.clientY - drag.y0) * k, -T.lookPitchRad, T.lookPitchRad * 0.7);
    view.directLook = true;
  });
  const lookLimit = () => w.out ? 0.9 : w.p.facing === 'front' ? T.lookYawRad + (innerWidth < innerHeight ? 0.3 : 0) : 0.6;
  const endDrag = e => {
    if (!drag || drag.id !== e.pointerId) return;
    const d = drag; drag = null;
    if (d.act || e.type !== 'pointerup' || !playing()) return;
    const dx = e.clientX - d.x0, dy = e.clientY - d.y0, quick = performance.now() - d.t < 350;
    if (Math.hypot(dx, dy) < 12 && quick) {
      if (w.struggle) return fire();
      if (w.p.up && !w.out) { // a tap swings the sight onto that spot
        const k = (view.cam.fov * Math.PI / 180) / innerHeight, lim = lookLimit();
        view.look.yaw = clamp(view.look.yaw - (e.clientX - innerWidth / 2) * k, -lim, lim);
        view.look.pitch = clamp(view.look.pitch - (e.clientY - innerHeight / 2) * k, -T.lookPitchRad, T.lookPitchRad * 0.7);
        view.directLook = false; return;
      }
      const id = pickAct(e.clientX, e.clientY);
      if (id) actPress(id, 'click');
      else if (w.p.facing === 'front' && !w.out) cmd('up');
    } else if (quick && !w.p.up && !w.out && Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.8) {
      if (cmd('turn', dx < 0 ? 1 : -1)) recentre();
    }
  };
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) stage.addEventListener(t, endDrag);
  stage.addEventListener('contextmenu', e => e.preventDefault());

  function pickAct(x, y) {
    let best = null, bd = Math.max(70, innerHeight * 0.13);
    for (const a of w.actions()) {
      if (!a.ok) continue;
      const an = Hud.anchorFor(a.id, w.p.facing), m = an && hud.marks.get(an);
      if (!m?.on) continue;
      // Test against the label and the body below it.
      const d = Math.min(Math.hypot(m.q.x - x, m.q.y - 15 - y), Math.hypot(m.q.x - x, m.q.y + innerHeight * 0.12 - y));
      if (d < bd) { bd = d; best = a.id; }
    }
    return best;
  }

  const press = (id, fn) => {
    const b = typeof id === 'string' ? $(id) : id;
    b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (e.pointerType !== 'mouse') setTouch(true); fn(e); });
    b.addEventListener('click', e => { if (e.detail === 0) fn(e); });
  };
  for (const f in hud.faces) press(hud.faces[f], () => go(f));
  press('bReload', () => tool('reload', 'bReload'));
  press('bFlare', () => tool('flare', 'bFlare'));
  press('bMask', () => tool('mask', 'bMask'));
  press('bStance', () => { if (playing() && !w.out) { cmd(w.p.up ? 'down' : 'up'); recentre(); } });
  press('bNotes', () => { hud.toggleNotes(); sound.ui('cloth', 0.4); });
  press('bFire', e => { if (w?.struggle) { strikeOn = true; strikeHold = 0.4; } fire(); });
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) $('bFire').addEventListener(t, () => { strikeOn = false; });
  for (const [id, k] of [['mvFwd', 'f'], ['mvBack', 'b']]) {
    const b = $(id);
    b.addEventListener('pointerdown', e => {
      e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch {}
      if (prefs.toggle) { const on = !moveKeys[k]; moveKeys = { f: false, b: false }; moveKeys[k] = on; } else moveKeys[k] = true;
      setMove();
    });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, () => { if (!prefs.toggle) { moveKeys[k] = false; setMove(); } });
    b.addEventListener('click', e => { if (e.detail === 0) { moveKeys[k] = !moveKeys[k]; setMove(); } });
  }

  // ---------- keyboard ----------
  const codeOf = e => {
    if (e.code) return e.code;
    const k = e.keyCode || e.which, key = e.key ?? '';
    if (k >= 65 && k <= 90) return 'Key' + String.fromCharCode(k);
    if (k >= 48 && k <= 57) return 'Digit' + (k - 48);
    return { 32: 'Space', 13: 'Enter', 27: 'Escape', 37: 'ArrowLeft', 38: 'ArrowUp', 39: 'ArrowRight', 40: 'ArrowDown', 9: 'Tab' }[k] ?? key;
  };
  const actionFor = code => Object.keys(keys).find(k => keys[k] === code) ?? ALT[code];
  const modal = () => !!document.querySelector('dialog[open]');
  let binding = null;

  addEventListener('keydown', e => {
    const code = codeOf(e);
    sound.prepare();
    if (binding) {
      e.preventDefault();
      if (code !== 'Escape' && !/^(Digit[1-4]|Escape|KeyP|KeyM|Tab|Meta.*|F\d+)$/.test(code)) {
        const clash = Object.keys(keys).find(k => keys[k] === code);
        if (clash) keys[clash] = keys[binding];
        keys[binding] = code; savePrefs(); applyPrefs();
      }
      binding = null; drawKeys(); return;
    }
    if (e.metaKey || e.altKey || (e.ctrlKey && code !== 'ControlLeft')) return;
    if (modal()) {
      if ($('pauseMenu').open && document.querySelectorAll('dialog[open]').length === 1 && (code === 'Escape' || code === 'KeyP')) { e.preventDefault(); if (!e.repeat) resume(); }
      return;
    }
    if (code === 'KeyM' && !e.repeat) return toggleMute();
    const onButton = e.composedPath().some(n => n.matches?.('button, a, input, select, summary'));
    if (screen === 'title') { if (code === 'Enter' && !onButton && !e.repeat) { e.preventDefault(); start('live'); } return; }
    if (screen === 'over') { if (code === 'Escape') toTitle(); return; }
    if (screen === 'ending') { if ((code === 'Space' || code === 'Enter' || code === 'Escape') && endT > 1.5) { e.preventDefault(); showOver(); } return; }
    if (screen !== 'play') return;
    if (code === 'Escape' || code === 'KeyP') { e.preventDefault(); if (!e.repeat) pause(); return; }
    const digit = /^Digit([1-4])$/.exec(code);
    const a = actionFor(code);
    if (!a && !digit) return;
    if (onButton && (code === 'Enter' || code === 'Space') && !e.composedPath().some(n => n.closest?.('#hud'))) return;
    e.preventDefault();
    if (e.repeat) return;
    if (document.activeElement?.closest?.('#hud')) document.activeElement.blur();
    if (digit || a === 'act') {
      const list = hud.acts ?? w.actions();
      const pick = digit ? list[+digit[1] - 1] : (list[0]?.ok ? list[0] : list.find(x => x.ok) ?? list[0]);
      if (w.struggle && w.struggle.side !== w.p.facing) return go(w.struggle.side);
      if (!pick) { if (w.out) return; cmd('act'); return; }
      held.set(code, pick.id); actPress(pick.id, 'press', e.timeStamp); return;
    }
    switch (a) {
      case 'front': case 'dugout':
        if (w.out) { moveKeys[a === 'front' ? 'f' : 'b'] = true; held.set(code, '#move'); setMove(); }
        else go(a);
        break;
      case 'left': case 'right': go(a); break;
      case 'duck': if (!w.out) { cmd(w.p.up ? 'down' : 'up'); recentre(); teach('ducked'); } break;
      case 'fire':
        if (!input.aiming || !input.mouse) { input.x = innerWidth / 2; input.y = innerHeight / 2; input.aiming = true; }
        if (w.struggle) { held.set(code, 'strike'); strikeOn = true; strikeHold = 0.4; }
        fire(true); break;
      case 'reload': tool('reload', 'bReload'); break;
      case 'flare': tool('flare', 'bFlare'); break;
      case 'mask': tool('mask', 'bMask'); break;
      case 'notes': hud.toggleNotes(); break;
    }
  });
  addEventListener('keyup', e => {
    const code = codeOf(e), id = held.get(code);
    if (id === undefined) return;
    held.delete(code);
    if (id === '#move') { moveKeys[actionFor(code) === 'front' ? 'f' : 'b'] = false; setMove(); }
    else actRelease(id, e.timeStamp);
  });

  // ---------- guidance ----------
  function teach(what) { taught[what] = (taught[what] ?? 0) + 1; if (hud.hintId === what || HINT_DONE[hud.hintId] === what) hud.unhint(); }
  const HINT_DONE = { call: 'moved', duck: 'ducked', gas: 'mask' };
  const once = (id, kb, tc, dur) => { if (taught['h:' + id]) return; taught['h:' + id] = 1; hud.hint(id, body.classList.contains('touch') ? tc : kb, dur); };
  const K = a => hud.k(a);
  function guide(e) {
    if (!prefs.hints) return;
    const vet = progress.data.watches >= 3;
    switch (e.type) {
      case 'say': if (e.who === 'officer' && w.officer.called && w.p.facing !== 'dugout') once('call', `Lt. Hale is calling from the shelter behind you. Press ${K('dugout')}.`, 'Lt. Hale is calling from the shelter. Tap <b>Shelter</b>.', 9); break;
      case 'turn':
        if (e.f === 'dugout') once('talk', `Press ${K('act')} to speak with him. He knows things you don’t.`, 'Tap an action to carry it out. He knows things you don’t.', 7);
        break;
      case 'learn': if (e.what === 'word') setTimeoutHint = [5, () => once('back', `${K('front')} returns to the parapet. ${K('left')} and ${K('right')} turn along the trench to your men.`, 'Return to the <b>Parapet</b> to keep watch. Your men are west and east.', 8)]; break;
      case 'contact': once('fight', w.p.up ? `Click to fire. ${K('flare')} sends up a flare. You have very few rounds.` : `Raiders. ${K('front')} to the parapet, then click to fire.`, w.p.up ? 'Drag to aim and press <b>Fire</b>, or tap a figure to sight on it. Rounds are scarce.' : 'Raiders. Tap <b>Parapet</b>.', 8); break;
      case 'sniperWarn': case 'incoming': if ((e.type === 'sniperWarn' || e.near && !e.gas) && w.p.up) once('duck', `${K('duck')} or right-click drops you into cover.`, 'Tap the down arrow to drop into cover.', 5); break;
      case 'hint': if (e.id === 'pump') once('pump', `The trench is filling. The pump is to the west: ${K('left')}.`, 'The trench is filling. The pump is <b>West</b>.', 7); break;
      case 'smell': once('gas', `Gas, or a false alarm? Listen for soft bursts. ${K('mask')} fits your respirator; it narrows sight and hearing.`, 'Gas, or a false alarm? Soft bursts mean danger. The mask button fits your respirator.', 8); break;
      case 'gasIn': if (w.officer.alive) setTimeoutHint = [3, () => once('gas2', `Lt. Hale can’t fit his own mask. Go to the shelter: ${K('dugout')}.`, 'Lt. Hale can’t fit his own mask. Go to the <b>Shelter</b>.', 7)]; break;
      case 'bleed': if (!vet) once('bleed', `Hale is bleeding. In the shelter (${K('dugout')}) use a dressing, or press on the wound to save one.`, 'Hale is bleeding. In the <b>Shelter</b>, dress the wound or press on it.', 8); break;
      case 'manState': if (e.state === 'shaken') { const f = w.men[e.who].side; once('steady', `One of your men is losing heart. Go to him (${K(f)}) and steady him.`, `One of your men is losing heart. Turn <b>${f === 'left' ? 'West' : 'East'}</b> and steady him.`, 7); } break;
      case 'voiceStart': setTimeoutHint = [7, () => once('voice', `Someone may be out there. Keep still at the parapet (${K('front')}) to listen, then challenge or decide. ${K('notes')} shows your notes.`, 'Someone may be out there. Keep still at the <b>Parapet</b> to listen. Weigh what you hear before you act.', 10)]; break;
      case 'goOut': setTimeoutHint = null; hud.unhint(); once('crawl', `Hold ${K('front')} to crawl. When a flare rises, let go and keep still.`, 'Hold <b>Crawl on</b>. Let go and keep still whenever a flare is up.', 8); break;
      case 'shot': if (e.who === 'you' && w.p.loaded === 1 && w.p.spare) once('reload', `${K('reload')} reloads. Their sniper watches for your muzzle flash; shifting down helps.`, 'Reload behind cover when you can. Firing draws their sniper.', 6); break;
    }
  }
  let setTimeoutHint = null;

  // ---------- flow ----------
  function show(next) {
    screen = next; body.dataset.screen = next;
    $('title').hidden = next !== 'title';
    $('over').hidden = next !== 'over';
    $('hud').hidden = next !== 'play' && next !== 'paused';
    $('pause').hidden = next !== 'play';
    $('settings').hidden = next === 'play' || next === 'ending' || next === 'paused';
    if (next !== 'play') body.classList.remove('aiming');
    if (next === 'play') document.activeElement?.blur?.();
    publish();
  }
  function card(k, h, s) { const c = $('card'); c.querySelector('.k').textContent = k; c.querySelector('h2').textContent = h; c.querySelector('.s').textContent = s; c.hidden = false; c.classList.remove('out'); }
  let cardT = 0;

  function toTitle() {
    live.stop(); closeAll(); clearInput(); sound.quiet();
    progress.menu();
    link = null; pilot = null; $('card').hidden = true;
    scene = titleScene(view); w = scene.w; hud.reset(w);
    view.fade = 1; view.noAmbient = false;
    sound.setBed({ rain: 0.6, rainHeavy: 0.3, wind: 0.5, rumble: 0.6, drips: 0.2, m_dread: 0.9 });
    show('title'); refreshTitle();
  }
  function refreshTitle() {
    const r = progress.data;
    $('record').textContent = r.watches ? `${r.watches} ${r.watches === 1 ? 'watch' : 'watches'} kept · ${r.dawns} ${r.dawns === 1 ? 'dawn' : 'dawns'} seen · best ${r.best}` : '';
  }

  function start(m = mode) {
    mode = m; closeAll(); clearInput(); live.stop(); sound.quiet(); sound.prepare();
    const seed = seedParam ?? ((Math.random() * 2 ** 32) >>> 0);
    const kind = quick ? 'own' : params.get('kind');
    w = new Watch({ seed, assist: prefs.assist, kind: ['own', 'foe', 'lure', 'none'].includes(kind) ? kind : undefined });
    assisted = prefs.assist;
    link = new Link(w, { gen: ++gen });
    scene = null; pilot = params.has('auto') ? new Bot(w) : null;
    clearCine(view); view.bind(w); view.fade = 1; view.noAmbient = false;
    hud.reset(w); recentre(); input.aiming = !input.mouse; input.x = innerWidth / 2; input.y = innerHeight / 2;
    taught = {}; setTimeoutHint = null; acc = 0; endT = 0; stopT = 0;
    progress.start('watch-v1');
    if (mode === 'live') live.start(link);
    show('play');
    card('02:00 · Forward sap', 'Four hours', '“Hold this sap till you’re relieved. Whatever happens, hold it.”');
    cardT = quick ? 0.01 : 3.2;
    if (quick) { speed = 1; w.queue = w.queue.filter(e => e.type !== 'stray'); }
    const skip = +params.get('skip');
    if (skip > 0 && params.has('debug')) { const b = new Bot(w); while (w.t < skip && !w.over) { b.update(1 / 30); w.step(1 / 30); link.step(1 / 30); w.events.length = 0; } cardT = 0.01; }
    publish();
  }

  function pause() {
    if (screen !== 'play') return;
    clearInput(); show('paused');
    $('pauseNote').textContent = `${w.clock}. Hold the post until 06:00.${w.know.word ? ` Tonight’s password is “${w.voice.c.word}”.` : ''}`;
    live.suspend();
    sound.setBed({ rain: 0.25, wind: 0.2, m_dread: 0.4 });
    open('pauseMenu');
  }
  function resume() {
    if (screen !== 'paused') return;
    closeAll(); show('play'); last = performance.now(); acc = 0;
    if (mode === 'live') live.resume();
  }

  function finish() {
    clearInput();
    const r = bank(progress.data, w);
    const prevBest = progress.data.best;
    progress.finish(assisted || fixed || w.over.score <= 0 ? null : w.over.score, r);
    w.newBest = w.over.score > prevBest && prevBest > 0;
    link.flushLocal(); live.send(true);
    show('ending'); endT = 0;
    hud.unhint();
  }
  function showOver() {
    if (screen !== 'ending') return;
    live.stop();
    if (!view.cine) endScene(view, w);
    $('card').hidden = true;
    const ep = epilogue(w);
    $('over').classList.toggle('lost', !w.over.won);
    $('overKicker').textContent = ep.kicker; $('overTitle').textContent = ep.title;
    $('story').replaceChildren(...ep.paras.map((t, i) => { const p = document.createElement('p'); p.textContent = t; p.style.animationDelay = `${0.3 + i * 0.35}s`; return p; }));
    $('parts').replaceChildren(...w.over.parts.map(p => { const li = document.createElement('li'); const a = document.createElement('span'), b = document.createElement('span'); a.textContent = p.label; b.textContent = p.n; li.append(a, b); return li; }));
    $('finalScore').textContent = w.over.score; $('finalScore').dataset.v = w.over.score;
    const s = w.stats;
    $('finalNote').textContent = `${s.shots} ${s.shots === 1 ? 'round' : 'rounds'} fired, ${w.ammo} left.${w.newBest ? ' Your best watch yet.' : ''}${assisted ? ' Steadier night: not ranked.' : ''}`;
    overAt = performance.now();
    show('over'); $('over').scrollTop = 0;
    if (!body.classList.contains('touch')) $('again').focus({ preventScroll: true });
  }

  // ---------- events ----------
  function drain() {
    if (!w.events.length) return;
    const evs = w.events.splice(0);
    for (const e of evs) {
      view.on(e);
      if (scene) { if (e.type === 'burst') sound.play({ s: 'boomFar', vol: 0.35, pan: -0.4 }); continue; }
      sound.event(e, w);
      hud.on(e, view); guide(e);
      switch (e.type) {
        case 'turn': case 'goOut': case 'comeBack': recentre(); if (e.type !== 'turn') { moveKeys = { f: false, b: false }; for (const [c, id] of held) if (id === '#move') held.delete(c); setMove(); } break;
        case 'up': case 'down': if (!input.mouse) recentre(); break;
        case 'discover': case 'trap': if (prefs.toggle) { moveKeys = { f: false, b: false }; setMove(); } break;
        case 'freeze': if (prefs.toggle) { moveKeys = { f: false, b: false }; setMove(); } break;
        case 'shot': if (e.who === 'you') { buzz(30); if (e.hit === 'raider' && T.feel.hitStop) stopT = T.hitStopSec; } break;
        case 'hurt': buzz(Math.min(200, 40 + e.d * 5)); break;
        case 'burst': if (Math.hypot(e.x, e.z) < 14) buzz(120); break;
        case 'strike': buzz(20); break;
        case 'actDone': buzz(15); break;
        case 'over': finish(); break;
      }
    }
  }

  // ---------- menus ----------
  function open(id) { const d = $(id); if (!d.open) d.showModal(); }
  function closeAll() { for (const d of document.querySelectorAll('dialog[open]')) if (d.id !== 'labs-panel') d.close(); }
  const on = (id, fn) => $(id).addEventListener('click', e => { sound.prepare(); sound.ui(); fn(e); });
  for (const b of document.querySelectorAll('[data-close]')) b.addEventListener('click', () => { sound.ui(); b.closest('dialog').close(); });
  $('pauseMenu').addEventListener('cancel', e => { e.preventDefault(); resume(); });
  $('pauseMenu').addEventListener('close', () => { if (screen === 'paused' && !$('pauseMenu').open) resume(); });
  on('play', () => start('live')); on('solo', () => start('solo'));
  on('again', () => { if (performance.now() - overAt > 600) start(mode); });
  on('home', toTitle); on('pause', pause); on('resume', resume);
  on('restart', () => { progress.menu(); start(mode); }); on('quit', toTitle);
  on('help', () => open('helpMenu')); on('pauseHelp', () => open('helpMenu'));
  on('mute', toggleMute); on('settings', openSettings); on('pauseSettings', openSettings);
  on('book', () => {
    const r = progress.data;
    $('bookSum').textContent = r.watches ? `${describe(r)}. Longest watch ended ${String(2 + Math.floor(r.longest / 60)).padStart(2, '0')}:${String(r.longest % 60).padStart(2, '0')}.` : 'The pages are empty. You have not yet stood a watch.';
    $('fates').replaceChildren(...FATES.map(f => { const li = document.createElement('li'), got = r.fates & (1 << f.bit); li.className = got ? 'got' : ''; li.textContent = got ? f.title : 'Not yet witnessed'; return li; }));
    open('bookMenu');
  });
  $('game').addEventListener('click', () => { if (screen === 'ending' && endT > 1.5) showOver(); });
  addEventListener('pointerdown', () => sound.prepare(), { capture: true, passive: true });
  function toggleMute() { prefs.muted = !prefs.muted; savePrefs(); applyPrefs(); }

  const ranges = { oSfx: 'sfx', oMusic: 'music', oShake: 'shake', oFlash: 'flash', oBright: 'bright' };
  const checks = { oMotion: 'motion', oCaptions: 'captions', oLarge: 'large', oHints: 'hints', oToggle: 'toggle', oBuzz: 'buzz', oAssist: 'assist' };
  function openSettings() {
    for (const id in ranges) $(id).value = Math.round(prefs[ranges[id]] * 100);
    for (const id in checks) $(id).checked = prefs[checks[id]];
    $('oQuality').value = prefs.quality; drawKeys(); open('settingsMenu');
  }
  for (const id in ranges) $(id).addEventListener('input', e => { prefs[ranges[id]] = e.target.value / 100; applyPrefs(); savePrefs(); });
  for (const id in checks) $(id).addEventListener('change', e => {
    prefs[checks[id]] = e.target.checked;
    if (id === 'oAssist' && w && link && screen === 'paused') { w.assist = prefs.assist; if (prefs.assist) assisted = true; }
    if (id === 'oHints' && !prefs.hints) hud.unhint();
    applyPrefs(); savePrefs();
  });
  $('oQuality').addEventListener('change', e => { prefs.quality = e.target.value; savePrefs(); });
  function drawKeys() {
    $('keyList').replaceChildren(...Object.keys(keys).map(k => {
      const b = document.createElement('button'), s = document.createElement('span'), kb = document.createElement('kbd');
      s.textContent = KEY_LABELS[k]; kb.textContent = binding === k ? '…' : keyName(keys[k]); b.append(s, kb);
      if (binding === k) b.className = 'wait';
      b.onclick = () => { binding = k; drawKeys(); };
      return b;
    }));
  }
  $('keyReset').onclick = () => { Object.assign(keys, DEFAULT_KEYS); binding = null; savePrefs(); applyPrefs(); drawKeys(); };
  $('settingsMenu').addEventListener('close', () => { binding = null; });

  lifecycle(() => { clearInput(); if (screen === 'play') pause(); }, () => { last = performance.now(); acc = 0; });
  addEventListener('blur', clearInput);

  view.onThunder = k => { if (screen !== 'paused') sound.play({ s: 'thunder', vol: 0.5 * k + 0.2, delay: 0.8 + Math.random() * 1.5, pan: Math.random() - 0.5 }); };
  let gunAt = 0;
  view.onFarGun = (v, x) => { if (v > 0.6 && view.time - gunAt > 2.5 && !w.flags.hush && screen !== 'paused') { gunAt = view.time; sound.play({ s: 'boomFar', vol: 0.25 * v, pan: clamp(x, -0.8, 0.8), delay: 0.6 }); } };

  // ---------- loop ----------
  function stepLook(dt) {
    if (input.mouse && !mouseLook) return;
    if (!input.mouse || !playing()) { if (!input.mouse) { input.x = innerWidth / 2; input.y = innerHeight / 2; input.aiming = true; } return; }
    // With a free cursor the head follows it toward the edges.
    const nx = (input.x / innerWidth) * 2 - 1, ny = (input.y / innerHeight) * 2 - 1;
    const lim = w.p.up ? 0.5 : w.out ? 0.4 : 0.22;
    const dz = v => Math.sign(v) * Math.max(0, Math.abs(v) - 0.25) / 0.75;
    const ty = -dz(nx) * lim, tp = w.p.up ? -dz(ny) * 0.1 : -dz(ny) * 0.06;
    const k = 1 - Math.exp(-3.5 * dt);
    view.look.yaw += (ty - view.look.yaw) * k; view.look.pitch += (tp - view.look.pitch) * k;
    view.directLook = true;
  }

  let pubAt = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const raw = Math.max(0, (now - last) / 1000); last = now;
    const dt = Math.min(raw, T.maxFrameSec);
    if (raw < 3) adapt(raw);
    // The watch keeps real time through slow frames; only a long stall is dropped.
    const simDt = raw < 1 ? raw : dt;
    if (cardT > 0 && screen === 'play' && (cardT -= simDt) <= 0) $('card').classList.add('out');

    if (scene) {
      scene.update(dt); drain();
      view.fade = Math.max(0, view.fade - dt * 0.8);
      view.update(dt); view.render();
    } else if (w && screen !== 'paused') {
      if (screen === 'play') {
        view.fade = Math.max(0, view.fade - dt * 0.7);
        if (setTimeoutHint && (setTimeoutHint[0] -= dt) <= 0) { const f = setTimeoutHint[1]; setTimeoutHint = null; f(); }
        if (strikeOn && w.struggle && (strikeHold -= dt) <= 0) { strikeHold = 0.45; if (w.struggle.side === w.p.facing) cmd('fire'); }
        if (!w.struggle) strikeOn = false;
        if (w.p.act?.until && w.p.act.t > w.p.act.until) cmd('release');
        stepLook(dt);
        if (quick) {
          if (!pilot && (w.know.word || w.t > 25)) { pilot = new Bot(w); pilot.policy = 'go'; }
          // Linger where there is something to see.
          if (pilot) speed = w.out ? 8 : w.voice.state === 'calling' ? 7 : w.gas.phase === 'on' || w.gas.phase === 'clear' ? 8 : 20;
          if (pilot) { w.p.health = Math.max(w.p.health, 40); w.morale = Math.max(w.morale, 25); }
        }
        if (stopT > 0) stopT -= dt;
        else {
          acc += simDt * speed;
          let n = 0;
          while (acc >= T.stepSec && n++ < 400) {
            if (pilot) pilot.update(T.stepSec);
            w.step(T.stepSec); link.step(T.stepSec); acc -= T.stepSec;
            if (w.events.length) { drain(); if (screen !== 'play') break; }
          }
          if (n >= 400) acc = 0;
        }
        live.send();
        body.classList.toggle('aiming', !!(input.mouse && w.p.up && w.p.stance > 0.6 && !w.over && !w.struggle));
      } else {
        w.step(dt); // only flares drift now
        endT += simDt;
        const cut = w.over.won ? 2.5 : 2.2;
        if (screen === 'ending') {
          if (!view.cine) { view.fade = clamp((endT - (cut - 1.2)) / 1.2); if (endT >= cut) { endScene(view, w); const ep = epilogue(w); card(w.over.won ? '06:00' : w.over.clock, w.over.won ? 'Stand to' : ep.title, w.over.won ? 'The relief is here.' : ''); } }
          else view.fade = Math.max(0, 1 - (endT - cut) / 1.5);
          if (endT > cut + 3.2) $('card').classList.add('out');
          if (endT > cut + (quick ? 0.5 : T.endDelaySec - 0.5)) showOver();
        } else view.fade = Math.max(0, view.fade - dt);
      }
      sound.update(dt, w, { x: view.camPos.x, z: view.camPos.z, yaw: view.camYaw });
      view.update(dt);
      if (screen === 'play') hud.update(simDt, view, input);
      view.render();
    }
    if (now - pubAt > 100) { pubAt = now; publish(); }
  }

  function publish() {
    const d = body.dataset, r = progress.data;
    d.screen = screen; d.best = r.best; d.watches = r.watches; d.runs = gen;
    if (!w || scene) { for (const k of ['mode', 'net', 'peers', 'clock', 'min', 'face', 'up', 'hp', 'morale', 'officer', 'water', 'ammo', 'flares', 'mask', 'voice', 'out', 'act', 'raid', 'gas', 'result', 'score', 'clues', 'known']) delete d[k]; return; }
    const p = w.p;
    Object.assign(d, {
      mode, net: mode === 'live' ? live.status : 'solo', peers: (w.line.left?.live ? 1 : 0) + (w.line.right?.live ? 1 : 0),
      clock: w.clock, min: Math.floor(w.frac * 240), face: p.facing, up: p.up ? 1 : 0, hp: Math.ceil(p.health), morale: Math.round(w.morale),
      officer: Math.ceil(w.officer.hp), water: Math.round(w.water * 100), ammo: w.ammo, flares: p.flares, mask: p.mask ? 1 : 0,
      voice: w.voice.state === 'done' ? w.voice.fate : w.voice.state, out: w.out ? 1 : 0, act: p.act?.id ?? '', raid: w.raidActive() ? 1 : 0, gas: w.gas.phase,
      clues: w.voice.log.length, known: (w.know.word ? 1 : 0) + (w.know.patrol ? 1 : 0),
      result: w.over ? w.over.why : '', score: w.over ? w.over.score : 0,
    });
    const st = d.net;
    const label = st === 'live' ? `Live line · ${live.humans} players` : st === 'open' ? (innerWidth < 1000 ? 'Live · waiting' : 'On the live line · waiting for others') : st === 'joining' ? 'Finding the line…' : st === 'solo' ? 'Alone on the line' : 'Offline';
    if ($('netText').textContent !== label) { $('netText').textContent = label; $('net').dataset.s = st; }
  }

  progress.mount({
    hosts: [$('boardHost'), $('boardHost2')],
    boards: { 'watch-v1': 'Conduct of the watch' },
    describe,
    apply: () => refresh(),
    ready: client => live.setClient(client),
  });
  function refresh() { refreshTitle(); publish(); }

  applyPrefs();
  toTitle();
  // Warm the shaders behind the loading screen.
  for (let i = 0; i < 3; i++) view.update(0.1);
  view.render();
  $('loading').classList.add('gone'); setTimeout(() => { $('loading').hidden = true; }, 1300);
  sound.prepare();
  if (params.has('debug')) window.trench = { get w() { return w; }, get link() { return link; }, view, hud, live, sound, Bot, T, cmd, start, input, finish: (won = true) => { w.finish(won, won ? 'dawn' : 'overrun'); drain(); }, pilot(on = true) { pilot = on ? new Bot(w) : null; }, speed(s) { speed = s; }, showOver, skipCard() { cardT = 0.01; } };
  requestAnimationFrame(t => { last = t; frame(t); });
}
