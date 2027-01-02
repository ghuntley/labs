// The bridge of Spaceball One.
import { THREE, F, ON, bank, seg, built, alarmed, emitting } from './stage.js';
import { sign, ink, lit, poster, text, fill, grad, disc, ringc, poly, scan, vignette, crest, globe, sweep, snow, schematic, termLines, mirror, feedScreen, rnd } from './art.js';
import { warpTunnel, free } from './fx.js';

const head = t => ink(t, '#1c1c1e', { f: 'wide', px: 512 });
const TAPES = [
  [['GONE WITH', 'THE SOLAR', 'WIND'], ['#c04a10', '#f0b040', '#3a1008'], 0], [['IT CAME', 'FROM THE', 'DELI'], ['#103018', '#60a040', '#e8e0a0'], 1],
  [["COLONEL'S", 'AEROBICS'], ['#e040a0', '#40c0e0', '#fff040'], 3], [['SPACEBALLS'], ['#000008', '#101830', '#e8e8ff'], 2],
  [['MOONS OF', 'OUR LIVES'], ['#402060', '#e080a0', '#fff'], 3], [['ATTACK OF', 'THE 50 FT', 'MEMO'], ['#202020', '#a02020', '#f0f0f0'], 1],
  [['CITIZEN', 'CONE'], ['#303030', '#909090', '#f8f8f8'], 0], [['THE GOOD,', 'THE BAD &', 'THE INTERN'], ['#6a3a10', '#e0a050', '#fff0c0'], 3],
  [['2001 NAPS'], ['#000', '#203060', '#ff3020'], 0], [['LUNCH AT', "TIFFANY'S", 'MOON'], ['#60c0c0', '#f0e0d0', '#222'], 1],
  [['RETURN OF', 'THE DEPOSIT'], ['#102040', '#3080c0', '#ffd040'], 2], [['BE KIND,', 'REWIND', 'TIME'], ['#f0c020', '#e06020', '#111'], 1],
];

export const art = {
  mrMocha: head('MR. MOCHA'), mrRadar: head('MR. RADAR'), mrRental: head('MR. RENTAL'), mrVideo: head('MR. VIDEO'),
  mrSnack: head('MR. SNACK'), mrFiles: head('MR. FILES'), mrNav: head('MR. NAV'), mrZoo: head('MR. ZOO'), mrCircus: head('MR. CIRCUS'), mrMall: head('MR. MALL'),
  mocha: ink('MOCHA-MATIC', '#111', { px: 192 }),
  decaf: sign(['DECAF IS', 'FOR REBELS'], { bg: '#b8b2a0', fg: '#4a2410', px: 160, border: '#4a2410' }),
  estop: lit(['EMERGENCY STOP', 'DO NOT TOUCH'], '#fff', { bg: '#c01010', px: 256, glow: 1.4 }),
  cancelOut: ink(['CANCEL', 'SELF DESTRUCT'], '#e8e8e8', { px: 256 }),
  cancelIn: lit('LAST CHANCE', '#ff5040', { px: 256 }),
  ooo: { px: 192, draw(c, w, h) { poly(c, [[w * 0.2, 0], [w * 0.8, 0], [w, h * 0.15], [w, h], [0, h], [0, h * 0.15]], '#f4f2ea'); disc(c, w / 2, h * 0.1, w * 0.05, '#333'); c.fillStyle = '#111'; c.fillRect(w * 0.06, h * 0.2, w * 0.88, h * 0.36); text(c, ['OUT OF', 'SERVICE'], w * 0.1, h * 0.22, w * 0.8, h * 0.32, { f: 'wide', fill: '#fff', size: 1 }); text(c, ['Back', 'Tuesday'], w * 0.1, h * 0.6, w * 0.8, h * 0.34, { f: 'marker', fill: '#203080', size: 0.9 }); } },
  tape: { px: 128, draw(c, w, h, v = 0) { const [t, cols, kind] = TAPES[v % TAPES.length]; poster(t, { cols, kind, sub: 'VHS' }).draw(c, w, h); } },
  motto: ink('SPACEBALL ONE  ·  PRIDE OF THE FLEET  ·  MOSTLY PAID OFF', '#2a2a2a', { f: 'wide', px: 1024 }),
  safety: sign(['0 DAYS', 'WITHOUT AN', 'INCIDENT'], { bg: '#b8b6ae', fg: '#a01818', border: '#a01818', px: 256 }),
  area: lit('AREA 6 · ESCAPE PODS', '#ff6040', { px: 384 }),
  pod: { px: 192, glow: 1.2, draw: (c, w, h, v) => { fill(c, w, h, '#111'); text(c, 'POD ' + v, w * 0.08, h * 0.1, w * 0.84, h * 0.8, { f: 'wide', fill: '#ffd040', size: 1 }); } },
};

const SPEEDS = [['CRUISING', '#2a4a6a'], ['LIGHT SPEED', '#18a048'], ['RIDICULOUS SPEED', '#e87810'], ['LUDICROUS SPEED', '#e01810'], ['PLAID', '#a020c0']];
function speedo(c, w, h, lv) {
  const [t, col] = SPEEDS[Math.max(0, Math.min(4, lv))];
  fill(c, w, h, col); const g = c.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2); g.addColorStop(0, 'rgba(255,255,255,.25)'); g.addColorStop(1, 'rgba(0,0,0,.45)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  if (lv >= 4) for (let i = 0; i < 12; i++) { c.fillStyle = ['#c01818', '#187a30', '#d8b020', '#183080'][i % 4]; c.globalAlpha = 0.6; c.fillRect(i * w / 12, 0, w / 24, h); c.fillRect(0, i * h / 6, w, h / 12); c.globalAlpha = 1; }
  text(c, t, w * 0.06, h * 0.15, w * 0.88, h * 0.7, { f: 'wide', fill: lv ? '#fff' : '#8aa8c8', size: 1, stroke: 'rgba(0,0,0,.5)' });
  scan(c, w, h, 0.15);
}
function viewer(c, w, h, t, mode) {
  if (mode === 'jam') {
    fill(c, w, h, '#3a6ab0'); snow(c, w, h, t, 0.35); text(c, 'SIGNAL PRESERVED', w * 0.1, h * 0.6, w * 0.8, h * 0.15, { f: 'term', fill: '#fff', size: 1.1 });
  } else if (mode === 'on') {
    fill(c, w, h, '#02060c'); const r = rnd(3); for (let i = 0; i < 80; i++) disc(c, r() * w, r() * h, r() * 1.5, '#cde');
    globe(c, w / 2, h / 2, h * 0.36, t); ringc(c, w / 2, h / 2, h * 0.42, 'rgba(120,220,255,.6)', 2);
    text(c, 'DRUIDIA', w * 0.04, h * 0.05, w * 0.4, h * 0.1, { f: 'term', fill: '#7fe0ff', align: 'left', size: 1.1 });
    text(c, 'AIR: DELICIOUS', w * 0.5, h * 0.86, w * 0.46, h * 0.09, { f: 'term', fill: '#8f8', align: 'right', size: 1.1 });
  } else if (mode === 'alarm') {
    fill(c, w, h, Math.sin(t * 6) > 0 ? '#500' : '#200'); text(c, ['ABANDON', 'SHIP'], w * 0.1, h * 0.15, w * 0.8, h * 0.55, { f: 'wide', fill: '#ff6040', size: 1 });
    text(c, 'HAVE A PLEASANT AFTERNOON', w * 0.1, h * 0.78, w * 0.8, h * 0.1, { f: 'term', fill: '#ffb0a0', size: 1.1 });
  } else {
    fill(c, w, h, '#03080e'); crest(c, w * 0.5, h * 0.42, h * 0.26, '#2a6a9a');
    text(c, 'MR. RADAR · STANDING BY', w * 0.15, h * 0.78, w * 0.7, h * 0.1, { f: 'term', fill: '#4aa0d0', size: 1.1 });
  }
  scan(c, w, h); vignette(c, w, h, 0.5);
}

export default built(B => (B.def.maid ? 'bridgemaid' : 'bridge'), B => ({ art, sky: 0x9a9a98, gnd: 0x4a4a4a, amb: 0.6, gain: B.def.maid ? 1.2 : 2.1, direct: 0.45, env: 1, glint: 0, surf: { grime: 0.6, amb: 1, rim: 0.3 }, lighting: { fresh: true, fillTint: [0.93, 1, 1.1], contrast: 0.5, gradeTrim: B.def.maid ? { ev: -0.25, sat: 1.15, warm: -0.1 } : { black: -0.012, warm: -0.15 } }, decalAmb: 0, litDecals: true }), (S, B, def) => {
  const P = S.P, maid = !!def.maid;
  const st = bank({ door: 1, rental: 1.2, brake: [F.leverS, 0.1], cancel: [0.5, F.overshootK], jam: 1.2, alarm: 0.6, warp: 0.8, plaid: 0.6, lights: 0.5, coffee: 0.3, h1: 0.6, h2: 0.6, h3: 0.6, h4: 0.6, g1: 1.5, g2: 1.5, g3: 1.5, g4: 1.5 });
  let mode = 'idle', acc = 0;
  const idle = (c, w, h) => viewer(c, w, h, S.t, mode);
  const mon = S.monitor('main', idle), out = { draw: fn => mon.userData.redraw(fn) };
  const sp = S.live('speedo', (c, w, h) => speedo(c, w, h, 0), { px: 768, glow: 1.5 });
  const tvIdle = (c, w, h) => { fill(c, w, h, '#1020a0'); text(c, 'INSERT TAPE', w * 0.1, h * 0.4, w * 0.8, h * 0.2, { f: 'term', fill: '#fff', size: 1.1 }); scan(c, w, h); };
  const tv = S.live('tv', tvIdle, { px: 384 });
  if (tv.mesh.material) { tv.mesh.userData.idle = tv.mesh.material.map; B.screens.tv = tv.mesh; }
  const tun = warpTunnel(40, 500); tun.position.set(0, 3, 0); B.root.add(tun); S.own(free(tun));
  const RED = new THREE.Color(1, 0.55, 0.48), base = S.real.map(l => ({ i: l.i, c: l.color }));
  let lastA = -1, lastL = -1;
  return {
    reset() { st.reset(); },
    update(dt, g) {
      const fx = S.st(g, 'fx'), rd = S.st(g, 'radar'), lv = Math.round(S.st(g, 'speedo').level || 0);
      const plaid = Math.max(fx.plaid || 0, emitting(g, 'plaid') ? 1 : 0, lv >= 4 ? 1 : 0);
      const warp = Math.max(fx.warp || 0, emitting(g, 'warp') ? 1 : 0, lv >= 1 ? 1 : 0, plaid);
      const alarm = Math.max(fx.alarm || 0, alarmed(g) ? 1 : 0, emitting(g, 'alarmLight', 'siren') ? 1 : 0);
      const q = { door: S.st(g, 'door').open, rental: S.st(g, 'rental').open, brake: S.st(g, 'brake').on, cancel: S.st(g, 'cancel').open, jam: rd.jam || g.screenS?.jam, alarm, warp, plaid, lights: fx.lights ?? 1, coffee: S.st(g, 'coffee').on };
      for (let i = 1; i <= 4; i++) { const p = S.st(g, 'pod' + i); q['g' + i] = p.gone; q['h' + i] = p.gone ? 0 : p.open; }
      st.step(q, dt);
      S.move('doorL', st.door * 1.6); S.move('doorR', -st.door * 1.6);
      for (const n of ['rentalL', 'rentalR']) { P[n].scale.y = 1 - st.rental * 0.97; P[n].visible = st.rental < 0.99; }
      P.brake.rotation.z = -st.brake * 1.1;
      P.cancel.rotation.x = -st.cancel * 1.9;
      P.jam.visible = st.jam > 0.02; P.jam.scale.set(1, Math.max(0.01, st.jam), 1);
      S.show('cancelBase', maid || st.cancel > 0 || S.st(g, 'cancel').show);
      S.show('drums', maid || S.st(g, 'drums').show || [...g.actors.values()].some(a => a.kind === 'drummer' || a.loop === 'drums'));
      if (maid) for (let i = 1; i <= 4; i++) { S.move('hatch' + i, 0, st['h' + i] * 2.5); P['hatch' + i].scale.y = 1 - st['h' + i] * 0.98; S.show('hatch' + i, st['h' + i] < 0.98); S.move('pod' + i, 0, 0, -st['g' + i] * 6); S.show('pod' + i, st['g' + i] < 0.98); }
      tun.userData.set(st.warp, st.plaid);

      const fl = ON.flicker ? (B.V.opts?.flash ?? 1) : 0, pulse = 0.65 + 0.35 * Math.sin(S.t * 5) * fl;
      S.chan[1] = st.lights * (1 - st.alarm * 0.4); S.chan[2] = 0.4 + 0.6 * st.lights; S.chan[4] = Math.max(st.alarm * pulse, st.brake); S.chan[5] = 0.5 + st.coffee; S.chan[7] = 0.3 + st.door;
      S.dim(l => l.ch === 4, st.alarm * pulse * 0.6); S.dim(l => l.ch === 7, 0.2 + st.door);
      if (Math.abs(lastA - st.alarm) > 0.01 || Math.abs(lastL - st.lights) > 0.01) {
        lastA = st.alarm; lastL = st.lights;
        // in an alert the room keeps most of its own light; red comes from the beacons
        const calm = B.V.R?.trim?.alarm < 1, depth = calm ? 0.6 : 0.35, tint = calm ? 1 : 0.25;
        S.dim(l => !l.ch || l.ch === 2, st.lights * (1 - st.alarm * depth) + 0.05);
        S.U.uTint.value.setRGB(1, 1 - st.alarm * 0.35 * tint, 1 - st.alarm * 0.4 * tint);
        S.real.forEach((l, i) => { l.i = base[i].i * (0.2 + 0.8 * st.lights); l.color = st.alarm > 0.5 && i % 2 ? RED.getHex() : base[i].c; });
      }
      const show = plaid > 0.5 ? 4 : lv || (g.screenS?.kind === 'speed' ? g.screenS.level : warp > 0.5 ? 1 : 0);
      sp.set(show, (c, w, h) => speedo(c, w, h, show));
      sp.mesh.material.color.setScalar(show === 3 ? 1.2 + 0.6 * Math.sin(S.t * 14) * fl : 1.5);

      const m2 = q.jam ? 'jam' : st.alarm > 0.5 ? 'alarm' : rd.on ? 'on' : 'idle';
      if (!g.feeds.has('main') && !mirror(B.V, g, out, ['radar', 'shield', 'readout', 'card', 'xray', 'news', 'photo'], idle)) {
        acc += dt; if (m2 !== mode || (acc > 0.25 && m2 !== 'idle' && B.q.detail)) { mode = m2; acc = 0; out.draw(idle); }
      }
      mirror(B.V, g, tv, ['tape'], tvIdle);
    },
  };
});
