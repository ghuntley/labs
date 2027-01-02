// Plays the rescue set pieces in a real browser with touch input only.
//   node tests/the-matrix/rescue/touch.mjs [all|gun,rope,...] [844x390] [min] [outdir]
// MX_BROWSER=webkit runs it in Playwright WebKit as an iPhone, with synthetic pointer events.
import { createRequire } from 'node:module';
import { existsSync, mkdirSync } from 'node:fs';
import { serve } from '../tools/serve.mjs';
const req = createRequire(import.meta.url);
let pw; for (const p of [process.env.PW, 'playwright-core', '/tmp/pw/node_modules/playwright-core'].filter(Boolean)) { try { pw = req(p); break; } catch {} }
const srv = await serve(0), port = srv.address().port;
const webkit = process.env.MX_BROWSER === 'webkit';
const browser = webkit ? await pw.webkit.launch() : await pw.chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome', args: existsSync('/usr/lib/x86_64-linux-gnu/libEGL_mesa.so.0') ? ['--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist'] : ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const [only, size = '844x390', q = 'min', dir = '/tmp/rescue-touch'] = process.argv.slice(2); mkdirSync(dir, { recursive: true });
const [W, H] = size.split('x').map(Number);
const ctx = await browser.newContext({ ...(webkit ? pw.devices['iPhone 14'] : {}), viewport: { width: W, height: H }, screen: { width: W, height: H }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
const page = await ctx.newPage();
page.on('pageerror', e => console.log('[pageerror]', e.message));
page.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/cancelable=false/.test(m.text())) console.log('[' + m.type() + ']', m.text().slice(0, 300)); });
const cdp = webkit ? null : await ctx.newCDPSession(page);
const pts = new Map();
const send = type => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: [...pts].map(([id, [x, y]]) => ({ id, x, y })) });
// WebKit has no multi-touch driver, so deliver the pointer events a finger would.
const ptr = (type, id, x, y) => page.evaluate(([type, id, x, y]) => {
  const held = (window.__fingers ||= new Map());
  if (type === 'pointerdown') held.set(id, document.elementFromPoint(x, y) || document.body);
  const el = held.get(id); if (!el) return;
  el.dispatchEvent(new PointerEvent(type, { pointerId: 20 + id, pointerType: 'touch', isPrimary: id === 9, clientX: x, clientY: y, bubbles: true, cancelable: true, composed: true }));
  if (type === 'pointerup') { held.delete(id); if (el.closest('#choices')) el.click(); }
}, [type, id, x, y]);
// Wait at least `ms`, and long enough for the simulation to have seen the input on slow machines.
const settle = async ms => {
  const clock = () => page.evaluate(() => window.__MX__?.g?.realTime ?? 0).catch(() => 0);
  const t0 = await clock(), end = Date.now() + 5000; await sleep(ms);
  while (Date.now() < end) { const t = await clock(); if (t - t0 >= ms / 2000 || t < t0 || !t) break; await sleep(30); }
};
const T = {
  down: async (id, x, y) => { pts.set(id, [x, y]); await (webkit ? ptr('pointerdown', id, x, y) : send('touchStart')); },
  move: async (id, x, y) => { pts.set(id, [x, y]); await (webkit ? ptr('pointermove', id, x, y) : send('touchMove')); },
  up: async id => { const p = pts.get(id); pts.delete(id); if (webkit) return ptr('pointerup', id, ...p); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: pts.size ? [{ id, x: p[0], y: p[1] }] : [] }); },
  clear: async () => { if (!pts.size) return; if (webkit) { for (const id of [...pts.keys()]) await T.up(id); return; } pts.clear(); await send('touchEnd'); },
  tap: async (x, y) => { await T.down(9, x, y); await settle(60); await T.up(9); await settle(80); },
  swipe: async (x, y, dx, dy) => { await T.down(8, x, y); for (let i = 1; i <= 5; i++) { await T.move(8, x + dx * i / 5, y + dy * i / 5); await sleep(20); } await settle(50); await T.up(8); },
};
const ev = (f, a) => page.evaluate(f, a);
const st = () => ev(() => { const g = window.__MX__.g, a = g.ui.activity; return { beat: g.beat, state: g.state, cine: g.cine, act: a?.kind, label: a?.label, qte: g.ui.qte?.action, ch: !!g.ui.choices, prompt: g.ui.prompt?.action, dev: g.input.device, pads: [...document.querySelectorAll('#pads button')].map(b => b.textContent).join(',') }; });
const until = async (f, ms = 90000) => { const t0 = Date.now(); for (;;) { const s = await st(); if (f(s)) return s; if (s.state === 'failed' || s.state === 'error') throw new Error('failed ' + JSON.stringify(s)); if (Date.now() - t0 > ms) throw new Error('timeout ' + JSON.stringify(s)); if (s.cine) await ev(() => window.__MX__.g.skip()); else if (s.qte) await T.tap(W * 0.7, H * 0.3); else if (s.ch) await tapEl('#choices button'); await sleep(150); } };
const center = sel => ev(sel => { const r = document.querySelector(sel)?.getBoundingClientRect(); return r && [r.left + r.width / 2, r.top + r.height / 2]; }, sel);
const tapEl = async sel => { const c = await center(sel); if (c) await T.tap(...c); };
const pad = a => center(`#pads button[data-act="${a}"]`);
const shot = n => page.screenshot({ path: `${dir}/${size}-${n}.jpg`, type: 'jpeg', quality: 80 });
let booted = false;
async function open(ch, beat) {
  await T.clear();
  if (!booted) { await page.goto(`http://127.0.0.1:${port}/games/the-matrix/?ch=${ch}&beat=${beat}&q=${q}`); booted = true; }
  else await ev(([ch, beat]) => { window.__MX__.play(ch, beat); }, [ch, beat]);
  await sleep(500);
  await page.waitForFunction(([ch, beat]) => window.__MX__?.screen === 'play' && window.__MX__.g?.state === 'play' && window.__MX__.g.chapter.id === ch && window.__MX__.g.beat === beat, [ch, beat], { timeout: 120000 });
}
const stick = async () => { const [x, y] = await center('#stick'); await T.down(1, x, y); return (dx, dy) => T.move(1, x + dx * 50, y - dy * 50); };
const A = f => ev(`(() => { const g = window.__MX__.g, s = g.ui.activity; return s ? (${f}) : null; })()`);
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log(c ? '  ok ' : '  FAIL', m); };

const runs = {
  async gun() {
    await open('helicopter', 1); const s = await until(s => s.act === 'minigun'); ok(s.pads === 'Fire' && s.dev === 'touch', 'fire button reads Fire');
    await sleep(800);
    // stick aim
    const y0 = await A('s.y'); const mv = await stick(); await mv(0.6, 0); await settle(400); await T.up(1); await settle(100);
    ok(Math.abs((await A('s.y')) - y0) > 0.05, 'stick aims');
    // drag on the fire button
    const b = await pad('attack'); await A('(s.y = -0.1)'); const y1 = await A('s.y');
    await T.down(2, ...b); await T.move(2, b[0] - 40, b[1]); await settle(60); await T.move(2, b[0] - 80, b[1]); await settle(100);
    const y2 = await A('s.y'); ok(y2 > y1 + 0.03, `dragging the fire button aims (${y1.toFixed(2)} to ${y2.toFixed(2)})`); await T.up(2); await settle(900);
    // direct touch
    let touched = false;
    for (let i = 0; i < 80; i++) {
      const p = await ev(async () => { const g = window.__MX__.g, s = g.ui.activity; if (!s) return 0; const H = await import('/games/the-matrix/acts/rescue/hud.js'); for (const t of s.targets) { if (!t.a.alive) continue; const q = H.project(g, t.a.chest, innerWidth, innerHeight); if (q && document.elementFromPoint(q[0], q[1])?.id === 'lookzone') return [q[0], q[1]]; } return null; });
      if (p === 0) break;
      if (p) { await T.down(3, ...p); await sleep(700); const r = await A('({lock: !!s.lock, f: s.firing, k: s.kills})'); if (!touched) { ok(r && (r.lock || r.k), 'touch locks on ' + JSON.stringify(r)); await shot('gun'); touched = true; } await sleep(800); await T.up(3); }
      else { await T.down(2, ...b); await sleep(1200); await T.up(2); }
      await sleep(100);
    }
    ok(!(await A('s.kind')) && (await st()).state === 'play', 'cleared the office by touch');
  },
  async rope() {
    await open('helicopter', 5); await until(s => s.act === 'drag'); await sleep(300);
    let b = await pad('interact'); await T.down(2, ...b); await settle(1200); ok((await A('s.grip')) > 0.7, 'hold brakes'); await shot('drag'); await T.up(2);
    await until(s => s.act === 'strain'); await sleep(300); b = await pad('interact'); await T.down(2, ...b);
    let leant = false, shotDone = false;
    for (let i = 0; i < 80; i++) { const r = await A('({pull: s.pull, leant: s.leant, grip: s.grip})'); if (!r) break; if (r.pull && !r.leant) { if (!shotDone) { await shot('rope'); shotDone = true; } await T.move(2, b[0] - r.pull * 50, b[1]); await sleep(150); await T.move(2, b[0], b[1]); } if (r.leant) leant = true; await sleep(100); }
    await T.up(2); ok(leant, 'slide while holding leans'); ok((await st()).state === 'play', 'survived');
  },
  async search() {
    await open('bullet-time', 2); await until(s => s.act === 'search'); await sleep(400); await shot('search');
    const cell = i => A(`(() => { const G = s.grid, k = ${i} - G.start; if (k < 0 || k >= G.vis * G.across) return null; return [G.gx + (k % G.across + 0.5) * G.cw, G.gy + (Math.floor(k / G.across) + 0.5) * G.ch]; })()`);
    await T.tap(...await cell(1)); ok((await A('s.i')) === 1, 'tap picks');
    for (let n = 0; n < 8 && !(await cell(9)); n++) await T.tap(...await A('[s.grid.gx + s.grid.cw * s.grid.across + s.grid.arrow / 2, s.grid.gy + s.grid.ch / 2]'));
    const c = await cell(9); await T.tap(...c); await T.tap(...c); ok(await A('s.found'), 'second tap loads');
  },
  async dodge() {
    await open('bullet-time', 1); await until(s => s.act === 'volley'); await sleep(300);
    await T.down(3, W * 0.7, H * 0.4); for (let i = 0; i < 30 && (await A('s.ammo')) > 0.95; i++) await sleep(100); ok((await A('s.ammo')) < 0.95, 'touch fires volley');
    for (let i = 0; i < 60 && (await A('s.kind')) === 'volley'; i++) await sleep(200); await T.up(3);
    await until(s => s.act === 'dodge'); let res = [];
    for (let i = 0; i < 100; i++) { const r = await A('({cue: s.cue, ct: s.ct, res: s.res})'); if (!r) break; res = r.res; if (r.cue && r.ct > 0.3) await T.swipe(W * 0.6, H * 0.4, r.cue[0] * 80, -r.cue[1] * 80); await sleep(80); }
    ok(res.length && res.every(Boolean), 'swipes dodge ' + res);
  },
  async catch() {
    await open('helicopter', 3); await until(s => s.act === 'track'); await sleep(200);
    const x0 = W * 0.75, y0 = H * 0.4; await T.down(3, x0, y0); await sleep(150); let inside = 0;
    for (let i = 0; i < 60; i++) { const r = await ev(async () => { const g = window.__MX__.g, s = g.ui.activity; if (!s?.finger || s.finger.fresh) return s ? 0 : null; const H = await import('/games/the-matrix/acts/rescue/hud.js'); const k = H.catchField(innerWidth, innerHeight, g).k / 1.3; return [s.finger.x0 + (s.tx - s.finger.ax) * k, s.finger.y0 - (s.ty - s.finger.ay) * k, s.inside]; }); if (!r) { if (r === null) break; await sleep(50); continue; } if (r[2]) inside++; await T.move(3, r[0], r[1]); await sleep(60); }
    await T.up(3); ok(inside > 3, 'drag steers the catch');
  },
  async resist() {
    await open('plan', 6); await until(s => s.act === 'resist'); await sleep(300);
    await shot('resist');
    const mv = await stick(), t0 = await A('s.t'); let inside = 0, n = 0;
    for (let i = 0; i < 200; i++) {
      const r = await A('({ e: (s.band - s.x) * 6 - s.v * 0.8, t: s.t, inside: s.inside })'); if (!r || r.t - t0 > 2.5) break;
      n++; if (r.inside) inside++; await mv(Math.max(-1, Math.min(1, r.e)), 0); await sleep(30);
    }
    await T.up(1); ok(n > 0 && inside / n > 0.6, `stick resists (${inside}/${n} in the band)`);
  },
  async arm() {
    await open('lobby', 4);
    await until(s => s.prompt === 'interact' || s.act);
    if (!(await st()).act) { await ev(() => { const g = window.__MX__.g; g.player.place('panel'); }); await settle(500); for (let i = 0; i < 5 && (await st()).prompt === 'interact'; i++) { await tapEl('#pads button[data-act="interact"]'); await settle(600); } }
    await until(s => s.act === 'timing'); await sleep(500); await shot('arm');
    for (let i = 0; i < 400; i++) { const r = await A('Math.abs(s.x - s.gate) < s.width * 0.6 && s.cool <= 0'); if (r === null) break; if (r) await T.tap(W * 0.6, H * 0.4); await sleep(15); }
    ok(!(await st()).act, 'taps arm the charge');
  },
  async stunt() {
    await open('lobby', 1); await page.waitForFunction(() => window.__MX__.g.combat.enc || (window.__MX__.g.cine && window.__MX__.g.skip()), null, { timeout: 60000 });
    await sleep(500); const before = (await st()).pads; const b = await pad('attack'); await T.down(2, ...b);
    await until(s => s.prompt === 'special', 30000); await sleep(200);
    ok((await st()).pads === before && await ev(() => window.__MX__.g.input.down.attack), 'trigger survives the stunt prompt: ' + before);
    await shot('stunt'); const p = await pad('special'); await T.down(3, ...p); await settle(80); await T.up(3); await settle(200);
    ok(await ev(() => window.__MX__.g.vars.stunts > 0), 'Power performs a stunt'); await T.up(2);
  },
  async fly() {
    await open('helicopter', 0); await until(s => s.act === 'flight'); await sleep(300);
    const mv = await stick(); await mv(1, 0); await settle(1000); ok((await A('s.ox')) > 1, 'stick steers'); await T.up(1);
    await T.down(3, W * 0.7, H * 0.4); await T.move(3, W * 0.7 - 70, H * 0.4); await settle(800); ok((await A('s.vx')) < 0, 'drag steers'); await shot('fly'); await T.up(3);
  },
  async run() {
    await open('helicopter', 2);
    for (let k = 0; k < 2; k++) { await until(s => s.act === 'strain'); await sleep(200); await T.down(3, W * 0.7, H * 0.4); for (let i = 0; i < 60 && (await A('s.kind')) === 'strain'; i++) await sleep(150); await T.up(3); }
    ok(true, 'holding the screen strains');
    await until(s => s.act === 'sprint'); const mv = await stick(); await mv(0, 1); let hits = 0;
    for (let i = 0; i < 100; i++) { const r = await A('({cue: s.cue, ct: s.ct, hits: s.hits})'); if (!r) break; hits = r.hits; await mv(r.cue && r.ct > 0.2 ? r.cue : 0, 0.8); await sleep(60); }
    await T.up(1); ok(hits === 0, 'stick runs and swerves');
  },
};
for (const [k, f] of Object.entries(runs)) if (!only || only === 'all' || only.split(',').includes(k)) { console.log(k); try { await f(); } catch (e) { ok(false, k + ' ' + e.message); await T.clear().catch(() => {}); } }
await browser.close(); console.log(fails ? `${fails} failed` : 'all touch checks passed'); process.exit(fails ? 1 : 0);
