// Shot lighting for this act's cutscenes, handed to the renderer's own rig (gfx/README.md,
// "Shot lighting"). A set gives its default with `S.shotLight(desc)`, a beat adds to it with
// `ch(g, { light })` and scales it with `ch(g, { rig })`, and `light` and `subject` on a camera call
// direct one shot. Only this act's chapters are affected, so other acts keep their own light in shared sets.
const desc = d => (d === false ? { off: true } : typeof d === 'number' ? { gain: d } : typeof d === 'string' ? { preset: d } : d && typeof d === 'object' ? d : {});
const ours = g => !!g.reframed && g.reframed === g.chapter;

export function shotRig(S, o = {}) {
  const R = S.R;
  if (S.fb || typeof R.shotLight !== 'function') return null;
  let gen = null, beat, gain, mine = false;
  const drop = () => { if (mine) R.shotLight(null); mine = false; gen = null; };
  S.onReset(drop); S.keep({ dispose: drop });
  S.late = (rdt, g, c) => {
    if (!ours(g)) { drop(); return; }
    if (mine && gen === g.gen && beat === c.light && gain === c.rig) return;
    gen = g.gen; beat = c.light; gain = c.rig; mine = true;
    const b = desc(beat);
    R.shotLight(b.off ? false : { wide: [1.8, 4], ...o, ...b, gain: (b.gain ?? o.gain ?? 1) * (gain ?? 1) });
  };
  return (S.rig = { shared: true, off: drop });
}
