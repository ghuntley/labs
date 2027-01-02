// Real keyboard, mouse and multi-touch input, voices, saved progress, two live
// profiles, the leaderboard, offline play, every quality level and capture.
// Needs an empty serve-realtime, CHROME and playwright-core on NODE_PATH.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const url = process.env.AZAD_URL ?? 'http://localhost:8766/games/azad/';
const only = process.env.ONLY;
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(process.env.GL_ARGS?.split(' ') ?? [])] });
const errors = [];
const desk = { viewport: { width: 1280, height: 720 } };
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
const small = { viewport: { width: 960, height: 540 } };

async function open(opts = desk, { offline = false, query = '?debug&q=min' } = {}) {
  const ctx = await browser.newContext(opts);
  const p = await ctx.newPage();
  p.setDefaultTimeout(45000);
  p.on('pageerror', e => errors.push(e.stack || e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text().slice(0, 600)); });
  if (offline) await p.route(/\/(sdk|realtime)\//, r => r.abort());
  await p.goto(url + query);
  if (!query.includes('trailer')) await screen(p, 'title');
  return p;
}
const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
const hud = (p, k) => p.evaluate(k => document.getElementById('hud').dataset[k], k);
const wait = (p, fn, arg, timeout) => p.waitForFunction(fn, arg, { timeout });
const peek = (p, fn, arg) => p.evaluate(fn, arg);
const part = n => !only || only.split(',').includes(n);
const myTurn = p => wait(p, () => window.AZAD.game?.canPlay && document.getElementById('hud').dataset.turn === 'me' && AZAD.stage.rig.blend >= 1, null, 90000);
const lesson = (p, i) => wait(p, i => document.getElementById('hud').dataset.lesson === String(i) && AZAD.game?.canPlay, i);
const hold = async (p, key, fn, arg) => { await p.keyboard.down(key); await wait(p, fn, arg); await p.keyboard.up(key); };
const free = (p, o = {}) => peek(p, o => { AZAD.skirmish({ board: 0, n: 2, lv: 0, pr: 1, venue: 'hall', rounds: 8, seed: 4, ...o }); }, o);

// A point on screen where a real tap lands on the given piece or cell.
const spot = (p, { id = 0, c = -1, touch = false }) => peek(p, ([id, c, touch]) => {
  const st = AZAD.stage, S = AZAD.game.S; if (id) c = S.v.pcs.find(q => q.id === id).c;
  for (const up of id ? [0.6, 0.9, 0.3, 1.2] : [0]) for (const [dx, dy] of [[0, 0], [6, 0], [-6, 0], [0, 6], [0, -6], [10, 10], [-10, -10]]) {
    const s = st.project(c, up), x = s.x + dx, y = s.y + dy;
    if (!s.on || document.elementFromPoint(x, y)?.id !== 'scene') continue;
    const r = st.pick(x, y, touch);
    if (id ? r.id === id : (r.c === c && !r.id) || (S.mode && r.ground === c && !S.mode.cells.has(r.c))) return [x, y];
  }
  return null;
}, [id, c, touch]);
const settled = p => wait(p, () => { const r = AZAD.stage.rig, s = r.seat; return r.blend >= 1 && Math.abs(r.cam.x - AZAD.stage.r.cam.position.x) < 0.01 && (r.mode !== 'seat' || (Math.hypot(s.x - s.tx, s.z - s.tz) < 0.05 && Math.abs(s.dist - s.tdist) < 0.05 && Math.abs(s.yaw - s.tyaw) < 0.005)); });
async function tapAt(p, what, how = 'click') {
  await peek(p, () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); await settled(p);
  let at = await spot(p, { ...what, touch: how === 'tap' });
  if (!at) { // bring it into view, as a player would
    await peek(p, ({ id, c }) => { const st = AZAD.stage, r = st.rig; if (id) c = AZAD.game.S.v.pcs.find(q => q.id === id).c; r.setMode('seat', true); r.seat.x = r.seat.tx = st.board.X(c) * 0.7; r.seat.z = r.seat.tz = st.board.Z(c) * 0.7; st.update(0.016, {}); }, what);
    at = await spot(p, { ...what, touch: how === 'tap' });
  }
  assert.ok(at, `nothing to tap for ${JSON.stringify(what)}`);
  if (how === 'tap') await p.touchscreen.tap(...at); else await p.mouse.click(...at);
}
// Carries out one order through the interface.
async function order(p, a, how = 'click') {
  await myTurn(p);
  const press = sel => p[how](sel);
  const before = await peek(p, () => AZAD.game.S.rev);
  if (a.id && (await hud(p, 'sel')) !== String(a.id)) { await tapAt(p, { id: a.id }, how); await wait(p, id => AZAD.game.S.sel === id, a.id); }
  if (a.t === 'move') await tapAt(p, { c: a.c }, how);
  else if (a.t === 'hit') { await tapAt(p, { id: a.d }, how); await press(a.s ? '#p-spare' : '#p-strike'); }
  else if (a.t === 'card') { await press(`#hand .card[data-i="${a.i}"]`); if (a.c < 0) await press('#p-play'); else await tapAt(p, { c: a.c }, how); }
  else if (a.t === 'spring') { await press('#hand .chip.hot'); await press('#p-play'); }
  else if (a.t === 'end') await press('#b-end');
  else await press(`#p-${a.t}`);
  await wait(p, r => !AZAD.game || AZAD.game.S.rev !== r, before);
}
const advice = p => peek(p, () => AZAD.game.S.solver(AZAD.game.S.s));
async function solvePuzzle(p, how) { for (let i = 0; i < 8; i++) { await wait(p, () => !AZAD.game || AZAD.game.canPlay || AZAD.game.state === 'over'); if (await peek(p, () => !AZAD.game || AZAD.game.state === 'over')) break; await order(p, await advice(p), how); } await screen(p, 'result'); assert.equal(await p.getAttribute('#result', 'data-won'), '1'); }
// Some plain move for the side to play.
const someMove = p => peek(p, async () => {
  const S = AZAD.game.S, st = AZAD.stage; let fallback = null;
  for (const q of S.ready()) {
    S.select(q.id); const cells = S.options().cells; S.select(0);
    for (const c of cells) { const a = { t: 'move', id: q.id, c }; fallback ||= a; const s = st.project(c), t = st.project(q.c, 0.6); if (s.on && t.on && document.elementFromPoint(s.x, s.y)?.id === 'scene' && document.elementFromPoint(t.x, t.y)?.id === 'scene' && !st.pick(s.x, s.y, true).id) return a; }
  }
  return fallback;
});

try {
  // ---------------------------------------------------------------- desktop
  if (part('desktop')) {
    const a = await open();
    assert.match(await a.textContent('#m-continue'), /Learn to play/);
    await a.click('#labs-open');
    await a.waitForSelector('#labs-feed:text("Live")');
    await a.check('#labs-publish');
    await a.click('#labs-close');

    // settings and rebinding
    await a.click('#m-settings');
    await a.fill('#s-shake', '0'); assert.equal(await peek(a, () => AZAD.stage.rig.shake), 0);
    await a.fill('#s-voice', '0.8'); assert.equal(await peek(a, () => AZAD.prefs.voice), 0.8);
    await a.click('#s-speed [data-v="4"]');
    await a.click('#settings-sheet summary');
    await a.click('[aria-label="Key for Show threats"]'); await a.keyboard.press('KeyY');
    assert.equal(await a.textContent('[aria-label="Key for Show threats"]'), 'Y');
    await a.click('#back'); await screen(a, 'title');
    await a.click('#m-codex');
    for (const t of ['pieces', 'bio', 'cards', 'ground', 'elements', 'creeds', 'lore', 'controls']) { await a.click(`[data-tab=${t}]`); assert.ok((await a.textContent('.page')).length > 100, t); }
    await a.keyboard.press('Escape'); await screen(a, 'title');

    // the opening lessons, with a voice
    await a.click('#m-continue');
    await a.waitForSelector('#talk:not([hidden])');
    await wait(a, () => AZAD.sound.c?.state === 'running' && AZAD.sound.voices.speaking);
    const first = await a.textContent('#line'); assert.ok(first.length > 10);
    await a.click('#t-auto'); assert.equal(await peek(a, () => AZAD.prefs.auto), false);
    await a.click('#t-next'); assert.notEqual(await a.textContent('#line'), first);
    await a.click('#t-skip');
    await lesson(a, 0);
    await wait(a, () => AZAD.sound.voices.speaking);
    assert.match(await a.textContent('#tip'), /W A S D/);
    await hold(a, 'KeyW', () => AZAD.game.ui.walked > 5 || AZAD.game.li > 0);
    await lesson(a, 1);
    await a.mouse.move(500, 300); await a.mouse.down(); await a.mouse.move(700, 300, { steps: 8 }); await a.mouse.move(400, 300, { steps: 8 }); await a.mouse.up();
    await lesson(a, 2);
    await tapAt(a, { id: await peek(a, () => AZAD.game.S.v.pcs[0].id) });
    await lesson(a, 3);
    await order(a, await advice(a));
    await lesson(a, 4);
    await a.keyboard.press('KeyH'); await a.waitForSelector('#feed .note');
    for (let i = 0; i < 4 && (await hud(a, 'lesson')) === '4'; i++) { if (await peek(a, () => AZAD.game.canPlay && AZAD.game.li === 4)) await order(a, await advice(a)); await a.waitForTimeout(300); }
    await lesson(a, 5);
    await a.keyboard.press('Enter');
    await lesson(a, 6);
    await order(a, await advice(a));
    await lesson(a, 7);
    // pause holds the game
    await a.keyboard.press('Escape'); await screen(a, 'paused');
    await a.keyboard.press('Escape'); await screen(a, 'play');
    await a.click('#b-menu'); await a.click('#p-quit'); await screen(a, 'title');
    assert.match(await a.textContent('#m-learn'), /Lesson 8 of 21/);

    // a set piece, with a move taken back
    await a.click('#m-puzzles'); await a.click('[data-pz=p6]'); await myTurn(a);
    await order(a, await advice(a)); await myTurn(a);
    await a.click('#b-undo'); await wait(a, () => AZAD.game.S.undo.length === 0);
    await solvePuzzle(a, 'click');
    await a.click('#r-menu'); await a.waitForSelector('[data-pz=p6].done'); await a.click('#back');

    // free play to a ranked win
    await a.click('#m-free');
    await a.click('#f-board [data-v="1"]'); await a.click('#f-lv [data-v="0"]'); await a.click('#f-rounds [data-v="8"]');
    await a.selectOption('#f-venue', 'castle'); await a.click('[data-pr="2"]');
    await a.click('#f-go'); await myTurn(a);
    assert.deepEqual(await peek(a, () => [AZAD.game.S.s.board, AZAD.game.S.s.pl[0].pr, AZAD.stage.venue.id]), [1, 2, 'castle']);
    await a.keyboard.press('KeyV'); assert.equal(await hud(a, 'view'), 'seat');
    await a.keyboard.press('KeyY'); assert.equal(await a.getAttribute('#b-threat', 'aria-pressed'), 'true'); await a.keyboard.press('KeyY');
    await a.keyboard.press('Tab'); assert.notEqual(await hud(a, 'sel'), '0');
    await a.mouse.click(640, 300, { button: 'right' }); assert.equal(await hud(a, 'sel'), '0');
    const ord = +(await hud(a, 'ord'));
    await order(a, await someMove(a)); await myTurn(a);
    assert.equal(+(await hud(a, 'ord')), ord - 1);
    await a.keyboard.press('KeyZ'); assert.equal(+(await hud(a, 'ord')), ord);
    await a.click('#hand .chip'); await a.waitForSelector('#feed:has-text("No free ground")');
    await order(a, await peek(a, () => { const S = AZAD.game.S, h = S.v.homes[0]; const q = S.ready().find(q => S.g.d(q.c, h) <= 1); S.select(q.id); const c = S.options().cells.find(c => S.g.d(c, h) > 2) ?? S.options().cells[0]; S.select(0); return { t: 'move', id: q.id, c }; })); await myTurn(a);
    await a.click('#hand .chip'); await a.waitForSelector('#panel[data-kind=mode]');
    await tapAt(a, { c: await peek(a, () => [...AZAD.game.S.mode.cells][0]) }); await myTurn(a);
    await a.click('#b-pact'); await a.waitForSelector('#p-quo'); await a.click('#p-close');
    const round = +(await hud(a, 'round'));
    await a.waitForTimeout(400); await a.click('#b-end');
    await wait(a, r => +document.getElementById('hud').dataset.round > r, round); await myTurn(a);
    await peek(a, () => { const s = AZAD.game.S.s; s.round = s.rounds; s.pl[0].pts += 9000; AZAD.game.turnAt = 0; });
    await a.click('#b-end'); await screen(a, 'result');
    assert.match(await a.textContent('#result'), /ranked score/);
    await a.click('#labs-open');
    await a.waitForSelector('#labs-rows li[data-mine=true]');
    await a.click('#labs-close');
    await a.click('#r-menu'); await screen(a, 'title');

    // the story keeps its place across a reload
    await a.click('#m-story'); await a.click('[data-ch=ram]');
    await a.click('#t-skip');
    await a.click('#l-begin');
    await a.click('#l-body button.tile'); await wait(a, () => AZAD.table.s.n === 1 && AZAD.table.mine);
    await a.click('#l-skip'); await a.click('#l-begin');
    await a.click('#l-body .pt:not(:disabled)'); await wait(a, () => AZAD.table.s.left[0] < AZAD.table.G.create(1).left[0]);
    await a.click('#l-skip'); await a.click('#l-begin');
    await a.click('#l-body button.el'); await wait(a, () => AZAD.table.s.n === 1 && AZAD.table.mine);
    await a.click('#l-skip'); await a.click('#t-skip');
    await a.waitForSelector('#brief'); assert.match(await a.textContent('#brief'), /From behind/);
    await a.click('#go'); await myTurn(a);
    await order(a, await someMove(a)); await myTurn(a);
    await a.waitForTimeout(400); await a.click('#b-end');
    await wait(a, () => AZAD.game.S.s.round === 2); await myTurn(a);
    const saved = await peek(a, () => JSON.stringify(AZAD.game.S.s.pcs));
    await a.reload(); await screen(a, 'title');
    assert.match(await a.textContent('#m-continue'), /The Director · round 2/);
    assert.match(await a.textContent('#m-puzzles'), /1 of 12/);
    await a.click('#m-continue'); await myTurn(a);
    assert.equal(await peek(a, () => JSON.stringify(AZAD.game.S.s.pcs)), saved);
    await a.click('#b-menu'); await a.click('#p-concede'); await screen(a, 'result');
    assert.equal(await a.getAttribute('#result', 'data-won'), '0');
    await a.waitForSelector('body > #bark:not([hidden])');
    await a.click('#r-again'); await a.waitForSelector('#go');
    await a.context().close();
    console.log('desktop: settings, rebinding, codex, voices, lessons, set piece, free play, leaderboard, lesser games, resume, concession OK');
  }

  // ---------------------------------------------------------------- touch, offline
  if (part('touch')) {
    const m = await open(phone, { offline: true });
    const cdp = await m.context().newCDPSession(m);
    const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 0]) => ({ x, y, id })) });
    const mid = async (sel, id = 1) => { const l = m.locator(sel); await l.waitFor(); await l.scrollIntoViewIfNeeded(); const b = await l.boundingBox(); assert.ok(b.width >= 43.5 && b.height >= 43.5, `${sel} ${b.width}x${b.height}`); return [b.x + b.width / 2, b.y + b.height / 2, id]; };
    const press = async sel => { await touch('touchStart', await mid(sel)); await m.waitForTimeout(60); await touch('touchEnd'); };
    await press('#m-story');
    await touch('touchStart', [195, 650]);
    for (let y = 640; y > 250; y -= 20) await touch('touchMove', [195, y]);
    await touch('touchEnd');
    await wait(m, () => document.querySelector('#chapters-sheet .body').scrollTop > 50);
    await press('#back'); await screen(m, 'title');
    await press('#m-live'); await m.waitForSelector('#live-sheet:has-text("cannot be reached")');
    assert.ok(await m.isDisabled('#lv-quick'));
    await press('#back');

    await press('#m-continue');
    await press('#t-skip'); await lesson(m, 0);
    assert.match(await m.textContent('#tip'), /stick/);
    // walk with one thumb and look with the other
    const [sx, sy] = await mid('#stick');
    await touch('touchStart', [sx, sy, 0]); await touch('touchMove', [sx, sy - 20, 0]); await touch('touchMove', [sx, sy - 40, 0]);
    await wait(m, () => Math.hypot(AZAD.stage.rig.vx, AZAD.stage.rig.vz) > 2);
    await touch('touchStart', [sx, sy - 40, 0], [250, 400, 1]);
    for (let i = 1; i <= 6; i++) await touch('touchMove', [sx, sy - 40, 0], [250 - i * 15, 400, 1]);
    await wait(m, () => AZAD.stage.rig.turned > 0.3 && AZAD.input.stick.y > 0.5);
    await wait(m, () => AZAD.game.li > 0);
    await touch('touchEnd');
    await wait(m, () => AZAD.input.stick.y === 0 && AZAD.input.ptrs.size === 0);
    await lesson(m, 1);
    await touch('touchStart', [sx, sy, 0]); await touch('touchMove', [sx + 30, sy, 0]); await touch('touchCancel');
    await wait(m, () => AZAD.input.stick.x === 0);
    // pinch
    const d0 = await peek(m, () => AZAD.stage.rig.dist);
    await touch('touchStart', [150, 400, 0], [240, 400, 1]);
    for (let i = 1; i <= 5; i++) await touch('touchMove', [150 - i * 10, 400, 0], [240 + i * 10, 400, 1]);
    await touch('touchEnd');
    assert.ok((await peek(m, () => AZAD.stage.rig.dist)) < d0);
    assert.equal(await peek(m, () => visualViewport.scale), 1);
    await press('#b-view'); await lesson(m, 2);
    await tapAt(m, { id: await peek(m, () => AZAD.game.S.v.pcs[0].id) }, 'tap');
    await lesson(m, 3);
    await order(m, await advice(m), 'tap');
    await lesson(m, 4);
    await press('#b-menu'); await press('#p-quit'); await screen(m, 'title');

    // set pieces by touch, upright and on its side
    await press('#m-puzzles'); await press('[data-pz=p3]'); await myTurn(m);
    await solvePuzzle(m, 'tap');
    await m.setViewportSize({ width: 844, height: 390 });
    await wait(m, () => AZAD.stage.w === 844);
    await press('#r-next'); await myTurn(m);
    for (const id of ['#b-menu', '#b-view', '#b-next', '#b-hint', '#b-end']) { const [x, y] = await mid(id); assert.ok(await peek(m, ([id, x, y]) => document.querySelector(id).contains(document.elementFromPoint(x, y)), [id, x, y]), id); }
    await solvePuzzle(m, 'tap');
    await press('#r-menu'); await press('#back');
    await m.setViewportSize({ width: 390, height: 844 });

    // lesser games by touch
    await press('#m-lesser'); await press('[data-lg=cards]'); await press('#l-begin');
    await press('#l-body button.lc >> nth=0'); await press('#l-body .court >> nth=1');
    await wait(m, () => AZAD.table.s.courts[1].side[0].length === 1);
    await press('#l-menu'); await press('#p-quit');
    await press('[data-lg=precedence]'); await press('#l-begin');
    await m.tap('.hx.can >> nth=0'); await m.tap('.hx.mv >> nth=0');
    await wait(m, () => AZAD.table.s.n >= 1);
    await press('#l-menu'); await press('#p-quit');
    await press('[data-lg=nursery]'); await press('#l-begin');
    await press('button.sign >> nth=0'); await press('button.bed >> nth=0');
    await wait(m, () => Object.keys(AZAD.table.s.side[0].beds).length === 1);
    await press('#l-menu'); await press('#p-quit'); await press('#back');
    await free(m); await myTurn(m);
    await m.waitForSelector('#net:text("Offline")');
    await order(m, await someMove(m), 'tap');
    await m.context().close();
    console.log('touch: scrolling, walk and look together, cancel, pinch, lessons, set pieces, landscape, lesser games, offline OK');
  }

  // ---------------------------------------------------------------- two profiles
  if (part('live')) {
    const p1 = await open(small), p2 = await open({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
    // the open hall
    await free(p1); await free(p2, { seed: 6 });
    for (const p of [p1, p2]) await wait(p, () => document.getElementById('hud').dataset.peers === '1');
    await wait(p1, () => [...AZAD.stage.actors.keys()].some(k => k.startsWith('peer')));
    const where = () => { const q = [...AZAD.hall.peers.values()][0]; return [q.x, q.z]; };
    const [x0, z0] = await peek(p1, where);
    await peek(p2, () => { AZAD.stage.rig.x *= 0.6; AZAD.stage.rig.z *= 0.6; });
    await wait(p1, ([x, z]) => { const q = [...AZAD.hall.peers.values()][0]; return Math.hypot(q.x - x, q.z - z) > 2; }, [x0, z0]);
    await p2.tap('#b-emote'); await p2.tap('#panel .btns button >> nth=2');
    await p1.waitForSelector('#feed:has-text("Well played")');
    for (const p of [p1, p2]) { await peek(p, () => AZAD.title()); await screen(p, 'title'); }

    // a private table, joined by typing its code
    await p1.click('#m-live'); await p1.click('[aria-label=Board] [data-v="2"]'); await p1.click('#lv-host');
    const code = await p1.textContent('#lb-code'); assert.match(code, /^[A-Z2-9]{8}$/);
    await p2.tap('#m-live'); await p2.tap('#code'); await p2.keyboard.type(code.toLowerCase());
    assert.equal(await p2.inputValue('#code'), code.toLowerCase());
    await p2.tap('#lv-join');
    await p2.waitForSelector('#lobby:has-text("Waiting for the host")');
    await p1.click('#lb-start');
    for (const p of [p1, p2]) await wait(p, () => AZAD.game?.S.net && AZAD.game.S.v.board === 2);
    const one = await peek(p1, () => AZAD.game.S.v.cur === AZAD.game.S.me);
    const [A, B, ha, hb] = one ? [p1, p2, 'click', 'tap'] : [p2, p1, 'tap', 'click'];
    await myTurn(A);
    assert.equal(await hud(B, 'turn'), 'them');
    assert.ok(await peek(B, () => AZAD.game.S.v.pl[1 - AZAD.game.S.me].hand.length === 0), 'hands stay hidden');
    const mv = await someMove(A);
    await order(A, mv, ha);
    await wait(B, ({ id, c }) => AZAD.game.S.v.pcs.find(q => q.id === id)?.c === c, mv);
    // a trap laid on one side is only counted on the other
    const k = await peek(A, async () => { const { CARDS } = await import('./core/data.js'); const S = AZAD.game.S; return S.pl.hand.findIndex(c => CARDS[c].kind === 'trap'); });
    if (k >= 0) {
      await myTurn(A); await A[ha](`#hand .card[data-i="${k}"]`);
      await tapAt(A, { c: await peek(A, () => [...AZAD.game.S.mode.cells][0]) }, ha);
      await wait(A, () => AZAD.game.S.v.traps.length === 1);
      await wait(B, () => AZAD.game.S.v.nt[1 - AZAD.game.S.me] === 1 && AZAD.game.S.v.traps.length === 0);
    }
    await peek(A, () => { AZAD.stage.rig.x = 1; AZAD.stage.rig.z = 1; });
    await wait(B, () => { const g = AZAD.game, o = g.st.seats[1 - g.S.me]; return o && Math.hypot(o.pos.x - 1, o.pos.z - 1) < 1.5; });
    await myTurn(A); await A.waitForTimeout(400); await A[ha]('#b-end');
    await myTurn(B);
    await order(B, await someMove(B), hb);
    await myTurn(B);
    await B[hb]('#b-menu'); await B[hb]('#p-concede');
    await screen(A, 'result'); await screen(B, 'result');
    const said = `${await A.textContent('#result')} | ${await B.textContent('#result')}`;
    assert.equal(await A.getAttribute('#result', 'data-won'), '1', said); assert.equal(await B.getAttribute('#result', 'data-won'), '0', said);

    // quick match pairs them again; leaving forfeits
    await A[ha]('#r-again'); await B[hb]('#r-again');
    for (const p of [A, B]) await wait(p, () => AZAD.game?.S.net && !AZAD.game.S.v.over);
    await B[hb]('#b-menu'); await B[hb]('#p-quit'); await screen(B, 'title');
    await screen(A, 'result');
    assert.match(await A.textContent('#result'), /left the table/);
    assert.equal(await peek(A, () => AZAD.rec().live), 2);
    await p1.context().close(); await p2.context().close();
    console.log('live: open hall, gestures, private table, hidden hands and traps, presence, turns, concession, quick match, forfeit OK');
  }

  // ---------------------------------------------------------------- picture
  if (part('gfx')) {
    const g = await open({ viewport: { width: 480, height: 270 } }, { offline: true, query: '?debug&q=low' });
    const missing = [];
    g.on('response', r => { if (r.url().includes('/assets/') && r.status() >= 400) missing.push(r.url()); });
    const look = () => peek(g, () => {
      const st = AZAD.stage, gl = st.r.r.getContext(); st.fade = st.fadeTo = 0; st.update(0.016, {}); st.render(0.016);
      const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
      let s = 0, s2 = 0, n = 0, alpha = 255; for (let i = 0; i < px.length; i += 64) { const l = (px[i] + px[i + 1] + px[i + 2]) / 3; s += l; s2 += l * l; n++; alpha = Math.min(alpha, px[i + 3]); }
      return { mean: s / n, sd: Math.sqrt(Math.max(0, s2 / n - (s / n) ** 2)), err: gl.getError(), alpha, pom: st.r.q.pom };
    });
    const good = (r, what) => assert.ok(r.err === 0 && r.mean > 10 && r.mean < 235 && r.sd > 8 && r.alpha === 255, `${what}: ${JSON.stringify(r)}`);
    await free(g, { venue: 'castle' }); await myTurn(g);
    for (const v of ['ship', 'palace', 'hall', 'marquee', 'complex', 'conference', 'castle', 'prow', 'tower', 'ashes', 'inferno']) {
      await peek(g, async v => { const st = AZAD.stage; await st.open(v, v === 'tower' ? null : AZAD.game.S.v, { R: 8 }); AZAD.dir.wide(1); }, v);
      good(await look(), v);
    }
    await free(g, { venue: 'castle' }); await myTurn(g);
    await g.click('#b-menu'); await g.click('#p-settings');
    for (const [q, pom] of [['medium', 2], ['high', 3], ['min', 0], ['low', 1]]) {
      await g.click(`#s-quality [data-v=${q}]`);
      assert.equal(await g.getAttribute('body', 'data-quality'), q);
      await wait(g, q => AZAD.stage.vkey.endsWith(q), q, 90000);
      const r = await look(); good(r, q); assert.equal(r.pom, pom);
      // machines break into wreckage and living pieces wither, then both clear away
      const fell = await peek(g, async () => {
        const { KINDS } = await import('./core/data.js'), st = AZAD.stage, P = st.pieces, all = [...P.map.values()];
        const hard = all.find(v => !KINDS[v.k].bio), soft = all.find(v => KINDS[v.k].bio);
        P.kill(hard.id); P.kill(soft.id);
        const now = { wrecks: P.wrecks.live.length, chunks: P.wrecks.live[0]?.body.length || 0, withering: P.dying.length };
        for (let i = 0; i < 10; i++) st.update(0.03, {});
        st.render(0.016); now.err = st.r.r.getContext().getError();
        for (let i = 0; i < 100; i++) P.update(0.04);
        now.left = P.wrecks.live.length + P.dying.length + P.wrecks.root.children.length;
        st.sync(st.shown, true); return now;
      });
      assert.ok(fell.wrecks === 1 && fell.chunks > 4 && fell.withering === 1 && fell.err === 0 && fell.left === 0, `${q}: ${JSON.stringify(fell)}`);
    }
    await g.click('#back'); await g.click('#p-resume'); await myTurn(g);
    await peek(g, a => { AZAD.game.act(a); }, await someMove(g)); await myTurn(g); good(await look(), 'after a move');
    assert.deepEqual(missing, []);
    assert.match(await (await g.request.get(url + 'assets/CREDITS.txt')).text(), /Poly Haven/);
    await g.context().close();
    // phones stay on the light relief tiers
    const t = await open({ viewport: { width: 390, height: 300 }, hasTouch: true, isMobile: true }, { offline: true, query: '?debug&q=medium' });
    assert.equal(await peek(t, () => AZAD.stage.r.q.pom), 1);
    await t.context().close();
    console.log('gfx: eleven halls drawn, live quality switch, wreckage, phone tier, credits OK');
  }

  // ---------------------------------------------------------------- capture
  if (part('capture')) {
    const f = await open({ viewport: { width: 640, height: 360 } }, { query: '?trailer=1&q=min' });
    const net = [];
    f.on('request', r => { if (/\/(sdk|realtime)\//.test(r.url())) net.push(r.url()); });
    await f.reload(); await wait(f, () => window.__TRAILER__);
    const shoot = () => f.evaluate(async () => {
      const A = window.__TRAILER__;
      const info = await A.scene({ spec: 'emp3', venue: 'prow', turns: 4, cam: { a: [0, 0.5], d: 14, h: 6 } });
      const ev = A.act(); await A.skip(2); await A.step();
      const len = await A.speak('arrival.intro#0');
      return { info, ev, len, cues: A.cues().map(c => [c.n || c.say, Math.round(c.t * 100)]), cam: A.st.rig.cam.x.toFixed(3) };
    });
    const one = await shoot(), two = await shoot();
    assert.ok(one.ev.length > 0 && one.len > 1 && one.info.pieces > 10);
    assert.deepEqual(one, two);
    assert.deepEqual(net, []);
    console.log('capture: deterministic and offline OK');
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
