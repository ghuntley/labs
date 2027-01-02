// The living backdrop behind the title.
export const titleScene = {
  id: 'title', set: 'princes', look: 'overcast', me: ['renton', 'mid'], cast: { spud: ['spud', 'mid@1.2,0.6'], sickboy: ['sickboy', 'mid@-1.2,0.8'], begbie: ['begbie', 'mid@2.3,1.6'], tommy: ['tommy', 'mid@-2.3,1.6'] },
  *run(g) {
    let t = 0; const p = g.pos('mid');
    g.cam({ mode: 'fn', fn: dt => { t += dt; const a = p.ry + 0.5 + Math.sin(t * 0.1) * 0.3; return { pos: [p.x + Math.sin(a) * 6, p.y + 1.3, p.z + Math.cos(a) * 6], at: [p.x - Math.cos(a) * 1.8, p.y + 1.2, p.z + Math.sin(a) * 1.8], fov: 45 }; } });
    yield () => false;
  },
};
