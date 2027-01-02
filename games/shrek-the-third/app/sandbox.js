// Developer sandbox: ?set=<id>&variant=&look=&hero=shrek&cast=donkey,puss&game=rhythm&foes=pirate,witch
export function sandbox(Q) {
  const set = Q.get('set') || 'meadow', hero = Q.get('hero') || 'shrek', cast = (Q.get('cast') || '').split(',').filter(Boolean), game = Q.get('game'), foes = (Q.get('foes') || '').split(',').filter(Boolean);
  return { id: 'sandbox', mode: true, lines: {}, sets: [set], cast: [hero, ...cast], beats: [{ id: 'sandbox', title: 'Sandbox', set, stage: { variant: Q.get('variant') || '', look: Q.get('look') || undefined }, async run(g) {
    const M = g.setDef.marks || {}, p = g.hero(hero, M.start ? 'start' : Object.keys(M)[0] || [0, 0], { kit: Q.get('kit') || 'fight', noFall: true });
    cast.forEach((c, i) => g.spawn('c' + i, c, g.world.spot(p.at((i - (cast.length - 1) / 2) * 2, 0, 4))).turn(p, true));
    const near = (r, f) => g.world.spot(p.at(r, 0, f));
    if (foes.length) await g.brawl({ text: 'Sandbox brawl', foes: foes.map((type, i) => ({ type, at: near((i - 1) * 3, 8) })), noFail: true });
    if (game) {
      const a = g.spawn('pal', 'donkey', near(0, -4)), pts = [near(-4, 6), near(4, 8), near(0, 12)];
      const props = pts.map((q, i) => g.addProp('sb' + i, { kind: 'crate', pos: q, breakable: true }));
      const o = { aim: { targets: pts.map(q => [q[0], q[1] + 1.5, q[2]]) }, collect: { items: pts }, chase: { target: a, path: pts }, sneak: { goal: pts[2], guards: [{ path: [pts[0], pts[1]] }] }, smash: { props }, escape: { goal: pts[2], chaser: a }, defend: { at: near(0, 0), dur: 15, foes: [{ type: 'pirate', at: pts[2] }] }, juggle: { spots: pts.map((at, i) => ({ at, label: 'Fix ' + (i + 1) })) }, persuade: { rounds: [{ options: [{ text: 'Flatter' }, { text: 'Be honest', good: true }] }] }, fly: { path: [[p.pos[0], p.pos[1] + 8, p.pos[2]], [p.pos[0], p.pos[1] + 12, p.pos[2] + 200]] } }[game] || {};
      if (game !== 'smash') props.forEach(x => x.remove());
      const r = await g.game(game, { text: game, ...o }); g.toast(`${game}: ${r.score.toFixed(2)}`, 5);
    }
    await g.until(() => false);
  } }] };
}
