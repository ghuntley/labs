// Runtime animator. PLACEHOLDER implementation of the contract; the anim owner replaces it.
import { REQUIRED } from '../core/rig.js';

export async function createAnim(R) {
  return {
    async preload(clips) {},
    has: () => true,
    // fig comes from cast.create(). Returns a per-figure animator.
    bind(fig) {
      const B = fig.bones; let ph = Math.random() * 6;
      return {
        fig,
        // a: Actor (see core/actor.js). ctx: {ground(x,y,z), camera, lod, wind}
        update(dt, a, ctx = {}) {
          for (const n of REQUIRED) B[n].quaternion.identity();
          B.hips.position.copy(fig.rest.hips);
          const sp = a.speed || 0; ph += dt * (2 + sp * 2.2);
          const sw = Math.min(1, sp / 3) * 0.7 * Math.sin(ph), k = fig.scale;
          B.upperArmL.rotation.set(0, -sw, -1.35); B.upperArmR.rotation.set(0, -sw, 1.35);
          B.thighL.rotation.x = sw; B.thighR.rotation.x = -sw; B.shinL.rotation.x = Math.max(0, -sw) * 1.2; B.shinR.rotation.x = Math.max(0, sw) * 1.2;
          const base = a.base || 'idle', act = a.act, c = act?.clip || '';
          if (/^sit|meditate/.test(base)) { B.hips.position.y = (base === 'sit_floor' || base === 'meditate' ? 0.15 : 0.55) * k; for (const s of 'LR') { B['thigh' + s].rotation.x = -1.5; B['shin' + s].rotation.x = 1.5; } }
          if (/^lie|dead|^down/.test(base) || (/death|knockdown|launched|thrown|collapse/.test(c) && act.t > act.dur * 0.4)) { B.hips.position.y = (base === 'lie_chair' ? 0.75 : base === 'lie' ? 0.6 : 0.15) * k; B.hips.rotation.x = -1.5; }
          if (/fight|guard/.test(base) || a.held?.handR) { B.upperArmL.rotation.set(0, -1.2, -0.5); B.upperArmR.rotation.set(0, 1.2, 0.5); B.foreArmL.rotation.y = -1.2; B.foreArmR.rotation.y = a.held?.handR ? 0.1 : 1.2; }
          if (act && !act.ended) { const u = Math.sin(Math.PI * Math.min(1, act.t / act.dur)); if (/kick|sweep|knee/.test(c)) B.thighR.rotation.x = -1.5 * u; else if (/hit|stagger|dodge/.test(c)) B.spine.rotation.x = -0.5 * u * (/matrix/.test(c) ? 2.5 : 1); else { B.upperArmR.rotation.set(0, 1.5 * u + 0.2, 0.6 * (1 - u)); B.foreArmR.rotation.y = 0; } }
        },
        reset() {},
        dispose() {},
      };
    },
    dispose() {},
  };
}
