// Review frames for the finale act. node tests/the-matrix/finale/shots.mjs tests/the-matrix/finale/review.mjs --dir /tmp/review --q medium
const A = (out, ch, beat, at, x = {}) => ({ out, ch, beat, at, settle: 4, ...x });
const U = (out, ch, beat, until, after = 0.8, x = {}) => ({ out, ch, beat, until, after, settle: 4, ...x });
const L = (out, ch, beat, id, after = 0.8) => U(out, ch, beat, `g.line?.id==='${id}'`, after);
const G = (out, ch, beat, text, after = 1.5) => U(out, ch, beat, `g.ui.objective.includes('${text}')`, after, { hud: true });
const K = (out, ch, beat, kind, after = 1, x = {}) => U(out, ch, beat, `g.ui.activity?.kind==='${kind}'`, after, { hud: true, ...x });
const D = (out, set, variant, cam, x = {}) => ({ out, set, variant, cam, settle: 6, ...x });
const aloft = { setup: 'g.look(g.setDef.aloft);' };
const sen = "const m=await V.model('sentinel',{mode:'open',seed:3}); m.position.set(0,14,-60); V.root.add(m);";
// Run on to an effect with the view following, then hold on it.
const end = (fx, sec) => `let hit = false; const f = g.fx.bind(g); g.fx = (n, o) => { if (n === '${fx}' && o?.kind !== 'pulse') hit = true; return f(n, o); };
  for (let i = 0; i < 1200 && !hit; i++) await T.step(1 / 30, 1, true);
  for (let i = 0; i < ${Math.round(sec * 30)}; i++) await T.step(1 / 30, 1, i % 8 !== 7);`;

export default [
  A('01-subway-sleeper', 'subway', 0, 3.4), L('02-subway-arrive', 'subway', 0, 'arrive.1', 1.5), L('03-subway-confess', 'subway', 1, 'tell.1'),
  L('04-subway-standoff', 'subway', 2, 'stand.1'), L('05-subway-empty', 'subway', 3, 'empty.1'), G('06-subway-duel', 'subway', 4, 'Fight', 3),
  K('07-subway-rise', 'subway', 6, 'struggle', 0.5), L('08-subway-tracks', 'subway', 8, 'tracks.1'), L('09-subway-name', 'subway', 8, 'name.1'),
  K('10-chase-scope', 'chase', 1, 'seek', 0.6), G('11-chase-street', 'chase', 2, 'away'), A('12-chase-market', 'chase', 3, 1.2), G('13-chase-weave', 'chase', 3, 'Weave', 1),
  L('14-chase-deadend', 'chase', 4, 'dead.3'),
  G('15-escape-stairs', 'fire-escape', 0, 'top', 1.5), L('16-escape-flat', 'fire-escape', 1, 'flat.1'), L('17-escape-ledge', 'fire-escape', 2, 'drop.1'),
  U('18-escape-swarm', 'fire-escape', 3, "g.setId==='sewer'", 1), U('19-escape-sentinel', 'fire-escape', 3, "g.setId==='sewer'", 4),
  U('20-escape-hull', 'fire-escape', 3, "g.setId==='sewer'", 9.5), L('21-escape-alley', 'fire-escape', 4, 'alley.2'), K('22-escape-breach', 'fire-escape', 5, 'turret', 3.3),
  L('23-one-check', 'the-one', 1, 'check.1', 0.3), L('24-one-love', 'the-one', 2, 'love.3', 1.5), K('25-one-heartbeat', 'the-one', 2, 'heartbeat', 3),
  A('26-one-eyes', 'the-one', 3, 3), U('27-one-bullets', 'the-one', 3, 'g.ui.qte', 3.5), U('28-one-code', 'the-one', 4, 'g.fin.code>=1', 1.5),
  K('29-one-parry', 'the-one', 4, 'parry', 1.2), K('30-one-absorb', 'the-one', 5, 'struggle', 2), U('31-one-emp', 'the-one', 6, "g.setId==='sewer'", 0.05, { eval: 'await T.skip(1.5, 1.5);' }),
  L('32-one-awake', 'the-one', 7, 'wake.1'),
  A('33-flight-call', 'flight', 0, 3), U('34-flight-failure', 'flight', 0, "g.ui.screen?.phase==='fail'", 6), A('35-flight-booth', 'flight', 1, 3.2),
  A('36-flight-crowd', 'flight', 1, 10.5), A('37-flight-takeoff', 'flight', 2, 0.3), K('38-flight-avenue', 'flight', 2, 'fly', 2.5), K('39-flight-roofs', 'flight', 2, 'fly', 24),
  D('40-set-subway', 'fin-subway', '', [0.5, 1.6, -30, -1, 1.8, 20, 45]), D('41-set-train', 'fin-subway', '', [1.5, 1.5, 16, 5.75, 1.2, 5, 55], { eval: "g.prop('train').set({visible:true,pos:[5.75,-1,10]});" }),
  D('42-set-hotel-hall', 'hotel', 'day', [0.3, 1.6, 6, 0, 1.5, -14, 50]), D('43-set-hotel-303', 'hotel', 'day', [8.5, 2.6, -2, 4, 0.8, 3, 60]),
  D('44-set-hotel-night', 'hotel', 'night', [8.5, 2.6, -2, 4, 0.8, 3, 60]), D('45-set-hotel-escape', 'hotel', 'escape', [0, -5.4, -40, 2, -2, -14, 55]),
  D('46-set-kitchen', 'fin-tenement', '', [24, 8.5, 12.8, 29, 8.2, 12, 70]), D('47-set-sewer-neb', 'sewer', '', [28, 6, 34, 0, 0, 0, 45]),
  D('48-model-sentinel', 'sewer', '', [3, 15, -52, 0, 14, -60, 50], { setup: sen }),
  D('49-set-city-aerial', 'fin-city', '', [-135, 300, 134.5, -135, 0, 135, 50], aloft), D('50-set-city-skyline', 'fin-city', '', [250, 220, 250, 0, 50, 0, 60], aloft),
  U('51-flight-glasses', 'flight', 1, "g.ui.activity?.kind==='hold'", 0.1), D('52-set-city-street', 'fin-city', '', [13, 1.8, 24, 21, 3.5, 34, 60], { setup: 'g.fin = { gen: g.gen, rounds: [], rings: [], bursts: [], noCrowd: 1 };' }),
  D('53-set-hotel-across', 'hotel', 'escape', [0, -5, -62, -10, -2, -90, 70]),
  K('54-one-burst', 'the-one', 5, 'struggle', 0.1, { hud: false, eval: end('light_burst', 1.6) }),
  K('55-one-shatter', 'the-one', 5, 'struggle', 0.1, { hud: false, eval: end('shatter_body', 0.4) }),
];
