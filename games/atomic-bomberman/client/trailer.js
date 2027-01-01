// Deterministic capture hook for ?trailer=1. No clock, audio, storage or network.
import { ARENAS, idx, N, EMPTY } from '../core/arenas.js';
import { createMatch, stepMatch, give, ITEM, placeBomb, launch, kill, infect } from '../core/sim.js';
import { think } from '../core/bots.js';
import { T } from '../core/tuning.js';
import { loadBg, COLORS, bomberSheet, drawFrame, drawProp } from './art.js';

export async function startTrailer(api) {
  const { S, view, director, setMatch, show, tick, layout, roster, prefs } = api;
  await Promise.all(ARENAS.map(a => loadBg(a.id)));
  const log = [];
  let clock = 0, script = null, card = null;
  const origEvent = director.event;
  director.event = (m, e) => { log.push({ t: +clock.toFixed(4), e: e.slice() }); origEvent(m, e); };
  const $ = id => document.getElementById(id);

  function scene({ arena = 0, seed = 1, players = 10, scheme = 0, level = 2, warmup = 0, kit = [], me = 0, hud = true, tags = false, roundSec = 120, intro = false, clear = 0, names } = {}) {
    const a = typeof arena === 'string' ? ARENAS.findIndex(x => x.id === arena) : arena;
    const list = roster(players, 0, level, 0);
    list.forEach((p, i) => { if (names?.[i]) p.name = names[i]; });
    const m = createMatch({ seed, rules: { arena: a, scheme, wins: 3, roundSec, level, shuffle: false }, players: list });
    const g = m.g;
    if (clear) for (let c = 0; c < N; c++) if (g.tiles[c] === 2 && g.rand() < clear) { g.tiles[c] = EMPTY; if (g.hidden[c] && g.rand() < 0.5) g.items[c] = g.hidden[c]; g.hidden[c] = 0; }
    for (const p of g.players) for (const k of kit) give(g, p, ITEM[k], true);
    if (!intro) { m.phase = 'play'; for (let i = 0; i < warmup * 60; i++) stepMatch(m, 1 / 60, think); }
    g.events.length = 0; m.events.length = 0;
    S.mode = 'solo'; S.online = false; S.paused = false; S.noScores = true; S.timeScale = 1;
    script = null; card = null; view.cam = null; view.overlay = null;
    setMatch(m, me >= 0 ? [me] : []);
    view.showTags = tags;
    show('play');
    $('hud').hidden = !hud;
    S.trailerRect = hud ? { x: 0, y: 64, w: innerWidth, h: innerHeight - 100 } : { x: 0, y: 0, w: innerWidth, h: innerHeight };
    layout();
    view.banner = null;
    if (intro) director.round(m);
    draw();
    return state();
  }
  function draw() { view.draw(1); api.drawChamp(); }
  // Slow motion runs the rules on shorter steps so every frame moves.
  function advance(dt) {
    const k = S.timeScale ?? 1;
    if (k === 1) { tick(dt); return; }
    if (k <= 0) return;
    const n = Math.ceil(k - 1e-9), h = (dt * k) / n;
    for (let i = 0; i < n; i++) tick(1 / T.stepHz, h, dt * Math.max(k, 0.15) / n);
  }
  function step(dt = 1 / 60, n = 1) {
    for (let i = 0; i < n; i++) {
      clock += dt;
      if (script) script(S.match.g, clock, ctl);
      if (card) card.t += dt;
      advance(dt);
    }
    draw();
    return state();
  }
  const G = () => S.match.g;
  const ctl = {
    get g() { return G(); }, get m() { return S.match; }, view, prefs, director, S, api,
    manual(i, on = true) { const p = G().players[i]; p.r.bot = !on; p.auto = false; p.speedFactor = 1; Object.assign(p.input, { dir: -1, alt: -1, bomb: false, act: false, hold: false }); return p; },
    place(i, x, y, face = 2) { const p = G().players[i]; p.x = p.px = x; p.y = p.py = y; p.face = face; return p; },
    input(i, o) { Object.assign(G().players[i].input, o); },
    give(i, ...ks) { for (const k of ks) give(G(), G().players[i], ITEM[k], true); },
    bomb(i, x, y, fuse, range) { const b = placeBomb(G(), G().players[i], idx(x, y)); if (fuse !== undefined) b.fuse = fuse; if (range) b.range = range; return b; },
    clear(x0 = 0, y0 = 0, x1 = 14, y1 = 10) { const g = G(); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const c = idx(x, y); if (g.tiles[c] === 2) g.tiles[c] = EMPTY; g.items[c] = 0; g.hidden[c] = 0; } },
    tile(x, y, t, item) { const g = G(), c = idx(x, y); g.tiles[c] = t; g.hidden[c] = item && t === 2 ? ITEM[item] : 0; g.items[c] = item && t === 0 ? ITEM[item] : 0; },
    kill(i, by = -1, style) { const p = G().players[i]; kill(G(), p, by); if (style !== undefined) { p.deathStyle = style; G().events.findLast(e => e[0] === 'die')[3] = style; } },
    infect(i, name) { infect(G(), G().players[i], 1, name); },
    hurry(skip = 0) { const g = G(); g.clock = Math.min(T.hurrySec, g.rules.roundSec * 0.6) + 0.01; for (let i = 0; i < skip * 60; i++) stepMatch(S.match, 1 / 60, think); if (skip) g.events.length = 0; },
    launch: (b, d, cells) => launch(G(), b, d, cells),
    think,
  };
  function state() {
    const g = G();
    return { time: clock, t: g.t, phase: S.match.phase, arena: g.theme.id, bombs: g.bombs.length, winner: g.winner,
      players: g.players.map(p => ({ x: +p.x.toFixed(2), y: +p.y.toFixed(2), state: p.state })) };
  }

  // Title card drawn over the live scene.
  function titleCard({ sub = 'labs.ghuntley.com/games/atomic-bomberman', tag = 'Ten bombers. One arena. No mercy.' } = {}) {
    card = { t: 0 };
    $('hud').hidden = true;
    view.overlay = (ctx) => {
      const w = view.w, h = view.h, t = card.t, u = h / 1080;
      const k = Math.min(1, t / 0.5);
      ctx.fillStyle = `rgba(18,6,40,${0.72 * k})`; ctx.fillRect(0, 0, w, h);
      ctx.save(); ctx.translate(w / 2, h * 0.42); ctx.rotate(t * 0.25);
      ctx.globalAlpha = 0.16 * k; ctx.fillStyle = '#ffb030';
      for (let i = 0; i < 16; i++) { ctx.rotate(Math.PI / 8); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(w, -w * 0.09); ctx.lineTo(w, w * 0.09); ctx.fill(); }
      ctx.restore();
      const slam = (d) => { const q = Math.max(0, Math.min(1, (t - d) / 0.35)); const c = 1.7; return { a: Math.min(1, q * 3), s: q <= 0 ? 0 : 1 + (c + 1) * (q - 1) ** 3 + c * (q - 1) ** 2 }; };
      const word = (txt, y, size, cols, d) => {
        const { a, s } = slam(d); if (!s) return;
        ctx.save(); ctx.translate(w / 2, y); ctx.rotate(-0.06); ctx.scale(s * (1 + Math.sin(t * 3) * 0.01), s * (1 + Math.sin(t * 3) * 0.01)); ctx.globalAlpha = a;
        ctx.font = `${size}px Titan`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
        ctx.lineWidth = size * 0.22; ctx.strokeStyle = '#1a0f2e';
        for (let i = 6; i >= 0; i--) ctx.strokeText(txt, 0, i * size * 0.022);
        ctx.lineWidth = size * 0.06; ctx.strokeStyle = '#fff'; ctx.strokeText(txt, 0, 0);
        const gr = ctx.createLinearGradient(0, -size * 0.45, 0, size * 0.45);
        cols.forEach((c, i) => gr.addColorStop([0, 0.48, 0.52, 1][i], c));
        ctx.fillStyle = gr; ctx.fillText(txt, 0, 0); ctx.restore();
      };
      word('ATOMIC', h * 0.27, 230 * u, ['#fffbd0', '#ffd23a', '#ff8a1a', '#ffcf3a'], 0.1);
      word('BOMBERMAN', h * 0.47, 190 * u, ['#ffe0d0', '#ff6a3a', '#d81e2a', '#ff7a4a'], 0.3);
      const f = slam(0.7);
      if (f.s) { ctx.globalAlpha = f.a; view.label(tag, w / 2, h * 0.64 + (1 - f.s) * 40, 54 * u, '#fff'); }
      const f2 = slam(1.0);
      if (f2.s) { ctx.globalAlpha = f2.a; view.label(sub, w / 2, h * 0.72, 38 * u, '#7dff9a'); }
      ctx.globalAlpha = 1;
      for (let i = 0; i < 10; i++) {
        const q = slam(0.5 + i * 0.06); if (!q.s) continue;
        const x = w / 2 + (i - 4.5) * 150 * u;
        drawFrame(ctx, bomberSheet(COLORS[i].hex), 'cheer' + [0, 1, 2, 3, 2, 1][(Math.floor(t * 9) + i * 2) % 6], x, h * 0.97 + (1 - q.s) * 200 * u, 2.1 * u);
      }
      const b = slam(0.4);
      if (b.s) for (const sx of [-1, 1]) { ctx.save(); ctx.translate(w / 2 + sx * 640 * u, h * 0.25); ctx.rotate(sx * 0.3 + Math.sin(t * 8) * 0.08); ctx.scale(b.s, b.s); drawProp(ctx, 'bomb_normal', 0, 0, 260 * u); ctx.restore(); }
    };
    draw();
  }

  window.__TRAILER__ = {
    scene, step, state, ctl, titleCard, draw,
    camera(x, y, zoom = 1, rot = 0) { view.cam = x === null ? null : { x, y, zoom, rot }; },
    speed(s) { S.timeScale = s; },
    script(fn) { script = fn; },
    banner: (...a) => view.showBanner(...a),
    caption(text) { const c = $('caption'); c.textContent = text ?? ''; c.hidden = !text; },
    events() { return log.splice(0); },
    scores() { S.noScores = false; api.showScores(); draw(); },
    arenas: ARENAS.map(a => a.id),
  };
  scene({ arena: 0, seed: 7, warmup: 6, scheme: 2 });
}
