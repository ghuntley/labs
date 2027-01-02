// Scene-scoped dressing. Everything added here is removed when the scene ends or the stage changes.
const live = new Set();
export async function run(name, V, g, args) {
  const gen = g.gen, root = V.root, group = new V.THREE.Group(); root.add(group);
  const e = { gen, root, kills: [], kill() { for (const k of e.kills) try { k(); } catch {} group.removeFromParent(); } };
  for (const o of [...live]) if (o.gen !== gen || o.root !== root) { o.kill(); live.delete(o); }
  live.add(e);
  const off = g.on('sceneDone', () => { e.kill(); live.delete(e); });
  const tick = await KINDS[name]?.({ V, g, args, group, onEnd: k => e.kills.push(k), T: V.THREE });
  if (gen !== g.gen) { e.kill(); live.delete(e); return; }
  return (dt, rdt) => { if (gen !== g.gen) { e.kill(); live.delete(e); return; } tick?.(dt, rdt); };
}
const KINDS = {
  async crowd({ V, args, group, onEnd }) {
    const n = Math.max(1, Math.round(args.n * (V.q.crowd ?? 1)));
    const c = await V.people.crowd(n, { kind: args.kind, area: args.area, y: args.y || 0, mood: args.mood, face: args.face });
    if (!c?.object) return;
    group.add(c.object); onEnd(() => c.dispose?.()); let m = args.mood; c.mood?.(m);
    return dt => { if (args.mood !== m) { m = args.mood; c.mood?.(m); } group.visible = args.on; if (args.on) c.update?.(dt); };
  },
};
