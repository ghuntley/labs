// Plays a finale chapter in a real browser using only keyboard and mouse events.
// The autopilot is consulted for intent, but every action goes through Playwright's input devices.
// node tests/the-matrix/finale/live.mjs <chapter> [--beat n] [--beats k] [--q min] [--out /tmp/live] [--noskip]
import { createRequire } from 'node:module';
import { mkdirSync, existsSync } from 'node:fs';
import { serve } from '../tools/serve.mjs';
const req = createRequire(import.meta.url);
let pw; for (const p of [process.env.PW, 'playwright-core', '/tmp/pw/node_modules/playwright-core'].filter(Boolean)) { try { pw = req(p); break; } catch {} }
const A = {}; const av = process.argv.slice(2); for (let i = 1; i < av.length; i++) if (av[i].startsWith('--')) A[av[i].slice(2)] = av[i + 1] && !av[i + 1].startsWith('--') ? av[++i] : true;
const out = A.out || `/tmp/live/${av[0]}`; mkdirSync(out, { recursive: true });
const W = 800, H = 450, first = +(A.beat || 0), last = A.beats ? first + +A.beats : 99;
const srv = await serve(0);
const browser = await pw.chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome', args: existsSync('/usr/lib/x86_64-linux-gnu/libEGL_mesa.so.0') ? ['--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist'] : ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
const errors = [];
page.on('pageerror', e => errors.push(e.stack || e.message));
page.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/Failed to load resource|WebSocket|GPU stall|pointer ?lock|AudioContext/i.test(m.text())) errors.push(m.text().slice(0, 400)); });
await page.route(/\/(sdk|realtime)\//, r => r.abort());
await page.goto(`http://127.0.0.1:${srv.address().port}/games/the-matrix/?debug&q=${A.q || 'min'}&ch=${av[0]}&beat=${first}`);
await page.waitForFunction(() => window.__MX__?.screen === 'play', null, { timeout: 120000 });

await page.evaluate(async () => {
  const { Input } = await import('/games/the-matrix/core/input.js');
  const g = __MX__.g, L = window.__L = { taps: {}, want: { mx: 0, my: 0, down: {}, choice: -1, cur: null }, frames: 0 };
  const step = g.step.bind(g);
  g.step = dt => {
    if (g.state === 'play' && !g.loading) {
      const I = new Input(); I.ax = g.input.ax; I.ay = g.input.ay; I.device = 'keys';
      const real = g.input; let cur = null;
      for (const t of [...g.tasks]) {
        if (!t.bot || t.kind === 'fight') continue;
        g.input = I;
        try { for (let k = 0; k < (g.ui.activity && /seek|turret/.test(g.ui.activity.kind) ? 12 : 1); k++) t.bot(I, t); } finally { g.input = real; g.auto = false; }
        if (g.ui.activity && /seek|turret/.test(g.ui.activity.kind)) cur = [I.ax, I.ay];
      }
      for (const a in I.hit) if (I.hit[a] && !I.down[a]) L.taps[a] = true;
      L.want = { mx: I.mx, my: I.my, down: I.down, choice: I.choice, cur };
    }
    step(dt);
  };
});

const KEY = { jump: 'Space', attack: 'KeyJ', heavy: 'KeyK', dodge: 'KeyC', counter: 'KeyF', interact: 'KeyE', focus: 'KeyQ', special: 'KeyR', sprint: 'ShiftLeft', crouch: 'KeyZ', reload: 'KeyX' };
const held = new Set();
const hold = async (k, on) => { if (on && !held.has(k)) { held.add(k); await page.keyboard.down(k); } else if (!on && held.has(k)) { held.delete(k); await page.keyboard.up(k); } };
const release = async () => { for (const k of [...held]) await hold(k, false); };
const seen = new Set(), log = []; let beat = -1, t0 = Date.now(), tick = 0, fails = 0, ok = true, mouse = false;
for (;;) {
  const s = await page.evaluate(() => {
    const g = __MX__.g, L = __L, taps = Object.keys(L.taps); L.taps = {};
    const e = g.combat?.enc && g.combat.enemies[0], p = g.player; let fight = null;
    if (e && p && g.free) { const dx = e.pos[0] - p.pos[0], dz = e.pos[2] - p.pos[2], d = Math.hypot(dx, dz) || 1, y = g.cam.yaw; fight = { d, my: (dx * Math.sin(y) + dz * Math.cos(y)) / d, mx: (-dx * Math.cos(y) + dz * Math.sin(y)) / d, gun: p.weapon !== 'fists', tele: !!e.f?.tele }; }
    return { screen: __MX__.screen, state: g.state, beat: g.beat, id: g.chapter.beats[g.beat]?.id, cine: g.cine, skipping: g.skipping, line: !!g.line, kind: g.ui.activity?.kind || g.tasks.find(t => t.bot)?.kind || '', label: g.ui.qte?.label || g.ui.objective || g.ui.choices?.prompt || '', qte: g.ui.qte?.action, want: L.want, taps, fight, err: __MX__.app?.err || __MX__.err || (g.error && String(g.error.stack)), warn: g.errors, reason: g.failReason, t: g.beatT };
  });
  tick++;
  if (s.err) { errors.push(s.err); ok = false; break; }
  if (s.beat !== beat || s.state === 'done') {
    if (beat >= 0) { const m = `${log.at(-1)} done in ${((Date.now() - t0) / 1000).toFixed(0)}s`; console.log(m); }
    if (s.state === 'done' || s.beat >= last) break;
    beat = s.beat; t0 = Date.now(); log.push(s.id);
  }
  if (s.state === 'failed') {
    console.log(`${s.id} failed: ${s.reason}`); await release();
    if (++fails > 2) { ok = false; break; }
    await page.waitForSelector('body[data-screen=result]', { state: 'attached', timeout: 30000 }); await page.waitForTimeout(500); await page.click('#rnext'); await page.waitForTimeout(500); continue;
  }
  if (Date.now() - t0 > 240000) { console.log(`${s.id} timed out at ${s.kind} ${s.label}`); ok = false; break; }
  const sig = `${s.id}:${s.kind}:${s.label}`;
  if (s.kind && !seen.has(sig)) { seen.add(sig); console.log(`  ${s.id} ${s.t.toFixed(1)}s ${s.kind} ${s.label}`); if (A.shots) await page.screenshot({ path: `${out}/${String(seen.size).padStart(3, '0')}-${s.id}-${s.kind}.jpg`, type: 'jpeg', quality: 70 }); }
  const w = s.want;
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
console.log(ok ? 'LIVE OK' : 'LIVE FAILED', av[0], warn.length ? 'warnings: ' + warn.join('; ') : '');
for (const e of [...new Set(errors)]) console.log('  [error]', e);
await browser.close(); srv.close(); process.exit(ok && !errors.length ? 0 : 1);
