// Mechanics for the finale on Charming's stage. Same contract as games.js.
import { clamp, lerp, damp, local } from '../../../core/math.js';
import { TUNE as T } from './tune.js';
import { activity, mark, pressed, ease, cursorToWorld, worldToCursor } from './games.js';

const where = (g, t) => { const w = g.where(t); return w.actor ? w.actor.chest : w.prop ? w.prop.center : w.pos; };
// Targets stay reachable even when a narrow screen crops them.
const onScreen = (g, p) => worldToCursor(g, p).map(v => clamp(v, -0.88, 0.88));

// ------------------------------------------------------------------ steer a spotlight and hold it on each target
// {targets:[{at, label, hold, lit(g)}], order (one at a time), aim(pos, s), plane}
export function spotlight(g, o) {
  const list = o.targets.map((t, i) => ({ ...t, i, got: false, v: 0, P: () => where(g, t.at) }));
  const live = () => { const l = list.filter(t => !t.got); return o.order ? l.slice(0, 1) : l; };
  const plane = o.plane || where(g, list[0].at);
  return activity(g, 'spot', o, {
    pointer: true, touch: [], real: true, hint: o.hint || 'Swing the spotlight with {move} or by dragging, and hold it on the mark',
    state: { x: o.from?.[0] ?? 0, y: o.from?.[1] ?? -0.2, r: T.spotRadius, list, live, cur: null, v: 0, col: o.col, scr: t => onScreen(g, t.P()) },
    update(s, dt, i) {
      s.r = (o.r || T.spotRadius) * ease(g) * (i.device === 'touch' ? 1.3 : 1) * (1 + Math.max(0, s.t - 12 * list.length) * 0.05);
      if (i.pointing || g.auto) { s.x = damp(s.x, i.ax, T.spotFollowK, dt); s.y = damp(s.y, i.ay, T.spotFollowK, dt); }
      else { s.x = clamp(s.x + i.mx * T.spotStickK * dt / Math.max(0.7, g.aspect * 0.7) + i.lookX * 2, -0.95, 0.95); s.y = clamp(s.y + i.my * T.spotStickK * dt - i.lookY * 2, -0.9, 0.9); i.ax = s.x; i.ay = s.y; }
      let best = null, bd = 9, bp = null;
      for (const t of live()) { const [x, y] = onScreen(g, t.P()), d = Math.hypot((s.x - x) * 0.5 * g.aspect, (s.y - y) * 0.5); if (d < bd) { bd = d; best = t; bp = [x, y]; } }
      if (best && T.on.assist && !i.pointing && !g.auto && bd < s.r * 1.8) { s.x = damp(s.x, bp[0], 3, dt); s.y = damp(s.y, bp[1], 3, dt); }
      const cur = bd < s.r ? best : null;
      if (cur && cur !== s.cur) g.sfx('tick', { vol: 0.5, rate: 1.3 });
      s.cur = cur;
      for (const t of live()) {
        const hold = g.dur(t.hold || o.hold || T.spotHoldSec, 0.3);
        t.v = clamp(t.v + (t === cur ? dt / hold : -dt * 0.6));
        if (t.v >= 1) { t.got = true; s.cur = null; g.fx('sparkle', { pos: t.P(), scale: 1.5 }); mark(g, { ...o, sfx: o.sfx || 'chime' }, s, true, t.label || o.good || 'Lit!'); t.lit?.(g); }
      }
      s.v = (s.hits + (s.cur ? s.cur.v : 0)) / list.length;
      o.aim?.(s.cur ? s.cur.P() : cursorToWorld(g, s.x, s.y, plane), s);
      if (list.length > 1) g.counter(o.count || 'Lit', s.hits, list.length);
      if (s.hits >= list.length) return clamp(1.25 - s.t / (list.length * 10 + 4), 0.5, 1);
    },
    bot(s, i) { const t = live()[0]; if (!t) return; const [x, y] = onScreen(g, t.P()); i.ax = damp(i.ax, x, 6, g.rdt); i.ay = damp(i.ay, y, 6, g.rdt); },
  });
}

// ------------------------------------------------------------------ gallop on the spot while scenery rolls past
// {body (actor moved by hops), at, yaw, items:[{kind:'hop'|'slash', make(g,h), done(g,h,ok), cue(g)}], scroll(g, d, dt)}
export function parade(g, o) {
  const body = g.actor(o.body) || g.player, c = [...g.where(o.at || body).pos], yaw = o.yaw ?? body.yaw;
  let run = T.paradeLeadM;
  const items = (g.quick ? o.items.slice(0, 2) : o.items).map((it, i) => { if (i) run += (it.gap ?? 1) * T.paradeGapSec * T.paradeSpeedMps; return { ...it, i, d: run, state: 'wait' }; });
  const mode = body.mode; body.stop(); body.mode = 'fixed'; body.yaw = yaw;
  const place = (h, s) => { h.ahead = h.d - s.d; h.pos = local(c, yaw, 0, 0, h.ahead); if (h.obj && h.state !== 'gone') { h.obj.pos = [...h.pos]; h.obj.visible = h.ahead < (o.view || 22); } };
  return activity(g, 'parade', o, {
    touch: ['attack', 'jump'], labels: { attack: o.label || 'Slash', jump: o.jumpLabel || 'Leap' }, hint: o.hint || '{attack} to slash the monsters, {jump} to leap the hurdles',
    state: { flip: worldToCursor(g, local(c, yaw, 0, 0, 5))[0] < worldToCursor(g, c)[0], d: 0, v: T.paradeSpeedMps * 0.5, hop: -1, buf: 0, cool: 0, slow: 0, items, n: items.length, streak: 0, reach: T.paradeSlashM },
    init(s) { for (const h of items) { place(h, s); h.obj = h.make?.(g, h); place(h, s); } },
    update(s, dt, i) {
      const k = ease(g); s.reach = T.paradeSlashM * k;
      s.slow -= dt; s.cool -= dt; s.buf -= dt;
      s.v = damp(s.v, T.paradeSpeedMps * (s.slow > 0 ? 0.55 : 1) / Math.sqrt(k), 3, dt); const dd = s.v * dt; s.d += dd;
      o.scroll?.(g, s.d, dd, s);
      const slash = i.consume('attack') || i.consume('use') || i.consume('heavy');
      if (i.consume('jump') || (i.my > 0.6 && !s.up)) s.buf = T.on.buffer ? T.paradeBufferSec : 0.02;
      s.up = i.my > 0.6;
      if (s.buf > 0 && s.hop < 0) { s.hop = 0; s.buf = 0; g.sfx('jump', { vol: 0.6 }); o.onHop?.(g); }
      if (s.hop >= 0) { s.hop += dt / T.paradeHopSec; if (s.hop >= 1) { s.hop = -1; g.sfx('land', { vol: 0.5 }); g.fx('land_dust', { pos: [...c] }); } }
      const lift = s.hop >= 0 ? Math.sin(s.hop * Math.PI) * T.paradeHopM : 0;
      body.pos = [c[0], c[1] + lift, c[2]]; body.speed = s.v; body.pitch = s.hop >= 0 ? (s.hop - 0.5) * 0.5 : 0;
      const settle = (h, ok, word) => {
        h.state = 'done'; s.streak = ok ? s.streak + 1 : 0;
        if (!ok) { s.slow = 0.6; g.shake(0.3); g.fx('bonk', { pos: body.top }); }
        mark(g, { ...o, sfx: h.kind === 'slash' ? 'swish' : 'whoosh' }, s, ok, word);
        h.done?.(g, h, ok);
      };
      if (slash && s.cool <= 0) {
        s.cool = 0.25; o.onSlash?.(g);
        const h = items.find(h => h.state === 'wait' && h.kind === 'slash' && h.ahead < s.reach + 1 && h.ahead > -0.5);
        if (h) settle(h, true, s.streak > 2 ? `${s.streak + 1} in a row!` : o.good || 'Slain!'); else g.sfx('swish', { vol: 0.4 });
      }
      for (const h of items) {
        place(h, s);
        if (!h.cued && h.ahead < 12) { h.cued = true; h.cue?.(g, h); }
        if (h.state === 'wait') {
          if (h.kind === 'hop' && h.ahead < 0.4) settle(h, lift > 0.35 || (g.quick && g.auto), lift > 0.35 ? o.goodHop || 'Hup!' : 'Tripped!');
          else if (h.kind === 'slash' && h.ahead < -0.5) settle(h, false, 'Missed!');
        }
        if (h.state !== 'gone') h.move?.(g, h, dt);
        if (h.ahead < -14 && h.state !== 'gone') { h.state = 'gone'; h.obj?.remove(); }
      }
      g.counter(o.count || 'Heroics', s.hits, items.length);
      if (items.every(h => h.state !== 'wait') && items[items.length - 1].ahead < -4) return clamp(s.hits / items.length, 0.4, 1);
    },
    bot(s, i) {
      const h = items.find(h => h.state === 'wait'); if (!h) return;
      if (h.kind === 'slash' && h.ahead < s.reach * 0.7) i.tap('attack');
      if (h.kind === 'hop' && s.hop < 0 && h.ahead < s.v * T.paradeHopSec * 0.45) i.tap('jump');
    },
    end() { for (const h of items) if (h.state !== 'gone') h.obj?.remove(); body.pos = [...c]; body.pitch = 0; body.speed = 0; body.mode = mode; },
  });
}

// ------------------------------------------------------------------ leap from one swaying platform to the next
// {pads:[{pos, obj, sway:[dx,dy,dz]}], } The hero starts where they stand. A mistimed leap bounces back.
export function hops(g, o) {
  const p = g.player, pads = o.pads.map((q, i) => ({ ...q, i, base: [...q.pos], at: [...q.pos], ph: i * 1.9 }));
  p.stop(); p.mode = 'fixed';
  let from = [...p.pos];
  return activity(g, 'hops', o, {
    touch: ['jump'], labels: { jump: o.label || 'Leap' }, tap: true, hint: o.hint || 'Press {jump} when the next cloud swings into line',
    state: { k: 0, fly: -1, cool: 0, ready: false, off: 1, pads, win: 0.5 },
    update(s, dt, i) {
      const win = T.hopWindowM * ease(g) * (s.miss >= T.mercyAfterMisses ? 1.5 : 1); s.win = win / T.hopSwayM;
      for (const q of pads) {
        if (q.i < s.k || (q.i === s.k && s.fly >= 0 && s.ok)) { q.at = q.at.map((v, j) => damp(v, q.base[j], 4, dt)); }
        else { const w = Math.sin(s.t * T.hopSwayHz * 6.283 * (q.rate || 1) + q.ph) * T.hopSwayM * (q.amp ?? 1), sw = q.sway || [0, 0, 1]; q.at = q.base.map((v, j) => v + sw[j] * w); q.w = w; }
        q.place?.(q.at, q);
      }
      const q = pads[s.k]; if (!q) return clamp(1 - s.miss * 0.12, 0.5, 1);
      if (s.k > 0 && s.fly < 0) { p.pos = [...pads[s.k - 1].at]; from = [...p.pos]; }
      if (s.fly < 0) {
        s.off = (q.w || 0) / T.hopSwayM; s.ready = Math.abs(q.w || 0) < win;
        p.turn(q.base);
        s.cool -= dt;
        if (pressed(i) && s.cool <= 0) { s.fly = 0; s.ok = s.ready || g.quick; from = [...p.pos]; g.sfx('jump'); p.anim('leap', { dur: T.hopSec }); }
        return;
      }
      s.fly += dt / T.hopSec; const u = clamp(s.fly), to = q.at;
      if (s.ok) {
        p.pos = from.map((v, j) => lerp(v, to[j], u)); p.pos[1] += Math.sin(u * Math.PI) * 1.6;
        if (u >= 1) { s.fly = -1; s.k++; s.cool = 0.3; p.anim('stumble', { dur: 0.5 }); g.sfx('boing', { vol: 0.5, rate: 1 + s.k * 0.08 }); g.fx('smoke_puff', { pos: [...to], scale: 0.6, color: '#ffffff' }); mark(g, o, s, true, o.good || 'Made it!'); q.land?.(g, q); }
      } else {
        // flail halfway and scramble back
        const e = Math.sin(u * Math.PI) * 0.6; p.pos = from.map((v, j) => lerp(v, q.base[j], e)); p.pos[1] += Math.sin(u * Math.PI) * 1.2;
        if (u >= 1) { s.fly = -1; s.cool = 0.3; p.anim('stumble', { dur: 0.5 }); mark(g, o, s, false, o.bad || 'Too far!'); }
      }
      g.counter(o.count || 'Clouds', s.k, pads.length);
    },
    bot(s, i) { if (s.fly < 0 && s.ready && Math.abs(s.off) < s.win * 0.6 && s.t > 0.6) i.tap('jump'); },
  });
}

// ------------------------------------------------------------------ hold the attention of several groups at once
// {groups:[{who, name, all}], dur, onSway(g, i)} Each group's attention drains; address them to win it back.
export function sway(g, o) {
  const acts = ['attack', 'jump', 'heavy'].slice(0, o.groups.length), D = g.dur(o.dur || 10, 1.5);
  const G = o.groups.map((q, i) => ({ ...q, who: g.actor(q.who), v: 0.75 - i * 0.15, rate: T.swayDrainPerSec * (0.8 + i * 0.2) / ease(g), cool: 0 }));
  return activity(g, 'sway', o, {
    touch: acts, labels: Object.fromEntries(acts.map((a, i) => [a, G[i].name])), real: true, hint: o.hint || 'Speak to each group before they lose interest: ' + acts.map(a => `{${a}}`).join(' '),
    state: { G, acts, fill: 0, gust: 2.5 },
    update(s, dt, i) {
      let all = true;
      if ((s.gust -= dt) <= 0) { s.gust = g.rand.range(2, 3.2) * ease(g); const q = g.rand.pick(G); q.v -= 0.25; q.who.anim('shake_head'); g.fx('anger', { actor: q.who }); g.sfx('grunt', { vol: 0.4 }); o.onDoubt?.(g, q); }
      G.forEach((q, k) => {
        q.cool -= dt; q.v = clamp(q.v - q.rate * dt);
        if ((i.consume(acts[k]) || (k === 0 && i.consume('use'))) && q.cool <= 0) {
          q.cool = 0.35; q.v = clamp(q.v + T.swayPerPress); g.player?.turn(q.who); g.player?.anim(['present', 'plead', 'point'][k], { dur: 0.6 });
          g.sfx('note_' + 'abc'[k], { vol: 0.6, rate: 1 + s.fill * 0.3 }); q.who.anim('nod'); g.fx('sparkle', { pos: q.who.top }); o.onSway?.(g, k, q);
        }
        const low = q.v < 0.25; if (low) all = false;
        if (low !== !!q.low) { q.low = low; for (const a of q.all || [q.who]) a.pose(low ? 'fight_idle' : 'listen'); if (low) { g.sfx('boo', { vol: 0.3 }); mark(g, o, s, false, `${q.name} are restless!`); } }
      });
      if (all) s.fill = Math.min(1, s.fill + dt / D);
      const n = Math.floor(s.fill * 3); if (n > (s.n || 0)) { s.n = n; mark(g, { ...o, sfx: 'chime' }, s, true, o.good || 'They are listening!'); }
      if (s.fill >= 1 && (!o.until || o.until() || s.t > D * 3)) return clamp(1 - s.miss * 0.1, 0.5, 1);
    },
    bot(s, i) { const k = G.indexOf([...G].sort((a, b) => a.v - b.v)[0]); if (G[k].v < 0.6 && G[k].cool <= 0) i.tap(acts[k]); },
  });
}
