// Animator for bipeds and quadrupeds, mixing captured and procedural motion. See README.md.
import * as THREE from '../vendor/three.module.min.js';
import { required } from '../core/rig.js';
import { MOVES } from '../core/ids.js';
import { Biped } from './biped.js';
import { Quad } from './quad.js';
import { LIB } from './moves.js';
import { ANIM as T } from './tuning.js';
import { loadBank, BANK } from './motion.js';
import { bake, clips } from './crowd.js';

const frustum = new THREE.Frustum(), m4 = new THREE.Matrix4(), ball = new THREE.Sphere();
let seen = null, seenAt = -1;

export async function createAnim(R) {
  const bank = loadBank(R?.assets); await bank;
  const reg = new Map(); let count = 0;
  return {
    tuning: T,
    async preload() { await bank; },
    motion: BANK, clips, bake,
    has: name => !!(LIB[name] || MOVES[name]),
    // Where an actor's eyes are drawn, in world space.
    eyes: a => reg.get(a)?.eyes || null,
    bind(fig, actor) {
      const rig = fig.rig;
      if ((rig !== 'biped' && rig !== 'quad') || !required(rig).every(n => fig.bones?.[n])) return plain(fig);
      const D = rig === 'biped' ? new Biped(fig, actor, reg) : new Quad(fig, actor, reg);
      reg.set(actor, D);
      let owed = 0, n = count++, cuts = -1;
      return {
        driver: D, eyes: D.eyes,
        update(dt, a, ctx = {}) {
          dt = Math.max(0, Math.min(dt || 0, 0.5));
          const cam = ctx.camera, g = ctx.g;
          let lod = 0, every = 1;
          if (T.on.lod && cam && !D.life.fresh && a !== g?.player && !a.line && a !== g?.cam?.shotState?.subject) {
            const h = a.height, d = Math.max(0.05, ctx.dist ?? cam.position.distanceTo(fig.root.position));
            const f = h / (d * 2 * Math.tan(((cam.fov || 50) * Math.PI) / 360));
            lod = f < T.lodQuarterFrac ? 2 : f < T.lodHalfFrac ? 1 : 0;
            every = [1, 2, 4][lod];
            D.coarse = f < T.lodFingerFrac;
            const now = g?.clock ?? 0;
            if (seen !== cam || seenAt !== now) { frustum.setFromProjectionMatrix(m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); seen = cam; seenAt = now; }
            ball.center.copy(fig.root.position); ball.center.y += h * 0.5; ball.radius = h * 1.3;
            const cut = g && g.cam?.cuts !== cuts;
            if (cut) { cuts = g.cam.cuts; every = 1; }
            else if (!frustum.intersectsSphere(ball)) { owed += dt; if (owed < T.offscreenSec) return; lod = 2; every = 1; }
          }
          else D.coarse = false;
          owed += dt;
          if (every > 1 && dt > 0 && ++n % every) return;
          D.update(owed, a, ctx, lod); owed = 0;
        },
        reset() { D.reset(); owed = 0; },
        dispose() { if (reg.get(actor) === D) reg.delete(actor); },
      };
    },
  };
}

// Figures without a full skeleton still speak and emote.
function plain(fig) {
  return {
    update(dt, a) { fig.face?.(a.face && a.face !== 'neutral' ? { [a.face]: a.faceW ?? 1 } : {}); const L = a.line; if (L?.visemes) fig.mouth?.(a.mouth || 0, L.viseme, L.visemes, L.stress); else fig.mouth?.(a.mouth || 0, L?.viseme); },
    reset() {}, dispose() {},
  };
}
