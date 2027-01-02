// Plays each act 3 mechanic inside its real chapter in the browser, using only the on-screen stick and buttons.
// The autopilot brings the chapter up to the mechanic; from there pointer events on the touch controls take over.
//   node tests/the-matrix/betrayal/touch.mjs [--size 390x844] [--only spoon,wall] [--shots dir] [--webkit]
import { createRequire } from 'node:module';
import { existsSync, mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { serve } from '../tools/serve.mjs';

const req = createRequire(import.meta.url);
let pw; for (const p of [process.env.PW, 'playwright-core', '/tmp/pw/node_modules/playwright-core'].filter(Boolean)) { try { pw = req(p); break; } catch { /* next */ } }
const A = {}; const args = process.argv.slice(2); for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) A[args[i].slice(2)] = args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : true;
const [width, height] = (A.size || '390x844').split('x').map(Number);
if (A.shots) mkdirSync(A.shots, { recursive: true });

const CASES = [
  ['drop', 'back-in', 3], ['look', 'back-in', 4], ['spoon', 'oracle', 2], ['hands', 'oracle', 7], ['scan', 'ambush', 5], ['sneak', 'ambush', 6],
  ['climb', 'walls', 1], ['breath', 'walls', 2], ['wall', 'walls', 3], ['slide', 'walls', 5], ['pull', 'unplugged', 0], ['run', 'unplugged', 2],
  ['rifle', 'unplugged', 4], ['gaze', 'unplugged', 9], ['rifle2', 'unplugged', 10],
].filter(([n]) => !A.only || A.only.split(',').includes(n));

// Runs in the page.
async function pilot([name, ch, beat]) {
  const app = window.__MX__, P = await import('./acts/betrayal/play.js'), { flush } = await import('./core/game.js'), { inClear } = await import('./core/layout.js');
  const kind = name.replace(/\d$/, ''), free = kind === 'sneak' || kind === 'run';
  const ready = g => (free ? g.free && g.ui.touch && (kind === 'run' || g.ui.screen?.kind === 'btr-stealth') : g.ui.activity?.kind === kind);
  await app.play(ch, beat);
  const g = app.g, frame = () => new Promise(r => requestAnimationFrame(r));
  while (g.loading || !g.player) await frame();
  g.auto = true; g.opts.autoSkip = true;
  for (let i = 0; i < 6000 && !ready(g) && g.state === 'play'; i++) {
    if (g.loading) { await g.loading; continue; }
    g.step(1 / 30); await flush(); g.events = g.events.filter(e => !/^(fx|sfx|shake|hit|score|line|lineEnd)$/.test(e.type));
  }
  if (!ready(g)) return { error: `never reached ${name}: ${g.error?.stack || g.failReason || g.state}` };
  g.auto = false; g.opts.autoSkip = false; app.dev.clear(); g.input.clear();

  const ev = (el, type, id, x, y) => el.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: id === 1, clientX: x, clientY: y, bubbles: true, cancelable: true }));
  const zone = document.getElementById('stickzone'), cx = 100, cy = innerHeight - 110;
  let stick = false, btn = null, out = {};
  const move = (x = 0, y = 0) => {
    const m = Math.min(1, Math.hypot(x, y));
    if (m < 0.05) { if (stick) { ev(zone, 'pointerup', 1, cx, cy); stick = false; } return; }
    if (!stick) { ev(zone, 'pointerdown', 1, cx, cy); stick = true; }
    const l = Math.hypot(x, y), r = 56 * (0.1 + 0.9 * Math.pow(m, 1 / 1.1));
    ev(zone, 'pointermove', 1, cx + x / l * r, cy - y / l * r);
  };
  const hold = a => {
    if ((btn?.a || null) === (a || null)) return;
    if (btn) { ev(btn.el, 'pointerup', 2, btn.x, btn.y); btn = null; }
    if (!a) return;
    const el = document.querySelector(`#pads [data-act=${a}]`); if (!el) { out.error = `${name}: no ${a} button`; return; }
    const b = el.getBoundingClientRect();
    if (b.width < 43.5 || b.height < 43.5) out.error = `${name}: ${a} button is ${b.width}px`;
    if (g.ui.labels?.[a] && el.textContent !== g.ui.labels[a]) out.error = `${name}: ${a} button reads ${el.textContent}`;
    btn = { a, el, x: b.x + b.width / 2, y: b.y + b.height / 2 }; ev(el, 'pointerdown', 2, btn.x, btn.y);
  };
  const c = v => Math.max(-1, Math.min(1, v)), steer = (s, x, y) => ({ x: c((x - s.x) * 5), y: c((y - s.y) * 5) });
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  let on = false;
  const pilots = {
    drop: s => ({ b: s.phase === 'safe' && 'interact' }),
    look: s => { const t = s.targets.find(t => t.live && !t.done); if (!t) return {}; const e = g.cam.pos, d = [t.pos[0] - e[0], t.pos[1] - e[1], t.pos[2] - e[2]]; return { x: c(-wrap(Math.atan2(d[0], d[2]) - s.yaw) * 4), y: c((Math.atan2(d[1], Math.hypot(d[0], d[2])) - s.pitch) * 4) }; },
    spoon: s => ({ x: c((P.swayAt(s.t + 0.15) - s.x) * 5) }),
    hands: s => ({ x: s.l < s.need ? -1 : 1 }),
    scan: s => steer(s, s.cur.x, s.cur.y),
    climb: s => ({ y: s.phase === 'go' && s.noise < 0.6 ? -1 : 0 }),
    breath: s => { const m = (s.lo + s.hi) / 2; if (s.v > m + 0.08) on = true; else if (s.v < m - 0.08) on = false; return { b: on && 'interact' }; },
    wall: s => { const f = s.foes.find(f => f.alive); return f ? { ...steer(s, f.x, f.y), b: s.hot && 'attack' } : {}; },
    slide: s => { const b = s.bars.find(b => !b.passed); return { x: -c(((b ? -Math.sign(b.z) * 0.9 : 0) - g.player.pos[2]) * 3) }; },
    rifle: s => (s.tx === undefined ? {} : { ...steer(s, s.tx, s.ty), b: (s.hot || (s.charge > 0 && s.charge < 1)) && s.charge < 1 && 'attack' }),
    pull: () => ({ b: 'interact' }),
    gaze: s => (s.tx === undefined ? {} : steer(s, s.tx, s.ty)),
  };

  // Record where the painters put their words.
  const bad = new Set(), proto = CanvasRenderingContext2D.prototype, fill = proto.fillText;
  proto.fillText = function (t, x, y, max) {
    if (this.canvas.id === 'overlay' && String(t).replace(/[\s\p{P}\p{S}]/gu, '').length > 1) {
      const fs = +(/(\d+)px/.exec(this.font)?.[1] || 0), w = Math.min(this.measureText(t).width, max ?? 1e9), x0 = this.textAlign === 'center' ? x - w / 2 : this.textAlign === 'right' ? x - w : x;
      if (fs < 12) bad.add(`small "${t}"`);
      if (inClear(innerWidth, innerHeight, x0, y - fs * 0.35, w, fs * 0.7, !g.cine, 4)) bad.add(`middle "${t}"`);
    }
    return fill.apply(this, arguments);
  };

  const s0 = g.ui.activity, t0 = g.realTime, p0 = [...g.player.pos], wall0 = performance.now();
  let top = 0, crouched = false;
  await frame(); await frame();
  while (g.state === 'play' && !out.error && performance.now() - wall0 < 150000) {
    if (free) {
      const t = g.realTime - t0;
      if (kind === 'sneak') { if (t < 0.2) hold('crouch'); else { hold(null); crouched ||= g.player.crouch; move(0, 1); } if (t > 2) break; }
      else { move(0, 1); top = Math.max(top, g.player.speed); if (t > 2.5) break; }
    } else {
      if (g.ui.activity !== s0) break;
      if (kind === 'look' && s0.targets[0].done) break;
      const o = pilots[kind](s0); move(o.x, o.y); hold(o.b);
    }
    if (g.realTime - t0 > 1) window.__shot = name;
    await frame();
  }
  move(); hold(null); proto.fillText = fill; window.__shot = null;
  const moved = Math.hypot(g.player.pos[0] - p0[0], g.player.pos[2] - p0[2]);
  if (g.state !== 'play') out.error ||= `${name}: ${g.error?.stack || g.failReason}`;
  else if (!free && g.ui.activity === s0 && !(kind === 'look' && s0.targets[0].done)) out.error ||= `${name}: timed out`;
  if (kind === 'sneak' && (!crouched || moved < 1)) out.error ||= `sneak: crouched=${crouched} moved=${moved.toFixed(1)}`;
  if (kind === 'run' && top < 6) out.error ||= `run: top speed ${top.toFixed(1)}`;
  if (bad.size) out.error ||= `${name}: ${[...bad].join(', ')}`;
  return { ...out, sec: +(g.realTime - t0).toFixed(1), faults: app.V.faults };
}

const srv = await serve(0), port = srv.address().port;
const browser = A.webkit ? await pw.webkit.launch() : await pw.chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome', args: !process.env.SWIFTSHADER && existsSync('/usr/lib/x86_64-linux-gnu/libEGL_mesa.so.0') ? ['--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist'] : ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-angle=swiftshader'] });
const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
const page = await ctx.newPage(), errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/Failed to load resource|WebSocket|Load failed|GPU stall|WebGL|AudioContext/.test(m.text())) errors.push(m.text().slice(0, 400)); });
await page.route(/\/(sdk|realtime)\//, r => r.abort());
await page.goto(`http://127.0.0.1:${port}/games/the-matrix/?debug&q=${A.q || 'min'}`);
await page.waitForSelector('body[data-screen=title]', { state: 'attached', timeout: 120000 });
assert.equal(await page.evaluate(() => window.__MX__.dev.device), 'touch');
let failed = 0;
for (const C of CASES) {
  const run = page.evaluate(pilot, C);
  if (A.shots) { await Promise.race([run, page.waitForFunction(n => window.__shot === n, C[0], { timeout: 120000 }).catch(() => {})]); await page.screenshot({ path: `${A.shots}/${C[0]}.jpg`, type: 'jpeg', quality: 80 }); }
  const r = await run;
  console.log(`${r.error ? 'FAIL' : 'ok  '} ${C[0]} ${r.sec ?? ''}s ${r.error || ''}`);
  if (r.error) failed++;
  for (const e of [...new Set([...errors.splice(0), ...(r.faults || [])])]) { console.log('  ' + e); failed++; }
}
await browser.close(); srv.close();
process.exit(failed ? 1 : 0);
