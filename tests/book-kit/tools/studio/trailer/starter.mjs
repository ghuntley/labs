// Drafts a 30-second structure from a comparison shot list: hook, build, card, montage, climax, end card.
const KEEP = ['scene', 'opts', 'args', 'call', 'at', 'until', 'seed', 'cam', 'actions', 'query', 'demo', 'css', 'hide', 'look', 'env', 'exposure', 'pre'];

function animate(s, i) {
  const c = s.cam, dir = i % 2 ? -1 : 1;
  if (!c || c === 'game') return (s.tags || []).some(t => /action|combat|fight|race|chase|hud/.test(t)) || s.motion ? undefined : { game: true, push: [0, 0.12], ease: 'linear' };
  if (typeof c !== 'object' || c.native || c.path) return c;
  const a = typeof c.angle === 'number' ? c.angle : undefined;
  if (c.face !== undefined) return { ...c, angle: [(a ?? 20) - 8 * dir, (a ?? 20) + 8 * dir], fov: [c.fov || 30, (c.fov || 30) * 0.9], ease: 'linear' };
  if (c.orbit !== undefined) return { ...c, angle: [(a ?? 30) - 15 * dir, (a ?? 30) + 15 * dir], ease: 'glide' };
  if (c.two) return { ...c, angle: [(a ?? 0) - 10, (a ?? 0) + 10], ease: 'linear' };
  if (c.pos && c.look && !Array.isArray(c.pos[0]) && !Array.isArray(c.look[0])) return { ...c, pos: [c.pos, c.pos.map((v, k) => +(v + (c.look[k] - v) * 0.12).toFixed(3))], ease: 'linear' };
  return c;
}

export function starter({ slug, title, shots = [], bpm = 120, duration = 30 }) {
  const beat = 60 / bpm, total = Math.floor(duration / beat);
  const isFace = s => s.cam?.face !== undefined || s.tags?.includes('face');
  const isAct = s => !!s.motion || (s.tags || []).some(t => /action|combat|fight|race|chase|play|battle/.test(t));
  const faces = shots.filter(isFace), acts = shots.filter(s => !isFace(s) && isAct(s)), rest = shots.filter(s => !isFace(s) && !isAct(s));
  const take = (...pools) => { for (const p of pools) if (p.length) return p.shift(); return shots[used++ % Math.max(1, shots.length)]; };
  let used = 0;
  // Proportions of the running time, in a classic trailer arc.
  const plan = [[0.1, [rest, acts]], [0.067, [faces, rest]], [0.067, [acts, rest]], [0.067, [rest, faces]], [0.067, 'card'], [0.067, [acts, rest]], [0.05, [faces, acts, rest]], [0.05, [acts, rest]], [0.033, [rest, acts]], [0.033, [acts, faces, rest]], [0.033, [rest, acts]], [0.1, [acts, rest], 'climax'], [0.133, 'end']];
  const scale = 1 / plan.reduce((a, p) => a + p[0], 0);
  const out = { game: slug, ...(title ? { title } : {}), tagline: 'One line that sells the game.', bpm, duration, style: { theme: 'cinematic' }, shots: {}, edit: [], cards: { mid: { kind: 'text', text: 'A short line of stakes' }, end: { kind: 'end', cta: 'Play free in your browser' } }, music: [], voice: [], sfx: [], accents: true };
  let n = 0;
  plan.forEach(([share, what, role], i) => {
    const beats = Math.max(1, Math.round(share * scale * total));
    const len = i === plan.length - 1 ? { len: 'fill' } : { beats };
    if (what === 'card') { out.edit.push({ card: 'mid', ...len, transition: 'dip' }); return; }
    if (what === 'end') { out.edit.push({ card: 'end', ...len, transition: 'flash' }); return; }
    const s = take(...what); if (!s) return;
    let id = s.id; while (out.shots[id]) id = `${s.id}-${++n}`;
    const d = Object.fromEntries(KEEP.filter(k => s[k] !== undefined).map(k => [k, s[k]]));
    if (s.hud) d.hud = true;
    const cam = animate(s, i); if (cam) d.cam = cam; else delete d.cam;
    if (role === 'climax') d.speed = [[0, 1], [0.6, 0.35], [2, 0.35], [2.6, 1]];
    out.shots[id] = d;
    out.edit.push({ shot: id, ...len, ...(i === 5 ? { transition: 'dissolve' } : {}), ...(i === 0 ? { fadeIn: 0.3 } : {}) });
  });
  return out;
}
