import lines from './lines/sentinel.js';
import { ch, ramp, W, D, TUNE, npc, posed, sit, shot, cut, talk, topics, reply, to, shake, clamp, damp, lerp, mix3, diff, eyeOf, aimAt, heard, hold } from './lib.js';
import { act, held, keyName, steerName, steerAxis, balance, timing, GREEN, AMBER } from './play.js';

const model = (g, n) => (g.env.models?.[n] ? n : 'tr_' + n);
function ship(g) {
  let s = g.props.get('ship');
  if (!g.env.models?.neb) { s?.show(false); s = g.addProp('trship', { kind: 'neb', model: 'tr_neb', pos: [...(s?.pos || [0, 0, 0])], size: [14, 12, 40], data: { ...(s?.data || {}) } }); }
  return s;
}
const squid = (g, pos, yaw = 0) => g.addProp('squid', { kind: 'sentinel', model: model(g, 'sentinel'), pos, yaw, size: [3, 3, 10], data: { mode: 'swim', speed: 1, eyes: 1 } });
const ghost = g => posed(g, 'neo:ship', [0, -30, 0, 0], 'idle', { visible: false });
function aim(p, to) { const d = [to[0] - p.pos[0], to[1] - p.pos[1], to[2] - p.pos[2]]; p.rot = [-Math.atan2(d[1], Math.hypot(d[0], d[2])), Math.atan2(d[0], d[2]), 0]; p.yaw = p.rot[1]; }

function cockpit(g) {
  const C = {
    dozer: sit(g, 'dozer:ship', 'pilot', 'sit_drive'), trinity: sit(g, 'trinity:ship', 'copilot', 'sit'),
    morpheus: npc(g, 'morpheus:ship', [0.75, 0, -0.7, -0.2], { mode: 'fixed' }), tank: npc(g, 'tank:ship', [-0.75, 0, -1.7, 0.5], { mode: 'fixed' }),
    neo: posed(g, 'neo:ship', [-0.55, 0, -0.6, 0.2], 'idle_tense'),
  };
  return C;
}
// Hand-placed coverage for the cramped cockpit. Pilots are seen from the dashboard, the others from between the seats.
const MARKS = { dozer: [0.05, 1.5, 1.45], trinity: [-0.05, 1.5, 1.45], morpheus: [-0.05, 1.75, 0.45], neo: [0.15, 1.72, 0.5], tank: [0.45, 1.7, -1.25] };
function cabin(g, a, other, kind = 'close', o = {}) {
  const e = eyeOf(a), m = MARKS[a.id] || [0, 1.7, 0.3], far = kind === 'medium' || kind === 'two';
  const pos = far ? mix3(m, e, -0.12) : m;
  const p = shot(g, pos, [e[0], e[1] - (far ? 0.16 : 0.07), e[2]], o.dur || 4, mix3(pos, e, 0.08), far ? 48 : 36, { linear: true, aperture: 0.5 });
  aimAt(g, a); return p;
}
const CAB = { frame: cabin, keepCamera: true };
const front = (g, dur = 5) => shot(g, [0, 1.75, 1.75], [0, 1.35, -0.8], dur, [0, 1.7, 1.6], 62, { tall: { pos: [0.2, 1.95, 1.25], look: [0.1, 1.45, -0.8], fov: 60 } });
const rear = (g, dur = 5) => shot(g, [0.1, 2.05, -2.3], [0, 1.3, 2], dur, [0.1, 2.0, -2.0], 65, { tall: false });

export default {
  id: 'sentinel', lines, sets: ['sewer', 'neb-cockpit'], cast: ['neo:ship', 'dozer:ship', 'trinity:ship', 'morpheus:ship', 'tank:ship'],
  beats: [
    { id: 'warning', title: 'Contact', film: [3541, 3579], set: 'sewer', async run(g) {
      ghost(g); const s = ship(g); s.pos = [0, 4, -160];
      g.music('tension', { level: 0.5 }); g.sfx('engine');
      g.every(dt => { if (g.setId === 'sewer') s.pos[2] += dt * 14; });
      await cut(g, async () => {
        g.cam.drive(c => { c.pos = [s.pos[0] + 18, s.pos[1] + 4, s.pos[2] + 30]; c.look = [...s.pos]; c.fov = 50; }); await W(g, 3);
        const z0 = s.pos[2] + 34; g.cam.drive(c => { c.pos = [-17, -9, z0]; c.look = [s.pos[0], s.pos[1] - 1, Math.min(s.pos[2] + 6, z0 - 8)]; c.fov = 60; }); await W(g, 2);
        await to(g, 'neb-cockpit', { fade: 0, in: 0.2, setup: () => { cockpit(g); rear(g, 6); ch(g, { contact: 0.2 }); } });
        await talk(g, ['warn.1', 'warn.2'], { frame: cabin, kinds: ['close', 'medium'] });
      }, { keepCamera: true });
      shot(g, [0, 1.75, 0.7], [0, 1.3, 1.5], 0, null, 45, { tall: false });
      await g.interact(null, 'Study the hologram');
      g.sfx('beep'); g.sfx('alarm', { vol: 0.4 }); ramp(g, 'contact', 0.2, 0.6, 6);
      await cut(g, () => talk(g, 'warn.3', { frame: cabin, kind: 'close' }), { keepCamera: true });
      await reply(g, [['squid.1', ['squid.2', 'squid.3']]], { ...CAB, kinds: ['close', 'close', 'medium'] });
      await cut(g, () => talk(g, 'land', { frame: cabin, kinds: ['medium', 'close'] }), { keepCamera: true });
    } },

    { id: 'land', title: 'Set her down', film: [3579, 3609], set: 'sewer', async run(g) {
      ghost(g); const s = ship(g); s.pos = [14, 14, -20]; s.data.power = 1; s.data.hover = 1;
      g.music('tension', { level: 0.6 });
      g.cam.drive((c, dt) => { const want = [s.pos[0] * 0.7 + 14, Math.min(40, s.pos[1] + 18), s.pos[2] - 42]; c.pos = want; c.look = [s.pos[0] * 0.6, -12, s.pos[2] * 0.6 + 5]; c.fov = 55; });
      hold(g, { keep: [{ at: () => s.pos, r: 9 }, { at: [0, -18, 0], r: 7 }], pull: 30, swing: 0 });
      const R = TUNE.landRadiusM * diff(g);
      g.addProp('pad', { kind: 'pad', model: 'tr_pad', pos: [0, -18, 0], size: [R * 2, 1, R * 2], data: { r: R } });
      // Bring the ship down onto the marked shelf against a cross-current.
      const r = await act(g, { kind: 'land', max: 60, timeout: { off: 9 }, state: { vx: 0, vz: 0, title: 'Help Dozer set her down', sub: g => `Steer with ${steerName(g)}, hold ${keyName(g)} to descend faster`, gauges: [{ label: 'Altitude', v: 1 }, { label: 'Alignment', v: 0, color: AMBER }],
        dial: { k: 2.8, draw(c, cx, cy, r, st) {
          const k = r / 25, ok = st.ok, m = clamp(r / 40, 0.7, 1.3);
          c.strokeStyle = 'rgba(140,210,255,.5)'; c.lineWidth = 1.5; c.beginPath(); c.arc(cx, cy, r, 0, 7); c.stroke();
          c.fillStyle = ok ? 'rgba(125,255,168,.35)' : 'rgba(255,196,107,.15)'; c.strokeStyle = ok ? GREEN : AMBER; c.lineWidth = 2; c.setLineDash(ok ? [] : [4, 3]);
          c.beginPath(); c.arc(cx, cy, R * k, 0, 7); c.fill(); c.stroke(); c.setLineDash([]);
          const x = cx - clamp(s.pos[0], -24, 24) * k, y = cy - clamp(s.pos[2], -24, 24) * k;
          c.fillStyle = '#fff'; c.beginPath(); c.moveTo(x, y - 9 * m); c.lineTo(x + 5 * m, y + 6 * m); c.lineTo(x - 5 * m, y + 6 * m); c.closePath(); c.fill();
        } } },
        update(st, dt, g, inp) {
          const q = g.quick ? 5 : 1, drift = TUNE.landDriftMps2 / diff(g);
          const [ax, ay] = steerAxis(inp, st, dt);
          st.vx = damp(st.vx + (-ax * TUNE.landThrustMps2 + Math.sin(st.t * 0.8) * drift) * dt * q, 0, 1.2, dt);
          st.vz = damp(st.vz + (ay * TUNE.landThrustMps2 + Math.cos(st.t * 0.6) * drift) * dt * q, 0, 1.2, dt);
          s.pos[0] = clamp(s.pos[0] + st.vx * dt * q, -25, 25); s.pos[2] = clamp(s.pos[2] + st.vz * dt * q, -25, 25);
          const off = Math.hypot(s.pos[0], s.pos[2]), ok = st.ok = off < R;
          const desc = TUNE.landDescendMps * (held(inp) ? 2 : 0.6) * (ok || s.pos[1] > 0 ? 1 : 0.1) * q;
          s.pos[1] -= desc * dt; s.rot = [st.vz * 0.01, 0, -st.vx * 0.015];
          st.gauges[0].v = (s.pos[1] + 12) / 26; st.gauges[1].v = 1 - clamp(off / 20, 0, 1); st.gauges[1].color = ok ? GREEN : AMBER;
          st.title = ok ? 'Hold her steady' : 'Drift over the landing shelf';
          if (s.pos[1] <= -12) return { off };
        },
        bot(st, inp) { inp.mx = clamp(s.pos[0] * 0.3 + st.vx * 0.3, -1, 1); inp.my = clamp(-s.pos[2] * 0.3 - st.vz * 0.3, -1, 1); if (Math.hypot(s.pos[0], s.pos[2]) < R) inp.press('attack'); else inp.release('attack'); },
        end: () => g.input.release('attack') });
      g.prop('pad').show(false); s.pos[1] = -12; s.rot = [0, 0, 0]; s.data.hover = 0;
      g.sfx('land_hard'); shake(g, 0.5); g.fx('splash', { pos: [s.pos[0], -19, s.pos[2]], scale: 8 });
      g.score(r.off < R / 2 ? 250 : 100, 'landing'); g.toast(r.off < R / 2 ? 'Soft landing' : 'Down in one piece');
      await cut(g, async () => {
        await shot(g, [s.pos[0] + 10, 30, s.pos[2] - 10], [...s.pos], D(g, 2), [s.pos[0] + 8, 26, s.pos[2] - 8], 55);
        await to(g, 'neb-cockpit', { fade: 0, in: 0.2, setup: () => { cockpit(g); front(g, 5); } });
        await talk(g, 'emp.1', { frame: cabin, kind: 'close' });
      }, { keepCamera: true });
      shot(g, [0, 1.5, -0.2], [0, 2.2, 0.9], 0, null, 55, { tall: false });
      await timing(g, { n: 3, title: 'Cut the power buses in order', label: 'Breaker', sweep: 1.3, window: 0.26, onHit: k => { g.sfx('lever'); ch(g, { power: 1 - k * 0.3 }); if (k === 1) g.say('emp.2', { wait: false }); } });
      ch(g, { power: 0.1 }); g.music('none'); g.ambience('hum'); await W(g, 0.8); await heard(g);
    } },

    { id: 'silent', title: 'Silent running', film: [3609, 3642], set: 'neb-cockpit', stage: { variant: 'dark', ambience: 'hum' }, async run(g) {
      const C = cockpit(g); ch(g, { emp: 1 }); g.music('stealth', { level: 0.3 });
      for (const a of Object.values(C)) a.emote('focus', 0.6);
      await cut(g, async () => { shot(g, [0.4, 1.2, 0.9], [0.1, 0.78, 1.3], 2, [0.35, 1.1, 1.0], 35, { tall: false }); g.sfx('click'); await W(g, 1); await talk(g, 'emp.3', { frame: cabin, kind: 'close' }); }, { keepCamera: true });
      await topics(g, [{ line: 'what.1', then: ['what.2', 'what.3'] }, { line: 'where.1', then: ['where.2', 'where.3', 'where.4'] }], { ...CAB, prompt: 'Whisper', kinds: ['close'] });
      await cut(g, async () => { await talk(g, 'quiet.1', { frame: cabin, kind: 'close' }); shot(g, [0, 1.6, 0.5], [0, 4, 40], 3, [0, 1.6, 1.0], 50, { tall: false }); g.sfx('sentinel', { vol: 0.5 }); await W(g, 2); }, { keepCamera: true });
    } },

    { id: 'pass', title: 'Search and destroy', film: [3642, 3668], set: 'neb-cockpit', stage: { variant: 'dark', ambience: 'hum' }, async run(g) {
      let C = cockpit(g); ch(g, { emp: 1 }); g.music('dread', { level: 0.6 });
      // It comes down the tunnel toward the glass, hangs in front of it, then slides away overhead.
      const path = u => { const a = Math.min(1, u / 0.6), b = Math.max(0, (u - 0.6) / 0.4), e = 1 - (1 - a) ** 2; return [lerp(-6, 1.5, e) + Math.sin(u * 7) * 1.5 + b * 9, 3.2 + Math.sin(u * 5) * 0.6 + b * b * 8, lerp(26, 8, e) - b * 3]; };
      let sq = squid(g, path(0), Math.PI); sq.show(false);
      await cut(g, () => talk(g, 'still.1', { frame: cabin, kind: 'close', with: 'neo' }), { keepCamera: true });
      sq.show(true);
      g.cam.drive(c => { c.pos = [0.45, 1.42, 1.55]; c.look = mix3([0.45, 2.5, 20], sq.pos, 0.8); c.fov = 55; ch(g, { track: sq.pos }); });
      g.sfx('sentinel'); g.sfx('heartbeat');
      let beat = 0, scan = g.emit('searchlight', { pos: [...sq.pos], to: [0, 0, 4], color: '#ff2a20', length: 50, angle: 0.07, intensity: 0.8, lag: 3 });
      const hold = (sec, title, f, aimAt) => balance(g, { title, label: 'It passes', noiseLabel: 'Noise', sec, drift: 0.75, missText: 'It heard something', fail: 3, failText: 'The Sentinel found the ship.',
        intensity: s => 0.7 + s.p * 0.8,
        onMiss: () => { g.sfx('sentinel_attack', { vol: 0.6 }); shake(g, 0.3); sq.data.mode = 'open'; g.after(1.5, () => { sq.data.mode = 'swim'; }); },
        update: (s, dt) => {
          const u = clamp(s.p, 0, 1); sq.pos = f(u); aim(sq, aimAt(u));
          scan.set({ pos: [...sq.pos], to: sq.data.mode === 'open' ? aimAt(u, true) : aimAt(u, true, s.t) });
          beat -= dt; if (beat < 0) { beat = 1.1 - s.noise * 0.5; g.sfx('heartbeat', { vol: 0.5 }); } g.grade({ vignette: 0.4 + s.noise * 0.5 });
        } });
      await hold(9, 'Do not move', path, (u, scanAt, t) => (scanAt ? (t === undefined ? [0, 1.6, 2.5] : [Math.sin(t * 0.9) * 6, -1 + Math.sin(t * 1.3) * 2, 5]) : u < 0.6 ? [0, 2, 0] : path(u + 0.03)));
      // Exterior: the Sentinel sweeps over the hull.
      let s;
      const sweep = u => [lerp(-12, 6, u) + Math.sin(u * 6) * 3, lerp(4, 0, Math.sin(u * Math.PI)), lerp(34, -30, u)];
      await to(g, 'sewer', { variant: 'landed', fade: 0, in: 0.2, setup: () => { ghost(g); s = ship(g); s.data.power = 0.05; s.data.lights = 0; sq = squid(g, sweep(0), Math.PI); } });
      scan = g.emit('searchlight', { pos: [...sq.pos], to: [0, -8, 0], color: '#ff2a20', length: 40, angle: 0.1, intensity: 1, lag: 4 });
      g.cam.drive(c => { c.pos = [sq.pos[0] + 13, sq.pos[1] + 2, sq.pos[2] - 11]; c.look = mix3([0, -10, 0], sq.pos, 0.7); c.fov = 55; });
      g.sfx('sentinel');
      await hold(8, 'Hold your breath', sweep, (u, scanAt, t) => (scanAt ? [t === undefined ? 0 : Math.sin(t) * 6, -8, clamp(sq.pos[2] - 6, -18, 18)] : sweep(u + 0.02)));
      await to(g, 'neb-cockpit', { variant: 'dark', ambience: 'hum', fade: 0, in: 0.2, setup: () => { C = cockpit(g); ch(g, { emp: 1 }); } });
      g.grade({ vignette: 0 });
      await cut(g, async () => {
        await talk(g, 'clear', { frame: cabin, kinds: ['close', 'medium'] });
        ch(g, { power: 1, emp: 0 }); g.sfx('lever'); g.music('ship', { level: 0.4 }); g.ambience('ship');
        for (const a of Object.values(C)) a.emote('neutral');
        C.dozer.anim('sigh'); await front(g, D(g, 2.5)); await g.fadeOut(0.8);
      }, { keepCamera: true });
    } },
  ],
};
