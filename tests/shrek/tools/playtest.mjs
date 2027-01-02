// Plays chapters the way a first-time player might: damage counts, reactions lag, taps come slowly,
// nobody sprints, and some presses go astray. Finds dead ends, harsh fights and activities that drag.
// node tests/shrek/tools/playtest.mjs [chapter|realm|all] [--skill 0..1] [--level 0..2] [--idle] [--all] [--aspect 0.46]
// --idle touches nothing for 12 s in each activity first, to catch crashes and silent stalls.
import { Game, settle } from '../../../games/shrek/engine/game.js';
import { makeEnv } from '../../../games/shrek/engine/autoplay.js';
import { CHAPTERS } from '../../../games/shrek/engine/chapters.js';
import { loadChapter } from '../../../games/shrek/engine/registry.js';
import { Input } from '../../../games/shrek/engine/input.js';
import { random, clamp, flat, angle, heading } from '../../../games/shrek/engine/math.js';

export async function playtest(id, o = {}) {
  const ch = typeof id === 'string' ? await loadChapter(id) : id;
  const skill = o.skill ?? 0.5, lag = 0.45 - skill * 0.3, tapGap = 0.32 - skill * 0.18, slip = 0.3 * (1 - skill), dt = 1 / 30;
  const R = random(o.seed || 11), g = new Game(makeEnv(), { headless: true, quiet: true, level: o.level ?? 1, seed: o.seed || 11, aspect: o.aspect });
  g.input.assist = o.assist ?? true;
  const out = [], acts = [], where = () => `${ch.id}/${g.scene?.id}`, note = m => { const s = `${where()}: ${m}`; if (!out.includes(s)) out.push(s); };
  const ghost = new Input(), queue = [];
  let lastTap = -1, asked = -1, cur = null, falls = {}, wander = 0, wx = 0, wy = 1, idle = 0, scene = -1, t0 = 0, hurt = 0;
  g.tap = e => { if (e.type === 'hurt' && e.target === g.player) hurt += e.dmg; };
  await g.start(ch, o.scene || 0); await settle();
  let prev = '';
  const close = () => { if (cur) { prev = cur.kind + cur.text; acts.push({ at: cur.at, kind: cur.kind, sec: g.clock - cur.t, text: cur.text, hurt: hurt - cur.hurt, misses: cur.s?.misses ?? cur.s?.hits ?? 0, hp: cur.kind === 'brawl' ? cur.low : 1 }); cur = null; } };

  while (g.state === 'play' || g.state === 'failed') {
    if (g.state === 'failed') {
      close(); note(`failed: ${g.why}`);
      if ((falls[g.index] = (falls[g.index] || 0) + 1) > 2) { note('gave up after three falls'); g.skipScene(); } else g.retry();
      g.input.clear(); queue.length = 0; await settle(); continue;
    }
    if (g.index !== scene) { close(); scene = g.index; t0 = g.clock; queue.length = 0; g.input.clear(); }
    if (o.single && g.index !== (o.scene || 0)) break;
    const I = g.input, j = g.jobs.find(j => j.bot), S = g.ui.game;
    if (cur && cur.j !== j) close();
    if (j && !cur) { ghost.want = {}; queue.length = 0; for (const a in I.held) I.release(a); }
    if (j && !cur) cur = { j, at: where(), kind: S?.kind || j.kind, t: g.clock, text: String(S?.text || g.ui.prompt?.label || g.ui.goal || g.ui.use?.label || '').slice(0, 60), s: S, hurt, low: 1 };
    if (cur && g.player?.maxHp) cur.low = Math.min(cur.low, g.player.hp / g.player.maxHp);
    const age = cur ? g.clock - cur.t : 0;
    if (age > 120) { note(`stuck in ${cur.kind} "${cur.text}"`); close(); g.input.clear(); g.skipScene(); await settle(); continue; }
    if (g.clock - t0 > (o.idle ? 1800 : 900)) { note('scene never ends'); close(); g.skipScene(); await settle(); continue; }

    if (g.cine) { if (o.skip !== false) g.skip(); I.x = I.y = 0; }
    else if (!j) { I.x = I.y = 0; idle += dt; if (idle > 60) { note(`nothing to do for a minute (${g.jobs.map(j => j.kind).join(',')})`); idle = 0; g.skipScene(); await settle(); continue; } }
    else {
      idle = 0;
      const again = (cur.kind + cur.text) === prev, wait = o.idle && !again && j.kind !== 'brawl' ? 12 : lag;
      if (age < wait) { I.x = I.y = 0; }
      else if (j.kind === 'brawl') fight(g, I, R, skill, tapGap);
      else {
        // Ask the autopilot, then blur its answer.
        ghost.held = { ...(ghost.want || {}) }; ghost.hit = {}; ghost.up = {}; ghost.x = ghost.y = 0; ghost.pick = -1; ghost.cx = I.cx; ghost.cy = I.cy; ghost.assist = I.assist;
        const keep = g.input; g.input = ghost;
        try { for (const k of [...g.jobs]) k.bot?.(ghost, k); } finally { g.input = keep; }
        ghost.want = { ...ghost.held };
        let taps = Object.keys(ghost.hit).filter(a => ghost.hit[a] && !ghost.held[a]);
        if (taps.length && S) { if (g.clock - asked < tapGap) taps = []; else asked = g.clock; }
        // Timed presses are anticipated; only reactions lag.
        if (S) for (const a of taps) if (R() > slip) { lastTap = g.clock; I.tap(a); }
        if (ghost.pick >= 0 && age > 1) I.pick = Math.floor(R() * (g.ui.choice?.items.length || 1));
        const moved = Math.hypot(ghost.cx - I.cx, ghost.cy - I.cy);
        if (moved > 1e-4) { const k = Math.min(1, 1.2 * dt / moved); I.cx += (ghost.cx - I.cx) * k; I.cy += (ghost.cy - I.cy) * k; }
        if (S) {
          const M = S.cursor?.marks; if (M?.length && S.t > 2 && M.every(m => Math.abs(m[0]) > 1.05 || Math.abs(m[1]) > 1.05)) { if ((cur.off = (cur.off || 0) + dt) > 2) note(`every target is off screen in "${cur.text}"`); }
          queue.push({ t: g.clock + (S.kind === 'charge' || S.kind === 'pour' ? 0.08 : lag * 0.6), x: ghost.x, y: ghost.y, held: { ...ghost.held } });
          while (queue.length && queue[0].t <= g.clock) {
            const q = queue.shift(); I.x = q.x; I.y = q.y;
            for (const a in q.held) { if (q.held[a] && !I.held[a]) I.press(a); else if (!q.held[a] && I.held[a]) I.release(a); }
          }
          // A player who sees no progress tries the button anyway.
          if (age > 25 && g.clock - lastTap > 3 && g.clock - asked > 3 && g.ui.buttons?.length && !Object.values(I.held).some(Boolean)) { lastTap = g.clock; I.tap(g.ui.buttons[0]); }
        } else {
          queue.length = 0;
          if ((wander -= dt) <= 0) { wander = 0.5 + R(); const a = (R() - 0.5) * (1 - skill) * 1.2; wx = Math.sin(a); wy = Math.cos(a); }
          let x = ghost.x * wy - ghost.y * wx, y = ghost.y * wy + ghost.x * wx;
          if (g.cam.stroll.guided) { x = 0; y = Math.hypot(ghost.x, ghost.y) > 0.2 ? 1 : 0; }
          I.x = clamp(x, -1, 1); I.y = clamp(y, -1, 1); I.held.run = skill > 0.7 && !!ghost.held.run;
          if (j.kind === 'prompt') for (const a in ghost.held) if (ghost.held[a]) I.press(a);
          for (const a of taps) if (g.clock - lastTap > (j.kind === 'prompt' ? 0.2 : 0.5)) { lastTap = g.clock; I.tap(a); }
        }
      }
    }
    g.step(dt); await settle();
  }
  close();
  if (g.state === 'error') note(`crashed: ${g.error?.stack || g.error}`);
  for (const w of g.warnings) out.push(`${ch.id}: ${w}`);
  return { id: ch.id, state: g.state, out, acts, time: g.clock };
}

// Mashes the light attack, wanders toward the nearest foe and rarely dodges.
function fight(g, I, R, skill, gap) {
  const p = g.player, S = g.sys; I.x = I.y = 0; if (!p?.f) return;
  const t = S.foes(p).sort((a, b) => flat(a.pos, p.pos) - flat(b.pos, p.pos))[0]; if (!t) return;
  const d = flat(p.pos, t.pos);
  I.lookX = -angle(heading(p.pos, t.pos) - g.cam.yaw) * 0.05;
  if (d - t.r > S.style.reach * 0.8) g.steerTo((t.pos[0] - p.pos[0]) / d, (t.pos[2] - p.pos[2]) / d);
  if ((S._next || 0) > g.clock) return;
  S._next = g.clock + gap * (0.8 + R() * 0.8);
  const threat = S.foes(p).find(f => f.f.st === 'windup' && f.f.t > f.f.dur * 0.6 && flat(f.pos, p.pos) < 3);
  if (threat && R() < skill * 0.6) I.tap('dodge');
  else if (d - t.r < S.style.reach * 1.3) { const r = R(); I.tap(S.spirit >= 1 && r < 0.3 ? 'heavy' : r < 0.12 ? 'heavy' : r < 0.15 && skill > 0.4 ? 'roar' : r < 0.18 ? 'grab' : 'hit'); }
}

if (process.argv[1] === import.meta.filename) {
  const a = process.argv.slice(2), val = (k, d) => (a.includes(k) ? +a[a.indexOf(k) + 1] : d), sel = a[0] && !a[0].startsWith('--') ? a[0] : 'all';
  let bad = 0;
  for (const c of CHAPTERS.filter(c => sel === 'all' || c.realm === sel || sel.split(',').includes(c.id))) {
    const r = await playtest(c.id, { skill: val('--skill', 0.5), level: val('--level', 1), idle: a.includes('--idle'), seed: val('--seed', 11), aspect: val('--aspect', 16 / 9) });
    console.log(`${c.id}: ${r.state} in ${r.time.toFixed(0)} s`);
    for (const m of r.out) { console.log('  ! ' + m); bad++; }
    for (const x of r.acts) {
      const slow = x.sec > (x.kind === 'brawl' ? 120 : x.kind === 'rhythm' ? 60 : /reach|use|pursue|collect|errand/.test(x.kind) ? 45 : 30);
      if (slow || a.includes('--all') || x.kind === 'brawl') console.log(`  ${slow ? '~' : ' '} ${x.at} ${x.kind} ${x.sec.toFixed(0)} s${x.kind === 'brawl' ? `, lowest health ${Math.round(x.hp * 100)}%` : ''} ${x.text}`);
    }
  }
  process.exit(bad ? 1 : 0);
}
