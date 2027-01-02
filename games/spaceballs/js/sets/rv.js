// Inside Eagle 5.
import { THREE, F, ON, bank, built, emitting, mood, alarmOf, swing, shown } from './stage.js';
import { sign, ink, poster, text, fill, grad, disc, ringc, poly, scan, vignette, sweep, feedScreen, mirror, rnd } from './art.js';
import { outside } from './outside.js';

const FWD = new THREE.Vector3();
const hand = (lines, o = {}) => sign(lines, { bg: '#cfc6ae', fg: '#2a2a50', f: 'marker', px: 256, ...o });

export const art = {
  glove: ink('GLOVES (NONE INSIDE)', '#3a3028', { px: 256 }),
  switches: ink('AUDIO   VIDEO   WIPERS', '#111', { px: 256 }),
  secret: sign(['SECRET', 'JETS'], { bg: '#b89a28', fg: '#111', px: 160 }),
  home: ink('Home Sweet Hyperdrive', '#4a3420', { f: 'script', px: 512 }),
  mind: ink('MIND YOUR EARS', '#3a2a1a', { f: 'retro', px: 384 }),
  biscuits: sign(['GOOD BOY', 'BISCUITS'], { bg: '#cfc09a', fg: '#a02010', f: 'retro', px: 160, r: 0.2 }),
  cereal: poster(['MOG', 'CRUNCH'], { cols: ['#b08a30', '#a05820', '#e0d8c8'], kind: 1, sub: 'NOW WITH GRAVY', px: 160 }),
  chow: poster(['SPACE', 'CHOW'], { cols: ['#3a5070', '#18243a', '#c8a850'], kind: 0, sub: 'FAMILY SIZE', px: 160 }),
  dishes: hand(['Dishes rota:', 'Mon - Starr', 'Tue - Starr', 'Wed - also Starr']),
  iou: hand(['OWED TO P.H.', '$1,000,000', '', 'saved: $16', '(getting there)'], { fg: '#a01818' }),
  photo: { px: 160, draw(c, w, h) { fill(c, w, h, '#cfc8b8'); grad(c, w * 0.06, h * 0.08, w * 0.88, h * 0.7, ['#f0a050', '#c05070']); disc(c, w * 0.3, h * 0.62, w * 0.12, '#5a3a20'); disc(c, w * 0.62, h * 0.64, w * 0.12, '#c8a070'); poly(c, [[w * 0.52, h * 0.6], [w * 0.54, h * 0.38], [w * 0.6, h * 0.52]], '#c8a070'); poly(c, [[w * 0.72, h * 0.6], [w * 0.7, h * 0.38], [w * 0.64, h * 0.52]], '#c8a070'); text(c, 'best pals', 0, h * 0.8, w, h * 0.18, { f: 'marker', fill: '#334', size: 1 }); } },
  jamnote: hand(['AMMO INVENTORY', 'Raspberry: 1', 'Grape: eaten', 'Marmalade: never']),
  airlock: sign('CHECK FOR SPACE BEFORE OPENING', { bg: '#b89a30', fg: '#111', px: 384, haz: '#b89a30' }),
  hatchl: ink(['FLOOR HATCH', 'MIND THE DROP'], '#a89040', { px: 256, worn: true }),
  tankl: ink(['RESERVE', 'TANK'], '#a8a090', { px: 192 }),
  peg: { px: 192, draw(c, w, h) { fill(c, w, h, '#a89c84'); for (let i = 0; i < 16; i++) for (let j = 0; j < 20; j++) disc(c, (i + 0.5) * w / 16, (j + 0.5) * h / 20, 1.6, '#5a5040'); c.strokeStyle = 'rgba(40,40,40,.5)'; c.lineWidth = 2; c.strokeRect(w * 0.1, h * 0.7, w * 0.3, h * 0.08); c.strokeRect(w * 0.2, h * 0.78, w * 0.08, h * 0.15); } },
  pizza: { px: 160, draw(c, w, h) { fill(c, w, h, '#a88c68'); disc(c, w / 2, h / 2, w * 0.42, '#802018'); text(c, ['PIZZA', 'THE', 'HUTT'], w * 0.2, h * 0.22, w * 0.6, h * 0.56, { f: 'retro', fill: '#f8e0a0', size: 1 }); } },
};

function tvIdle(c, w, h) {
  fill(c, w, h, '#0a1410'); const r = rnd(5);
  for (let i = 0; i < 60; i++) disc(c, r() * w, r() * h, r() * 1.6, 'rgba(120,255,160,.5)');
  ringc(c, w / 2, h * 0.45, h * 0.3, 'rgba(120,255,160,.4)', 2); ringc(c, w / 2, h * 0.45, h * 0.15, 'rgba(120,255,160,.3)', 2);
  c.strokeStyle = '#80ffa0'; c.lineWidth = 3; c.beginPath(); c.moveTo(w * 0.2, h * 0.7); c.quadraticCurveTo(w * 0.4, h * 0.2, w * 0.78, h * 0.3); c.setLineDash([8, 8]); c.stroke(); c.setLineDash([]);
  disc(c, w * 0.78, h * 0.3, 9, '#ffb040');
  text(c, 'EAGLE 5 NAV-O-VISION', w * 0.1, h * 0.06, w * 0.8, h * 0.1, { f: 'term', fill: '#80ffa0', size: 1.1 });
  text(c, 'NO MESSAGES. NO MONEY.', w * 0.1, h * 0.84, w * 0.8, h * 0.09, { f: 'term', fill: '#ffb040', size: 1.1 });
  scan(c, w, h); vignette(c, w, h, 0.6);
}

export default built('rv', { art, sky: 0x9c9684, gnd: 0x665a48, amb: 0.42, gain: 1.6, direct: 0.4, env: 1, surf: { grime: 0.6, amb: 1, unit: 0.6, rim: 0.3 }, lighting: { fresh: true, gradeTrim: { ev: 0.2 } }, decalAmb: 0, litDecals: true, atlas: 1024 }, (S, B, def) => {
  const P = S.P, kind = def.outside || 'space';
  const out = outside(B, kind, { y: -0.7 });
  const st = bank({ door: F.doorS, hatch: F.hatchS, lever: [F.leverS, 0.1], scope: 1, tank: 0.5, glow: 1.2, glove: [0.4, 0.08], auto: 0.2, warp: 0.8, plaid: 0.5, alarm: 0.5, lights: 0.4, curtains: F.curtainS, tv: 0.3 });
  const light = mood(S), dice = swing(F.dangleK, F.dangleDamp);
  const win = S.lights.filter(l => l.ch === 7); for (const l of win) l.base.copy(out.win).multiplyScalar(l.i * (out.winK > 1 ? 2.2 * out.winK : 1.2 * out.winK));
  S.dim(l => l.ch === 7, 1);
  const feed = feedScreen(S, tvIdle, ['radar', 'readout', 'card', 'news', 'photo', 'shield', 'tape']);
  const mon = B.screens.main;
  const auto = S.live('auto', () => {}, { px: 256, glow: 1.6 });
  const navDraw = (c, w, h) => sweep(c, w, h, S.t, '#50e080', 6);
  const nav = S.live('nav', navDraw, { px: 192, glow: 1.3 });
  let acc = 0;
  return {
    reset() { st.reset(); },
    update(dt, g) {
      const fx = S.st(g, 'fx'), tk = S.st(g, 'tank'), gb = S.st(g, 'glovebox'), lv = S.st(g, 'lever').on || 0;
      const plaid = Math.max(fx.plaid || 0, emitting(g, 'plaid') ? 1 : 0);
      const warp = Math.max(fx.warp || 0, emitting(g, 'warp') ? 1 : 0, lv > 0.5 && out.moving ? 1 : 0, plaid);
      st.step({ door: S.st(g, 'door').open, hatch: S.st(g, 'hatch').open, lever: lv, scope: S.st(g, 'scope').down, tank: tk.open, glow: tk.glow, glove: gb.open, auto: S.st(g, 'autopilot').on,
        warp, plaid, alarm: alarmOf(S, g), lights: fx.lights ?? 1, curtains: fx.curtains, tv: fx.tv ?? 1 }, dt);
      P.door.rotation.y = st.door * 1.7;
      P.hatch.rotation.z = -st.hatch * 1.75;
      P.lever.rotation.x = 0.45 - st.lever * 0.9;
      S.move('scope', 0, (1 - st.scope) * F.scopeDropM); S.show('scope', st.scope > 0.01); S.chan[5] = st.scope;
      P.tank.rotation.x = st.tank * 1.9;
      P.glovebox.rotation.x = -st.glove * 1.5; S.show('flask', st.glove > 0.02 && !gb.empty);
      S.chan[6] = Math.max(st.glow, st.glove * (gb.empty ? 0 : 0.6)) * (0.85 + 0.15 * Math.sin(S.t * 4));
      S.dim(l => l.ch === 6, st.glow * (0.85 + 0.15 * Math.sin(S.t * 4)));
      S.show('mess', shown(g, 'mess') && (S.st(g, 'mess').on ?? 1) > 0);
      // strike the dash while the lens sits over it looking aft
      const eye = B.V.R.cam.position, fwd = B.V.R.cam.getWorldDirection(FWD), struck = !S.inFeed() && (g.cam.mode !== 'follow' || B.V.cine) && eye.z > 3.95 && fwd.z < -0.5;
      S.show('dash', !struck);
      for (const n of ['curtainL', 'curtainR']) P[n].scale.x = 1 + st.curtains * 1.0;
      const sh = (g.trauma || 0) * (B.V.opts?.shake ?? 1);
      P.dice.rotation.z = dice.step(dt, Math.sin(S.t * 17) * sh * F.dangleShake + Math.sin(S.t * 1.3) * 0.6);
      P.dice.rotation.x = st.warp * 0.5 + Math.sin(S.t * 1.1) * 0.03;
      if (ON.idle) P.bobble.rotation.z = Math.sin(S.t * F.bobbleHz * 6.28) * F.bobbleRad * (0.4 + sh * 3 + st.warp);
      out.set(st.warp, st.plaid, dt);
      light(st.lights, st.alarm);
      if (st.plaid > 0.01) { const k = 1 + st.plaid; S.U.uFill.value.set(1 + Math.sin(S.t * 9) * 0.4 * st.plaid, 1 + Math.sin(S.t * 7 + 2) * 0.4 * st.plaid, k, 1); } else S.U.uFill.value.set(1, 1, 1, 1);
      const live = g.feeds.has('main');
      S.dim(l => l.ch === 3, (live ? 1.6 : 0.6) * st.tv);
      if (mon && !live) mon.material.color.setScalar(1.3 * st.tv + 0.02); else if (mon) mon.material.color.setScalar(1.3);
      feed(g);
      auto.set(st.auto > 0.5, (c, w, h) => { const on = st.auto > 0.5; fill(c, w, h, on ? '#0c2a14' : '#0a0c0a'); text(c, 'AUTOMATIC PILOT', w * 0.05, h * 0.1, w * 0.9, h * 0.8, { f: 'wide', fill: on ? '#80ffa0' : '#2a3a2e', size: 1 }); });
      if (!mirror(B.V, g, nav, ['fuel', 'radar', 'scope'], navDraw)) { acc += dt; if (acc > 0.2 && B.q.detail) { acc = 0; nav.draw(navDraw); } }
    },
    dispose() { out.dispose(); },
  };
});
