// Biped animator. PLACEHOLDER: the animation owner replaces this.
import { REQUIRED } from '../engine/rig.js';

export async function createAnimator(R) {
  return {
    async preload(clips) {},
    // Returns { update(dt, actor, ctx), reset(), dispose() }. ctx: { ground(x,y,z), camera, dist, g, held }
    bind(fig, actor) {
      if (fig.animate) return { update: (dt, a, ctx) => fig.animate(dt, a, ctx), reset() {}, dispose() {} };
      const B = fig.bones; let ph = Math.random() * 6;
      return {
        update(dt, a) {
          for (const n of REQUIRED) B[n].rotation.set(0, 0, 0);
          B.hips.position.copy(fig.rest.hips);
          ph += dt * (3 + a.speed * 2.4 / a.pace); const sw = Math.min(1, a.speed / 2.5) * 0.7 * Math.sin(ph), out = a.info.build === 'ogre' ? 1.05 : 1.3;
          B.armL.rotation.set(0, -sw, -out); B.armR.rotation.set(0, -sw, out);
          B.thighL.rotation.x = sw; B.thighR.rotation.x = -sw; B.shinL.rotation.x = Math.max(0, -sw); B.shinR.rotation.x = Math.max(0, sw);
          const s = a.stance, c = a.act?.clip || '', u = a.act ? Math.sin(Math.PI * Math.min(1, a.act.t / a.act.dur)) : 0;
          if (/^sit|ride/.test(s)) { B.hips.position.y = (a.data.seat ?? (s === 'sit_ground' ? 0.1 : 0.45)) + 0.08 * fig.scale; for (const k of 'LR') { B['thigh' + k].rotation.x = -1.5; B['shin' + k].rotation.x = s === 'sit_ground' ? 0.1 : 1.5; } }
          if (/^(lie|sleep|knocked_out)/.test(s) || (/knockdown|launched|slammed|collapse|faint|flattened/.test(c) && a.act.t > a.act.dur * 0.4)) { B.hips.position.y = (a.data.seat || 0) + 0.15 * fig.scale; B.hips.rotation.x = -1.5; }
          if (/carry|hold_up|brawl/.test(s)) { B.armL.rotation.set(0, -1.2, -0.4); B.armR.rotation.set(0, 1.2, 0.4); }
          if (u > 0) { if (/kick|sweep/.test(c)) B.thighR.rotation.x = -1.4 * u; else if (/hit|stagger|recoil/.test(c)) B.spine.rotation.x = -0.4 * u; else if (/roar|cheer|celebrate/.test(c)) { B.armL.rotation.z = 0.5 * u; B.armR.rotation.z = -0.5 * u; } else B.armR.rotation.set(0, 1.4 * u, 1.2 * (1 - u)); }
          fig.setFace({ [a.face]: a.faceW }); fig.setMouth(a.mouth, a.line?.viseme);
        },
        reset() {}, dispose() {},
      };
    },
  };
}
