// Works out who a composed shot is about, so that the renderer can light them.
// Returns null while the camera follows play, otherwise
// { actor, eye: [x,y,z], heading, size, kind, cine, light, cast }
//   size: how much of the frame's height the subject's head fills (0.5 is a close-up, 0.1 a full shot)
//   kind: 'close' | 'medium' | 'full' | 'wide'
//   light: whatever the shot asked for with `light` or g.cam.light (undefined means automatic)
//   base: g.shotLight, the same for every shot of the scene
//   cast: up to three other visible actors in frame, nearest the centre first

const HEAD = 0.26;

export function inFrame(g, p, pos = g.cam.pos, look = g.cam.look, fov = g.cam.fov) {
  let fx = look[0] - pos[0], fy = look[1] - pos[1], fz = look[2] - pos[2];
  const fl = Math.hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl;
  let rx = -fz, rz = fx; const rl = Math.hypot(rx, rz) || 1; rx /= rl; rz /= rl;
  const ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy;
  const dx = p[0] - pos[0], dy = p[1] - pos[1], dz = p[2] - pos[2];
  const d = dx * fx + dy * fy + dz * fz; if (d < 0.15) return null;
  const t = Math.tan(fov * Math.PI / 360);
  return { x: (dx * rx + dz * rz) / (d * t * (g.aspect || 1.78)), y: (dx * ux + dy * uy + dz * uz) / (d * t), d, span: 2 * d * t };
}

export function following(g) {
  const c = g.cam;
  if (c.roam !== undefined) return !!c.roam;
  if (c.mode === 'chase') return true;
  if (g.director?.mode === 'roam') return true;
  return c.mode === 'manual' && !g.cine && /^(drive|push|haul)$/.test(g.ui.game?.kind || '');
}

export function subjectOf(g) {
  const c = g.cam;
  if (c.light === false || (c.light === undefined && g.shotLight === false) || following(g)) return null;
  const named = c.about || g.director?.subject || null, speaker = g.line?.body || null;
  const seen = [];
  for (const a of g.actors.values()) {
    if (!a.visible || a.gone || a.ride?.socket) continue;
    const eye = a.eye, f = inFrame(g, eye);
    if (!f || Math.abs(f.x) > 1 || f.y > 1.1 || f.y < -0.9 || f.d > 30) continue;
    const size = (a.creature === 'tiger' ? 0.4 : HEAD) / f.span;
    // Prefer whoever was named, whoever speaks, faces turned to the lens and heads near the middle.
    const toCam = Math.atan2(c.pos[0] - eye[0], c.pos[2] - eye[2]), facing = Math.cos(toCam - a.heading);
    const off = Math.hypot(f.x, (f.y - 0.25) * 0.8);
    let score = off - Math.min(size, 0.5) * 1.5 + (facing < -0.3 ? 0.8 : 0) + Math.abs(f.d - c.focus) * 0.05;
    if (a === named) score -= 3; else if (a === speaker) score -= 0.6;
    seen.push({ a, eye, f, size, score });
  }
  seen.sort((p, q) => p.score - q.score);
  const s = seen[0];
  if (!s) return c.light ? { actor: null, eye: [...c.look], heading: 0, size: 0, kind: 'wide', cine: !!g.cine, light: c.light, base: g.shotLight, cast: [] } : null;
  const kind = s.size > 0.3 ? 'close' : s.size > 0.15 ? 'medium' : s.size > 0.08 ? 'full' : 'wide';
  return { actor: s.a, eye: [...s.eye], heading: s.a.heading, size: s.size, kind, cine: !!g.cine, light: c.light, base: g.shotLight, cast: seen.slice(1, 4).map(o => o.a) };
}
