// Chapter 12: the same old rounds, the chase that ends in arrest, the sheriff court and a sour celebration.
import { chapter, scene, cam, move, shoot, angle, ots, track, cover, cycle, ask, round, parley, press, spill, seatAll, out, allLook, drive, PI, E } from './kit.js';
import { seated, anchors, single, shoulder, watch, CLUB, club } from './look.js';
import lines from './lines/caught.js';

const SHOP_IN = { bake: [1, 1, 1.02], bakeI: 1.2, lampI: 1.1, lamp: [1, 0.97, 0.9], amb: 0.25 };

// ------------------------------------------------------------ the shop
const shop = scene({
  id: 'shop', title: 'Same as usual', place: 'Caledonian Stores, Edinburgh', set: 'shop', look: 'overcast', inside: 'day', ins: SHOP_IN, amb: 'room', music: 'grief', grade: { drain: 0.55 },
  me: ['renton', [-0.2, 5.2, PI]],
  cast: {
    sickboy: ['sickboy', [0.9, 6.3, -2.4], 'arms', { mood: 'sad' }], spud: ['spud', [-1.0, 5.9, 2.4], 'nervous'],
    guard: ['guard', [1.6, -5.9, 0], 'arms'], clerk: ['woman2', 'clerk', 'work', { voice: 'woman2' }],
    shopper: ['oldwoman', 'a7', 'look', { extra: true }], shopper2: ['man3', 'a10', 'read', { extra: true }],
  },
  *run(g) {
    const me = g.me, sb = g.who('sickboy'), spud = g.who('spud'), guard = g.who('guard'), clerk = g.who('clerk');
    g.beat = 'open';
    yield cover(g, 'open', {
      0: move([0.1, 1.62, 4.6], [0.35, 1.62, 5.2], [0.9, 1.58, 6.3], 7, 32, { dof: 0.8 }),
      1: move([2.0, 1.7, 5.6], [1.8, 1.65, 5.4], [0.9, 1.58, 6.3], 6, 30, { dof: 0.8 }),
      2: cam([-1.6, 2.6, 2.9], [0.2, 1.2, 6], 50, { to: [-1.3, 2.3, 3.3], dur: 6 }),
      3: angle(g, me, 0.5, 1.3, 0, 32),
    });
    g.ungrade(1); g.music('sneaky');
    yield cover(g, 'enter', { spud: angle(g, spud, -0.4, 1.6, 0, 38), renton: angle(g, me, -0.6, 1.5, 0, 38), sickboy: angle(g, sb, 0.4, 1.6, 0, 38) }, {
      3: () => { sb.walk([0.4, 7.3], { direct: true, speed: 1.2 }); g.sfx('door', 0.6); g.after(1.2, () => sb.hide()); },
    });
    sb.hide();
    spud.walk([[-1.5, 3.4], [-1.1, -4.4]], { speed: 1.6, face: E, anim: 'look' });
    g.over('carryOn');

    const loot = [
      ['table', [-3.2, 1.02, 4.75], 's_book', 'Lift the hardback on castles'],
      [[-1.9, -2.6], [-2.5, 1.12, -2.6], 's_boxset', 'Lift the box set'],
      [[-1.1, 1.2], [-0.52, 1.22, 1.2], 's_tapes', 'Pocket the tapes'],
      [[-4.5, 0.2], [-5.05, 1.11, 0.2], 's_atlas', 'Lift the road atlas'],
      ['shades', [-1.9, 1.3, 4.5], 's_shades', 'Take the sunglasses'],
    ];
    const items = loot.map(([a, p, prop, label], i) => ({ at: a, propAt: [p[0], p[1], p[2], i * 0.7], prop, label, over: `take.${i}`, sfx: i === 2 ? 'click' : 'page', r: 1.6, propOpts: { s: 1.25 } }));
    g.beat = 'sneak';
    yield g.play('sneak', {
      goal: 'Fill your jacket without being seen', items, need: 5, exit: [0.6, 4.6], exitGoal: 'Stroll out. Casually.', unit: 'lifted', verb: 'Lift', cam: { mode: 'follow', dist: 2.6, height: 1.45, pitch: 0.2, shoulder: 0.2, fov: 66 },
      guards: [{ id: 'guard', route: [[1.5, -6.2], [-1.5, -6.2], [-1.5, 0.5], [-1.5, -6.2], [-4.4, -6.2], [-4.4, -1.5], [-4.4, -6.2]], sight: 6, speed: 1.15 }, { id: 'clerk', at: 'clerk', still: true, sight: 4.2, sweep: 0.5 }],
      barks: { huh: 'guardBark.0-1', caught: 'guardBark.1' }, why: 'The store detective has a hand on your collar',
      onTake: (it, n) => { if (n === 1) g.over('guardBark.2'); if (n === 2) g.over('spudTake.0'); if (n === 3) g.over('spudTake.1'); if (n === 4) g.over('never.0'); if (n === 5) { g.over(['spudTake.2', 'never.1']); spud.walk([0.9, 3.6], { speed: 1.8 }); } },
    });

    // it all comes out
    g.music(null); g.hush();
    me.place([1.3, 4.6, 0.5], 'idle'); spud.place([0.2, 3.7, 0.6], 'nervous'); guard.place([-1.4, 2.6, 0.6], 'idle');
    clerk.place([2.9, 5.4, -2.2], 'idle'); g.prop('s_basket', [2.5, 0, 5.5, 0.4]);
    g.beat = 'spill';
    shoot(g, cam([-0.6, 1.5, 6.6], [2, 1.3, 4.9], 48));
    const books = spill(g, me, ['s_book', 's_atlas', 's_boxset', 's_tapes', 's_book', 's_book', 's_tapes', 's_book']);
    g.sfx('rip'); me.act('stumble', 0.6); g.shake(0.2); allLook(g, ['spud', 'clerk', 'guard'], me);
    yield 1.1;
    g.prop('s_spill', [1.6, 0, 5.3, 0.4]); books.forEach(b => b.remove());
    yield cover(g, 'spill', { woman2: ots(g, me, clerk, 1, 36), renton: ots(g, clerk, me, -1, 36) }, { 1: () => me.act('shrug') });
    g.music('tense');
    yield cover(g, 'spill2', { spud: angle(g, spud, 0.3, 1.4, 0, 36), guard: cam([0.2, 1.5, 5.4], [-1.4, 1.6, 2.6], 34, { fovTo: 24, to: [0.2, 1.5, 5.4], dur: 1.2 }) }, { 1: () => { guard.act('grab'); g.sfx('sting'); g.shake(0.3); } });
    g.sfx('alarm', 0.5); me.gait = spud.gait = 'sprint';
    shoot(g, cam([2.6, 0.6, 6.9], [0.5, 1.2, 5.5], 60));
    me.run([-0.3, 7.4], { direct: true }); spud.run([0.4, 7.4], { direct: true }); guard.run([0.5, 5.5]);
    yield 0.7; yield out(g, 0.25);
  },
});

// ------------------------------------------------------------ the chase
const chase = scene({
  id: 'chase', title: 'How it ends', place: 'Princes Street', set: 'princes', look: 'overcast', lookMod: { sat: 0.8, tint: [0.96, 1.03, 0.95], con: 1.2 }, amb: 'traffic', music: 'chase',
  me: ['renton', 'start'],
  cast: { spud: ['spud', 'start2'], guard: ['guard', 'chase1'], guard2: ['guard', 'chase2', 'idle', { voice: 'man2' }], sickboy: ['sickboy', 'doorway', 'arms', { fixed: true }], driver: ['man', 'end', 'idle', { hidden: true }] },
  *run(g) {
    const me = g.me, spud = g.who('spud'), g1 = g.who('guard'), g2 = g.who('guard2'), sb = g.who('sickboy');
    const path = g.path('run'), door = g.pos('doorway');
    // join the route a little before Sick Boy's doorway
    let acc = 0, sDoor = 0, best = 1e9;
    for (let i = 1; i < path.length; i++) { const a = path[i - 1], b = path[i], l = Math.hypot(b.x - a.x, b.z - a.z); const u = Math.max(0, Math.min(1, ((door.x - a.x) * (b.x - a.x) + (door.z - a.z) * (b.z - a.z)) / (l * l || 1))); const d = Math.hypot(a.x + (b.x - a.x) * u - door.x, a.z + (b.z - a.z) * u - door.z); if (d < best) { best = d; sDoor = acc + u * l; } acc += l; }
    const total = acc, s0 = Math.max(0, Math.min(sDoor - 75, total - 200));
    const along = s => { let c = 0; for (let i = 1; i < path.length; i++) { const a = path[i - 1], b = path[i], l = Math.hypot(b.x - a.x, b.z - a.z); if (c + l >= s || i === path.length - 1) { const u = (s - c) / (l || 1); return { x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u, ry: Math.atan2(b.x - a.x, b.z - a.z) }; } c += l; } };
    const put = (p, s, off) => { const q = along(s); p.place([q.x - Math.cos(q.ry) * off, q.z + Math.sin(q.ry) * off, q.ry]); p.gait = 'sprint'; };
    put(me, s0, 0); put(spud, s0 + 5, 1); put(g1, s0 - 9, -1); put(g2, s0 - 10.5, 1);
    // a few strides seen from the front, as in the opening
    const run = (p, s, off) => { const q = along(s + 30); p.run([q.x - Math.cos(q.ry) * off, q.z + Math.sin(q.ry) * off], { direct: true, speed: 7 }); };
    run(me, s0, 0); run(spud, s0 + 5, 1); run(g1, s0 - 9, -1); run(g2, s0 - 10.5, 1);
    shoot(g, track(g, me, [0.8, 0.5, 3.2], [0, 0.9, 0], 55, { handheld: 0.8 }));
    g.grade({ rush: 0.5 }, 3); g.over('run'); yield 1.6;
    shoot(g, track(g, me, [-1.2, 1.6, 2.6], [0, 1.5, 0], 45, { handheld: 0.8 }));
    yield 1.2;
    for (const p of [me, spud, g1, g2]) p.halt();
    const start = s0 + 2.8 * 7, rel = s => (s - start) / (total - start);
    g.over('runVo');
    g.beat = 'chase'; g.grade({ rush: 0 }, 2);
    yield g.play('chase', {
      goal: 'Run. You know how this goes.', end: 'caught', buddy: 'spud', chasers: ['guard', 'guard2'], traffic: { n: 3 }, loot: ['s_book', 's_tapes', 's_boxset'], unit: 'saved', quiet: true,
      barks: { all: ['chaseBark.0', 'chaseBark.1', 'chaseBark.3'], close: 'chaseBark.2', trip: 'chaseBark.2' },
      beats: [
        { at: Math.max(0.2, rel(sDoor) - 0.03), fn: function* (G) {
          const q = along(sDoor); sb.face(q, true); sb.act('shrug', 1); const hid = G.folk.filter(f => !f.p.hidden); hid.forEach(f => f.p.hide());
          const c = angle(g, sb, 0.35, 2.4, -0.1, 40, { push: 0.15 }); g.cam(c); g.hush();
          yield g.over('doorway', { now: true }); hid.forEach(f => f.p.show());
        } },
        { at: 0.55, say: 'chaseVo.0' }, { at: 0.78, say: 'chaseVo.1' },
      ],
    });

    // the car
    const end = g.pos('end'), from = g.pos('car'), bon = g.pos('bonnet');
    let dx = bon.x - end.x, dz = bon.z - end.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    const ry = Math.atan2(-dx, -dz), cx = bon.x + dx * 1.8, cz = bon.z + dz * 1.8;
    g.hush(); g.music(null); g.ungrade(6);
    const car = g.prop('saloon', [cx + dx * 12, cz + dz * 12, ry]);
    me.place([end.x, end.z, Math.atan2(dx, dz)]); spud.place(g.w.free({ x: end.x - dz * 4 - dx * 2, z: end.z + dx * 4 - dz * 2, ry: 0 })); spud.face(me, true);
    g1.place([end.x - dx * 1.5 - dz * 6, end.z - dz * 1.5 + dx * 6]); g2.place([end.x - dx * 3 - dz * 7, end.z - dz * 3 + dx * 7]);
    g.beat = 'car';
    shoot(g, cam([end.x - dx * 5 + dz * 4, 1.3, end.z - dz * 5 - dx * 4], [cx, 1, cz], 50));
    g.sfx('brakes'); g.sfx('horn', 0.7);
    yield g.glide(car, { x: cx, y: car.y, z: cz, ry }, 1.0, { ease: 'out' });
    g.sfx('thud'); g.shake(0.6); g.hitstop(90); g.burst('paper', me, 14);
    me.place({ x: bon.x, y: me.y, z: bon.z, ry }, 'bonnet'); me.dy = 0.82; me.mood('amused');
    const driver = g.who('driver'); driver.place([cx - dz * 1.5, cz + dx * 1.5, Math.atan2(-dx + dz, -dz - dx)], 'angry').show(); g.sfx('slam');
    yield cover(g, 'car', { '*': cam([end.x - dx * 3.5 + dz * 2.5, 1.7, end.z - dz * 3.5 - dx * 2.5], [cx - dx, 1.2, cz - dz], 45) });
    const face = single(g, me, { a: 0.45, d: 1.3, h: 0, size: 0.58, drop: 0.06, dof: 0.9, push: 0.1 });
    yield cover(g, 'bonnet', { '*': face });
    g1.place([end.x - dx * 0.6 + dz * 0.9, end.z - dz * 0.6 - dx * 0.9]); g1.face(me, true); g2.place([end.x - dx * 1.8 - dz * 1.2, end.z - dz * 1.8 + dx * 1.2]); g2.face(me, true);
    g1.act('grab'); g.sfx('grab');
    yield cover(g, 'arrest', { guard: cam([end.x - dx * 3 + dz * 3, 1.6, end.z - dz * 3 - dx * 3], [me.x, 1.3, me.z], 45), spud: angle(g, spud, 0.4, 2.2, 0, 40) }, { 1: () => spud.pose('nervous') });
    g.cam(face); me.mood('smile');
    yield g.freeze('CAUGHT', 'At long last', { say: 'stamp' });
    yield out(g, 0.5);
  },
});

// ------------------------------------------------------------ the court
const court = scene({
  id: 'court', title: 'The Sheriff', place: 'Edinburgh Sheriff Court', set: 'court', look: 'overcast', inside: 'dim', amb: 'room', music: null,
  ins: { bake: [0.9, 0.9, 0.82], bakeI: 0.8, lampI: 1.0, lamp: [1, 0.9, 0.7], amb: 0.1, sun: 0, aim: -4.2, sat: 1.05, rig: { lift: 0.6, fill: 0.8 } },
  me: ['renton_suit', 'dockseat1', 'sit', { fixed: true }],
  cast: {
    spud: ['spud_suit', 'dockseat2', 'sit', { fixed: true }], sheriff: ['sheriff', 'judge', 'sit', { fixed: true, hidden: true }],
    clerk: ['man', 'clerk', 'sit', { fixed: true }], agent: ['panel2', 'agent', 'sit', { fixed: true }], agent2: ['panel1', 'agent2', 'sit', { fixed: true, extra: true }],
    cop: ['cop', 'officer', 'arms', { fixed: true }],
    mum: ['mum', 'g5', 'sit', { mood: 'anxious' }], dad: ['dad', 'g4', 'sit'], mrsmurphy: ['mrsmurphy', 'g6', 'sit', { mood: 'sad' }],
    begbie: ['begbie', 'g3', 'sit'], sickboy: ['sickboy', 'g2', 'sit'], gav: ['gav', 'g1', 'sit'],
  },
  *run(g) {
    const me = g.me, spud = g.who('spud'), sh = g.who('sheriff'), clerk = g.who('clerk'), agent = g.who('agent'), cop = g.who('cop');
    watch(g);
    const folk = ['mum', 'dad', 'mrsmurphy', 'begbie', 'sickboy', 'gav'];
    seatAll(g, ['g8', 'g14', 'g16'], ['oldman', 'woman', 'man2']);
    const taken = ['g1', 'g2', 'g3', 'g4', 'g5', 'g6', 'g8', 'g14', 'g16', 'g0', 'g7', 'g9', 'g11', 'g13', 'g17', 'g20', 'g22', 'g25', 'g27', 'g30', 'g33', 'g35'];
    const pub = seated(g, anchors(g, 'g', taken), { models: ['man', 'woman2', 'man2', 'oldwoman', 'woman', 'man3', 'oldman', 'woman3'], more: ['idle'], seed: 3 });
    // cameras for the dock are worked out once the two are standing in it
    const judge = single(g, sh, { from: [0.1, 1.95, -4.3], size: 0.85, drop: 0.06, dof: 0.6 });
    const C = {
      judge,
      judgeWide: cam([0, 1.9, -4.0], [0, 2.05, -7], 30, { push: 0.06 }),
      dock: cam([0.1, 1.08, -1.5], [0, 1.48, -0.05], 35, { dof: 0.5, push: 0.05, rig: { on: [me, spud] } }),
      gallery: cam([-0.6, 1.75, 1.9], [-3.0, 1.4, 4.6], 42, { dof: 0.4, push: 0.04 }),
      murphy: single(g, 'mrsmurphy', { from: [0.6, 1.3, 2.1], size: 0.62, push: 0.08 }),
      // between the two in the dock, down the well to the bench
      well: cam([0, 1.66, 0.9], [0, 1.45, -7], 44, { dof: 0.3, push: 0.04, focus: 5 }),
    };
    shoot(g, move([0.6, 3.3, 7.6], [0.3, 2.7, 5.8], [0, 1.5, -5], 4, 46));
    yield 2;
    clerk.place({ x: -0.3, y: 0.2, z: -5.55, ry: 0 }, 'idle');
    sh.show();
    yield cover(g, 'clerk.0', { '*': C.well }, { 0: () => { g.sfx('knock'); me.place('dock1', 'idle'); spud.place('dock2', 'nervous'); agent.place('agentstand', 'idle');
      C.me = single(g, me, { a: 0.05, d: 1.7, h: -0.25, size: 0.62, drop: 0.07 });
      C.spud = single(g, spud, { a: -0.12, d: 1.7, h: -0.25, size: 0.64, drop: 0.07 });
      C.tight = single(g, me, { a: 0, d: 1.5, h: -0.2, size: 0.42, drop: 0.0, dof: 0.9, push: 0.1 });
       pub.anim = 'idle'; for (const id of folk) { const p = g.who(id); p.place({ x: p.x, y: p.y, z: p.z - 0.2, ry: PI }, 'idle'); } } });
    yield cover(g, 'clerk.1', { '*': C.dock }, { 0: () => { me.look(sh); g.after(1.8, () => { if (g.talk?.line.id === 'clerk.1') spud.look(me); }); } });
    spud.look(null); me.look(null); pub.anim = null;
    for (const id of folk) g.who(id).place(g.sc.cast[id].at, 'sit');
    clerk.place('clerk', 'sit');
    yield cover(g, 'defence', { 0: () => single(g, agent, { from: [0.5, 1.6, -4.6], size: 0.9 }), 1: C.me });
    agent.place('agent', 'sit');
    g.music('tense'); g.intensity = 0.2;
    yield cover(g, 'charge', { 0: C.judgeWide, 1: C.judge });
    yield cover(g, 'act', { '*': C.me });
    g.beat = 'talk';
    const r = yield parley(g, {
      goal: 'Look sorry. Mean about half of it.', meter: 'Contrition', start: 0.35, need: 0.5, limit: 12, soft: true, q: 'Answer the Sheriff',
      rounds: [round(g, 'q1', [0.25, -0.2, -0.1]), round(g, 'q2', [0.25, 0.05, -0.15]), round(g, 'q3', [0.25, -0.15, -0.05])],
      cover: { sheriff: cycle(C.judge, C.judgeWide, C.judge), renton: cycle(C.me, C.dock, C.tight), ask: C.me, '*': C.dock },
    });
    yield cover(g, 'spudQ', { sheriff: C.judge, spud: C.spud }, { 1: () => spud.react('startle') });
    g.music(null);
    yield cover(g, 'sentence', { 0: C.judge, 1: C.spud }, { 1: () => { g.sfx('stamp'); g.sfx('murmur', 0.6); spud.pose('sad'); } });
    yield cover(g, 'spudHears', { '*': C.murphy });
    yield cover(g, 'sentence2', { 0: C.judgeWide, 1: C.me, 2: C.judge });
    yield ask(g, 'Thank the court', ['thanksA', 'thanksB', 'thanksC'], { cam: C.me, limit: 10, best: r.won ? 0 : 2 });
    g.sfx('murmur', 0.5);
    shoot(g, C.gallery); g.who('mum').mood('relieved'); g.who('begbie').act('yes'); yield 1.6;
    cop.place('officer2', 'idle'); spud.look(me);
    yield cover(g, 'taken', { cop: C.dock, spud: () => single(g, spud, { a: 0.9, d: 1.3, size: 0.6 }) }, { 0: () => { cop.act('grab', 0.8); cop.touch('L', { on: spud, part: 'armL' }); } });
    spud.look(null); g.music('grief');
    shoot(g, cam([-2.6, 1.7, 2.5], [2.5, 1.2, 1.2], 44));
    me.face(spud); spud.gait = 'walkSlow';
    spud.walk([[0.3, 1.7], [5.1, 1.3]], { speed: 1.1 }); cop.walk([[0.1, 2.0], [4.9, 1.8]], { speed: 1.1 });
    yield 3.2;
    yield cover(g, 'alone.0', { '*': cam([0.3, 0.98, -1.7], [-0.1, 1.5, -0.05], 32, { push: 0.1, dof: 0.5 }) });
    g.sfx('slam', 0.7); cop.touch('L', null); spud.hide(); cop.hide();
    g.music(null);
    yield cover(g, 'alone.1', { '*': C.gallery });
    yield out(g, 0.4);
  },
});

// ------------------------------------------------------------ the pub
const pub = scene({
  id: 'pub', title: 'Homecoming', ...CLUB, amb: 'pub', music: null,
  me: ['renton_suit', 't5', 'sit'],
  cast: {
    mum: ['mum', 't3', 'sit'], dad: ['dad', 't6', 'sitTable'], begbie: ['begbie', 't1', 'sit'], sickboy: ['sickboy', 't2', 'sit'], gav: ['gav', 't0', 'sit'],
    mrsmurphy: ['mrsmurphy', 'murphy', 'mourn', { hidden: true, fixed: true, mood: 'grief' }],
    keeper: ['man2', 'keeper', 'work', { extra: true }], punter: ['oldman', [2.7, -0.6, E], 'drink', { extra: true, hold: 'pint' }], punter2: ['punter', [2.7, 0.3, E + 0.4], 'drink', { extra: true, hold: 'stout' }],
  },
  *run(g) {
    const me = g.me, P = id => g.who(id), mum = P('mum'), dad = P('dad'), beg = P('begbie'), sb = P('sickboy'), gav = P('gav'), mm = P('mrsmurphy');
    const T = ['mum', 'dad', 'begbie', 'sickboy', 'gav'];
    const c = club(g), across = c.on;
    const wide = cam([-1.5, 1.45, -0.6], [-0.5, 1.3, -4.6], 44, { push: 0.06, dof: 0.2 });
    const over = cam([c.x - 0.25, 1.22, c.z + 2.1], [c.x + 0.15, 1.12, c.z - 0.6], 38, { dof: 0.6, push: 0.05 });
    const cams = { ...c.cams, '*': over };
    const talk = (ref, more = {}, hooks) => cover(g, ref, { ...cams, ...more }, hooks);
    const pick = (q, ids, o = {}) => { g.cam(cams.renton); return ask(g, q, ids, { cam: false, ...o, onPick: i => { const r = g.ch.lines[ids[i] + 'r']; if (r) g.cam(cams[r[0].who] || over); } }); };

    g.sfx('cheer', 0.35); g.sfx('clink');
    shoot(g, move([-1.6, 1.8, 2.6], wide.pos, wide.at, 3, 40)); yield 1.5;
    yield talk('phrase', { 0: wide });
    yield talk('chorus', { '*': over, gav: over, dad: over });
    yield talk('lesson');
    yield pick('Your father is waiting', ['lessonA', 'lessonB']);
    mum.look(me);
    yield talk('mum', { 0: cam([c.x + 0.6, 1.3, c.z - 0.1], [c.x - 0.75, 1.15, c.z + 0.4], 42, { dof: 0.6, push: 0.05 }) });
    yield pick('', ['mumA', 'mumB']);
    mum.look(null);
    yield talk('franco');
    yield pick('', ['francoA', 'francoB'], { limit: 8 });
    yield talk('franco2', { 1: across('begbie', -0.03, 0.66) }, { 1: () => beg.act('toast', 1) });
    yield talk('wink');
    // the wink
    g.beat = 'wink';
    g.cam(across('sickboy', 0.3, 0.6)); sb.mood('sly'); sb.look(me); sb.react('wink'); sb.eyes = true; g.sfx('ding', 0.25, 1.6); g.after(0.35, () => { sb.eyes = false; });
    yield 0.8; yield g.say('winkVo', { cam: false }); sb.look(null);
    yield pick('', ['winkA', 'winkB']);

    // the table drones on; choose whose advice to hear
    const heard = new Set(), more = [['gav', 'Hear Gav out', 'gavTalk'], ['mum', 'Listen to Mum', 'baby'], ['begbie', 'Let Franco hold forth', 'clever']];
    for (let i = 0; i < 2; i++) {
      const left = more.filter(m => !heard.has(m[0])); g.cam(wide);
      const k = yield g.choose('The afternoon wears on', left.map(m => m[1]), { cam: false, limit: 8 });
      heard.add(left[k][0]); yield talk(left[k][2]);
    }

    // Mrs Murphy
    mm.place('murphy', 'mourn').show(); P('punter').hide(); P('punter2').hide(); g.amb('quiet'); g.sfx('door', 0.5);
    const far = cam([c.x + 1.45, 1.0, c.z + 2.6], [mm.x + 0.5, 1.25, mm.z], 38, { dof: 0.7, push: 0.1, rig: { on: mm } });
    g.beat = 'murphy';
    g.cam(far); allLook(g, [me, ...T], mm); yield 2.2;
    yield press(g, 'Go over to her', { goal: "Spud's mum is standing by the door" });
    yield g.cut(() => { me.place('beside', 'sad'); me.fixed = true; allLook(g, [me], null); g.cam(shoulder(g, mm, me)); }, 0.25);
    yield cover(g, 'murphy', { 0: shoulder(g, mm, me), 1: single(g, me, { a: 0.45, d: 1.6, size: 0.6 }) });
    yield cover(g, 'murphyVo', { '*': single(g, mm, { a: -0.4, d: 1.6, size: 0.55, push: 0.1 }) });
    yield 1.2;
    beg.place('stand', 'angry'); beg.fixed = true;
    g.sfx('slam', 0.6); g.shake(0.35);
    const bcam = shoulder(g, mm, beg, { side: 1, back: 1.1, lift: -0.1, size: 1.9, x: 0.35, eye: 0.4, free: true, dof: 0.6, push: 0.05 });
    yield cover(g, 'cruel', { 0: bcam, 1: cam([c.x + 0.6, 0.8, c.z + 2.4], [mm.x - 0.3, 1.3, mm.z - 0.4], 36, { dof: 0.5 }) }, { 0: () => { beg.act('shove', 0.7); me.face(beg); } });
    g.cam(single(g, me, { a: 0.4, d: 1.6, size: 0.6 }));
    yield ask(g, '', ['cruelA', 'cruelB'], { cam: false, limit: 8, onPick: () => g.cam(bcam) });
    yield cover(g, 'drinks', { begbie: () => { beg.pose('idle'); return bcam; }, dad: cams.dad });
    g.amb('pub');
    mm.gait = 'walkSlow'; mm.walk('door', { speed: 1.0 });
    allLook(g, T, null);
    yield cover(g, 'end', { '*': move([c.x - 0.6, 1.0, c.z + 2.4], [c.x - 1.3, 0.9, c.z + 1.8], [me.x + 0.3, 1.3, me.z + 0.5], 6, 40) });
    yield out(g, 1.2);
  },
});

export default chapter({ id: 'caught', lines, scenes: [shop, chase, court, pub] });
