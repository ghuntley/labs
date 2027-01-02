// Plays a finale chapter in a real browser using only keyboard and mouse events, or only touch with --touch.
// The autopilot is consulted for intent, but every action goes through Playwright's input devices.
// node tests/the-matrix/finale/live.mjs <chapter> [--beat n] [--beats k] [--q min] [--out /tmp/live] [--noskip]
//   [--touch] [--anywhere] [--size 390x844] [--pick n] [--shots]
// --anywhere answers mechanics that allow it by tapping empty space instead of their button.
import { createRequire } from 'node:module';
import { mkdirSync, existsSync } from 'node:fs';
import { serve } from '../tools/serve.mjs';
const req = createRequire(import.meta.url);
let pw; for (const p of [process.env.PW, 'playwright-core', '/tmp/pw/node_modules/playwright-core'].filter(Boolean)) { try { pw = req(p); break; } catch {} }
const A = {}; const av = process.argv.slice(2); for (let i = 1; i < av.length; i++) if (av[i].startsWith('--')) A[av[i].slice(2)] = av[i + 1] && !av[i + 1].startsWith('--') ? av[++i] : true;
const out = A.out || `/tmp/live/${av[0]}`; mkdirSync(out, { recursive: true });
const [W, H] = (A.size || (A.touch ? '390x844' : '800x450')).split('x').map(Number), first = +(A.beat || 0), last = A.beats ? first + +A.beats : 99;
const srv = await serve(0);
const browser = await pw.chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome', args: existsSync('/usr/lib/x86_64-linux-gnu/libEGL_mesa.so.0') ? ['--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist'] : ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: W, height: H }, ...(A.touch ? { hasTouch: true, isMobile: true } : {}) });
const errors = [];
page.on('pageerror', e => errors.push(e.stack || e.message));
page.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/Failed to load resource|WebSocket|GPU stall|pointer ?lock|AudioContext/i.test(m.text())) errors.push(m.text().slice(0, 400)); });
await page.route(/\/(sdk|realtime)\//, r => r.abort());
await page.goto(`http://127.0.0.1:${srv.address().port}/games/the-matrix/?debug&q=${A.q || 'min'}&ch=${av[0]}&beat=${first}`);
await page.waitForFunction(() => window.__MX__?.screen === 'play', null, { timeout: 120000 });

await page.evaluate(async ({ touch, pick }) => {
  const { Input } = await import('/games/the-matrix/core/input.js');
  const g = __MX__.g, L = window.__L = { taps: {}, want: { mx: 0, my: 0, down: {}, choice: -1, cur: null }, frames: 0 };
  const step = g.step.bind(g);
  g.step = dt => {
    if (g.state === 'play' && !g.loading) {
      const I = new Input(); I.ax = g.input.ax; I.ay = g.input.ay; I.device = touch ? 'touch' : 'keys';
      const real = g.input; let cur = null;
      for (const t of [...g.tasks]) {
        if (!t.bot || t.kind === 'fight') continue;
        g.input = I;
        try { for (let k = 0; k < (g.ui.activity && /seek|turret/.test(g.ui.activity.kind) ? 12 : 1); k++) t.bot(I, t); } finally { g.input = real; g.auto = false; }
        if (g.ui.activity && /seek|turret/.test(g.ui.activity.kind)) cur = [I.ax, I.ay];
      }
      const S = g.ui.activity; if (S?.kind === 'fly' && S.free && S.freeT > 4) I.down.interact = true;
      for (const a in I.hit) if (I.hit[a] && !I.down[a]) L.taps[a] = true;
      if (cur && touch) { const dx = (cur[0] - g.input.ax) * innerWidth / 2, dy = (cur[1] - g.input.ay) * innerHeight / 2, d = Math.hypot(dx, dy), k = d < 8 ? 0 : Math.min(1, 0.35 + d / 120) / d; I.mx = dx * k; I.my = dy * k; cur = null; }
      L.want = { mx: I.mx, my: I.my, down: I.down, choice: I.choice >= 0 && pick >= 0 ? Math.min(pick, g.ui.choices.items.length - 1) : I.choice, cur };
    }
    step(dt);
  };
}, { touch: !!A.touch, pick: A.pick === undefined ? -1 : +A.pick });

const KEY = { jump: 'Space', attack: 'KeyJ', heavy: 'KeyK', dodge: 'KeyC', counter: 'KeyF', interact: 'KeyE', focus: 'KeyQ', special: 'KeyR', sprint: 'ShiftLeft', crouch: 'KeyZ', reload: 'KeyX' };
const held = new Set();
const hold = async (k, on) => { if (on && !held.has(k)) { held.add(k); await page.keyboard.down(k); } else if (!on && held.has(k)) { held.delete(k); await page.keyboard.up(k); } };
let release = async () => { for (const k of [...held]) await hold(k, false); };

// Fingers on the glass: 0 on the stick, 1 and up on buttons.
const cdp = A.touch ? await page.context().newCDPSession(page) : null;
const fingers = new Map(), pads = new Map(), missing = new Set(); let nextId = 1;
const send = (type, list = [...fingers]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: list.map(([id, [x, y]]) => ({ x, y, id })) });
const press = async (id, p) => { fingers.set(id, p); await send('touchStart'); };
const lift = async id => { const p = fingers.get(id); if (!p) return; fingers.delete(id); await send('touchEnd', [[id, p]]); };
const centre = sel => page.evaluate(sel => { const e = document.querySelector(sel); if (!e || !e.getClientRects().length) return null; const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2, Math.min(r.width, r.height)]; }, sel);
const spot = async (sel, what) => { const c = await centre(sel); if (!c) { missing.add(what); return null; } if (c[2] < 43.5 && what !== 'skip') missing.add(`${what} is ${Math.round(c[2])}px`); return [c[0], c[1]]; };
const finger = async (key, sel, on) => {
  if (on && !pads.has(key)) { const p = await spot(sel, key); if (p) { const id = nextId++; pads.set(key, id); await press(id, p); } }
  else if (!on && pads.has(key)) { await lift(pads.get(key)); pads.delete(key); }
};
const poke = async (key, sel) => { if (pads.has(key)) return; await finger(key, sel, true); await page.waitForTimeout(50); await finger(key, sel, false); };
const home = [Math.min(110, W * 0.25), H - 120];
const stick = async (x, y) => {
  const m = Math.hypot(x, y);
  if (m < 0.12) return lift(0);
  if (!fingers.has(0)) await press(0, home);
  const r = 56 * (0.1 + 0.9 * Math.min(1, m)); fingers.set(0, [home[0] + x / m * r, home[1] - y / m * r]); await send('touchMove');
};
if (A.touch) release = async () => { for (const k of [...pads.keys()]) await finger(k, '', false); await lift(0); };
const seen = new Set(), log = []; let beat = -1, t0 = Date.now(), tick = 0, fails = 0, ok = true, mouse = false;
for (;;) {
  const s = await page.evaluate(() => {
    const g = __MX__.g, L = __L, taps = Object.keys(L.taps); L.taps = {};
    const e = g.combat?.enc && g.combat.enemies[0], p = g.player; let fight = null;
    if (e && p && g.free) { const dx = e.pos[0] - p.pos[0], dz = e.pos[2] - p.pos[2], d = Math.hypot(dx, dz) || 1, y = g.cam.yaw; fight = { d, my: (dx * Math.sin(y) + dz * Math.cos(y)) / d, mx: (-dx * Math.cos(y) + dz * Math.sin(y)) / d, gun: p.weapon !== 'fists', tele: !!e.f?.tele }; }
    return { screen: __MX__.screen, state: g.state, beat: g.beat, id: g.chapter.beats[g.beat]?.id, cine: g.cine, skipping: g.skipping, line: !!g.line, kind: g.ui.activity?.kind || g.tasks.find(t => t.bot)?.kind || '', label: g.ui.qte?.label || g.ui.objective || g.ui.choices?.prompt || '', qte: g.ui.qte?.action, act: !!g.ui.activity, any: !!g.ui.tap, pads: Object.values(g.ui.labels || {}).join('/'), dev: g.input.device, want: L.want, taps, fight, err: __MX__.app?.err || __MX__.err || (g.error && String(g.error.stack)), warn: g.errors, reason: g.failReason, t: g.beatT };
  });
  tick++;
  if (A.touch && tick > 5 && s.dev !== 'touch') { errors.push('device is ' + s.dev); ok = false; break; }
  if (s.err) { errors.push(s.err); ok = false; break; }
  if (s.beat !== beat || s.state === 'done') {
    if (beat >= 0) { const m = `${log.at(-1)} done in ${((Date.now() - t0) / 1000).toFixed(0)}s`; console.log(m); }
    if (s.state === 'done' || s.beat >= last) break;
    beat = s.beat; t0 = Date.now(); log.push(s.id);
  }
  if (s.state === 'failed') {
    console.log(`${s.id} failed: ${s.reason}`); await release();
    if (++fails > 2) { ok = false; break; }
    await page.waitForSelector('body[data-screen=result]', { state: 'attached', timeout: 30000 }); await page.waitForTimeout(500); await (A.touch ? page.tap('#rnext') : page.click('#rnext')); await page.waitForTimeout(500); continue;
  }
  if (Date.now() - t0 > 240000) { console.log(`${s.id} timed out at ${s.kind} ${s.label}`); ok = false; break; }
  const sig = `${s.id}:${s.kind}:${s.label}`;
  if (s.kind && !seen.has(sig)) { seen.add(sig); console.log(`  ${s.id} ${s.t.toFixed(1)}s ${s.kind} ${s.label}${A.touch && s.pads ? ` [${s.pads}]` : ''}`); if (A.shots) await page.screenshot({ path: `${out}/${String(seen.size).padStart(3, '0')}-${s.id}-${s.kind}.jpg`, type: 'jpeg', quality: 70 }); }
  const w = s.want;
  if (A.touch) {
    if (s.cine) {
      for (const k of [...pads.keys()]) if (k !== 'skip') await finger(k, '', false); await lift(0);
      if (!A.noskip) { if (pads.has('skip') && !s.skipping && tick % 20 === 0) await finger('skip', '', false); else if (!pads.has('skip') && await centre('#skip')) await finger('skip', '#skip', true); }
      await page.waitForTimeout(60); continue;
    }
    await finger('skip', '', false);
    if (w.choice >= 0) { await release(); await page.waitForTimeout(400); await page.tap(`#choices button:nth-of-type(${w.choice + 1})`, { timeout: 3000 }).catch(() => {}); await page.waitForTimeout(200); continue; }
    let mx = w.mx, my = w.my; const taps = [...s.taps];
    if (s.fight) {
      const f = s.fight; if (f.d > (f.gun ? 8 : 1.3)) { mx = f.mx; my = f.my; }
      if (tick % 3 === 0) { const a = f.tele && !f.gun ? 'counter' : tick % 12 === 0 && !f.gun ? 'heavy' : 'attack'; taps.push(await centre(`[data-act=${a}]`) ? a : 'attack'); }
    }
    await stick(mx, my);
    for (const k of [...pads.keys()]) if (!w.down[k]) await finger(k, '', false);
    for (const a in w.down) if (w.down[a] && (s.act || a !== 'sprint')) await finger(a, `[data-act=${a}]`, true);
    if (s.qte && tick % 4 === 0) await poke('qte', '#qte');
    else if (!s.qte && A.anywhere && s.any) { if (taps.length) { const id = nextId++; await press(id, [W * 0.7, H * 0.45]); await page.waitForTimeout(50); await lift(id); } }
    else if (!s.qte) for (const a of new Set(taps)) await poke(a, `[data-act=${a}]`);
    await page.waitForTimeout(30); continue;
  }
  if (s.cine && !A.noskip && held.has('KeyV') && !s.skipping && tick % 20 === 0) await hold('KeyV', false); else await hold('KeyV', s.cine && !A.noskip);
  if (s.cine) { for (const k of [...held]) if (k !== 'KeyV') await hold(k, false); await page.waitForTimeout(60); continue; }
  if (w.choice >= 0) { await release(); await page.waitForTimeout(400); await page.click(`#choices button:nth-of-type(${w.choice + 1})`).catch(() => page.keyboard.press('Digit' + (w.choice + 1))); await page.waitForTimeout(200); continue; }
  let mx = w.mx, my = w.my; const taps = [...s.taps];
  if (s.fight) {
    const f = s.fight; if (f.d > (f.gun ? 8 : 1.3)) { mx = f.mx; my = f.my; }
    if (tick % 3 === 0) taps.push(f.tele && !f.gun ? 'counter' : tick % 12 === 0 && !f.gun ? 'heavy' : 'attack');
  }
  if (s.qte && tick % 4 === 0) taps.push(s.qte);
  if (w.cur) { await page.mouse.move((w.cur[0] + 1) / 2 * W, (1 - w.cur[1]) / 2 * H, { steps: 2 }); mx = my = 0; }
  await hold('KeyD', mx > 0.38); await hold('KeyA', mx < -0.38); await hold('KeyW', my > 0.38); await hold('KeyS', my < -0.38);
  for (const a of ['jump', 'interact', 'attack', 'focus', 'sprint']) await hold(KEY[a], !!w.down[a]);
  for (const a of new Set(taps)) {
    if (w.cur && a === 'attack') { await page.mouse.down(); await page.waitForTimeout(40); await page.mouse.up(); }
    else if (KEY[a] && !held.has(KEY[a])) await page.keyboard.press(KEY[a], { delay: 30 });
  }
  await page.waitForTimeout(30);
}
await release();
const warn = await page.evaluate(() => __MX__.g?.errors || []);
// A button can vanish between reading intent and pressing it; only a mechanic with no way through fails the run.
if (missing.size) console.log('  no button at the time for:', [...missing].join(', '));
console.log(ok ? 'LIVE OK' : 'LIVE FAILED', av[0], warn.length ? 'warnings: ' + warn.join('; ') : '');
for (const e of [...new Set(errors)]) console.log('  [error]', e);
await browser.close(); srv.close(); process.exit(ok && !errors.length ? 0 : 1);
