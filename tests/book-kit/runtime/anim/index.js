// Body animation for kit figures. Stub: see the anim api.md.
import { makePose } from '../core/rig.js';

const noop = () => {};
const handle = name => ({ name, t: 0, dur: 0, done: true, active: false, promise: Promise.resolve(), stop: noop, release: noop, seek: noop, setSpeed: noop });

export async function install(engine, options = {}) {
  const api = {
    tuning: {}, options,
    load: async () => api,
    has: () => false, info: () => null, list: () => [], resolve: n => n,
    sample: (n, t, out = makePose()) => out,
    rootAt: () => [0, 0, 0, 0],
    animator(figure) {
      const a = { figure, state: { base: 'idle', act: null, t: 0, speed: 0, moving: false, posture: 'stand', phase: 0, rootDelta: { x: 0, y: 0, z: 0, yaw: 0 }, lookYaw: 0, lookPitch: 0 }, dispose: noop };
      for (const k of ['play', 'move', 'turn', 'face', 'stop', 'layer', 'lookAt', 'aim', 'reach', 'hold', 'hand', 'flinch', 'freeze', 'mount', 'setStyle', 'setGround', 'setSeat', 'reset']) a[k] = () => a;
      a.act = n => handle(n); a.on = () => noop;
      return (figure.anim = a);
    },
    follow: (figure, mapping, o = {}) => ({ weight: o.weight ?? 1, map: {}, set: noop, attach: o2 => o2, update: noop, dispose: noop }),
    autoMap: () => ({}), pair: (a, b, n) => [handle(n), handle(n + '_v')],
    bakeCrowd: () => null, crowd: () => null, addClip: noop, socket: (f, n) => f.bone(n) || f.root,
    trim: noop, stats: () => ({ clips: 0, animators: 0 }), setTier: noop, dispose: noop,
  };
  engine.services.anim = api; engine.add(api);
  return api;
}
