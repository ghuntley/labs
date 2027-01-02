// On foot with something to hide or something to find: sneak, search, stash and herd. See README.md.
import { clamp, damp, lerp, wrap, turn, v3 } from '../core/util.js';
import { FEEL, hpBar, activity, done, lose, isSoft, use, temp, dressed, actor, sweep, say, has, cue, later, hold, win, ease, stop, refuse, toast, quip, crowd, hint, flub, bonus, mood, strike, gate, streakRate, keep, nav, push, flat, yawTo, open, walkCam, walkCamEnd, onFloor, scatter, roomSize, prompt, clock, foeBark, isTouch, bag } from './util.js';

const nearest = (list, p, at = q => q.p) => { let best = null, bd = 1e9; for (const q of list) { const d = flat(at(q), p); if (d < bd) { bd = d; best = q; } } return best; };
const mid = (g, t, h = 0.5) => { if (t.isActor) return t.chest; const p = g.pos(t); return v3(p.x, p.y + h, p.z); };
const pt = p => v3(p.x, p.y, p.z);

// ------------------------------------------------------------ sneak
const N = FEEL.sneak;
const INNOCENT = ['look', 'crossed', 'hips', 'think', 'attention'];
const SHRUGS = ['Must have been the wind.', 'Probably just the catering crew.', 'I need more coffee.', 'Nothing. As usual.'];
const BUSTED = ['Back to your mark!', 'Nobody saw that. Officially.', 'Take two. Less suspicious this time.'];

export const sneak = activity({
  id: 'sneak', control: 'walk', buttons: { b: 'Act natural' }, stick: true, hint: 'Stay out of sight.',
  presets: {
    disguise: { style: 'disguise', freeze: true, pose: 'swagger', freezeLabel: 'Act bored', caught: 'reset' },
    stealth: { style: 'stealth', distract: true, caught: 'reset' },
    pinch: { style: 'stealth', distract: true, takedown: 'Pinch', caught: 'reset' },
  },
  init(g, s, o) {
    const p = g.player;
    Object.assign(s, { seen: 0, cool: 0, grace: 0, peak: 0, busts: 0, stam: 1, frozen: false, tired: false, dcool: 0, close: 0, waited: 0, noise: null });
    s.start = { x: p.x, y: p.y, z: p.z }; s.disguise = o.style === 'disguise' || !!o.disguise;
    s.pace = o.speedK || (s.disguise ? 1 : 0.75); g.speedK = s.pace; s.loop = p.loop;
    s.pose = o.pose === null ? s.loop : o.pose || (s.disguise ? 'swagger' : 'sneak'); if (o.pose !== null) p.pose(s.pose);
    s.canFreeze = !!o.freeze; s.canToss = !!o.distract; s.canTake = !!o.takedown;
    const B = {};
    if (s.canTake) B.a = typeof o.takedown === 'string' ? o.takedown : 'Bop';
    if (s.canFreeze) B.b = o.freezeLabel || (s.disguise ? 'Act bored' : 'Act natural');
    if (s.canToss) B[s.canFreeze ? 'c' : 'b'] = typeof o.distract === 'string' ? o.distract : 'Distract';
    s.tossB = s.canFreeze ? 'c' : 'b';
    g.activity.buttons = B;
    if (!o.hint) g.hint(s.disguise ? 'Walk calmly. Act bored when they stare.' : s.canToss ? 'Stay out of their view. Toss a distraction.' : s.canFreeze ? 'Stay out of sight, or act natural.' : 'Stay out of their view.', 5);
    s.guards = (o.guards || []).map((q, n) => {
      const a = q.actor ? g.thing(q.actor) : actor(g, s, 'guard', q.cast || o.cast || 'trooper', q.at || q.path[0], { extra: true, held: q.held ?? o.held, pose: q.pose });
      const G = { range: o.range || 9, fov: o.fov || 1.1, i: 0, wait: 0, yaw: a.yaw, ...q, a, n, alert: 0, mode: 'patrol', mt: 0, home: { x: a.x, y: a.y, z: a.z }, k: keep(a), idle: g.rand.range(3, 8), was: !!a.driven };
      if (q.face !== undefined) { a.face(q.face, true); G.yaw = a.yaw; }
      if (q.asleep) { G.mode = 'sleep'; a.pose(q.pose || 'sleep'); }
      return G;
    });
    s.route = (o.via ? (Array.isArray(o.via) && typeof o.via[0] !== 'number' ? o.via : [o.via]) : []).map(t => g.spot(t)); s.goal = g.spot(o.to); s.route.push(s.goal); s.leg = 0; s.to = s.route[0];
    s.d0 = Math.max(1, p.dist(s.goal));
    g.goal(o.text || 'Slip past', s.to);
    s.crew = [].concat(o.crew || []).map(c => g.thing(c, true)).filter(Boolean).map(c => ({ a: c, k: keep(c), lead: c.leader }));
    s.crew.forEach((c, i) => { c.a.follow(p, 1.2 + i * 0.8, i % 2 ? 1.1 : -1.1); if (o.pose !== null) c.a.pose(s.pose); });
    if (o.cam || o.style) walkCam(g, s, { dist: 6.5, pitch: 0.5, fov: 55 });
    else if (!o.keepCam && o.cam !== false && g.cam.mode === 'follow' && !g.cam.opt.fixed) {
      // a higher eye makes sight lines readable
      const C = g.cam, base = { ...C.opt }, d = base.dist || 4.5, roof = g.set.room ? g.set.room[4] - p.y - 2 : 9;
      const pitch = Math.min(0.42, Math.asin(clamp(roof / d, 0, 1)));
      if (pitch > C.pitch + 0.05) { s.camO = { ...base, pitch, blend: 0.6 }; if (!base.yawRange) delete s.camO.yaw; C.follow(s.camO); }
    }
  },
  // Does this guard see point p?
  sees(g, s, q, p, slack = 0) {
    if (q.mode === 'down' || q.mode === 'sleep' || q.mode === 'busy') return false;
    const a = q.a, d = flat(a, p), ang = Math.abs(wrap(yawTo(a, p) - a.yaw));
    const range = q.range * (g.assist ? 0.85 : 1) + slack;
    if (d >= range) return false;
    if (!(ang < q.fov / 2 + 0.2 + slack * 0.15 || d < 1.2 + slack * 0.3)) return false;
    return g.world.sees(a.eye, v3(p.x, (p.y ?? a.y) + 1.1, p.z));
  },
  update(g, s, dt, I) {
    const p = g.player, o = s.o; let seen = false, rate = 0, by = null;
    s.cool -= dt; s.dcool -= dt;
    // act natural
    const wantF = s.canFreeze && I.down.b && !s.tired;
    if (wantF !== s.frozen) {
      s.frozen = wantF;
      if (wantF) { s.act = bag(g, s, o.freezePose ? [].concat(o.freezePose) : INNOCENT); p.pose(s.act); mood(p, 'sly', 2, 1); g.sfx('whistle', { vol: 0.35 }); g.fx('notes', { at: p.head, scale: 0.6 }); say(g, s, 'freeze'); cue(s, 'freeze'); }
      else { p.pose(s.pose); }
      for (const c of s.crew) c.a.pose(wantF ? 'look' : s.pose);
    }
    if (s.frozen) { s.stam -= dt / (N.freezeS * win(g)); if (s.stam <= 0) { s.stam = 0; s.tired = true; g.sfx('squeak', { vol: 0.4 }); g.fx('sweat', { at: p.head }); toast(g, s, 'You can only look so innocent.'); } }
    else { s.stam = Math.min(1, s.stam + dt / (N.freezeS * 0.8)); if (s.tired && s.stam > 0.4) s.tired = false; }
    g.speedK = s.frozen ? 0 : s.pace;

    if (s.canToss && I.take(s.tossB)) { if (s.dcool <= 0) this.toss(g, s); else refuse(g, s); }
    if (s.noise) { s.noise.t -= dt; if (s.noise.t <= 0) s.noise = null; }

    // takedown from behind
    let mark = null;
    if (s.canTake) {
      for (const q of s.guards) if (q.mode !== 'down' && !q.sees && !q.safe && flat(q.a, p) < 2.1) mark = q;
      prompt(g, mark && g.activity.buttons.a, mark?.a);
      if (mark && I.take('a', 0.2)) this.take(g, s, mark); else if (I.take('a')) refuse(g, s);
    }

    for (const q of s.guards) {
      const a = q.a; q.mt -= dt;
      if (q.mode === 'down') { q.sees = false; continue; }
      if (q.mode === 'sleep') {
        q.sees = false;
        if (gate(s, 'snore' + q.n, 3)) { g.fx('zzz', { at: a.head }); g.sfx('snore', { at: a, vol: 0.4 }); }
        if (flat(a, p) < 2.5 && p.speed > 2.6) { q.mode = 'look'; q.mt = 2.5; q.lookAt = pt(p); a.pose(q.k.loop === 'sleep' ? 'idle' : q.k.loop); a.do('startle'); g.sfx('boing', { vol: 0.4 }); }
        continue;
      }
      if (q.mode === 'patrol') {
        if (q.path && !a.path && (q.wait -= dt) <= 0) { q.i = (q.i + 1) % q.path.length; q.wait = q.pause ?? 1.2; a.go(q.path[q.i], { speed: q.speed || 1.5 }); }
        if (q.sweep && !q.path) a.yaw = q.yaw + Math.sin(s.t * (q.rate || 0.8)) * q.sweep;
        if (!q.path && !q.sweep && q.turnEvery && (q.tt = (q.tt ?? q.turnEvery) - dt) <= 0) { q.tt = q.turnEvery; q.yaw += Math.PI; a.face(q.yaw); }
        if ((q.idle -= dt) <= 0 && !a.act && !q.actor) { q.idle = g.rand.range(5, 10); a.do(g.rand.pick(['yawn', 'scratch', 'shrug']), { upper: true }); }
      } else if (q.mode === 'look') {
        if (a.path) a.stop();
        a.yaw = turn(a.yaw, yawTo(a, q.lookAt), 4, dt);
        if (q.mt <= 0) this.resume(g, s, q);
      } else if (q.mode === 'busy') {
        if (q.lookAt) a.yaw = turn(a.yaw, yawTo(a, q.lookAt), 6, dt);
        if (q.mt <= 0) { a.do('shrug'); this.resume(g, s, q); }
      }
      const d = flat(a, p);
      q.sees = !s.frozen && s.cool <= 0 && this.sees(g, s, q, p);
      if (q.sees) {
        seen = true; let r = lerp(1.5, 0.6, clamp(d / q.range, 0, 1));
        if (s.disguise) r *= p.speed > 2.7 ? 1.1 : p.speed > 0.3 ? 0.45 : 0.7;
        if (d < 1.5) r *= 1.6;
        if (r > rate) { rate = r; by = q; }
        q.alert = Math.min(1, q.alert + dt * 2);
        if (s.seen > 0.3 && q.mode === 'patrol' && o.curious !== false) { q.mode = 'look'; q.mt = 1.5; q.lookAt = pt(p); a.do('doubletake', { upper: true, speed: 1.3 }); mood(a, 'confuse', 2); }
        if (q.mode === 'look') { q.mt = Math.max(q.mt, 1.2); q.lookAt = pt(p); }
      } else {
        q.alert = Math.max(0, q.alert - dt);
        if (s.frozen && q.mode === 'look' && q.mt < 0.6 && !q.fooled) { q.fooled = true; bonus(g, s, 100, 'bluff', 'good'); say(g, s, 'fooled'); cue(s, 'fooled', { a }); }
        if (d < 3 && !s.frozen && q.mode === 'patrol' && !q.passed && s.seen < 0.2) { q.passed = true; s.close++; bonus(g, s, 50, 'sneak'); }
      }
    }
    // a breath of grace before suspicion climbs
    s.grace = seen ? s.grace + dt : Math.max(0, s.grace - dt);
    const fill = N.fillPerS * rate * g.diff.foe * (g.assist ? 0.6 : 1) * ease(g) * (o.rate || 1) * (g.auto ? (s.waited > N.botPatienceS ? 0.15 : 0.6) : 1);
    if (seen) { if (s.grace > N.graceS * win(g) || s.seen > 0.1) s.seen = Math.min(1, s.seen + dt * fill); }
    else s.seen = Math.max(0, s.seen - dt * N.drainPerS);
    s.peak = Math.max(s.peak, s.seen);
    if (seen && !s.was && gate(s, 'seenSnd', 1)) { s.last = by.a; g.sfx('beep', { vol: 0.6 }); g.sfx('sting', { vol: 0.15, rate: 1.4 }); say(g, s, 'seen'); cue(s, 'seen', { a: by.a }); }
    if (!seen && s.was && s.seen > 0.35 && gate(s, 'lost', 4)) { say(g, s, 'lost'); if (!has(s, 'lost') && !s.frozen) quip(g, s, SHRUGS); }
    if (s.seen > 0.4 && gate(s, 'heart', lerp(0.9, 0.4, s.seen))) g.sfx('heartbeat', { vol: 0.3 + s.seen * 0.4 });
    s.was = seen;
    s.marks = s.guards.filter(q => q.mode !== 'down' && (q.sees || !onScreenish(g, q.a))).map(q => ({ at: q.a.head, kind: q.sees ? 'warn' : 'foe' }));
    s.bars = [hpBar(o.label || 'Suspicion', s.seen, s.seen > 0.6 ? '#ff5040' : '#ffb040')];
    if (s.canFreeze && s.stam < 0.99) s.bars.push(hpBar(g.activity.buttons.b, s.stam, s.tired ? '#888888' : '#80c0ff'));
    if (g.auto && s.seen > 0.9) s.seen = 0.9;
    if (s.seen >= 1) {
      s.last = by?.a; cue(s, 'caught', { a: by?.a }); g.sfx('alarm', { vol: 0.5 });
      if (by) { by.a.do('point'); mood(by.a, 'anger', 2); }
      if (o.caught === 'reset' || isSoft(g, s)) {
        s.seen = 0; s.grace = 0; s.busts++; s.cool = 1.5; s.waited = 0;
        p.place(s.start); g.flash(0.4); g.sfx('scratch', { vol: 0.5 });
        for (const q of s.guards) if (q.mode === 'look' || q.mode === 'busy') this.resume(g, s, q);
        for (const c of s.crew) { c.a.place(g.free(p.rel(0.6, 0, -1))); c.a.follow(p, 1.4); }
        say(g, s, 'caught'); o.onCaught?.(g, s);
        if (!has(s, 'caught')) quip(g, s, BUSTED, true);
        crowd(g, s, 'laugh', 0.35);
        flub(g, s, s.canFreeze ? `Hold ${g.activity.buttons.b} when they look your way.` : 'Wait for them to turn away, then slip behind.');
        if (o.lives && s.busts >= o.lives && !isSoft(g, s)) return lose(g, s, 'Cut! They spotted you.');
      } else return lose(g, s, 'Cut! They spotted you.', 0.3, () => { p.pose('handsUp'); mood(p, 'nervous', 2); if (!has(s, 'caught')) foeBark(g, s, '_foeSpot', 1); say(g, s, 'caught'); });
    }
    if (p.dist(s.to) < (o.r || 1.8)) {
      if (s.leg < s.route.length - 1) {
        s.start = pt(s.to); s.leg++; s.to = s.route[s.leg]; g.goal(o.text || 'Slip past', s.to); g.sfx('chime', { vol: 0.4 }); bonus(g, s, 100, 'checkpoint'); o.onLeg?.(g, s, s.leg); say(g, s, 'leg');
        return;
      }
      say(g, s, 'passed');
      return done(g, s, 1 - s.busts * 0.3 - (s.peak > 0.7 ? 0.1 : 0), { t: 0.3 });
    }
  },
  resume(g, s, q) { q.mode = 'patrol'; q.fooled = false; q.wait = 0.3; if (!q.path) { if (flat(q.a, q.home) > 0.5) q.a.go(q.home, { speed: 1.5, face: q.yaw }); else if (!q.sweep) q.a.face(q.yaw); } },
  toss(g, s) {
    const p = g.player, q = nearest(s.guards.filter(q => q.mode !== 'down' && q.mode !== 'sleep'), p, q => q.a);
    s.dcool = N.distractCoolS;
    // land it off to the side, away from where we are going
    let at;
    if (q && flat(q.a, p) < 16) {
      const away = yawTo(p, q.a), toGoal = yawTo(p, s.to), side = wrap(away - toGoal) > 0 ? 1 : -1, ang = yawTo(q.a, p) + side * -1.9;
      at = open(g, [q.a.x + Math.sin(ang) * 5, q.a.y, q.a.z + Math.cos(ang) * 5]);
      // make sure it really points away from us
      if (Math.abs(wrap(yawTo(q.a, at) - yawTo(q.a, p))) < 1.2) at = open(g, [q.a.x + (q.a.x - p.x), q.a.y, q.a.z + (q.a.z - p.z)]);
    } else at = open(g, p.rel(0, 0, 6));
    strike(p, 'toss', 0.1, { upper: true }); g.sfx('whoosh', { vol: 0.4, rate: 1.3 });
    cue(s, 'toss', { from: p.chest, to: pt(at) });
    later(s, 0.45, () => {
      g.sfx(s.o.distractSfx || 'clang', { at, vol: 0.7 }); g.fx('clang', { at: v3(at.x, at.y + 0.3, at.z), scale: 0.6 });
      s.noise = { ...pt(at), t: 1.2 }; cue(s, 'noise', { at: pt(at) });
      for (const G of s.guards) if ((G.mode === 'patrol' || G.mode === 'look') && flat(G.a, at) < 12) { G.mode = 'busy'; G.mt = N.distractS * win(g); G.lookAt = pt(at); G.a.stop(); G.a.do('startle', { upper: true }); mood(G.a, 'confuse', 2.5); }
      s.seen *= 0.5; say(g, s, 'distract');
    });
  },
  take(g, s, q) {
    const p = g.player, a = q.a; s.last = a; prompt(g, null);
    p.face(a, true); strike(p, s.o.takeAct || 'pinch', 0.15); q.mode = 'down'; q.sees = false; a.stop();
    if (s.o.onTake) { s.o.onTake(g, s, a); say(g, s, 'takedown'); return; }
    later(s, 0.2, () => { g.sfx('squeak', { vol: 0.5 }); });
    later(s, 0.5, () => { g.sfx('bonk', { vol: 0.7 }); g.fx('bonk', { at: a.head }); a.do('knock'); stop(g); cue(s, 'take', { a }); bonus(g, s, 200, 'takedown', 'good'); say(g, s, 'takedown'); });
  },
  bot(g, s, I, dt) {
    const p = g.player, o = s.o;
    const threat = s.guards.find(q => q.sees || (q.mode !== 'down' && this.sees(g, s, q, p, 0.3)));
    if (s.canFreeze && threat && !s.tired && s.waited < 8 && (s.fz || 0) < 2.5 && (s.seen > 0.25 || s.frozen)) { s.waited += dt; s.fz = (s.fz || 0) + dt; I.down.b = true; return; }
    if (!threat) s.fz = 0;
    if (s.canToss && s.dcool <= 0 && (s.seen > 0.15 || s.blockT > 1.5)) { I.press(s.tossB); s.blockT = 0; return; }
    if (s.canTake && g.prompt && !o.onTake) { I.press('a'); return; }
    nav(g, s, s.to, dt);
    // hold back while the way ahead is watched
    const w = s.nav.path?.[0] || s.to, d = flat(w, p) || 1, k = Math.min(d, 1.8) / d, ahead = v3(p.x + (w.x - p.x) * k, p.y, p.z + (w.z - p.z) * k);
    const watched = s.guards.some(q => this.sees(g, s, q, ahead, 0.8));
    if (!threat && watched && (s.blockT || 0) < N.botPatienceS && s.waited < N.botPatienceS * 3 && !s.canFreeze) { s.blockT = (s.blockT || 0) + dt; s.waited += dt; I.x = I.y = 0; s.nav.last = -1; return; }
    if (!watched && !threat) s.blockT = Math.max(0, (s.blockT || 0) - dt * 0.5);
    if (threat) s.waited += dt * 2;
    if (s.disguise && s.guards.some(q => flat(q.a, p) < q.range) && !s.canFreeze) { I.x *= 0.7; I.y *= 0.7; }
  },
  end(g, s) {
    g.speedK = 1; g.prompt = null; g.player?.pose(s.loop);
    for (const q of s.guards) { q.a.stop(); if (q.actor && q.mode === 'down' && !s.o.onTake) { q.a.act = null; q.a.pose(q.k.loop); } }
    for (const c of s.crew) { c.a.pose(c.k.loop); c.a.leader = null; if (c.lead) c.a.follow(c.lead); }
    walkCamEnd(g, s); sweep(s, s.o.keep);
  },
});
const onScreenish = (g, a) => { const c = g.cam.project(a.chest); return c.z > 0 && Math.abs(c.x) < 1 && Math.abs(c.y) < 1; };

// ------------------------------------------------------------ search
const F = FEEL.search;
const HUNTS = {
  plain: { look: 'find', label: 'Search', act: 'pickup', ping: 'Look', color: 0xffc040, wrong: ['Just a rock. A nice rock.', 'Somebody lost a sock.', 'Nope.'] },
  shelf: { look: 'vhs', label: 'Check tape', act: 'reach', ping: 'Browse', color: 0x80c0ff, wrong: ['"Cooking with Asteroids." No.', '"My Dinner with a Meteor." Pass.', 'Someone never rewound this one.'] },
  comb: { look: 'mound', label: 'Comb', act: 'pickup', ping: 'Rake', color: 0xffd080, held: 'comb', pose: 'comb', fx: 'sand', sfx: 'sandstep', wrong: ['Sand. Again.', 'A fossilized sandwich.', 'One very old bottle cap.'] },
  sense: { look: 'mound', label: 'Dig', act: 'pickup', ping: 'Sense', color: 0x50ff70, scan: true, hidden: true, scanLabel: 'The Schwartz', beep: 'shimmer', fx: 'sand', wrong: ['Only sand down here.'] },
  cells: { look: 'none', label: 'Peek', act: 'reach', ping: 'Listen', color: 0xffc040, clue: 'hum', wrong: ['Wrong cell. Sorry, sir.', 'Occupied. Very occupied.', 'Not her. Not even close.'] },
  pods: { look: 'none', label: 'Check', act: 'reach', ping: 'Look', color: 0xff6040, wrong: ['Taken!', 'Reserved for staff.', 'Out of order.'] },
  shop: { look: 'loot', label: 'Inspect', act: 'reach', ping: 'Browse', color: 0xffc040, wrong: ['Overpriced.'] },
};
const guessHunt = (g, o) => { const w = `${o.text || ''} ${o.label || ''} ${o.scanLabel || ''}`; return /tape|cassette|video|shelf/i.test(w) ? 'shelf' : /comb/i.test(w) ? 'comb' : /sense|schwartz|hatch/i.test(w) ? 'sense' : /\bcells?\b|prison/i.test(w) ? 'cells' : /\bpods?\b/i.test(w) ? 'pods' : 'plain'; };

export const search = activity({
  id: 'search', control: 'walk', buttons: { a: 'Search' }, stick: true, hint: 'Look around.',
  init(g, s, o) {
    const named = o.style || o.preset, p = g.player;
    s.named = !!HUNTS[named]; s.style = s.named ? named : guessHunt(g, o); const H = s.H = HUNTS[s.style];
    const D = s.named ? H : {};
    s.scan = o.scan ?? !!D.scan; s.clue = o.clue ?? D.clue; s.color = o.glow || H.color;
    let items = o.items;
    if (!items) {
      const n = o.n || 4, nd = o.decoys ?? 2, c = o.center ? onFloor(g, o.center) : onFloor(g, g.free(g.by(p, 0, Math.min(8, roomSize(g) * 0.3))));
      items = scatter(g, c, n + nd, 3, o.spread || Math.min(14, roomSize(g) * 0.4), { from: p, gap: 3 }).map((at, i) => ({ at, decoy: i >= n }));
    }
    s.items = items.map((q, i) => {
      q = !Array.isArray(q) && (q.at || q.thing) ? { ...q } : { at: q }; q.i = i;
      const hidden = q.hidden ?? (D.hidden && !q.thing);
      q.hid = !!hidden;
      if (q.thing) q.th = g.thing(q.thing);
      else if (hidden) q.th = null;
      else if (q.model || q.shape || q.item) q.th = temp(g, s, 'item', q.item ? { item: q.item, at: q.at, size: q.size || [0.3, 0.3, 0.3] } : { at: q.at, model: q.model, shape: q.model ? undefined : q.shape || 'box', size: q.size || [0.4, 0.4, 0.4], color: q.color ?? 0xc8a060 });
      else { const look = q.look || o.look || (H.look === 'none' ? 'find' : H.look); q.th = look === 'none' ? null : dressed(g, s, look, { at: q.at, size: q.size || [0.4, 0.4, 0.4], color: q.color, yaw: g.rand() * 6.28 }); if (q.th) q.th.data.q = q; }
      q.p = q.th || g.spot(q.at);
      if (q.th && !q.thing && g.set.terrain) q.th.y = Math.max(q.th.y, g.world.ground(q.th.x, q.th.z));
      q.gy = g.set.floor === null ? q.p.y : g.world.ground(q.p.x, q.p.z, q.p.y + 0.5);
      q.glint = g.rand.range(1, F.glintEveryS);
      return q;
    });
    s.need = o.need || s.items.filter(q => !q.decoy).length; s.got = 0; s.wrong = 0; s.since = 0; s.pingCd = 0; s.heat = 0; s.beep = 0; s.clueT = 1; s.pings = 0;
    s.canPing = o.ping ?? (s.named || !o.mark);
    g.activity.buttons = { a: o.label || D.label || 'Search' };
    if (o.auto) delete g.activity.buttons.a;
    if (s.canPing) g.activity.buttons.b = typeof o.ping === 'string' ? o.ping : H.ping;
    if (!o.hint && s.canPing) g.hint(s.scan ? 'Follow the signal. It grows as you close in.' : `Look around. ${g.activity.buttons.b} for a hint.`, 5);
    s.kept = keep(p);
    const held = o.held ?? D.held, pose = o.pose ?? D.pose;
    if (held) { p.hold(held); s.gave = true; } if (pose) { p.pose(pose); s.posed = true; }
    if (o.cam || (s.named && !g.set.room)) walkCam(g, s, { dist: 5.5, pitch: 0.35, fov: 55 });
  },
  update(g, s, dt, I) {
    const p = g.player, o = s.o, H = s.H; let best = null, bd = 1e9, goal = 1e9, tgt = null;
    s.since += dt; s.pingCd -= dt;
    const R = q => (q.r || o.r || 2) * (isTouch(I) ? 1.1 : 1);
    for (const q of s.items) {
      if (q.done || q.when && !q.when(g, s)) continue;
      const d = p.dist(q.p); if (!q.decoy && d < goal) { goal = d; tgt = q; }
      // prefer what we face when several are in reach
      const score = d + (d < R(q) ? Math.abs(wrap(yawTo(p, q.p) - p.yaw)) * 0.25 : 10);
      if (score < bd) { bd = score; best = q; }
      if (!q.hid && !o.mark && o.glint !== false && (q.glint -= dt) <= 0) { q.glint = F.glintEveryS * g.rand.range(0.7, 1.4); if (d < 30) cue(s, 'glint', { q }); }
    }
    const near = best && bd < 10 ? best : null; s.near = near;
    prompt(g, near && !o.auto ? near.label || o.label || (s.named ? H.label : 'Search') : null, near?.p);
    if (near && (o.auto || I.take('a', 0.2))) this.find(g, s, near);
    else if (!near && I.take('a')) refuse(g, s);

    if (s.canPing && I.take('b')) { if (s.pingCd <= 0 && tgt) this.ping(g, s, tgt); else refuse(g, s); }
    if (s.reveal > 0) s.reveal -= dt;

    if (s.scan) {
      const k = clamp(1 - goal / (o.scanR || 25), 0, 1); s.heat = k;
      s.bars = [hpBar(o.scanLabel || (s.named && H.scanLabel) || 'Signal', k, k > 0.7 ? '#ff6040' : k > 0.4 ? '#ffb040' : '#60b0ff')];
      if ((s.beep -= dt) <= 0 && tgt) { s.beep = lerp(1.2, 0.15, k); g.sfx(o.beep || (s.named && H.beep) || 'beep', { vol: 0.22, rate: 1 + k }); cue(s, 'beep', { k }); }
      if (k > 0.6 && !s.warm) { s.warm = true; say(g, s, 'warm'); } else if (k < 0.35) s.warm = false;
      if (s.style === 'sense' && s.named) p.set('glow', k);
      o.onHeat?.(g, s, k);
    }
    if (s.clue && tgt && (s.clueT -= dt) <= 0) {
      s.clueT = o.clueEvery || 3.5; const at = mid(g, tgt.p, 1.2);
      if (typeof s.clue === 'string' && g.lines[s.clue]) g.bark(s.clue); else g.sfx(s.clue === 'hum' || s.clue === true ? 'organ' : s.clue, { at, vol: 0.5, rate: 0.6 });
      g.fx('notes', { at, scale: 0.8 }); cue(s, 'clue', { at }); say(g, s, 'clue');
    }
    const late = s.since > (o.hintAfter || F.hintAfterS) * (g.assist ? 0.5 : 1);
    if (late && !s.late && tgt) { s.late = true; say(g, s, 'stuck'); hint(g, s, 'Try following the marker.', 4); }
    if (o.mark) s.marks = s.items.filter(q => !q.done).map(q => ({ at: q.p, kind: 'goal', edge: !!o.edge }));
    else s.marks = tgt && (late || s.reveal > 0) && o.help !== false ? [{ at: tgt.p, kind: 'goal', edge: true }] : [];
    s.count = `${s.got}/${s.need}`;
    if (s.got >= s.need) { s.bars = s.scan ? [hpBar(s.bars[0]?.label || 'Signal', 1, '#ff6040')] : []; return done(g, s, 1 - s.wrong * 0.15, { t: 0.5 }); }
    if (o.time) { const left = clock(g, s, o.time * g.diff.time); if (left <= 0) return lose(g, s, 'Cut! Out of time.', 0.3); }
  },
  find(g, s, q) {
    const p = g.player, o = s.o, H = s.H, at = mid(g, q.p, 0.4);
    q.done = true; g.prompt = null; s.last = q.th || q.p; s.item = q;
    if (flat(p, q.p) > 0.3) p.face(q.p);
    if (q.decoy) {
      s.wrong++; g.sfx('deny', { vol: 0.7 }); g.sfx(g.rand.pick(['boing', 'squeak', 'wahwah']), { vol: 0.3 });
      cue(s, 'decoy', { at, q }); say(g, s, 'decoy'); mood(p, 'disgust', 1.2);
      if (q.text) toast(g, s, q.text, true); else if (!has(s, 'decoy') && !q.onFind && !q.bark) quip(g, s, o.wrong || H.wrong, true);
      if (q.th?.isActor) q.th.do(q.react || 'shrug');
      if (s.wrong % 3 === 0) crowd(g, s, 'laugh', 0.3);
    } else {
      s.got++; s.since = 0; s.late = false; s.reveal = 0;
      g.sfx(q.sfx || o.sfx || 'pickup', { rate: streakRate(s.got - 1) * 0.9 + 0.1 }); g.award(150, 'find');
      g.fx(o.fx || 'glitter', { at: g.cam.P(q.p), scale: 0.6 }); cue(s, 'find', { at, q }); say(g, s, 'find'); mood(p, 'joy', 1.2);
      if (q.text) toast(g, s, q.text, true);
      if (q.th?.temp && !q.keep) q.th.remove();
    }
    if (q.bark) g.bark(q.bark, { force: true });
    if (s.named && H.fx) g.fx(H.fx, { at: v3(q.p.x, q.gy, q.p.z), scale: 0.7 });
    const act = q.act || o.act || (s.named ? (q.decoy ? 'shrug' : H.act) : null);
    if (act) p.do(act, s.named && !o.act ? { speed: 1.6 } : {});
    q.onFind?.(g, s, q); o.onFind?.(g, s, q);
  },
  ping(g, s, tgt) {
    const p = g.player; s.pingCd = F.pingCoolS; s.pings++;
    g.sfx(s.style === 'sense' ? 'shimmer' : 'sweeps', { vol: 0.35 }); cue(s, 'ping', { at: pt(p), to: pt(tgt.p) });
    s.pingDir = yawTo(p, tgt.p); s.pingAt = s.t;
    if (s.pings > 2 || g.assist || s.since > 10) s.reveal = 3;
    if (s.named) p.do(s.style === 'sense' ? 'cast' : s.style === 'cells' ? 'sniff' : 'point', { upper: true, speed: 1.5 });
    say(g, s, 'ping');
  },
  bot(g, s, I, dt) {
    const p = g.player, live = s.items.filter(q => !q.done && !q.decoy && (!q.when || q.when(g, s)));
    if (s.botQ && (s.botQ.done || !live.includes(s.botQ))) s.botQ = null;
    const q = s.botQ ||= nearest(live, p); if (!q) return;
    const r = q.r || s.o.r || 2, d = p.dist(q.p);
    if (d < r * 0.8 || (s.near === q && s.nav?.snags)) {
      if (s.near && s.near !== q) { if (d > 0.6 && (s.botT = (s.botT || 0) + dt) < 2) { nav(g, s, q.p, dt); return; } }
      I.press('a'); s.botT = 0;
    } else nav(g, s, q.p, dt);
  },
  end(g, s) {
    g.prompt = null; const p = g.player;
    if (p && s.kept) { if (s.gave) p.hold(s.kept.held); if (s.posed) p.pose(s.kept.loop); if (s.style === 'sense' && s.named) p.set('glow', 0); }
    walkCamEnd(g, s); sweep(s);
  },
});

// ------------------------------------------------------------ stash
const H = FEEL.stash;
const STASHES = {
  contraband: { looks: ['loot', 'canister', 'pie'], hide: 'stash', label: 'Grab', drop: 'Hide', clock: 'Inspection', wrong: ['Nothing to see here!', 'That? Never seen it before.'] },
  dolls: { looks: ['toys', 'doll', 'loot'], hide: 'stash', label: 'Grab', drop: 'Stash', clock: 'Company', wrong: ['Collector’s items. Mint in box.', 'Those are tactical figurines!'] },
  tidy: { looks: ['loot', 'pie', 'trash'], hide: 'trash', label: 'Tidy', drop: 'Bin it', clock: 'Guests', wrong: ['I was just about to clean that.'] },
  haul: { looks: ['loot'], hide: 'stash', label: 'Pick up', drop: 'Set down', clock: '', wrong: [] },
};

export const stash = activity({
  id: 'stash', control: 'walk', buttons: { a: 'Grab', b: 'Toss' }, stick: true, hint: 'Grab the evidence and hide it before anyone looks.',
  init(g, s, o) {
    const p = g.player; s.style = STASHES[o.style || o.preset] ? o.style || o.preset : 'contraband'; const T = s.T = STASHES[s.style];
    const size = roomSize(g), c = o.center ? onFloor(g, o.center) : pt(p), spread = o.spread || clamp(size * 0.4, 2, 9);
    const to = o.to || o.hides, hides = !to ? scatter(g, c, 1, spread * 0.5, spread, { from: p, r: 0.8 }) : Array.isArray(to) && typeof to[0] !== 'number' ? to : [to];
    s.hides = hides.map((h, i) => {
      h = !Array.isArray(h) && !h.isProp && !h.isActor && (h.at || h.thing) ? { ...h } : h.isProp || h.isActor ? { thing: h } : { at: h };
      const at = onFloor(g, h.thing || h.at);
      h.th = h.thing ? g.thing(h.thing) : h.hidden || o.hideLook === null ? null : dressed(g, s, h.look || o.hideLook || T.hide, { at, size: [1, 0.6, 0.6], yaw: yawTo(at, p), blob: true });
      h.p = h.th || at; h.gy = at.y; h.n = 0; h.cap = h.cap || Infinity; if (h.th) h.th.data.h = h; return h;
    });
    const items = o.items || scatter(g, c, o.n || 5, Math.min(2.5, spread * 0.4), spread, { from: p, gap: Math.min(2.5, spread * 0.5), avoid: s.hides.map(h => h.p) });
    s.items = items.map((q, i) => {
      q = !Array.isArray(q) && (q.at || q.thing) ? { ...q } : { at: q }; q.i = i; q.state = 'out';
      if (q.thing) { q.th = g.thing(q.thing); q.own = true; }
      else if (q.item || q.model || q.shape) q.th = temp(g, s, 'loot', q.item ? { item: q.item, at: q.at, size: [0.3, 0.3, 0.3] } : { at: q.at, model: q.model, shape: q.model ? undefined : q.shape, size: q.size || [0.4, 0.4, 0.4], color: q.color ?? 0xc8a060 });
      else q.th = dressed(g, s, q.look || o.look || T.looks[i % T.looks.length], { at: onFloor(g, q.at), size: [0.5, 0.5, 0.5], yaw: g.rand() * 6 });
      q.p = q.th; q.th.data.q = q; return q;
    });
    Object.assign(s, { got: 0, need: o.need || s.items.length, hands: [], cap: o.carry || H.carry, caught: 0, peekT: H.peekEveryS * 0.7, peek: 0, warn: 0, streak: 0, fly: [] });
    s.time = o.time === null || o.time === 0 ? 0 : (o.time || (s.style === 'haul' ? 0 : Math.max(H.timeS, s.items.length * 6))) * g.diff.time;
    s.kept = keep(p); s.throwM = o.throwM || clamp(size * 0.3, 3, H.throwM);
    g.activity.buttons = { a: o.label || T.label, b: 'Toss' }; if (o.toss === false) delete g.activity.buttons.b;
    g.speedK = 1.1;
    if (o.watcher) {
      const W = typeof o.watcher === 'object' && !o.watcher.isActor ? o.watcher : { actor: o.watcher };
      let a = W.actor ? g.thing(W.actor, true) : null;
      if (!a) a = actor(g, s, 'watcher', W.cast || (typeof o.watcher === 'string' ? o.watcher : 'officer'), W.at || scatter(g, c, 1, spread * 0.6, spread, { from: p })[0], { extra: true });
      s.W = { a, k: keep(a), yaw: W.yaw ?? yawTo(p, a), every: W.every || o.every || H.peekEveryS };
      a.face(s.W.yaw, true); s.peekT = s.W.every * 0.7;
    }
    if (o.cam || size > 12) walkCam(g, s, { dist: 6, pitch: 0.45, fov: 55 });
  },
  update(g, s, dt, I) {
    const p = g.player, o = s.o, r = (o.r || H.rM) * (isTouch(I) ? 1.15 : 1);
    // the inspector glances over
    let watching = false;
    if (s.W) {
      const W = s.W, a = W.a;
      if (s.peek > 0) {
        s.peek -= dt; watching = true; a.face(p);
        if (s.hands.length && s.peek < H.peekS - 0.35 * win(g) && !s.busted) this.busted(g, s);
        if (s.peek <= 0) { a.face(W.yaw); a.do('shrug', { upper: true }); s.peekT = W.every * g.rand.range(0.8, 1.2); if (!s.busted) { bonus(g, s, 75, 'innocent'); say(g, s, 'clear'); } s.busted = false; }
      } else {
        s.peekT -= dt;
        if (s.peekT < H.peekWarnS * win(g) && !s.warn) { s.warn = 1; g.sfx('knock', { vol: 0.7 }); g.sfx('sting', { vol: 0.2 }); say(g, s, 'warn'); cue(s, 'warn'); if (!s.warned) { s.warned = true; hint(g, s, 'Someone is looking! Empty your hands.', 2.5); } }
        if (s.peekT <= 0) { s.warn = 0; s.peek = H.peekS; g.sfx('door', { vol: 0.6 }); say(g, s, 'peek'); o.onPeek?.(g, s); }
      }
    }
    const out = s.items.filter(q => q.state === 'out'), it = nearest(out, p);
    const hides = s.hides.filter(h => h.n < h.cap), hd = nearest(hides, p);
    const nearH = hd && s.hands.length && flat(hd.p, p) < (hd.r || o.toR || r + 0.5);
    const nearI = it && s.hands.length < s.cap && flat(it.p, p) < r && !watching;
    if (nearH) { prompt(g, hd.label || o.drop || s.T.drop, hd.p); if (I.take('a', 0.2) || (o.auto !== false && (o.auto || flat(hd.p, p) < r))) this.drop(g, s, hd); }
    else if (nearI) { prompt(g, it.label || o.label || s.T.label, it.p); if (o.auto !== false || I.take('a', 0.2)) this.grab(g, s, it); }
    else { prompt(g, null); if (I.take('a')) { if (it && s.hands.length >= s.cap && flat(it.p, p) < r) { refuse(g, s); hint(g, s, 'Hands full! Hide what you have.', 2); } else refuse(g, s); } }
    // toss from range, or drop when caught out
    if (o.toss !== false && I.take('b', 0.15)) {
      if (!s.hands.length) refuse(g, s);
      else if (hd && flat(hd.p, p) < s.throwM * (g.assist ? 1.3 : 1) && g.world.sees(p.chest, mid(g, hd.p, 1))) this.toss(g, s, hd);
      else if (s.W && (s.warn || s.peek > 0)) this.spill(g, s);
      else { refuse(g, s); hint(g, s, 'Get closer to toss it in.', 2); }
    }
    s.canToss = !!(hd && s.hands.length && o.toss !== false && flat(hd.p, p) < s.throwM);
    // carried things bob along in front
    s.hands.forEach((q, i) => { const at = p.rel(0, p.h * 0.55 + i * 0.4, 0.45); q.th.x = at.x; q.th.y = at.y + Math.sin(s.t * 12) * 0.02 * Math.min(1, p.speed); q.th.z = at.z; q.th.yaw = p.yaw; });
    s.fly = s.fly.filter(f => {
      f.t += dt / f.T; const u = Math.min(1, f.t), th = f.q.th;
      th.x = lerp(f.a.x, f.b.x, u); th.z = lerp(f.a.z, f.b.z, u); th.y = lerp(f.a.y, f.b.y, u) + Math.sin(u * Math.PI) * f.arc; th.pitch = u * 6.28;
      if (u < 1) return true; th.pitch = 0;
      if (f.h) this.store(g, s, f.q, f.h, true); else { f.q.state = 'out'; g.sfx('thud', { vol: 0.4 }); }
      return false;
    });
    s.marks = s.hands.length ? hides.map(h => ({ at: h.p, kind: 'goal', edge: true })) : out.slice(0, 8).map(q => ({ at: q.p, kind: 'goal', edge: q === it }));
    if (s.W && (s.warn || s.peek > 0)) s.marks.push({ at: s.W.a, kind: 'warn', edge: true });
    s.count = `${s.got}/${s.need}`;
    s.bars = [hpBar(o.goalLabel || 'Hidden', s.got / s.need, '#ffc040')];
    if (s.got >= s.need) {
      const k = 1 - s.caught * 0.25 - (s.time && s.t > s.time * 0.8 ? 0.2 : 0);
      return done(g, s, k, { t: 0.8, fn: () => { p.pose(s.kept.loop); p.hold(s.kept.held); p.do('wipe'); mood(p, 'relief', 1.5); say(g, s, 'done'); } });
    }
    if (s.time && !s.overtime && clock(g, s, s.time, o.clock ?? s.T.clock) <= 0) {
      if (o.hard && !isSoft(g, s)) return lose(g, s, 'Cut! Caught red-handed.', 0.3, () => { p.pose('handsUp'); });
      // never punishing by default: the rest gets swept under the rug
      say(g, s, 'fail'); g.sfx('wahwah', { vol: 0.5 });
      for (const q of s.items) if (q.state !== 'in') { q.state = 'in'; if (q.own) q.th.hide(); else q.th.remove(); o.onDrop?.(g, s, q); }
      s.hands = []; s.fly = [];
      return done(g, s, 0.3, { t: 0.8, sfx: null, crowd: false, fn: () => { p.do('shrug'); } });
    }
  },
  hold(g, s) { const p = g.player; g.speedK = s.hands.length ? (s.o.speedK || 0.95) : 1.1; p.pose(s.hands.length ? s.o.pose || 'carry' : s.kept.loop); },
  grab(g, s, q) {
    const p = g.player; q.state = 'held'; s.hands.push(q); s.last = q.th;
    g.sfx('pickup', { vol: 0.6, rate: 1 + s.hands.length * 0.12 }); strike(p, 'grab', 0.05, { upper: true }); cue(s, 'grab', { at: mid(g, q.th, 0.3) });
    if (q.hold) { p.hold(q.hold); q.th.hide(); }
    this.hold(g, s); say(g, s, 'grab'); q.onPick?.(g, s, q); s.o.onPick?.(g, s, q);
  },
  drop(g, s, h) {
    const p = g.player; p.face(h.p); strike(p, 'give', 0.08, { upper: true });
    while (s.hands.length && h.n + (h.inc || 0) < h.cap) { const q = s.hands.pop(); this.launch(g, s, q, h, 0.25 + s.hands.length * 0.08, 0.4); }
    this.hold(g, s);
  },
  toss(g, s, h) {
    const p = g.player; p.face(h.p, true); strike(p, 'throw', 0.08, { upper: true }); g.sfx('whoosh', { vol: 0.5 });
    const q = s.hands.pop(); q.far = true; this.launch(g, s, q, h, 0.35 + flat(p, h.p) * 0.06, 1.6); this.hold(g, s);
  },
  launch(g, s, q, h, T, arc) { q.state = 'fly'; q.th.show(); if (q.hold) g.player.hold(s.kept.held); h.inc = (h.inc || 0) + 1; s.fly.push({ q, h, a: pt(q.th), b: v3(h.p.x, h.gy + 0.5, h.p.z), t: 0, T, arc }); },
  store(g, s, q, h, _) {
    h.inc--; h.n++; q.state = 'in'; s.got++; s.streak++; s.last = q.th;
    if (q.own) q.th.hide(); else q.th.remove();
    g.sfx(s.o.sfx || 'thud', { vol: 0.5, rate: streakRate(s.got - 1) }); g.sfx('good', { vol: 0.3, rate: streakRate(s.got - 1) });
    bonus(g, s, q.far ? 150 : 100, 'stash', q.far ? 'perfect' : undefined); if (q.far) { g.sfx('kaching', { vol: 0.3 }); say(g, s, 'swish'); }
    cue(s, 'store', { at: v3(h.p.x, h.gy + 0.6, h.p.z), h }); say(g, s, 'stash'); q.onDrop?.(g, s, q); s.o.onDrop?.(g, s, q);
  },
  spill(g, s) {
    const p = g.player; g.sfx('squeak', { vol: 0.4 });
    s.hands.forEach((q, i) => { q.state = 'fly'; q.th.show(); const to = open(g, p.rel(i ? 0.8 : -0.8, 0, -0.6)); s.fly.push({ q, a: pt(q.th), b: pt(to), t: 0, T: 0.3, arc: 0.4 }); });
    s.hands = []; p.hold(s.kept.held); this.hold(g, s); p.pose('attention'); later(s, 1.5, () => this.hold(g, s)); g.fx('notes', { at: p.head, scale: 0.6 });
  },
  busted(g, s) {
    const p = g.player, a = s.W.a; s.busted = true; s.caught++;
    g.sfx('gasp', { vol: 0.5 }); a.do('point'); mood(a, 'surprise', 2); mood(p, 'nervous', 2); g.fx('sweat', { at: p.head });
    say(g, s, 'caught'); if (!has(s, 'caught')) quip(g, s, s.T.wrong, true); crowd(g, s, 'laugh', 0.4); cue(s, 'busted');
    this.spill(g, s);
  },
  bot(g, s, I, dt) {
    const p = g.player, out = s.items.filter(q => q.state === 'out'), hides = s.hides.filter(h => h.n + (h.inc || 0) < h.cap), hd = nearest(hides, p);
    const danger = s.W && (s.warn || s.peek > 0 || s.peekT < 2.5);
    if (s.hands.length && (s.hands.length >= s.cap || !out.length || danger)) {
      if (!hd) return;
      if (s.o.toss !== false && flat(hd.p, p) < s.throwM * 0.8 && gate(s, 'botToss', 0.4) && g.world.sees(p.chest, mid(g, hd.p, 1))) I.press('b');
      else if (danger && (s.warn || s.peek > 0) && s.o.toss !== false && flat(hd.p, p) > 4) { I.press('b'); return; }
      if (flat(hd.p, p) < 1.8) I.press('a');
      nav(g, s, hd.p, dt); return;
    }
    if (danger) return;
    const it = nearest(out, p); if (!it) return;
    if (flat(it.p, p) < (s.o.r || H.rM) * 0.8) I.press('a'); else nav(g, s, it.p, dt);
  },
  end(g, s) {
    g.prompt = null; g.speedK = 1; const p = g.player;
    if (p) { p.pose(s.kept.loop); p.hold(s.kept.held); }
    for (const q of s.items) if (q.own && q.state !== 'in') { q.th.show(); q.th.pitch = 0; q.th.y = g.world.ground(q.th.x, q.th.z, q.th.y); }
    if (s.W && !s.W.a.gone) s.W.a.pose(s.W.k.loop);
    walkCamEnd(g, s); sweep(s);
  },
});

// ------------------------------------------------------------ herd
const E = FEEL.herd;
const HERDS = {
  dinks: { cast: 'dink', call: 'Call', sfx: 'dink', home: 'dink', flee: false, label: 'Dinks', cheer: 'jig', hint: 'Round up the strays. Call and they follow.' },
  critters: { cast: 'dink', call: 'Shoo', sfx: 'squeak', home: 'boing', flee: true, label: 'Rounded up', cheer: 'hop', hint: 'Get behind them and drive them to the pen.' },
  guards: { cast: 'trooper:undies', call: 'Boo!', sfx: 'gasp', home: 'lock', flee: true, label: 'Locked up', cheer: 'cower', hint: 'Chase them into the pen.' },
  guests: { cast: 'guest', call: 'This way', sfx: 'bell', home: 'chime', flee: false, label: 'Seated', cheer: 'clap', hint: 'Gather everyone and lead them over.' },
  zoo: { cast: 'bear', call: 'Shoo', sfx: 'growl', home: 'clang', flee: true, label: 'Secured', cheer: 'idle', hint: 'Drive the animals back to their pen.' },
};

export const herd = activity({
  id: 'herd', control: 'walk', buttons: { a: 'Call', b: 'Dash' }, stick: true, hint: 'Round them up and bring them home.',
  init(g, s, o) {
    const p = g.player; s.style = HERDS[o.style || o.preset] ? o.style || o.preset : 'dinks'; const T = s.T = HERDS[s.style];
    s.flee = o.mode ? o.mode === 'drive' : T.flee;
    const size = roomSize(g), spread = o.spread || clamp(size * 0.35, 3, 12);
    s.c = o.center ? onFloor(g, o.center) : onFloor(g, g.free(g.by(p, 0, spread * 0.8)));
    s.pen = onFloor(g, o.to || scatter(g, s.c, 1, spread * 0.7, spread, { from: p, r: 1 })[0]); s.penR = o.r || Math.min(E.penRM, Math.max(1.5, size * 0.2));
    s.area = o.area || spread * 1.5;
    const list = o.flock || scatter(g, s.c, o.n || 6, 1.5, spread, { from: p, gap: 2, avoid: [s.pen, p] });
    const casts = [].concat(o.cast || T.cast);
    s.flock = list.map((f, i) => {
      const own = f?.isActor ? f : f?.actor ? g.thing(f.actor) : typeof f === 'string' && g.actors.has(f) ? g.actors.get(f) : null;
      const a = own || actor(g, s, 'stray', f.cast || casts[i % casts.length], f.at || f, { extra: true, solid: false, scale: o.scale });
      const F = { a, i, own: !!own, k: keep(a), solid: a.solid, was: !!a.driven, vx: 0, vz: 0, state: 'roam', t: g.rand.range(0, 2), wx: 0, wz: 0, bold: i % 4 === 3 && o.variety !== false, lazy: i % 4 === 2 && o.variety !== false, stuck: 0, slot: i };
      a.stop(); a.leader = null; a.solid = false; a.driven = true; if (own) a.pose('idle');
      return F;
    });
    s.need = o.need || s.flock.length; s.got = 0; s.cd = 0; s.dash = 0; s.dcd = 0;
    s.time = o.time ? o.time * g.diff.time : 0;
    g.activity.buttons = { a: o.label || T.call, b: 'Dash' };
    if (!o.hint) g.hint(o.mode ? (s.flee ? HERDS.critters.hint : HERDS.dinks.hint) : T.hint, 5);
    g.goal(o.text || 'Round them up', s.pen);
    walkCam(g, s, { dist: 7.5, pitch: 0.55, fov: 58 });
    s.kept = keep(p);
  },
  update(g, s, dt, I) {
    const p = g.player, o = s.o, T = s.T;
    s.cd -= dt; s.dash -= dt; s.dcd -= dt;
    g.speedK = s.dash > 0 ? 1.7 : 1.1;
    if (use(I, 'b', s.dcd <= 0, 0.15)) { s.dash = 0.5; s.dcd = 1.2; g.sfx('whoosh', { vol: 0.4 }); g.fx('dust', { at: p, feet: true, scale: 0.6 }); }
    if (I.take('a', 0.15)) {
      if (s.cd > 0) refuse(g, s);
      else {
        s.cd = s.flee ? 1.5 : 1.2; g.sfx(o.callSfx || (p.kind === 'barf' ? 'bark' : p.kind === 'dink' ? 'dink' : s.flee ? 'honk' : 'whistle'), { vol: 0.6 });
        p.do(s.flee ? 'taunt' : 'wave', { upper: true, speed: 1.8 }); cue(s, 'call', { at: pt(p) }); say(g, s, 'call');
        let n = 0;
        for (const f of s.flock) {
          if (f.state === 'home' || flat(f.a, p) > E.callRM * (s.flee ? 0.75 : 1)) continue; n++;
          if (s.flee) { f.scare = 1.6; f.sx = p.x; f.sz = p.z; f.a.do('startle', { upper: true, speed: 1.6 }); }
          else this.join(g, s, f);
        }
        if (!n) g.sfx('miss', { vol: 0.25 });
      }
    }
    let k = 0;
    for (const f of s.flock) {
      const a = f.a; f.t -= dt; f.scare = (f.scare || 0) - dt;
      if (f.state === 'home') { a.speed = damp(a.speed, 0, 10, dt); continue; }
      const d = flat(a, p), dp = flat(a, s.pen);
      let tx = 0, tz = 0, sp = 0;
      const pace = (o.speed || 1) * (f.bold ? 1.2 : f.lazy ? 0.8 : 1);
      if (f.state === 'follow') {
        k++;
        const ang = p.yaw + Math.PI + ((k % 5) - 2) * 0.45, rr = 1.3 + Math.floor(k / 5) * 0.9 + (k % 2) * 0.5;
        const gx = p.x + Math.sin(ang) * rr, gz = p.z + Math.cos(ang) * rr, gd = Math.hypot(gx - a.x, gz - a.z);
        if (dp < s.penR + 3.5 && flat(p, s.pen) < s.penR + 4) { tx = s.pen.x - a.x; tz = s.pen.z - a.z; sp = 4.5; }
        else if (gd > 0.4) { [tx, tz] = this.toward(g, s, f, gx, gz, dt); sp = clamp(gd * 2.2, 0, 6); }
      } else if (s.flee) {
        const R = E.fleeM * (f.bold ? 0.8 : 1.1) * (s.dash > 0 ? 1.3 : 1);
        if (d < R || f.scare > 0) {
          const fx = f.scare > 0 && d >= R ? f.sx : p.x, fz = f.scare > 0 && d >= R ? f.sz : p.z, l = Math.hypot(a.x - fx, a.z - fz) || 1;
          tx = (a.x - fx) / l; tz = (a.z - fz) / l;
          // they lean toward the pen, more so the longer this drags on
          const pull = (g.assist ? 0.9 : 0.55) + Math.min(0.8, s.t / 60) + (dp < s.penR + 4 ? 1.2 : 0);
          const [px, pz] = this.toward(g, s, f, s.pen.x, s.pen.z, dt), pl = Math.hypot(px, pz) || 1;
          tx += px / pl * pull; tz += pz / pl * pull;
          if (f.bold) { const w = Math.sin(s.t * 3 + f.i) * 0.5; [tx, tz] = [tx - tz * w, tz + tx * w]; }
          sp = E.fleeMps * pace * (f.scare > 0 ? 1.3 : 1) * (o.fleeK || 1);
          if (f.state !== 'run') { f.state = 'run'; if (gate(s, 'yelp', 0.5)) g.sfx(o.sfx || T.sfx, { at: a, vol: 0.35, rate: g.rand.range(0.9, 1.2) }); if (s.T.cast !== 'dink' || o.cast) mood(a, 'panic', 1.5); }
        } else if (f.state === 'run') { f.state = 'roam'; f.t = 0.5; f.wx = f.wz = 0; }
      } else if (d < 2.2) this.join(g, s, f);
      if (f.state === 'roam') {
        if (f.t <= 0) {
          f.t = g.rand.range(1.2, 3);
          if (g.rand() < 0.4) { f.wx = f.wz = 0; if (g.rand() < 0.5) a.do(g.rand.pick(['scratch', 'yawn', 'shrug', 'twirl']), { upper: true }); }
          else { const far = flat(a, s.c) > s.area * 0.8, ang = far ? yawTo(a, s.c) + g.rand.range(-0.6, 0.6) : g.rand() * 6.28; f.wx = Math.sin(ang); f.wz = Math.cos(ang); }
        }
        tx = f.wx; tz = f.wz; sp = E.wanderMps * pace;
      }
      // keep a little apart
      let l = Math.hypot(tx, tz); if (l > 1e-3) { tx /= l; tz /= l; } else sp = 0;
      let sx = 0, sz = 0;
      for (const q of s.flock) if (q !== f) { const dx = a.x - q.a.x, dz = a.z - q.a.z, m = Math.hypot(dx, dz); if (m < 0.8 && m > 1e-3) { sx += dx / m * (0.8 - m); sz += dz / m * (0.8 - m); } }
      f.vx = damp(f.vx, tx * sp + sx * 2, 8, dt); f.vz = damp(f.vz, tz * sp + sz * 2, 8, dt);
      const ox = a.x, oz = a.z; a.x += f.vx * dt; a.z += f.vz * dt;
      // stay inside the pasture
      const dc = flat(a, s.c); if (f.state !== 'follow' && dc > s.area && dp > s.penR + 2) { const lim = Math.max(s.area, flat(s.pen, s.c) + s.penR); if (dc > lim) { a.x = s.c.x + (a.x - s.c.x) / dc * lim; a.z = s.c.z + (a.z - s.c.z) / dc * lim; } }
      g.world.collide(a, 0.3);
      const moved = Math.hypot(a.x - ox, a.z - oz) / (dt || 1);
      if (sp > 1 && moved < sp * 0.3) {
        f.stuck += dt;
        // slide along toward the pen when pinned
        if (f.stuck > 0.4) { const [px, pz] = this.toward(g, s, f, s.pen.x, s.pen.z, dt), pl = Math.hypot(px, pz) || 1; a.x += px / pl * 3 * dt; a.z += pz / pl * 3 * dt; if (f.stuck < 2) g.world.collide(a, 0.3); }
        if (f.stuck > 3 && f.state === 'follow') { const q = open(g, p.rel(0, 0, -1)); a.x = q.x; a.z = q.z; f.stuck = 0; }
      } else f.stuck = Math.max(0, f.stuck - dt);
      a.y = g.world.ground(a.x, a.z, a.y + 0.5); a.speed = damp(a.speed, moved, 12, dt);
      if (moved > 0.3) a.yaw = turn(a.yaw, Math.atan2(f.vx, f.vz), 10, dt);
      if (dp < s.penR) this.home(g, s, f);
    }
    s.marks = s.flock.filter(f => f.state !== 'home' && f.state !== 'follow').map(f => ({ at: f.a, kind: s.flee ? 'foe' : 'ally', edge: true }));
    s.count = `${s.got}/${s.need}`;
    s.bars = [hpBar(o.goalLabel || T.label, s.got / s.need, '#ffc040')];
    if (s.got >= s.need) {
      const par = o.par || 12 + s.need * 6;
      return done(g, s, s.t < par ? 1 : s.t < par * 1.6 ? 0.7 : 0.5, { t: 1, fn: () => { p.do('cheerOnce'); for (const f of s.flock) if (f.state === 'home' && !s.flee) f.a.do('cheerOnce'); } });
    }
    if (s.time && clock(g, s, s.time, o.clock || '') <= 0) {
      if (o.hard && !isSoft(g, s)) return lose(g, s, 'Cut! They got away.');
      say(g, s, 'fail'); for (const f of s.flock) if (f.state !== 'home') { const q = this.slot(g, s, f); f.a.x = q.x; f.a.z = q.z; f.a.y = q.y; this.home(g, s, f, true); }
      return done(g, s, 0.3, { sfx: 'wahwah', crowd: false, t: 0.6 });
    }
  },
  toward(g, s, f, x, z, dt) {
    const a = f.a;
    if (!g.world.cols.length) return [x - a.x, z - a.z];
    f.rt = (f.rt || 0) - dt;
    if (f.rt <= 0 || !f.route) { f.rt = 0.6 + f.i * 0.03; f.route = g.world.path(a, { x, y: a.y, z }); }
    let w = f.route[0]; if (f.route.length > 1 && flat(w, a) < 0.4) { f.route.shift(); w = f.route[0]; }
    return f.route.length > 1 ? [w.x - a.x, w.z - a.z] : [x - a.x, z - a.z];
  },
  slot(g, s, f) { const ang = f.i * 2.4, r = s.penR * 0.6 * Math.sqrt((f.i + 0.5) / s.flock.length); return onFloor(g, [s.pen.x + Math.sin(ang) * r, s.pen.y, s.pen.z + Math.cos(ang) * r]); },
  join(g, s, f) {
    if (f.state === 'follow' || f.state === 'home') return;
    f.state = 'follow'; f.stuck = 0; s.last = f.a; f.a.do('jump', { speed: 1.6 }); mood(f.a, 'joy', 1.5);
    if (gate(s, 'join', 0.12)) g.sfx(s.o.sfx || s.T.sfx, { at: f.a, vol: 0.45, rate: streakRate(s.flock.filter(q => q.state === 'follow').length) });
    cue(s, 'join', { a: f.a }); say(g, s, 'join');
  },
  home(g, s, f, quiet) {
    f.state = 'home'; s.got++; s.last = f.a; const a = f.a;
    a.speed = 0; a.pose(s.o.homePose || s.T.cheer); a.face(g.player);
    if (!quiet) { g.sfx(s.o.homeSfx || s.T.home, { vol: 0.5, rate: streakRate(s.got - 1) }); bonus(g, s, 100, 'herd', s.got % 3 === 0 ? 'good' : undefined); cue(s, 'home', { a }); say(g, s, 'home'); }
    s.o.onHome?.(g, s, a);
  },
  bot(g, s, I, dt) {
    const p = g.player, free = s.flock.filter(f => f.state === 'roam' || f.state === 'run'), fol = s.flock.filter(f => f.state === 'follow');
    if (s.botF && !free.includes(s.botF)) s.botF = null;
    if (!s.flee) {
      if (fol.length >= 3 || (!free.length && fol.length)) { if (flat(p, s.pen) > s.penR * 0.5) nav(g, s, s.pen, dt); return; }
      const f = s.botF ||= nearest(free, p, f => f.a); if (!f) return;
      if (flat(f.a, p) < E.callRM * 0.7 && s.cd <= 0) I.press('a');
      nav(g, s, f.a, dt); return;
    }
    const f = s.botF ||= nearest(free, p, f => f.a); if (!f) return;
    const a = f.a, dp = flat(a, s.pen) || 1, ux = (a.x - s.pen.x) / dp, uz = (a.z - s.pen.z) / dp;
    const behind = { x: a.x + ux * 1.8, y: a.y, z: a.z + uz * 1.8 };
    const rel = ((p.x - a.x) * ux + (p.z - a.z) * uz);
    if (rel < 0.3 && flat(p, a) < 5) { // swing wide around it
      const side = ((p.x - a.x) * -uz + (p.z - a.z) * ux) > 0 ? 1 : -1, w = { x: a.x - uz * side * 3.5 + ux * 2.5, y: a.y, z: a.z + ux * side * 3.5 + uz * 2.5 };
      if (!g.world.blocked(w.x, w.z, 0.4, a.y) && (s.swing = (s.swing || 0) + dt) < 4) { nav(g, s, w, dt); return; }
    } else s.swing = 0;
    if (rel > 0 && flat(p, a) < 5 && s.cd <= 0) I.press('a');
    const tgt = rel > 0.3 && flat(p, behind) < 1.5 ? a : g.world.blocked(behind.x, behind.z, 0.4, a.y) ? a : behind;
    if (tgt === a && flat(p, a) < 1) { push(g, I, -ux, -uz, 0.5); if (s.cd <= 0) I.press('a'); return; }
    nav(g, s, tgt, dt);
  },
  end(g, s) {
    g.speedK = 1;
    for (const f of s.flock) { const a = f.a; a.driven = f.was; a.solid = f.solid; a.speed = 0; if (f.own && !s.o.keepPose) a.pose(f.k.loop); }
    walkCamEnd(g, s);
    if (s.o.keep) sweep(s, true); else sweep(s);
  },
});
