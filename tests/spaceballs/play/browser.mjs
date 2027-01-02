// Plays activities in Chrome through the real input path: keyboard, gamepad, touch and mouse.
// The autopilot decides what to do, but its wishes only reach the game as key presses, pad input or touches on screen.
// node tests/spaceballs/play/browser.mjs [keys,pad,touch,mouse] [demo,demo...]
import assert from 'node:assert/strict';
import { serve } from '../tools/serve.mjs';
import { launch } from '../tools/browser.mjs';

const ALL = ['fly', 'aim', 'aim-warning', 'shoot', 'brawl', 'duel', 'dodge', 'tug', 'rhythm', 'rhythm-hold', 'rhythm-aisle', 'focus', 'balance', 'sneak', 'search', 'run', 'scrub', 'keypad', 'steps', 'steps-mix', 'steps-walk', 'stash', 'herd', 'scan', 'scan-scanner', 'mash'];
const MOUSE = ['aim', 'aim-warning', 'focus', 'tug', 'rhythm', 'keypad', 'steps', 'steps-mix', 'mash'];
const modes = (process.argv[2] || 'keys,pad,touch,mouse').split(','), pick = process.argv[3]?.split(',');

// Runs inside the page.
async function drive({ mode, key, limit }) {
  const { demoChapter } = await import('/games/spaceballs/js/play/demo.js');
  const { Input } = await import('/games/spaceballs/js/core/input.js');
  const { FEEL } = await import('/games/spaceballs/js/play/tuning.js');
  const B = window.__SB__, C = B.ctl, cv = document.getElementById('scene'), $ = q => document.querySelector(q);
  const frame = () => new Promise(r => requestAnimationFrame(r));
  B.launch("dev", 0, 0, { chapter: demoChapter(key) });
  for (let i = 0; i < 600 && !(B.screen === 'play' && B.g?.ch.scenes[0].id === key && B.g.activity); i++) await frame();
  const S = B.S, g = S.g; S.frame = () => {};
  let result = null; const prev = S.onEvent; S.onEvent = e => { if (e.type === 'play' && !e.on) result = e.r; if (e.type === 'fail') result = 'fail'; prev(e); };
  const W = innerWidth, H = innerHeight, missing = new Set();
  const vis = e => e && e.getClientRects().length > 0;
  const mid = e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  const ptr = (el, type, id, x, y) => el.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: mode === 'touch' ? 'touch' : 'mouse', clientX: x, clientY: y, button: 0, bubbles: true, cancelable: true, isPrimary: true }));
  const KEYS = { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', a: 'Space', b: 'ShiftLeft', c: 'KeyQ' }, PADB = { a: 0, b: 1, c: 2 };
  const held = new Map();
  const pad = window.__pad;
  const down = (b, el, x, y) => {
    if (held.has(b)) return;
    if (mode === 'keys') { dispatchEvent(new KeyboardEvent('keydown', { code: KEYS[b] })); held.set(b, () => dispatchEvent(new KeyboardEvent('keyup', { code: KEYS[b] }))); }
    else if (mode === 'pad') { pad.buttons[PADB[b]].pressed = true; held.set(b, () => { pad.buttons[PADB[b]].pressed = false; }); }
    else { const id = 10 + 'abc'.indexOf(b); ptr(el, 'pointerdown', id, x, y); held.set(b, () => ptr(el, 'pointerup', id, x, y)); }
  };
  const up = b => { held.get(b)?.(); held.delete(b); };
  let stick = null;
  const steer = (x, y) => {
    if (mode === 'keys') { for (const [k, on] of [['right', x > 0.3], ['left', x < -0.3], ['up', y > 0.3], ['down', y < -0.3]]) on ? down(k) : up(k); }
    else if (mode === 'pad') { const m = Math.hypot(x, y), k = m ? (0.15 + 0.85 * Math.min(1, m)) / m : 0; pad.axes[0] = x * k; pad.axes[1] = -y * k; }
    else if (mode === 'touch') {
      const z = $('#stickzone');
      if (!x && !y) { if (stick) { ptr(z, 'pointerup', 5, ...stick); stick = null; } return; }
      if (!vis(z)) { missing.add('stick'); return; }
      if (!stick) { stick = mid(z); ptr(z, 'pointerdown', 5, ...stick); }
      const m = Math.hypot(x, y), k = (0.1 + 0.9 * Math.min(1, m)) / m * 56; ptr(z, 'pointermove', 5, stick[0] + x * k, stick[1] - y * k);
    }
  };
  const target = (b, s) => {
    if (mode === 'mouse') return [cv, W / 2, H / 2];
    if (mode === 'touch') B.hud.update(g, B.V, 0);
    if (mode !== 'touch') return [];
    if (s.kind === 'rhythm' && s.lanes > 1) return [cv, W * (s.btn.indexOf(b) + 0.5) / s.lanes, H * 0.4];
    for (const q of [`#touch .tb[data-btn=${b}]`, ...(B.hud.btn === b ? ['#cue', '#prompt'] : [])]) { const e = $(q); if (vis(e)) return [e, ...mid(e)]; }
    if (C.mode.tapNow) return [cv, W / 2, H / 2];
    missing.add('button ' + b); return null;
  };
  const I = new Input(), dt = 1 / 30, tapped = new Set();
  let t = 0, n = 0, s = g.activity.s, glass = null, aimT = 0;
  C.setDevice(mode === 'mouse' ? 'keys' : mode);
  B.hud.update(g, B.V, dt);
  const tick = () => new Promise(r => { const m = new MessageChannel(); m.port1.onmessage = r; m.port2.postMessage(0); });
  while (!result && t < limit) {
    const A = g.activity; if (!A) { await tick(); S.step(dt, {}); t += dt; continue; } s = A.s;
    I.clear(); I.device = C.device; const real = g.input; g.input = I; try { A.def.bot(g, s, I, dt); } finally { g.input = real; }
    for (const b of tapped) up(b); tapped.clear();
    let { x, y } = I;
    if (s.kind === 'rhythm') for (const h of s.holding) I.down[s.btn[h.lane]] = true;
    if (s.kind === 'duel' && s.lock && n % 6 === 0) { I.down.a = false; I.press('a'); } else if (s.kind === 'duel' && s.lock) I.down.a = false;
    if (mode === 'keys') { const m = Math.max(Math.abs(x), Math.abs(y)); if (m > 0.12) { x /= m; y /= m; } else x = y = 0; if (s.kind === 'scrub' && s.panel?.on) { x = 0; if (Math.abs(A.def.target(s) - s.v) < 0.012) I.press('a'); } if (s.kind === 'scan' && s.best?.ok && !s.lock) { x = y = 0; I.press('a'); } }
    // undo the response curve so the stick delivers what the autopilot asked for
    const curve = mode === 'keys' ? 0 : { aim: FEEL.aim.stickCurve, fly: FEEL.fly.stickCurve, focus: 1.2 }[s.kind]; if (curve) { const m = Math.hypot(x, y); if (m > 1e-3) { const k = Math.min(1, m) ** (1 / curve) / m; x *= k; y *= k; } }
    if (mode === 'pad' && s.kind === 'aim' && s.best && !s.o.miss && s.cool <= 0 && (s.padT = (s.padT || 0) + dt) > 0.3) { s.padT = 0; I.press('a'); }
    if (mode === 'pad' && s.kind === 'scan' && s.best?.ok && !s.lock) I.press('a');
    if (mode === 'touch' && s.kind === 'scan' && s.best?.ok && !s.lock) I.press('a');
    const pointing = (mode === 'mouse' || mode === 'touch') && (s.kind === 'aim' || s.kind === 'focus');
    if (pointing) {
      const px = v => (v + 1) / 2 * W, py = v => (1 - v) / 2 * H;
      if (s.kind === 'focus' && s.panel) {
        const P = s.panel;
        if (mode === 'mouse') { const X = px(P.tx / 1.25), Y = py(P.ty / 1.25); ptr(cv, 'pointermove', 10, X, Y); if (!held.has('a')) down('a', cv, X, Y); }
        else {
          if (!glass) { glass = [W * 0.7, H * 0.3]; ptr(cv, 'pointerdown', 6, ...glass); }
          else { const k = 60; glass = [glass[0] + (P.tx - s.cx) * k, glass[1] - (P.ty - s.cy) * k]; ptr(cv, 'pointermove', 6, ...glass); }
        }
      } else if (s.kind === 'aim') {
        const it = s.list.find(i => !i.done && !i.doomed && !i.spec.avoid);
        if (it) {
          const c = g.cam.project(A.def.pt(it)); let tx = c.x, ty = c.y;
          if (s.o.miss) tx = c.x + (c.x > 0 ? -0.3 : 0.3) / g.aspect;
          tx = Math.max(-0.9, Math.min(0.9, tx)); ty = Math.max(-0.85, Math.min(0.85, ty));
          if (mode === 'mouse') ptr(cv, 'pointermove', 10, px(tx), py(ty));
          if ((aimT += dt) > 0.6 && s.cool <= 0 && t > 0.8) { aimT = 0; down('a', cv, px(tx), py(ty)); tapped.add('a'); }
        }
      }
    } else {
      steer(x, y);
      for (const b of 'abc') {
        if (mode === 'mouse' && !C.mode.tapNow) { if (I.hit[b] && n % 5 === 0) { down(b, cv, W / 2, H / 2); up(b); } continue; }
        if (I.down[b]) { if (!held.has(b)) { const T = target(b, s); if (T) down(b, ...T); } }
        else if (I.hit[b]) { up(b); const T = target(b, s); if (T) { down(b, ...T); if (mode === 'mouse' && !C.mode.tapNow) { up(b); } else tapped.add(b); } }
        else up(b);
      }
    }
    if (s.kind === 'keypad' && !s.busy && s.wait <= 0) {
      const k = s.keys.indexOf(s.code[s.i]);
      if (mode === 'pad') { if (n % 4 === 0) { if (s.sel !== k) steer(1, 0); else { down('a'); tapped.add('a'); } } }
      else if (I.pick >= 0) {
        if (mode === 'keys' && /\d/.test(s.keys[k])) dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit' + s.keys[k] }));
        else { const e = document.querySelectorAll('#panel .keys button')[k]; if (e) ptr(e, 'pointerdown', 7, ...mid(e)); else missing.add('key'); }
      }
    }
    C.frame(dt); S.step(dt, C.read()); t += dt; n++;
    await tick();
    if (n % 2 === 0 || s.kind === 'steps' || s.kind === 'search' || s.kind === 'keypad' || s.kind === 'stash') B.hud.update(g, B.V, dt * 2);
    if (n % 15 === 0) { B.V.camera(0.5); B.V.sync(0.5); }
  }
  for (const b of [...held.keys()]) up(b); steer(0, 0); if (glass) ptr(cv, 'pointerup', 6, ...glass); C.clear(); C.frame(dt);
  return { key, mode, result, t: +t.toFixed(1), missing: [...missing], errors: g.errors.map(String), device: g.input.device, viewErrors: B.V.errors || 0 };
}

const srv = await serve(0), b = await launch(), bad = [];
try {
  for (const mode of modes) {
    const ctx = await b.newContext(mode === 'touch' ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } : { viewport: { width: 640, height: 360 } });
    await ctx.addInitScript(mode => {
      window.__pad = { connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
      navigator.getGamepads = () => (mode === 'pad' ? [window.__pad] : []);
    }, mode);
    const p = await ctx.newPage(), errors = [];
    p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
    await p.route(/\/(sdk|realtime)\//, r => r.abort());
    await p.goto(`http://127.0.0.1:${srv.address().port}/games/spaceballs/?play=mash&q=min`);
    await p.waitForFunction(() => window.__SB__?.screen === 'play', null, { timeout: 60000 });
    for (const key of pick || (mode === 'mouse' ? MOUSE : ALL)) {
      const r = await p.evaluate(drive, { mode, key, limit: 120 });
      const ok = r.result && r.result !== 'fail' && !r.missing.length && !r.errors.length && !r.viewErrors;
      console.log(`${ok ? 'ok  ' : 'FAIL'} ${mode.padEnd(5)} ${key.padEnd(13)} ${r.result} ${r.t}s ${r.missing.join(',')} ${r.errors.join(' ')}`);
      if (!ok) bad.push(r);
    }
    if (errors.length) { console.log(errors.slice(0, 5)); bad.push(errors); }
    await ctx.close();
  }
  assert.equal(bad.length, 0, `${bad.length} runs failed`);
} finally { await b.close(); srv.close(); }
