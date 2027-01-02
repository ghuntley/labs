// Motion layer: captured animation, conversational acting, contact and crowds. See README.md.
import { HOOKS } from '../app/hooks.js';
import * as bank from './bank.js';
import { MT } from './tuning.js';
import { clipHook, covered } from './clips.js';
import { locoHook } from './loco.js';
import { talkHook, actPose, faceHook } from './act.js';
import { blendPre, blendPost } from './blend.js';

export const FILE = 'assets/motion/clips.bin';
let loading = null;

async function read(R) {
  if (R?.assets?.buffer) return R.assets.buffer(FILE);
  // headless runs read the bank from disk
  if (typeof window === 'undefined' && globalThis.process?.versions?.node) {
    const fs = await import('node:' + 'fs/promises'), b = await fs.readFile(new URL('../' + FILE, import.meta.url));
    return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
  }
  return null;
}
export function load(R) {
  return (loading ||= (async () => { const buf = await read(R); if (!buf) { loading = null; return false; } bank.install(await bank.decode(buf)); return true; })().catch(e => { console.warn('motion bank unavailable', e); loading = null; return false; }));
}

// A fault in one hook switches that hook off for the figure rather than breaking the frame.
const guard = (name, fn) => function (fig, ...rest) {
  if (fig.moOff) return undefined;
  try { return fn(fig, ...rest); } catch (e) { fig.moOff = true; console.error(`motion ${name} on ${fig.id}`, e); return undefined; }
};

export const hooks = {
  clip: (fig, name, own) => (fig.moOff ? null : clipHook(fig, name, own)),
  loco: guard('loco', locoHook),
  talk: guard('talk', talkHook),
  pose: guard('pose', (fig, P, a, ctx, dt, fresh) => { actPose(fig, P, a, ctx, dt, fresh); blendPre(fig, P, a, ctx, dt, fresh); blendPost(fig, P, a, ctx, dt, fresh); }),
  face: guard('face', faceHook),
  unmount: fig => { fig.mo = null; },
  teleport: fig => { if (fig.mo) fig.mo.tp = true; },
};

export async function install(R, cast) {
  if (typeof location !== 'undefined' && /[?&]motion=0/.test(location.search)) return { off: true };
  const ready = load(R).then(ok => { if (ok) Object.assign(HOOKS, hooks); return ok; });
  await ready;
  return {
    bank, tune: MT, covered,
    preload: () => ready, ready: () => ready,
    enable(on = true) { for (const k in hooks) { if (on) HOOKS[k] = hooks[k]; else delete HOOKS[k]; } },
    trim() {},
  };
}
