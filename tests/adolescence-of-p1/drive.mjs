// Shared helpers for the browser tests. They talk to window.P1, which ?debug exposes.
export const screen = (p, s) => p.waitForSelector(`body[data-screen=${s}]`, { state: 'attached' });
export const wait = (p, fn, arg, timeout) => p.waitForFunction(fn, arg, { timeout });
export const ev = (p, fn, arg) => p.evaluate(fn, arg);
export const mode = (p, m) => wait(p, m => !P1.busy && P1.game?.mode === m && document.getElementById('hud').dataset.mode === m, m);

// Open a scene at the first step of a kind: 'walk', 'ask', 'say' or a challenge kind.
export async function go(p, id, want = 'say') {
  const [c, s] = id.split('.').map(Number);
  const m = await ev(p, async ([c, s, want]) => {
    const steps = P1.CHAPTERS[c - 1].scenes[s - 1].steps, i = steps.findIndex(q => (want === 'say' ? q.v : q[want] || q.play === want));
    if (i < 0) throw new Error(`no ${want} in ${c}.${s}`);
    await P1.startGame(c - 1, s - 1, { step: i, sub: 0, pick: 0, items: 0, pts: 0 });
    return P1.game.mode;
  }, [c, s, want]);
  await mode(p, m);
  if (m === 'play') await wait(p, () => P1.game.chal.t > 0 && (!P1.board.on || P1.board.t > 0.1));
}
export const talkOn = (p, m) => ev(p, () => { P1.game.skipTalk(); P1.pump(); }).then(() => mode(p, m));
// Stand beside an objective of the given kind.
export async function near(p, k) {
  const label = await ev(p, k => {
    const g = P1.game, it = k ? g.walk.items.find(i => i.k === k && g.open(i)) : g.target, t = g.itemPos(it);
    for (let a = 0; a < 6.3; a += 0.4) { [g.me.x, g.me.z] = g.beside({ x: t.x, z: t.z, yaw: a }, 1, g.me); if (g.nearest() === it) break; }
    g.me.vx = g.me.vz = 0; return it.label;
  }, k);
  await wait(p, l => P1.game.walk?.near?.label === l && !document.getElementById('prompt').hidden, label);
  return label;
}
export const finish = async p => { await ev(p, () => { const g = P1.game; g.score += 500; g.walk = null; g.chal = null; g.ask = null; g.line = null; g.stack = [{ steps: [], i: 0 }]; g.si = g.ch.scenes.length - 1; g.endScene(); P1.pump(); }); await p.waitForSelector('#endc:not([hidden])'); };
export const pos = p => ev(p, () => [P1.game.me.x, P1.game.me.z]);
export const moved = (p, [x, z], d = 0.8) => wait(p, ([x, z, d]) => Math.hypot(P1.game.me.x - x, P1.game.me.z - z) > d, [x, z, d]);
// Where the next right move on a board or the map is, in pixels.
export const answer = p => ev(p, () => {
  const c = P1.coop || P1.game.chal;
  if (c.kind === 'net') { const n = c.options().find(q => c.can(q) && q.i !== c.work), s = P1.view.project(n.x, 0.6 * P1.view.space.s, -n.y); return { i: n.i, at: [s.x * innerWidth, s.y * innerHeight] }; }
  c.botT = -1; const i = c.bot().pick; return { i, at: P1.board.center(i) };
});
// Hold every tumbler ring on its gate.
export const steady = p => ev(p, () => { const c = P1.game.chal, t = c.tick.bind(c); c.tick = (dt, i) => { const r = c.rings[c.i]; if (r) { r.a = r.gate; r.v = 0; } t(dt, i); }; });
export const calm = p => ev(p, () => { const c = P1.game.chal; if (c.kind === 'core') c.hurt = () => {}; for (const f of c.foes || []) { f.cool = 99; f.x = c.p.x + 1.2; f.z = c.p.z; } });
