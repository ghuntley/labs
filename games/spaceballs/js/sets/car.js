// Inside the princess's space sedan.
import { F, ON, bank, built, emitting, shown, swing } from './stage.js';
import { ink, text, fill } from './art.js';
import { ambience, addFx } from './common.js';
import { outside } from './outside.js';
import { beam } from '../fleet/glow.js';

export const art = { glove: ink('TIARA STORAGE', '#d8b868', { f: 'serif', px: 256 }) };

export default built('car', { art, sky: 0xc0b8b0, gnd: 0x605850, amb: 0.35, gain: 1.2, direct: 0.6, surf: { grime: 0.3, amb: 0.8, unit: 0.5, low: 0 }, decalAmb: 0.3, atlas: 1024 }, (S, B, def) => {
  const out = outside(B, def.outside || 'space', def.outside === 'day' ? { y: -40 } : {});
  const st = bank({ roof: 0.8, ladder: 1.2, warp: 0.8, beam: 0.6 });
  const amb = ambience(S), charm = swing(F.dangleK, F.dangleDamp);
  S.live('radio', (c, w, h, t = 0) => { fill(c, w, h, '#0a0806'); text(c, 'ROYAL FM  ·  1-800-DRUIDIA', w * 0.05, h * 0.1, w * 0.9, h * 0.4, { f: 'term', fill: '#ffb040', size: 1.1 }); for (let i = 0; i < 16; i++) { c.fillStyle = '#ffb040'; const v = 0.2 + 0.8 * Math.abs(Math.sin(t * 5 + i * 1.3)); c.fillRect(w * (0.06 + i * 0.056), h * 0.92 - v * h * 0.35, w * 0.04, v * h * 0.35); } }, { px: 256, every: 0.2 });
  const col = addFx(S, beam(3, 6, 60, 0x4080ff, 0.5), 0, -2, 0);
  return {
    reset() { st.reset(); amb.reset(); },
    update(dt, g) {
      const fx = S.st(g, 'fx'), L = g.look;
      const caught = fx.beam || (L && L.base === 'car' && L.sun === 0x80b0ff ? 1 : 0) || (emitting(g, 'tractor') ? 1 : 0);
      st.step({ roof: S.st(g, 'roof').open, ladder: shown(g, 'ladder') ? 1 : 0, warp: Math.max(fx.warp || 0, emitting(g, 'warp') ? 1 : 0), beam: caught }, dt);
      S.move('roof', 0, 0.04 * Math.min(1, st.roof * 5), -st.roof * 0.95);
      S.show('ladder', st.ladder > 0.01); S.move('ladder', 0, (1 - st.ladder) * 4.5, 0);
      let phoning = false; for (const a of g.actors.values()) if (a.held?.R === 'phone' || a.held?.L === 'phone') phoning = true;
      S.show('handset', !phoning);
      const sh = (g.trauma || 0) * (B.V.opts?.shake ?? 1);
      S.P.charm.rotation.z = charm.step(dt, Math.sin(S.t * 17) * sh * F.dangleShake + Math.sin(S.t * 1.3) * 0.5);
      if (ON.idle) S.P.wheel.rotation.z = Math.sin(S.t * 0.7) * 0.06 + Math.sin(S.t * 13) * sh * 0.3;
      col.visible = st.beam > 0.02; col.material.uniforms.uB.value.x = st.beam * 0.5; S.dim(l => l.ch === 6, st.beam);
      out.set(st.warp, 0, dt); amb(dt, g);
    },
    dispose() { out.dispose(); },
  };
});
