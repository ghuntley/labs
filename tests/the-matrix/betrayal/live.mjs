// Plays an act 3 chapter in a real browser through real keyboard and mouse events.
// The autopilot is asked where to walk; every mechanic is played by its own pilot, and nothing reaches
// the game except through Playwright's keyboard and mouse.
//   node tests/the-matrix/betrayal/live.mjs <chapter> [--beat n] [--beats k] [--mouse] [--pick n] [--q min] [--shots dir] [--noskip]
// --mouse aims and sways with the free pointer and fires with the left button.
import { createRequire } from 'node:module';
import { existsSync, mkdirSync } from 'node:fs';
import { serve } from '../tools/serve.mjs';

const req = createRequire(import.meta.url);
let pw; for (const p of [process.env.PW, 'playwright-core', '/tmp/pw/node_modules/playwright-core'].filter(Boolean)) { try { pw = req(p); break; } catch { /* next */ } }
const A = {}; const args = process.argv.slice(2); for (let i = 1; i < args.length; i++) if (args[i].startsWith('--')) A[args[i].slice(2)] = args[i + 1] && !args[i + 1].startsWith('--') ? args[++i] : true;
const ch = args[0], first = +(A.beat || 0), last = A.beats ? first + +A.beats : 99;
const [W, H] = (A.size || '800x450').split('x').map(Number);
if (A.shots) mkdirSync(A.shots, { recursive: true });

const srv = await serve(0);
const browser = await pw.chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome', args: !process.env.SWIFTSHADER && existsSync('/usr/lib/x86_64-linux-gnu/libEGL_mesa.so.0') ? ['--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist'] : ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
const errors = [];
page.on('pageerror', e => errors.push(e.stack || e.message));
page.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/Failed to load resource|WebSocket|GPU stall|WebGL|AudioContext|pointer ?lock/i.test(m.text())) errors.push(m.text().slice(0, 400)); });
await page.route(/\/(sdk|realtime)\//, r => r.abort());
await page.goto(`http://127.0.0.1:${srv.address().port}/games/the-matrix/?debug&q=${A.q || 'min'}&ch=${ch}&beat=${first}`);
await page.waitForFunction(() => window.__MX__?.screen === 'play', null, { timeout: 120000 });

await page.evaluate(async ({ mouse }) => {
  const app = window.__MX__, g = app.g;
  const { Input } = await import('./core/input.js'), P = await import('./acts/betrayal/play.js'), D = await import('./acts/betrayal/draw.js');
  const L = window.__live = { want: {}, taps: {}, stuck: [] };
  const c = v => Math.max(-1, Math.min(1, v)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  // Invert a pointer mapping: both are affine.
  const toScreen = (map, x, y) => { const o = map(g, 0, 0), e = map(g, 1, 1), ax = (x - o[0]) / (e[0] - o[0]), ay = (y - o[1]) / (e[1] - o[1]); return [(ax + 1) / 2 * innerWidth, (1 - ay) / 2 * innerHeight]; };
  const aim = (s, x, y, map = D.fromPointer) => (mouse ? { at: toScreen(map, x - (s.ox || 0), y - (s.oy || 0)) } : { x: Math.abs(x - s.x) > 0.04 ? Math.sign(x - s.x) : 0, y: Math.abs(y - s.y) > 0.04 ? Math.sign(y - s.y) : 0 });
  const lean = v => ({ at: [(c(v) + 1) / 2 * innerWidth, innerHeight / 2] });
  let on = false;
  const pilots = {
    drop: s => ({ b: s.phase === 'safe' && 'interact' }),
    look: s => { const t = s.targets.find(t => t.live && !t.done && t.must) || s.targets.find(t => t.live && !t.done); if (!t) return {}; const e = g.cam.pos, d = [t.pos[0] - e[0], t.pos[1] - e[1], t.pos[2] - e[2]], dx = -wrap(Math.atan2(d[0], d[2]) - s.yaw), dy = Math.atan2(d[1], Math.hypot(d[0], d[2])) - s.pitch; return { x: Math.abs(dx) > 0.08 ? Math.sign(dx) : 0, y: Math.abs(dy) > 0.08 ? Math.sign(dy) : 0 }; },
    spoon: s => { const t = P.swayAt(s.t + 0.2); return mouse ? lean(t / 1.4) : { x: Math.abs(t - s.x) > 0.1 ? Math.sign(t - s.x) : 0 }; },
    hands: s => { const k = s.l < s.need ? -1 : 1; return mouse ? lean(k * 0.8) : { x: k }; },
    scan: s => (s.cur ? aim(s, s.cur.x, s.cur.y, D.fromPointerScan) : {}),
    climb: s => ({ y: s.phase === 'go' && s.noise < 0.6 ? -1 : 0 }),
    breath: s => { const m = (s.lo + s.hi) / 2; if (s.v > m + 0.08) on = true; else if (s.v < m - 0.08) on = false; return { b: on && 'interact' }; },
    wall: s => { const f = s.foes.find(f => f.alive); return f ? { ...aim(s, f.x, f.y), tap: s.hot && 'attack' } : {}; },
    slide: s => { const b = s.bars.find(b => !b.passed), d = (b ? -Math.sign(b.z) * 0.9 : 0) - g.player.pos[2]; return { x: Math.abs(d) > 0.15 ? -Math.sign(d) : 0 }; },
    rifle: s => (s.tx === undefined ? {} : { ...aim(s, s.tx, s.ty), b: (s.hot || (s.charge > 0 && s.charge < 1)) && s.charge < 1 && 'attack' }),
    pull: () => ({ b: 'interact' }),
    gaze: s => (s.tx === undefined ? {} : aim(s, s.tx, s.ty)),
  };
  const step = g.step.bind(g);
  g.step = dt => {
    if (g.state === 'play' && !g.loading) {
      const s = g.ui.activity, w = { down: {} };
      if (s) {
        const o = pilots[s.kind](s); w.x = o.x || 0; w.y = o.y || 0; w.at = o.at; if (o.b) w.down[o.b] = true; if (o.tap) L.taps[o.tap] = true;
      } else {
        const I = new Input(), real = g.input;
        for (const t of [...g.tasks]) {
          if (!t.bot || t.kind === 'fight') continue;
          if (t.stuck > 2.5) { L.stuck.push(`${g.chapter.beats[g.beat].id}: stuck walking at ${g.player.pos.map(v => v.toFixed(1))} (${g.ui.objective})`); t.stuck = 0; }
          g.input = I; try { t.bot(I, t); } finally { g.input = real; }
        }
        w.x = I.mx; w.y = I.my; w.down = I.down; w.choice = I.choice;
        for (const a in I.hit) if (I.hit[a] && !I.down[a]) L.taps[a] = true;
        if (g.ui.screen?.kind === 'btr-stealth' && g.free && !g.player.crouch) L.taps.crouch = true;
      }
      L.want = w;
    }
    step(dt);
  };
}, { mouse: !!A.mouse });

const KEY = { jump: 'Space', attack: 'KeyJ', heavy: 'KeyK', dodge: 'KeyC', counter: 'KeyF', interact: 'KeyE', sprint: 'ShiftLeft', crouch: 'KeyZ', reload: 'KeyX' };
const held = new Set();
const hold = async (k, on) => {
  if (!!on === held.has(k)) return;
  if (on) held.add(k); else held.delete(k);
  if (k === 'mouse') await (on ? page.mouse.down() : page.mouse.up()); else await (on ? page.keyboard.down(k) : page.keyboard.up(k));
};
const release = async (keep) => { for (const k of [...held]) if (k !== keep) await hold(k, false); };
const tap = async k => { if (held.has(k)) return; await hold(k, true); await page.waitForTimeout(35); await hold(k, false); };

const seen = new Set(); let beat = -1, name = '', t0 = Date.now(), tick = 0, fails = 0, ok = true, lastTap = 0;
for (;;) {
  const s = await page.evaluate(() => {
    const app = window.__MX__, g = app.g, L = window.__live, taps = Object.keys(L.taps); L.taps = {};
    const p = g.player, e = g.combat?.enc && g.combat.enemies.find(e => e.alive); let fight = null;
    if (e && p && g.free) { const dx = e.pos[0] - p.pos[0], dz = e.pos[2] - p.pos[2], d = Math.hypot(dx, dz) || 1, y = g.cam.yaw; fight = { d, y: (dx * Math.sin(y) + dz * Math.cos(y)) / d, x: (-dx * Math.cos(y) + dz * Math.sin(y)) / d, gun: p.weapon !== 'fists', turn: Math.atan2(Math.sin(Math.atan2(dx, dz) - y), Math.cos(Math.atan2(dx, dz) - y)) }; }
    return { screen: app.screen, state: g.state, beat: g.beat, id: g.chapter.beats[g.beat]?.id, cine: g.cine, t: g.beatT, kind: g.ui.activity?.kind || g.tasks.find(t => t.bot)?.kind || '',
      label: g.ui.qte?.label || g.ui.choices?.prompt || g.ui.prompt?.label || g.ui.objective || '', choices: g.ui.choices?.items.length || 0, qte: g.ui.qte && { a: g.ui.qte.action, kind: g.ui.qte.kind },
      act: !!g.ui.activity, want: L.want, taps, fight, err: app.err || g.error?.stack, reason: g.failReason, stuck: L.stuck.splice(0) };
  });
  tick++;
  for (const m of s.stuck) console.log('  ' + m);
  if (s.err) { errors.push(s.err); ok = false; break; }
  if (s.beat !== beat || s.state === 'done') {
    if (beat >= 0) console.log(`ok   ${name} ${((Date.now() - t0) / 1000).toFixed(0)}s`);
    if (s.state === 'done' || s.beat >= last) break;
    beat = s.beat; name = s.id; t0 = Date.now();
  }
  if (s.state === 'failed') {
    console.log(`FAIL ${s.id}: ${s.reason}`); await release();
    if (++fails > 2) { ok = false; break; }
    await page.waitForSelector('body[data-screen=result]', { state: 'attached', timeout: 30000 }); await page.waitForTimeout(500); await page.click('#rnext'); await page.waitForTimeout(500); t0 = Date.now(); continue;
  }
  if (Date.now() - t0 > 240000) { console.log(`FAIL ${s.id}: timed out at ${s.kind} ${s.label}`); ok = false; break; }
  const sig = `${s.id}:${s.kind}:${s.kind === 'interact' ? '' : s.label}`;
  if (s.kind && !seen.has(sig)) { seen.add(sig); console.log(`  ${s.id} ${s.t.toFixed(1)}s ${s.kind} ${s.label}`); if (A.shots) { await page.waitForTimeout(400); await page.screenshot({ path: `${A.shots}/${String(seen.size).padStart(3, '0')}-${s.id}-${s.kind}.jpg`, type: 'jpeg', quality: 75 }); } }

  if (s.choices) { await release(); await page.waitForTimeout(450); await page.keyboard.press('Digit' + (Math.min(+(A.pick || 0), s.choices - 1) + 1)); await page.waitForTimeout(150); continue; }
  if (s.cine && !s.qte && !s.act) { await release('KeyV'); await hold('KeyV', !A.noskip); await page.waitForTimeout(60); continue; }
  await hold('KeyV', false);
  const w = s.want; let x = w.x || 0, y = w.y || 0, turn = 0; const down = { ...w.down }, taps = s.taps;
  if (s.fight) {
    const f = s.fight; if (f.d > (f.gun ? 8 : 1.3)) { x = f.x; y = f.y; }
    if (f.gun && Math.abs(f.turn) > 0.15) turn = Math.sign(f.turn);
    if (tick % 4 === 0) taps.push(tick % 12 === 0 && !f.gun ? 'heavy' : 'attack');
  }
  if (s.qte) { taps.length = 0; if (s.qte.kind === 'hold') down[s.qte.a] = true; else taps.push(s.qte.a); }
  if (w.at) await page.mouse.move(w.at[0] + (tick % 2), w.at[1]);
  const keyOf = a => (A.mouse && s.act && (a === 'attack' || a === 'interact') ? 'mouse' : KEY[a]);
  await hold('KeyD', x > 0.38); await hold('KeyA', x < -0.38); await hold('KeyW', y > 0.38); await hold('KeyS', y < -0.38);
  await hold('KeyN', turn > 0); await hold('KeyM', turn < 0);
  const want = new Set(Object.keys(down).filter(a => down[a] && KEY[a]).map(keyOf));
  for (const k of [...Object.values(KEY), 'mouse']) await hold(k, want.has(k));
  if (taps.length && Date.now() - lastTap > (s.qte ? 60 : 180)) { lastTap = Date.now(); for (const a of new Set(taps)) if (KEY[a]) await tap(keyOf(a)); }
  await page.waitForTimeout(25);
}
await release();
const warn = await page.evaluate(() => [...(window.__MX__.g?.errors || []), ...(window.__MX__.V.faults || [])]);
console.log(ok && !errors.length ? 'live ok' : 'live FAILED', ch);
for (const e of [...new Set([...errors, ...warn])]) console.log('  [error]', e);
await browser.close(); srv.close(); process.exit(ok && !errors.length ? 0 : 1);
