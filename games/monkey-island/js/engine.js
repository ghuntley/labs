// Runs story scripts. A script is a generator that yields stage directions.
// The view plays them over time; tests drain them instantly.

export const say = (who, text, mood) => ({ t: 'say', who, text, mood });
export const wait = sec => ({ t: 'wait', sec });
export const walk = (who, x, y, run) => ({ t: 'walk', who, x, y, run });
export const face = (who, dir) => ({ t: 'face', who, dir });
export const pose = (who, p, sec = 0.6, mood) => ({ t: 'pose', who, pose: p, sec, mood });
export const fx = (name, o = {}) => ({ t: 'fx', name, ...o });
export const go = (room, x, y, dir = 1) => ({ t: 'go', room, x, y, dir });
export const choose = options => ({ t: 'choose', options });

// Drain a script without a view. `pick` answers choices and duels.
export function drain(gen, pick = () => undefined, limit = 5000) {
  const log = [];
  let input, n = 0;
  for (;;) {
    const { value, done } = gen.next(input);
    if (done) return log;
    if (++n > limit) throw new Error('script did not finish');
    input = undefined;
    if (!value) continue;
    log.push(value);
    if (value.t === 'choose' || value.t === 'duel') input = pick(value, log);
    if (value.t === 'auto') value.run?.();
  }
}
