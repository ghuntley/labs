// Timing on the beat. See README.md.
import { clamp, damp, lerp, turn } from '../core/util.js';
import { FEEL, activity, done, lose, say, has, cue, win, isTouch, crowd, flub, quip, mood, strike, gate, keep, seated } from './util.js';

const R = FEEL.rhythm;
const LANE_BTN = [['a'], ['a', 'b'], ['b', 'a', 'c']];

// Each style brings a groove, sounds and body language.
export const GROOVES = {
  plain: { bpm: 100, sfx: ['tick', 'tick', 'tick'], groove: 'click', pattern: 'x.x.x.x.xxx.x.x.' },
  aisle: { bpm: 76, sfx: ['step'], groove: 'organ', pattern: 'x.x.x.x.x.x.x...', names: ['Step'], act: null, missAct: 'bump', fx: 'petals' },
  radar: { bpm: 104, sfx: ['bleep', 'sweep', 'creep'], groove: 'radar', pattern: 'a.a.b.b.a.b.c...a.b.a.b.abc.a...', names: ['Bleep', 'Sweep', 'Creep'], act: ['point', 'wave', 'shrug'], div: 2 },
  dinks: { bpm: 120, sfx: ['dink', 'dinkLo'], groove: 'dinks', pattern: 'a.a.a.a.b.b.a...aab.aab.a.b.a...', names: ['Dink', 'Donk'], act: ['jump', 'stomp'], div: 2 },
  code: { bpm: 80, sfx: ['keypad'], groove: 'tense', pattern: 'x...x...x...x...x', names: ['Key in'], act: ['press'], labels: ['1', '2', '3', '4', '5'] },
  dance: { bpm: 132, sfx: ['tap', 'tapHi', 'cymbal'], groove: 'vaudeville', pattern: 'a.b.a.b.aab.c...b.a.b.a.bba.c...', names: ['Kick', 'Cane', 'Ta-da'], act: ['kick', 'twirl', 'cheerOnce'], pose: 'dance', div: 2, fx: 'notes' },
  march: { bpm: 112, sfx: ['snare', 'stomp'], groove: 'march', pattern: 'a.b.a.b.a.b.aab.', names: ['Left', 'Right'], act: ['stomp', 'saluteOnce'], div: 2 },
  chant: { bpm: 108, sfx: ['stomp', 'clap'], groove: 'chant', pattern: 'a.b.b...a.b.b...a.b.b.b.', names: ['Stomp', 'Clap'], act: ['stomp', 'cheerOnce'], div: 2 },
};
// Without a style, the backing follows whatever the score was playing.
const FITS = { romance: 'tender', sad: 'tender', royal: 'tender', mystery: 'tender', temple: 'tender', desert: 'tender', wedding: 'organ', dinks: 'dinks', circus: 'romp', ragtime: 'vaudeville', diner: 'vaudeville', shop: 'romp', funk: 'romp', villain: 'march', maid: 'march', action: 'march', chase: 'march', duel: 'march', escape: 'march', heroic: 'march', theme: 'march', triumph: 'march', tension: 'tense', sneak: 'tense', mob: 'tense' };
const FLUBS = ['The band pretends not to notice.', 'Bold interpretation of the tempo.', 'Somewhere a conductor weeps.'];

export const rhythm = activity({
  id: 'rhythm', buttons: { a: 'Hit' }, stick: false, hint: 'Hit each note as it reaches the line.',
  init(g, s, o) {
    const G = s.G = GROOVES[o.style || o.preset] || GROOVES.plain; s.style = GROOVES[o.style || o.preset] ? o.style || o.preset : 'plain';
    const custom = o.pattern || o.beats;
    s.bpm = o.bpm || G.bpm; const div = s.div = o.div || (custom ? 1 : G.div || 1);
    const spb = s.spb = 60 / s.bpm / div; s.beat = 60 / s.bpm;
    let pat = o.pattern || (o.beats ? 'x'.repeat(o.beats) : G.pattern);
    if (o.repeat) pat = pat.repeat(o.repeat);
    pat = pat.replace(/\|/g, '');
    const low = pat.toLowerCase();
    s.lanes = /c/.test(low) ? 3 : /b/.test(low) ? 2 : 1; s.btn = LANE_BTN[s.lanes - 1];
    const names = o.names || (G.names && G.names.length >= s.lanes ? G.names : s.lanes === 2 ? ['Left', 'Right'] : ['Left', 'Hit', 'Right']);
    s.names = s.btn.map((b, i) => o.names?.[i] || (s.lanes === 1 ? G.names?.[0] || 'Hit' : names[i]));
    g.activity.buttons = Object.fromEntries(s.btn.map((b, i) => [b, s.names[i]]));
    // count in on whole beats
    const beatsIn = o.countIn ?? Math.max(2, Math.min(R.countInBeats, Math.ceil(1.6 / s.beat)));
    s.t0 = o.lead ?? Math.max(beatsIn * s.beat, g.quick ? 0.5 : 1.2);
    if (g.quick && o.lead === undefined) s.t0 = Math.min(s.t0, 1.0);
    s.notes = []; let last = null;
    const labels = o.labels || (!custom || o.labels ? G.labels : null);
    [...pat].forEach((ch, i) => {
      const t = s.t0 + i * spb;
      if (ch === '-' || ch === '=') { if (last) last.hold = t + spb - last.t; return; }
      if (ch === '.' || ch === ' ' || ch === '_') { last = null; return; }
      const c = ch.toLowerCase(), rest = c === 'r' || c === '!';
      const lane = rest ? 0 : Math.max(0, 'abc'.indexOf(c));
      const n = { t, lane, i: s.notes.filter(q => !q.rest).length, step: i, ch, hold: 0, rest };
      if (rest) n.i = -1; else if (labels) n.label = String(labels[n.i % labels.length]);
      s.notes.push(n); last = rest ? null : n;
    });
    s.real = s.notes.filter(n => !n.rest).length;
    Object.assign(s, { score: 0, combo: 0, best: 0, hits: 0, misses: 0, flash: [0, 0, 0], judged: [], beatI: -99, holding: [] });
    const endN = s.notes.at(-1); s.end = (endN ? endN.t + endN.hold : s.t0) + R.tailS;
    s.lead = o.ahead || clamp(s.beat * 3, 1.2, 2.2);
    const snd = [].concat(o.sfx || [])[0] || '';
    s.groove = o.groove !== undefined ? o.groove : s.style !== 'plain' ? G.groove : /bleep|sweep|creep|beep/.test(snd) ? 'radar' : /organ/.test(snd) ? 'organ' : /keypad|dial/.test(snd) ? 'tense' : /timpani|drumroll/.test(snd) ? 'march' : /dink/i.test(o.text || '') ? 'dinks' : FITS[g.music_] || G.groove;
    s.panel = { kind: 'lanes', look: 'rhythm', n: s.lanes, btn: s.btn, notes: [], lead: s.lead, pulse: -s.t0 / s.beat, combo: 0, s, size: [s.lanes === 1 ? 150 : s.lanes * 78, 190] };
    s.who = o.who ? g.thing(o.who, true) : g.player;
    s.acts = o.act !== undefined ? (o.act ? [].concat(o.act) : null) : G.act ? [].concat(G.act) : null;
    s.crew = [].concat(o.crew || []).map(a => g.thing(a, true)).filter(Boolean);
    s.kept = [s.who, ...s.crew].filter(Boolean).map(keep);
    const pose = o.pose ?? G.pose; if (pose) for (const a of [s.who, ...s.crew]) if (a && !seated(a)) a.pose(pose);
    // stepping along a route, one stride per note
    const to = o.to || o.path;
    if (to && s.who) {
      const pts = [{ x: s.who.x, y: s.who.y, z: s.who.z }, ...(o.path || [o.to]).map(q => g.spot(q))];
      let L = 0; const seg = []; for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z); seg.push({ a: pts[i - 1], b: pts[i], l, d: L }); L += l; }
      s.route = { seg, L, d: 0, goal: 0, per: L / Math.max(1, s.real) };
      s.walkers = [s.who, ...s.crew].map(a => ({ a, dx: a.x - s.who.x, dz: a.z - s.who.z, was: a.driven }));
      for (const w of s.walkers) { w.a.stop(); w.a.driven = true; }
    }
    if (s.notes.some(n => n.hold) && !o.hint) g.hint('Hit on the line. Keep holding through the long notes.', 6);
    else if (s.notes.some(n => n.rest) && !o.hint) g.hint('Hit on the line, and freeze on the red crosses.', 6);
  },
  along(s, d) { const r = s.route, q = r.seg.find(q => d <= q.d + q.l) || r.seg[r.seg.length - 1], u = clamp((d - q.d) / (q.l || 1), 0, 1); return { x: lerp(q.a.x, q.b.x, u), z: lerp(q.a.z, q.b.z, u), y: lerp(q.a.y, q.b.y, u), yaw: Math.atan2(q.b.x - q.a.x, q.b.z - q.a.z) }; },
  walk(g, s, dt) {
    const r = s.route; if (!r) return;
    const prev = r.d; r.d = damp(r.d, r.goal, 7, dt); if (r.goal - r.d < 0.005) r.d = r.goal;
    const q = this.along(s, r.d), sp = (r.d - prev) / (dt || 1);
    for (const w of s.walkers) { const a = w.a; a.x = q.x + w.dx; a.z = q.z + w.dz; a.y = a.fixed ? a.y : g.world.ground(a.x, a.z, q.y + 0.6); a.speed = damp(a.speed, sp, 12, dt); let yaw = q.yaw;
      // dancers keep playing to the house while they travel
      if (s.o.face !== undefined) { if (s.o.face !== null) { const f = typeof s.o.face === 'number' ? null : g.pos(s.o.face); yaw = f ? Math.atan2(f.x - a.x, f.z - a.z) : s.o.face; } }
      else if (s.style === 'dance' && g.cam.mode !== 'follow') yaw = Math.atan2(g.cam.pos.x - a.x, g.cam.pos.z - a.z);
      if (r.L > 0.1) a.yaw = turn(a.yaw, yaw, 8, dt); }
  },
  sound(g, s, n, r) {
    const o = s.o; let name = Array.isArray(o.sfx) ? o.sfx[n.lane % o.sfx.length] : o.sfx || s.G.sfx[n.lane % s.G.sfx.length];
    if (o.notes) name = o.notes[n.i % o.notes.length] || name;
    const rate = s.style === 'code' ? 1 + n.i * 0.1 : o.sfx && s.lanes > 1 && !Array.isArray(o.sfx) ? 1 + n.lane * 0.25 : !o.sfx && s.style === 'plain' ? [1, 1.26, 1.5][n.lane] : 1;
    g.sfx(name, { vol: r === 'ok' ? 0.5 : 0.8, rate });
  },
  judge(g, s, n, r) {
    const o = s.o; n.done = r; n.at = s.t;
    s.score += { perfect: 1, good: 0.7, ok: 0.4, miss: 0 }[r];
    s.judged.push({ lane: n.lane, r, t: s.t, rest: n.rest }); if (s.judged.length > 6) s.judged.shift();
    if (s.route && !n.rest) s.route.goal = Math.min(s.route.L, s.route.per * (n.i + 1));
    if (n.rest) {
      if (r === 'miss') { s.combo = 0; s.misses++; g.sfx('scratch', { vol: 0.5 }); if (s.who) s.who.do('startle'); say(g, s, 'miss'); }
      else { g.award(50, 'freeze'); say(g, s, 'freeze'); }
      o.onRest?.(g, s, n, r); return;
    }
    // keep the tally meaningful on long charts
    const every = Math.max(1, Math.ceil(s.real / 6));
    if (n.i % every === every - 1 || (r === 'miss' && gate(s, 'missRate', 2))) g.rate(r, 0.2 * every); else g.award({ perfect: 80, good: 45, ok: 15, miss: 0 }[r], r);
    s.note = n;
    if (r !== 'miss') {
      s.hits++; s.combo = r === 'ok' ? s.combo : s.combo + 1; s.best = Math.max(s.best, s.combo); s.flash[n.lane] = 1;
      this.sound(g, s, n, r);
      const act = s.acts && s.acts[(s.lanes > 1 && !o.cycle ? n.lane : n.i) % s.acts.length];
      if (act && s.who) strike(s.who, act, 0.05, { len: clamp(s.beat * 1.1, 0.35, 0.8), upper: !!s.route || seated(s.who) });
      for (const [i, a] of s.crew.entries()) if (act && (o.crewAct !== null)) { const ca = o.crewAct ? [].concat(o.crewAct)[(n.i + i) % [].concat(o.crewAct).length] : act; if (s.crew.length < 6 || (n.i + i) % 2) strike(a, ca, 0.06, { len: clamp(s.beat * 1.1, 0.35, 0.8), upper: !!s.route || seated(a) }); }
      const fx = o.fx ?? s.G.fx;
      if (s.who && fx && fx !== 'petals' && r !== 'ok') g.fx(fx, { at: s.who.head, scale: 0.6 });
      if (s.who && r === 'perfect') mood(s.who, 'joy', 0.8);
      cue(s, 'beat', { lane: n.lane, r, n });
      if (s.combo && s.combo % R.comboEvery === 0 && r !== 'ok') { g.award(200, 'combo'); crowd(g, s, 'cheer', 0.3); if (s.who) g.fx('confetti', { at: s.who.head, scale: 0.6 }); say(g, s, 'combo'); cue(s, 'combo'); }
      if (r === 'perfect') say(g, s, 'perfect');
      say(g, s, 'hit');
    } else {
      if (s.combo >= 5) g.sfx('scratch', { vol: 0.35 });
      s.combo = 0; s.misses++;
      g.sfx(o.missSfx || (s.style === 'aisle' ? 'organStop' : 'miss'), { vol: 0.4 });
      if (s.who && o.missAct !== null && (o.missAct || !o.onBeat) && gate(s, 'stumble', 1.2)) { s.who.do(o.missAct || s.G.missAct || 'bump', { speed: 1.5, upper: !!s.route || seated(s.who) }); mood(s.who, 'nervous', 1); }
      cue(s, 'flub', { lane: n.lane });
      if (!has(s, 'miss') && s.misses % 4 === 0) quip(g, s, FLUBS);
      flub(g, s, s.lanes > 1 && isTouch(s.I) ? 'Tap the side of the screen that matches the falling note.' : 'Press just as the note lands in the ring.');
    }
    o.onBeat?.(g, s, n.i, r);
    if (r === 'miss') say(g, s, 'miss');
  },
  update(g, s, dt, I) {
    const o = s.o, w = win(g) * (isTouch(I) ? 1.15 : 1);
    const W = { perfect: R.perfectS * w, good: R.goodS * w, ok: Math.min(R.okS * w, Math.max(R.okS, 0.34)) };
    const now = s.t - (isTouch(I) ? R.touchLateS : 0) - (o.offset || 0);
    // metronome
    const bi = Math.floor((s.t - s.t0) / s.beat + 1e-6);
    if (bi !== s.beatI) {
      s.beatI = bi; s.pulseAt = s.t;
      if (bi < 0 && o.countIn !== 0) g.sfx('tick', { vol: 0.5, rate: bi === -1 ? 1.5 : 1 });
      else if (bi >= 0 && s.t < s.end - R.tailS + 0.01) { if (o.click ?? (!s.backing && s.groove)) g.sfx('tick', { vol: bi % 4 === 0 ? 0.3 : 0.18, rate: bi % 4 === 0 ? 0.75 : 0.6 }); o.onTick?.(g, s, bi); }
      cue(s, 'tick', { i: bi });
    }
    // gather presses per lane
    const pressed = [false, false, false], held = s.btn.map(b => !!I.down[b]);
    s.btn.forEach((b, i) => { if (I.take(b)) pressed[i] = true; });
    if (s.lanes === 1) { if (I.take('n') || I.take('b') || I.take('c')) pressed[0] = true; held[0] ||= I.down.n || I.down.b; }
    else {
      // a tap on the picture picks the lane under the finger
      let lane = s.tapLane; s.tapLane = undefined;
      if (lane === -1) { let bd = W.ok; lane = undefined; for (const q of s.notes) if (!q.done && !q.rest && Math.abs(q.t - now) < bd) { bd = Math.abs(q.t - now); lane = q.lane; } }
      if (lane !== undefined && lane !== null) { const ai = s.btn.indexOf('a'); if (pressed[ai] && lane !== ai) { pressed[ai] = false; pressed[lane] = true; } s.touchHeld = lane; }
      if (s.touchHeld !== undefined) { if (I.down.a) { held[s.btn.indexOf('a')] = false; held[s.touchHeld] = true; } else s.touchHeld = undefined; }
      // arrow keys double as lanes
      const kx = I.x < -0.5 ? -1 : I.x > 0.5 ? 1 : 0, ky = Math.abs(I.y) > 0.5;
      if (!g.auto) { if (kx && kx !== s.kx) pressed[kx < 0 ? 0 : s.lanes - 1] = true; if (ky && !s.ky && s.lanes === 3) pressed[1] = true; if (kx) held[kx < 0 ? 0 : s.lanes - 1] = true; if (ky && s.lanes === 3) held[1] = true; }
      s.kx = kx; s.ky = ky;
    }
    for (let i = 0; i < 3; i++) s.flash[i] = Math.max(0, s.flash[i] - dt * 4);
    for (let lane = 0; lane < s.lanes; lane++) {
      if (!pressed[lane]) continue;
      let n = null, bd = W.ok;
      for (const q of s.notes) if (!q.done && !q.rest && q.lane === lane) { const e = Math.abs(q.t - now); if (e < bd) { bd = e; n = q; } }
      if (!n && (g.assist || o.anyLane)) for (const q of s.notes) if (!q.done && !q.rest) { const e = Math.abs(q.t - now); if (e < bd) { bd = e; n = q; } }
      if (n) {
        const r = bd < W.perfect ? 'perfect' : bd < W.good ? 'good' : 'ok';
        this.judge(g, s, n, r);
        if (n.hold) { n.holding = true; n.hl = lane; n.rel = 0; s.holding.push(n); }
        continue;
      }
      const rest = s.notes.find(q => q.rest && !q.done && Math.abs(q.t - now) < Math.max(0.2, q.hold || 0));
      if (rest) { this.judge(g, s, rest, 'miss'); continue; }
      s.flash[lane] = 0.4; cue(s, 'tap', { lane });
      if (gate(s, 'stray', 0.12)) g.sfx('click', { vol: 0.25, rate: 0.8 + lane * 0.2 });
    }
    s.holding = s.holding.filter(n => {
      const left = n.t + n.hold - now;
      n.rel = held[n.hl] || g.auto || g.assist ? 0 : n.rel + dt;
      if (left <= R.holdGraceS) { n.holding = false; n.kept = true; g.award(100, 'hold'); g.sfx('good', { vol: 0.35 }); cue(s, 'beat', { lane: n.lane, r: 'good', n }); o.onHold?.(g, s, n.i, true); return false; }
      if (n.rel > 0.12) { n.holding = false; s.score -= 0.3; s.combo = 0; g.sfx('fizzle', { vol: 0.4 }); s.judged.push({ lane: n.lane, r: 'miss', t: s.t }); o.onHold?.(g, s, n.i, false); return false; }
      s.flash[n.lane] = 0.7; return true;
    });
    for (const n of s.notes) {
      if (n.done) continue;
      if (n.rest) { if (now - n.t > Math.max(0.2, n.hold)) this.judge(g, s, n, 'good'); continue; }
      if (now - n.t > W.ok) this.judge(g, s, n, g.assist ? 'ok' : 'miss');
      else if (n.t > now + 1) break;
    }
    this.walk(g, s, dt);
    s.panel.notes = s.notes.filter(n => (!n.done || n.holding) && n.t - s.t < s.lead).map(n => ({ lane: n.lane, t: n.t - s.t, hold: n.hold, rest: n.rest, label: n.label, on: n.holding }));
    s.panel.pulse = (s.t - s.t0) / s.beat; s.panel.combo = s.combo;
    s.count = s.combo >= 3 ? `${s.combo} in a row` : '';
    if (s.t > s.end) {
      const k = s.real ? s.score / s.notes.length : 1; s.k = k;
      if (o.need && k < o.need && !g.assist) return lose(g, s, 'Cut! Find the rhythm.', 0.4, () => { if (s.who && !s.route && !seated(s.who)) s.who.do('facepalm'); });
      if (s.route) s.route.goal = s.route.L;
      return done(g, s, k, { t: 0.6, fn: () => { if (s.who && k > 0.8 && !s.route && o.cheer !== false && s.acts) { s.who.do('cheerOnce', { upper: seated(s.who) }); g.fx('confetti', { at: s.who.head }); } } });
    }
  },
  coast(g, s, dt) { this.walk(g, s, dt); s.panel.notes = []; for (let i = 0; i < 3; i++) s.flash[i] = Math.max(0, s.flash[i] - dt * 4); },
  bot(g, s, I, dt) { for (const n of s.notes) if (!n.done && !n.rest && n.t - (s.t + dt) < Math.max(0.02, dt * 0.6) && s.t - n.t < 0.2) I.press(s.btn[n.lane]); },
  end(g, s) {
    if (s.route) { if (s.t > s.end - 0.1) { s.route.d = s.route.goal = s.route.L; this.walk(g, s, 0.016); } for (const w of s.walkers) { w.a.driven = !!w.was; w.a.speed = 0; } }
    for (const k of s.kept) if (!k.a.gone && (s.o.pose ?? s.G.pose)) k.a.pose(k.loop);
  },
});
