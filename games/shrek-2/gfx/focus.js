// Chooses what a cutscene shot holds in focus. Pure logic.
import { GFX_TUNE } from './tiers.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// subs: figures in frame as { z (depth), h (height), w (prominence) }. fd: distance to the point the camera aims at.
// fixed: the author pinned the focus. blur: strength the author asked for. k: size of the hero relative to a person.
// Returns the focus distance, the subject's size, metres kept sharp in front and behind, and a scale on the blur.
export function chooseFocus(subs, fd, { fixed = false, blur = 0.4, k = 1 } = {}) {
  let aim = fd, size = k, front = 0, behind = 0, ease = 1, deep = false;
  // A far aim point under ordinary blur mostly gives a direction; close inserts and strong blur are deliberate.
  const wide = !fixed && fd > GFX_TUNE.focusWideM * k && blur <= GFX_TUNE.focusLooseBlur;
  const seen = s => s.h / s.z > GFX_TUNE.focusMinFigure;
  let held = false;
  if (subs.length) {
    let near = subs[0], main = subs[0];
    for (const s of subs) { if (Math.abs(s.z - fd) < Math.abs(near.z - fd)) near = s; if (s.w > main.w) main = s; }
    const reach = Math.max(near.h * 0.8, fd * 0.25);
    let s = near;
    held = Math.abs(near.z - fd) <= reach;
    if (!fixed && !held && (main.h / main.z > 0.25 || (wide && seen(main)))) { s = main; aim = main.z; held = true; }
    if (held || fixed || !wide) size = clamp(s.h / 1.8, 0.3, 14);
    if (Math.abs(s.z - aim) < s.h) aim += (s.z - aim) * 0.7;
    // companions at about the same depth share the focus; in a wide shot, everyone in view does
    for (const o of subs) {
      const d = o.z - aim;
      const beside = Math.abs(d) < Math.max(1.6 * size, aim * 0.3) && o.h / o.z > 0.15;
      if (beside || (wide && held && seen(o))) { front = Math.max(front, -d + o.h * 0.25); behind = Math.max(behind, d + o.h * 0.3); }
    }
    deep = wide && held;
    // whatever small thing the author aimed at stays sharp as well
    if (deep && s !== near) { front = Math.max(front, aim - fd); behind = Math.max(behind, fd - aim); }
  }
  if (wide) {
    // keep the set around the subject readable, and blur an empty vista only gently
    front = Math.max(front, aim * 0.25); behind = Math.max(behind, aim * 0.4);
    if (!held) ease = GFX_TUNE.focusEmptyEase;
  }
  return { aim, size, ease, front: Math.min(Math.max(front, 0.5 * size), aim * (deep ? 0.9 : 0.6)), behind: Math.max(behind, 0.7 * size) };
}
