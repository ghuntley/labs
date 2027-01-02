// When the rainbow comes out the light over the heath warms and opens.
const mixv = (a, b, k) => {
  if (typeof b === 'number') return (a ?? b) + (b - (a ?? b)) * k;
  if (Array.isArray(b)) return b.map((v, i) => mixv(a?.[i], v, k));
  if (b && typeof b === 'object') { const o = { ...a }; for (const n in b) o[n] = mixv(a?.[n], b[n], k); return o; }
  return b;
};

export default async function hook(engine, set) {
  const after = set.meta.extra?.after;
  if (!after) return {};
  const before = { sunTint: [1, 1, 1], temp: 0, exposure: 1, ...set.look };
  let k = 0, to = 0;
  const apply = () => { const e = k * k * (3 - 2 * k); engine.setLook(k <= 0 ? set.look : { ...before, ...mixv(before, after, e) }); };
  return {
    update(dt) { if (k === to) return; k = to > k ? Math.min(to, k + dt / 6) : Math.max(to, k - dt / 6); apply(); },
    event(name, args, quiet) {
      if (name === 'rainbow') to = 1; else if (name === 'reset') to = 0; else return;
      if (quiet) { k = to; apply(); }
    },
  };
}
