// Investigation: searching, inspecting, deducing and bluffing.
import { P, ease, begin, done, lose, good, bad, actor, rr, ring, ptr } from './kit.js';
import { clamp, flat } from '../core/math.js';
import { PEOPLE, nameOf } from '../core/catalog.js';

const MOVE = { phil: 'look_around', stu: 'adjust_glasses', alan: 'sniff', doug: 'think' };
const LINE = { phil: 'Something here is worth a look', stu: 'The details stand out', alan: 'A hunch tingles', doug: 'Take stock of the room' };

// The knack outside and inside searches: reveals hidden things and points the way.
export function knack(g, a) {
  g.knackWait = P.searchCooldownSec; g.pulse = P.searchPulseSec;
  const col = PEOPLE[a.who]?.color || '#ffd27a';
  g.sound('knack'); g.emit('pulse', { pos: [...a.pos], color: col, r: P.searchPulseM });
  a.play(MOVE[a.who] || 'look_around', { upper: true });
  let fresh = 0;
  for (const p of g.secret || []) if (!g.ui.pins.includes(p) && (!p.need || p.need === a.who || flat(a.pos, g.where(p.at).pos) < 8)) { g.ui.pins.push(p); fresh++; }
  const pins = g.ui.pins.filter(p => !p.photo).sort((p, q) => a.distTo(p.at) - a.distTo(q.at));
  const near = pins.find(p => !p.need || p.need === a.who) || pins[0];
  const locked = (g.secret || []).find(p => !g.ui.pins.includes(p) && p.need);
  if (near) {
    a.watch(near.at); g.after(1.6, () => { if (!a.gone) a.watch(null); });
    g.emit('trail', { from: a, to: near.at, color: col });
    g.note(near.need && near.need !== a.who ? `${nameOf(near.need)} should look at that` : fresh ? 'You spotted something' : LINE[a.who] || 'Over there', 2.2);
  } else if (locked) g.note(`${nameOf(locked.need)} might notice something here`, 2.4);
  else g.note('Nothing else catches your eye', 1.6);
  return true;
}

export async function search(g, spec) {
  const items = spec.items || {};
  if (!Object.keys(items).length) return done(g, 1, { found: 0 });
  const hidden = Object.values(items).some(i => i.hidden);
  const t0 = g.clock; let pulses = 0;
  if (spec.hint || hidden || !g.taughtKnack) { g.hint(spec.hint || '{clue} to use your knack and reveal clues', 6); g.taughtKnack = true; }
  const off = g.on('knack', () => pulses++);
  // Hidden required items surface on their own after a while, so nobody is stuck.
  const late = g.every(() => { if (g.clock - t0 > (spec.revealAfter || 40)) for (const p of g.secret || []) if (!p.extra && !g.ui.pins.includes(p)) g.ui.pins.push(p); });
  const n = await g.gather(items, { text: spec.text || 'Look for clues', count: spec.count, hint: spec.lateHint || 'Try {clue} to look closer', onEach: spec.onEach, onShared: spec.onShared, share: spec.share });
  off(); late(); g.ui.hint = '';
  const par = spec.par || 25 + n * 15;
  return done(g, clamp(1.15 - (g.clock - t0) / (par * 3), 0.5, 1), { found: n, pulses });
}

// Where the inspected object sits on screen, in pixels.
export function frameOf(w, h) {
  const tall = h > w, bw = tall ? w * 0.86 : Math.min(w * 0.56, h * 0.62 * 1.5), bh = bw / 1.5;
  return { x: (w - bw) / 2, y: tall ? h * 0.3 : h * 0.16, w: bw, h: bh };
}

export async function inspect(g, spec) {
  const spots = (spec.spots || []).map((s, i, all) => ({ x: 0.25 + 0.5 * ((i * 0.618 + 0.2) % 1), y: 0.3 + 0.4 * (all.length > 1 ? i / (all.length - 1) : 0.5), ...s, found: false }));
  const title = spec.title || 'Take a closer look';
  if (!spots.length) { g.card({ title, text: spec.text || '', kind: 'inspect', art: spec.art, paint: spec.paint }); await g.use(null, 'Done'); g.card(null); return done(g, 1); }
  const end = begin(g, { text: spec.goal || `Examine: ${title}` }, '', spec.hint || 'Look around the evidence and {use} on anything odd');
  let misses = 0; const st = { cx: 0.5, cy: 0.5, idle: 0 }; let sheet = null;
  // Lettering painted on the evidence belongs to the object, like a sign in the world.
  const painted = (w, h) => {
    if (typeof document === 'undefined') return null;
    if (!sheet || sheet.w !== w) { const k = Math.min(2, globalThis.devicePixelRatio || 1), cv = document.createElement('canvas'); cv.width = Math.ceil(w * k); cv.height = Math.ceil(h * k); const x = cv.getContext('2d'); x.scale(k, k); spec.paint(x, w, h); sheet = { w, cv }; }
    return sheet.cv;
  };
  g.emit('inspect', { on: true, model: spec.model, title });
  while (spots.some(s => !s.found)) {
    const left = spots.filter(s => !s.found);
    const got = await g.minigame({
      kind: 'inspect', labels: { use: 'Look', alt: 'Hint' }, buttons: ['use', 'alt'], pointer: true,
      state: { ...st, spots, spec, shake: 0, aspect: g.aspect, objectText: !!spec.paint },
      step(s, dt, g, inp) {
        s.idle += dt; s.shake = Math.max(0, s.shake - dt * 3);
        s.cx = clamp(s.cx + inp.x * P.inspectCursorSpeed * dt); s.cy = clamp(s.cy - inp.y * P.inspectCursorSpeed * 1.4 * dt);
        const R = P.inspectRadius * ease(g, spec, misses), d = o => Math.hypot(o.x - s.cx, (o.y - s.cy) / 1.5);
        let press = inp.take('use');
        if (inp.point) {
          const w = s.w || 1280, h = s.h || w / g.aspect, f = frameOf(w, h), p = ptr(inp.point);
          const x = (p.x * w - f.x) / f.w, y = (p.y * h - f.y) / f.h;
          if (x > -0.05 && x < 1.05 && y > -0.05 && y < 1.05) { s.cx = clamp(x); s.cy = clamp(y); press = true; }
        }
        const near = left.reduce((a, b) => (d(b) < d(a) ? b : a));
        s.heat = clamp(1 - d(near) / 0.45);
        if (!press && Math.hypot(inp.x, inp.y) < 0.1 && d(near) < P.inspectSnap * 0.6) { s.cx += (near.x - s.cx) * Math.min(1, dt * 4); s.cy += (near.y - s.cy) * Math.min(1, dt * 4); }
        if (inp.take('alt') || inp.take('clue')) { s.idle = 99; g.sound('knack'); }
        if (press) {
          if (d(near) <= R) { Object.assign(st, { cx: near.x, cy: near.y, idle: 0 }); return near; }
          misses++; s.shake = 1; g.sound('ui_no'); if (misses % 3 === 0) s.idle = Math.max(s.idle, 6);
        }
      },
      bot(s, inp) { const o = left[0]; if (g.quick || Math.hypot(o.x - s.cx, o.y - s.cy) < 0.05) { s.cx = o.x; s.cy = o.y; if (s.t > (g.quick ? 0 : 0.5)) inp.tap('use'); } else { inp.x = clamp((o.x - s.cx) * 6, -1, 1); inp.y = clamp((s.cy - o.y) * 6, -1, 1); } },
      draw(c, w, h, s, ui) {
        s.w = w; s.h = h;
        const f = frameOf(w, h), x = f.x + Math.sin(s.t * 60) * s.shake * 6;
        c.fillStyle = 'rgba(10,7,5,.55)'; c.fillRect(0, 0, w, h);
        rr(c, x - 8, f.y - 8, f.w + 16, f.h + 16, 10, '#efe6d2', 'rgba(0,0,0,.4)', 2);
        c.save(); c.beginPath(); c.rect(x, f.y, f.w, f.h); c.clip();
        const img = image(spec.art, g);
        if (img) { const k = Math.max(f.w / img.width, f.h / img.height); c.drawImage(img, x + (f.w - img.width * k) / 2, f.y + (f.h - img.height * k) / 2, img.width * k, img.height * k); }
        else if (spec.paint) { const cv = painted(f.w, f.h); if (cv) c.drawImage(cv, x, f.y, f.w, f.h); else { c.translate(x, f.y); c.object = true; spec.paint(c, f.w, f.h); c.object = false; } }
        else paper(c, x, f.y, f.w, f.h, spots);
        c.restore();
        for (const o of spots) {
          const ox = x + o.x * f.w, oy = f.y + o.y * f.h;
          if (o.found) { ring(c, ox, oy, 13, '#fff', 2, '#2f9e6e'); c.beginPath(); c.moveTo(ox - 6, oy); c.lineTo(ox - 1, oy + 5); c.lineTo(ox + 7, oy - 5); c.strokeStyle = '#fff'; c.lineWidth = 3; c.stroke(); }
          else if (s.idle > 8 || g.easy || o.show) ring(c, ox, oy, 16 + Math.sin(s.t * 5) * 5, ui.ink.gold, 3);
        }
        const cx = x + s.cx * f.w, cy = f.y + s.cy * f.h, r = 26 - (s.heat || 0) * 10;
        ring(c, cx, cy, r, 'rgba(0,0,0,.5)', 6); ring(c, cx, cy, r, s.heat > 0.7 ? ui.ink.gold : '#fff', 3);
        c.beginPath(); c.moveTo(cx + r * 0.7, cy + r * 0.7); c.lineTo(cx + r * 1.4, cy + r * 1.4); c.lineWidth = 6; c.stroke();
        const found = spots.filter(o => o.found).length;
        ui.text(ui.tall ? 'bottom' : 'left', `${found} of ${spots.length} found`, { color: ui.ink.gold });
        if (!ui.tall) for (const o of spots) if (o.found) ui.text('left', o.label, { size: 0.85 });
      },
    });
    got.found = true; good(g, false); g.sound('found');
    g.card({ title: got.label, text: got.text || '', kind: 'clue' });
    if (!got.text) { g.card(null); g.note(got.label, 2.2); }
    if (got.clue) g.clue(got.clue);
    if (got.line) await say(g, got.line); else if (got.run) await got.run(g); else await g.wait(g.quick ? 0.02 : got.text ? 1.6 : 0.6);
    g.card(null);
  }
  g.emit('inspect', { on: false }); end();
  return done(g, 1 - misses * 0.08, { misses });
}
const say = (g, id) => (g.lines[id] ? g.say(id) : g.talk(id));
const imgs = {};
function image(path, g) {
  if (!path || typeof Image === 'undefined') return null;
  let im = imgs[path]; if (!im) { im = imgs[path] = new Image(); im.src = g.artUrl ? g.artUrl(path) : path; }
  return im.complete && im.naturalWidth ? im : null;
}
function paper(c, x, y, w, h, spots) {
  c.fillStyle = '#e9dfc8'; c.fillRect(x, y, w, h);
  c.fillStyle = 'rgba(90,70,40,.18)'; for (let i = 0; i < 9; i++) c.fillRect(x + w * 0.08, y + h * (0.14 + i * 0.09), w * (0.5 + ((i * 37) % 30) / 100), h * 0.025);
  for (const o of spots) { c.fillStyle = 'rgba(120,60,30,.35)'; c.beginPath(); c.arc(x + o.x * w, y + o.y * h, h * 0.06, 0, 7); c.fill(); }
}

// ---------------------------------------------------------------- deduce
export async function deduce(g, spec) {
  let miss = 0;
  g.sound('paper');
  if (spec.rounds) {
    for (const [n, r] of spec.rounds.entries()) {
      const tried = new Set();
      if (r.ask) await say(g, r.ask);
      for (;;) {
        const i = await g.menu(r.options.map((o, i) => ({ text: o.text || o, tag: o.tag, who: o.need, off: tried.has(i) })), { title: r.q, kind: 'deduce', auto: r.answer });
        if (i === r.answer) break;
        tried.add(i); miss++; bad(g); g.me?.play('shake_head', { upper: true });
        const wrong = r.options[i].line || r.wrong; if (wrong) await say(g, wrong); else g.note(r.options[i].why || 'That doesn’t add up', 1.8);
      }
      good(g, !tried.size); g.sound('sting_reveal', { vol: 0.5 }); g.me?.play('point', { upper: true });
      if (r.clue) g.clue(r.clue);
      if (r.right) await say(g, r.right);
      spec.onEach?.(g, n);
    }
    return done(g, 1 - miss * 0.2, { misses: miss });
  }
  const events = spec.events || []; if (!events.length) return done(g, 1, { misses: 0 });
  const placed = []; let wrongHere = 0;
  const shuffled = g.rand.shuffle(events); if (events.length > 1 && shuffled.every((e, i) => e === events[i])) shuffled.reverse();
  const board = (c, w, h) => {
    c.fillStyle = '#2a1d14'; c.fillRect(0, 0, w, h); c.fillStyle = '#c9a36a'; c.fillRect(14, h / 2 - 1, w - 28, 2);
    events.forEach((e, i) => {
      const x = 24 + (w - 48) * (events.length > 1 ? i / (events.length - 1) : 0.5), on = i < placed.length, y = h / 2 + (i % 2 ? 34 : -34);
      c.fillStyle = on ? '#f2c14e' : '#6b5a48'; c.fillRect(x - 1, Math.min(y, h / 2), 2, 34); c.beginPath(); c.arc(x, h / 2, 6, 0, 7); c.fill();
      c.font = '700 15px Barlow, Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = on ? '#fbf3e4' : '#8a7a68';
      c.fillText(on ? e.time || String(i + 1) : '?', x, y + (i % 2 ? 12 : -12), 80);
    });
  };
  while (placed.length < events.length) {
    const want = events[placed.length], left = shuffled.filter(e => !placed.includes(e));
    g.card({ title: spec.text || 'The night so far', text: placed.length ? placed.map(e => `${e.time ? e.time + ' ' : ''}${e.short || e.text}`).slice(-3).join(' → ') : 'Start with the earliest thing anyone remembers.', kind: 'deduce', paint: board });
    let pick = left[0];
    if (left.length > 1) {
      const i = await g.menu(left.map(e => ({ text: e.text, tag: wrongHere >= 2 || spec.showTimes ? e.time : '' })), { title: placed.length ? 'What happened next?' : 'What happened first?', kind: 'deduce', auto: left.indexOf(want) });
      pick = left[i];
    }
    if (pick !== want) { miss++; wrongHere++; bad(g); if (pick.wrong || spec.wrong) await say(g, pick.wrong || spec.wrong); else g.note('Not yet. Something came before that.', 1.8); continue; }
    placed.push(want); wrongHere = 0; g.sound('clue', { rate: 1 + placed.length * 0.08 });
    if (want.clue) g.clue(want.clue);
    if (want.line) await say(g, want.line);
  }
  g.card({ title: spec.text || 'The night so far', text: 'It all lines up.', kind: 'deduce', paint: board });
  await g.wait(g.quick ? 0.02 : 1); g.card(null);
  return done(g, 1 - miss * 0.15, { misses: miss });
}

// ---------------------------------------------------------------- bluff
export async function bluff(g, spec) {
  const label = spec.label || 'Suspicion', other = actor(g, spec.with);
  let heat = spec.start ?? 0.3, peak = heat, slips = 0;
  const show = () => g.meter('heat', label, heat, { bad: true, text: heat > 0.75 ? '▲ high' : heat > 0.45 ? '■ rising' : '● low' });
  show();
  const rounds = spec.rounds || [];
  for (const [n, r] of rounds.entries()) {
    if (r.ask) await say(g, r.ask);
    const opts = r.options.filter(o => !o.need || !o.only || g.party.some(p => p.who === o.need) || g.me?.who === o.need);
    const best = opts.reduce((b, o, i) => ((o.heat || 0) < (opts[b].heat || 0) ? i : b), 0);
    const worst = opts.reduce((b, o, i) => ((o.heat || 0) > (opts[b].heat || 0) ? i : b), 0);
    const limit = (r.limit ?? spec.limit) ? (r.limit ?? spec.limit) * ease(g, spec) : 0;
    const i = await g.choose(opts.map((o, i) => ({ line: o.line, text: o.text, need: o.need, value: i, tag: o.tag })), { title: r.q || spec.title, limit, auto: best, timeout: r.timeout ?? worst, kind: 'bluff' });
    const o = opts[i];
    let d = (o.heat || 0) * P.bluffHeatScale;
    if (d > 0) { d /= ease(g, spec); slips++; g.sound('heartbeat'); g.shake(0.15); other?.emote('confused', 0.8); }
    else if (d < 0) { good(g, i === best); other?.emote('smile', 0.6); }
    const from = heat; heat = clamp(heat + d); peak = Math.max(peak, heat);
    g.tween(0.5, u => g.meter('heat', label, from + (heat - from) * u, { bad: true }), 'out').then(show);
    if (o.key) g.memo[o.key] = o.value ?? true;
    if (o.reply) await say(g, o.reply);
    if (o.run) await o.run(g);
    other?.emote('neutral');
    if (heat >= 1) {
      if (spec.strict || spec.noFail) { g.meter('heat', null); return lose(g, spec, spec.fail || `${other?.name || 'They'} stopped believing you.`, { heat }); }
      if (spec.recover) await say(g, spec.recover); else g.note('That was close. Keep it together.', 2.2);
      heat = 0.7; show();
    }
    spec.onEach?.(g, n, heat);
  }
  g.meter('heat', null);
  return done(g, clamp(1 - heat * 0.7 - slips * 0.1 + 0.15), { heat, peak, slips });
}
