import lines from './lines/gingerbread.js';
import { P, approach, around, beat, chapter, chat, cheer, choose, crowd, duet, during, each, errands, film, fixed, gag, glide, go, here, ids, impact, lie, mix3, open, persuade, press, prop, reveal, run, scene, scrub, stand, steadyOn, stepTo, swat, talk } from '../swamp/kit/index.js';
import { DULOC, at, cam, pen, shape, sidestep, toss } from './common.js';

const T = 0.62, PI = Math.PI, TRAY = [-1.1, -0.55, 1.1, 0.55];
const top = (x, z, yaw) => (yaw === undefined ? [x, T, z] : [x, T, z, yaw]);
const LORD = at(0.1, 1.15, PI), BRUTE = at(-2.2, -0.3, 1.45), SPOT = top(0.1, 0.3, 0);
const TINY = { kit: 'stroll', speed: DULOC.crawlSpeed, cam: { dist: 1.1, height: 0.2, pitch: -0.3 } };

function cookie(g, where = SPOT) { const c = g.hero('gingy:legless', where, TINY); pen(g, c, TRAY); return c; }
// Coverage across the table edge: low behind Gingy looking up, and down onto Gingy.
const upAt = (g, c, q) => { const e = c.eye; return cam(g, [e[0] + 0.35, e[1] + 0.08, e[2] - 0.55], mix3(e, q.eye, 0.75), 50, { on: q }); };
const downAt = (g, c) => { const e = c.eye; return cam(g, [e[0] - 0.22, e[1] + 0.2, e[2] + 0.5], [e[0], e[1] - 0.03, e[2]], 34, { on: c, blur: 0.5 }); };
const across = (g, c, q) => cam(g, [1.5, 1.15, 0.1], mix3(c.eye, q.eye, 0.55), 46, { on: [c, q] });
// Coverage that alternates between the two sizes.
function duel(g, c, q, spec, on = {}) {
  const beats = {};
  for (const id of ids(g, spec)) { const f = on[id]; beats[id] = async () => { (g.lines[id].who === 'gingy' ? downAt : upAt)(g, c, q); await f?.(g); }; if (on[id + '+']) beats[id + '+'] = on[id + '+']; }
  return talk(g, spec, { on: beats });
}

const mirrorShot = (g, m, o = {}) => cam(g, [o.x ?? 0.8, 2.0, o.z ?? -4.6], [0, 2.05, -8.6], o.fov ?? 40, { on: m, ...o });
const show = (g, m, pic) => { m.data.picture = pic; g.fx('magic_burst', { pos: [0, 2.1, -8.3], scale: 0.8 }); g.sound('magic_chime'); };
const GUARDS = [at(3.2, -6.2, -1.3), at(3.8, -4.2, -1.6), at(-3.2, -6.2, 1.3), at(-3.8, -4.2, 1.6), at(2.6, -2.6, -2.4), at(-2.6, -2.6, 2.4)];
const guards = g => crowd(g, 'guard', GUARDS, { prefix: 'gd', face: [0, 0, -8.6] });
function jar(g, c) { const b = prop(g, 'jar', 'bucket', P(g, c, 0, 0.4, 0), [0.4, 0.4, 0.4], { rot: [PI, 0, 0] }); return b; }

// A bachelorette conjured out of the glass.
const hidden = (g, who, where, o = {}) => g.add(who, where, { solid: false, visible: false, fx: { sparkle: 0.6 }, ...o });
function vision(g, a) { a.show(true); g.fx('magic_burst', { at: a, up: 1 }); g.sound('poof', { at: a, vol: 0.6 }); return a; }
function vanish(g, ...list) { for (const a of list.flat()) { if (!a || a.gone) continue; g.fx('poof', { at: a, up: a.h * 0.6 }); a.remove(); } g.sound('poof'); }

export default chapter('gingerbread', lines, 'gingy:legless farquaad thelonius captain guard mirror cinderella snowwhite fiona dwarf', [
  scene('dunk', 'Dunked', [985, 1022], 'duloc-dungeon', async g => {
    const table = g.prop('top'), milk = g.prop('milk'), legs = g.prop('legs');
    const raise = k => { table.state = k; const y = T + 0.01 + k * DULOC.tableLiftM; milk.pos = [milk.pos[0], y, milk.pos[2]]; legs.pos = [legs.pos[0], y, legs.pos[2]]; return y; };
    const y0 = raise(1), surf = y0 + 0.37, [gx, , gz] = milk.pos;
    const t = g.add('thelonius', at(-0.9, -1.25, 0.1));
    const c = g.hero('gingy:legless', [gx, surf, gz, 0.6], { ...TINY, mode: 'fixed', control: 'none' });
    const q = g.add('farquaad', at(7.6, -5, -PI / 2));
    c.fx('wet', 1); c.pose('struggle');
    const hold_ = g.every(() => { t.reach = { handR: P(g, c, 0, 0.2, 0) }; });
    open(g, 'villain');
    const glassCam = () => cam(g, [gx + 0.75, surf + 0.3, gz + 0.75], [gx, surf + 0.08, gz], 42, { on: c });
    await film(g, async () => {
      await reveal(g, [4, 3, 6], [1.5, 2.2, 3], [gx, surf, gz], 2.6, { fov: 48 });
      glassCam();
      for (let i = 0; i < 2; i++) {
        await g.tween(0.3, u => { c.pos = [gx, surf + 0.2 - u * 0.4, gz]; }, 'in');
        g.fx('milk_splash', { pos: [gx, surf, gz], scale: 0.5 }); g.sound('plop');
        await g.tween(0.4, u => { c.pos = [gx, surf - 0.2 + u * 0.4, gz]; }, 'out');
      }
    });
    let wet = false;
    await here(g, () => during(g, 'dunk.1', () => steadyOn(g, { dur: 6, text: 'Keep your head above the milk! Hold {use} to push up', label: 'Head up', goalLabel: 'Hold out', button: 'Push up', good: 'determined', bad: 'pain',
      onUpdate: st => {
        c.pos = [gx, surf - 0.1 + (st.v - 0.5) * DULOC.dunkDepthM * 1.6, gz];
        const under = c.pos[1] < surf - 0.14; if (under && !wet) { g.fx('milk_splash', { pos: [gx, surf, gz], scale: 0.4 }); g.sound('plop', { vol: 0.6 }); } wet = under;
      } }), { delay: 0.8 }), { cam: glassCam });
    await film(g, async () => {
      g.sound('door_burst'); g.sound('step_heavy');
      cam(g, [3.5, 0.5, -3.2], [7, 0.8, -5], 45, { track: q });
      await go(g, q, at(4.5, -3.8), { max: 3, speed: 1.6 });
      q.turn(t, true); g.cam.frame(q, 'medium', { with: t });
      await g.say('dunk.2');
      hold_(); t.reach = {};
      cam(g, [1.8, 2.2, 2.2], [-0.2, y0 + 0.1, 0], 45);
      c.pose(null); c.play('launched', { dur: 0.6 });
      await g.arc(c, [0.1, y0, 0.3], 0.6, { height: 0.4, stay: true });
      c.yaw = 0; g.sound('thud', { rate: 1.6 }); g.fx('crumbs', { pos: c.pos, scale: 0.5 });
      // Farquaad comes round to the table while we watch Gingy.
      q.place(at(2.6, 1.6, -2)); q.walk(LORD, { speed: 1.8 });
      t.walk(BRUTE, { speed: 2 });
      downAt(g, c); c.play('shake_off'); g.fx('droplets', { pos: c.eye, scale: 0.3 }); await beat(g, 1.6);
      if (q.goal) { q.stop(); q.place(LORD); }
      q.turn(c, true);
      cam(g, [1.6, 1.0, -1.6], [0.1, 1.0, 1.1], 45);
      await beat(g, 0.8);
      g.cam.frame(q, 'medium');
      await g.say('table.1');
      t.turn(table, true);
    });
    // The table comes down to his lordship's height.
    const wheel = prop(g, 'wheel', 'k_wheel', [-1.75, 1.0, 0], [0.6, 0, 0], { yaw: -PI / 2, data: { mat: 'iron' } });
    t.pose('work');
    await here(g, () => g.games.balance({ dur: 5, text: 'The table is going down! Keep your balance with {move}', label: 'Steady', goalLabel: 'Lowered',
      onUpdate: st => { const y = raise(1 - st.p); c.pos = [0.1, y, 0.3]; c.roll = -st.x * 0.5; wheel.state = st.p * 20; if (Math.floor(st.t * 2) !== st.k) { st.k = Math.floor(st.t * 2); g.sound('crank', { vol: 0.5 }); } },
      onSlip: () => g.fx('crumbs', { pos: c.pos, scale: 0.4 }) }), { pose: 'balance', cam: { from: [2.4, 1.5, -1.8], at: [0, 1.0, 0.6], fov: 45 } });
    raise(0); c.roll = 0; c.pos = [0.1, T, 0.3]; t.pose(null); g.sound('clang', { vol: 0.5 });
  }),

  scene('defy', 'Without These', [1022, 1054], 'duloc-dungeon', async g => {
    const c = cookie(g, top(-0.3, -0.3, 0.8)), q = g.add('farquaad', LORD), t = g.add('thelonius', BRUTE), legs = g.prop('legs');
    q.turn(c, true); t.turn(c, true); g.music('villain', { energy: 0.4 });
    g.secret('gumdrop', top(1.05, -0.5), 'A spare gumdrop button', { model: 'dl_gumdrop', r: 0.15 });
    gag(g, top(-0.55, 0.1), 'Glare at the milk', () => c.play('shiver', { dur: 1 }), { r: 0.2, sound: 'drip', toast: 'Never again.' });
    // Farquaad dangles the legs just out of reach.
    const chase = [[0.6, 0.3], [0.9, -0.3], [0.2, -0.4]];
    legs.pos = top(...chase[0]);
    await during(g, 'table.2', async () => {
      for (const [i, [x, z]] of chase.entries()) {
        await g.reach(top(x, z), { text: 'Crawl after your legs!', r: 0.3, keep: true });
        g.sound('whoosh', { vol: 0.5 }); q.play('grab', { dur: 0.5, upper: true });
        const next = chase[i + 1];
        await g.arc(legs, next ? top(...next) : q.at(0.25, 0.9, 0.3), 0.5, { height: 0.3 });
      }
      g.ui.goal = '';
    }, { spill: true });
    const dangle = g.every(() => { legs.pos = q.at(0.22, 0.85 + Math.sin(g.clock * 6) * 0.03, 0.3); legs.rot[0] = 1.4; });
    await g.reach(SPOT, { text: 'Face Lord Farquaad', r: 0.25 });
    await stepTo(g, SPOT, { direct: true });
    await film(g, async () => { across(g, c, q); await beat(g, 0.4); });
    await choose(g, 'What do you make of his lordship?', [
      { text: 'Spit it in his face', line: 'defy.1', me: 'angry point', them: 'shock recoil' },
      { text: 'Say it coldly', line: 'defy.1', me: 'disgust shake_head', them: 'annoyed scoff', sound: 'sting_comic' },
    ], { with: q, id: 'monster', talk: { cam: false } });
    dangle(); legs.show(false);
    // Gather ammunition while he rants.
    const crumbs = [[-0.4, 0.4], [0.7, 0.1], [-0.2, -0.4], [0.9, 0.4]];
    await during(g, 'defy.2', () => g.games.collect({ items: crumbs.map(([x, z]) => top(x, z)), model: 'dl_crumb', size: [0.05, 0.05, 0.05], r: 0.18, sound: 'pop', label: 'Crumbs', text: 'Gather crumbs to spit back at him' }));
    await stepTo(g, SPOT, { direct: true });
    await film(g, () => duel(g, c, q, 'defy.3'));
    await choose(g, 'He wants answers.', [
      { text: 'Dare him to take a bite', line: 'spit.1', me: 'angry flex', them: 'disgust' },
      { text: 'Mock his height', line: 'spit.2', me: 'smirk scoff', them: 'angry tantrum', sound: 'sting_comic' },
    ], { with: q, id: 'spit', talk: { cam: false } });
    await here(g, () => g.games.charge({ text: 'Spit crumbs at him! Hold {use} and let go', label: 'Crumbs', button: 'Spit', sound: 'spit',
      onUpdate: st => c.emote(st.v > 0.1 ? 'effort' : 'angry'),
      onRound: () => { c.play('headbutt', { dur: 0.4 }); g.fx('spit', { pos: c.eye, to: q.eye }); toss(g, 'dl_crumb', c.eye, q.eye, { dur: 0.4, h: 0.15, scale: 1.5 }).then(() => { g.fx('crumbs', { pos: q.eye }); q.play('recoil'); }); } }),
      { face: q, cam: () => cam(g, [0.75, 0.95, -0.5], [0.1, 0.85, 0.8], 45, { on: [c, q] }) });
    c.emote('neutral');
    await film(g, () => duel(g, c, q, 'spit.3'));
    // Guard the gumdrops.
    const glove = prop(g, 'glove', 'dl_glove', [0.1, 1.0, 0.7], [0.1, 0.1, 0.1], { yaw: PI, scale: 1.3 });
    await during(g, 'buttons.1', () => sidestep(g, { at: top(0.1, 0.25), yaw: 0, lane: 0.3, count: 4, gap: 1.1, warn: 1.0, move: 'hop', text: 'Dodge his grabbing hand with {move}!', label: 'Buttons safe', warnSound: 'cloth', hitSound: 'squeak', missSound: 'knock',
      cam: () => cam(g, [0.1, 1.25, -0.75], [0.1, 0.75, 0.7], 50),
      onWarn: (g, st) => { glove.to({ pos: P(g, st.pos, 0, 0.35, 0.15) }, 0.5, 'out'); },
      strike: (g, pos) => { glove.to({ pos: P(g, pos, 0, 0.08, 0.05) }, 0.12, 'in').then(() => glove.to({ pos: P(g, pos, 0, 0.3, 0.4) }, 0.3)); g.fx('crumbs', { pos, scale: 0.4 }); } }));
    g.removeProp(glove);
    await stepTo(g, SPOT, { direct: true });
    await film(g, () => duel(g, c, q, 'buttons:2-3', { 'buttons.2': () => { c.play('clutch'); } }));
  }),

  scene('muffin', 'The Muffin Man', [1054, 1074], 'duloc-dungeon', async g => {
    const c = cookie(g), q = g.add('farquaad', LORD); g.add('thelonius', BRUTE).turn(c, true);
    g.prop('legs').show(false); q.turn(c, true);
    g.music('mischief', { energy: 0.4 });
    await film(g, () => duel(g, c, q, 'muffin.1', { 'muffin.1': () => c.play('sigh') }));
    const rounds = [['muffin.2', [0, 1], 'muffin.3'], ['muffin.4', [1, 0, 2], 'muffin.5']];
    await here(g, async () => {
      for (const [ask, r, answer] of rounds) {
        upAt(g, c, q); await g.say(ask);
        across(g, c, q);
        await duet(g, q, { rounds: [r], fit: false, body: false, sound: 'chime', labels: ['Nod', 'Wink', 'Gasp'], text: 'String him along', showText: 'Farquaad is hooked…', playText: 'Keep the story going!' });
        downAt(g, c); await g.say(answer);
      }
    }, { face: q, cam: () => across(g, c, q) });
    await film(g, async () => { g.cam.frame(q, 'close', { with: c, push: 0.2, dur: 3 }); g.sound('sting_shock'); await g.say('muffin.6'); });
  }),

  scene('mirror', 'Mirror, Mirror', [1074, 1123], 'duloc-dungeon', async g => {
    const c = cookie(g), q = g.add('farquaad', LORD), t = g.add('thelonius', BRUTE);
    g.prop('legs').show(false); q.turn(c, true);
    const cap = g.add('captain', at(8, -5, -PI / 2));
    const m = fixed(g, 'mirror', at(7.5, -5.5, -PI / 2), { solid: false, data: { hideFace: true } }); m.show(false);
    const bearers = crowd(g, 'guard', [at(8, -6.5), at(8, -4)], { prefix: 'bear' }); each(bearers, b => b.show(false));
    g.music('suspense');
    await film(g, async () => {
      g.sound('door_burst');
      cam(g, [3, 1.6, -2], cap, 45);
      await run(g, cap, at(5, -4), { max: 2 });
      cap.turn(q, true); q.turn(cap);
      g.cam.frame(cap, 'medium'); await g.say('found.1');
      // The covered mirror is carried in.
      const cloth = prop(g, 'cover', 'k_cloth', [7.5, 2.6, -5.5], [2.2, 2.5, 0.1], { data: { kind: 'sheet', color: '#a08a60' } });
      const drape = g.every(() => { cloth.pos = m.at(0, 2.6, 0.35); cloth.rot[1] = m.yaw; bearers.forEach((b, i) => { b.pos = m.at(i ? 1.1 : -1.1, 0, 0); b.yaw = m.yaw; b.speed = 2; }); });
      cam(g, [-2.5, 1.8, -2.5], [3, 1.5, -6.5], 50);
      m.show(true); each(bearers, b => { b.show(true); b.mode = 'fixed'; });
      q.walk(at(1.2, -3.5), { speed: 2.2 });
      await glide(g, m, [[7.5, 0, -5.5], [4, 0, -6.5], [0, 0.6, -8.6]], 3.2, { stay: true });
      m.yaw = 0; drape(); each(bearers, (b, i) => { b.mode = 'walk'; b.speed = 0; b.place(GUARDS[i * 2]); });
      cloth.data.drop = true; g.sound('cloth'); g.sound('magic_swirl'); delete m.data.hideFace;
      mirrorShot(g, m, { x: 1.5, z: -4, dur: 2, to: { from: [0.8, 2, -5] } });
      await beat(g, 1.8); g.removeProp(cloth);
    });
    await g.reach(top(0, -0.5), { text: 'Scramble over and warn the mirror!', r: 0.25 });
    c.turn(m, true);
    await film(g, async () => {
      cam(g, [0.3, 0.95, 0.2], [0, 0.8, -0.8], 45, { on: c });
      c.play('wave'); await g.say('found.2');
      const b = jar(g, c); b.pos = P(g, c, 0, 1.6, 0);
      t.play('smash_prop', { dur: 0.6 });
      await b.to({ pos: P(g, c, 0, 0.4, 0) }, 0.3, 'in');
      impact(g, c, { sound: 'knock', fx: 'dust', scale: 0.4, shake: 0.2 });
      c.show(false);
      await g.say('found.3');
    });
    g.become(q, { kit: 'stroll' });
    t.walk('brute2', { speed: 2.5 }).then(() => t.turn(m));
    cap.walk('captain').then(() => cap.turn(q));
    await g.reach('view', { text: 'Approach the Magic Mirror', r: 1.2 });
    await stepTo(g, at(0.6, -5.2, PI + 0.2));
    g.music('dread', { energy: 0.4 });
    await chat(g, 'mirror:1-2', { on: { 'mirror.1': () => cam(g, [2.6, 1.3, -3.6], [0.2, 1.6, -7.5], 45), 'mirror.2': () => mirrorShot(g, m) } });
    await choose(g, 'The mirror has insulted you.', [
      { text: 'Summon Thelonius', line: 'mirror.3', me: 'sly snap', them: 'fear startle' },
      { text: 'Let Thelonius crack his knuckles', line: 'mirror.3', me: 'smug beckon', them: 'shock shake_off', sound: 'wood_crack', do: () => t.play('flex') },
    ], { with: m, id: 'threat' });
    t.walk(at(-1.6, -6.4), { speed: 2 });
    await chat(g, 'mirror.4', { on: { 'mirror.4': () => mirrorShot(g, m, { x: -0.6 }) } });
  }),

  scene('show', 'Today\'s Bachelorettes', [1123, 1182], 'duloc-dungeon', async g => {
    const q = g.hero('farquaad', at(0.6, -6.6, PI)), m = fixed(g, 'mirror', 'mirror', { solid: false });
    const t = g.add('thelonius', at(-2.2, -5.6, 1.8)), cap = g.add('captain', at(4.6, -5.2, -1.8)), G_ = guards(g);
    g.prop('legs').show(false); jar(g, top(0, -0.5));
    g.music('gameshow', { energy: 0.7 });
    g.secret('handmirror', at(4.2, 5.2), 'A hand mirror Thelonius overlooked');
    const STAGE = at(0, -6.6, 0), WATCH = at(0, -3.2, PI);
    const cin = hidden(g, 'cinderella', STAGE, { pose: 'scrub' }), sw = hidden(g, 'snowwhite', STAGE), fi = hidden(g, 'fiona', STAGE);
    const dw = around(g, at(0, -5.6), 1.8, 4, -1.7, 3.4).map((p, i) => hidden(g, 'dwarf', p, { id: 'dw' + i, seed: i * 3 + 1, pose: 'dance' }));
    await during(g, 'show.1', async () => {
      show(g, m, 'bachelorettes'); each(G_, a => a.play('gasp'));
      await g.reach(WATCH, { text: 'Step back and enjoy the show', r: 1 });
      await stepTo(g, WATCH);
      await here(g, () => scrub(g, { strokes: 8, text: 'Smooth your hair for the ladies with {move}', label: 'Immaculate', button: 'Preen', sound: 'cloth', body: false, world: true,
        onStroke: (g, n) => { if (n % 3 === 1) q.play('fix_hair', { dur: 0.8 }); } }), { face: m, cam: () => g.cam.frame(q, 'medium') });
    }, { parts: 1.5 });

    // One: Cinderella.
    show(g, m, 'cinderella');
    vision(g, cin);
    const suds = g.emit('bubbles', { pos: [0, 1.2, -6.4], size: [3, 2, 2] });
    const bubbles = [0, 1, 2, 3, 4].map(i => shape(g, 'ball', [(i - 2) * 0.7, 1.2, -5.6], [0.42, 0.42, 0.42], { color: '#a8dcff', rough: 0.05, opacity: 0.6, glow: 0.5, mid: true }));
    await here(g, () => during(g, 'show:2-3', () => swat(g, { targets: bubbles.map(b => ({ at: [...b.pos], move: (tt, b0, k) => [b0[0] + Math.sin(tt + k * 2) * 0.4, 1.3 + Math.sin(tt * 0.8 + k) * 0.6, b0[2]] })),
      need: 6, text: 'Pop Cinderella\'s bath bubbles with {hit}', button: 'Pop', anim: 'point', hitSound: 'pop', fx: 'bubbles_pop', botEvery: 1.3,
      onUpdate: st => st.targets.forEach((tg, i) => { if (tg.pos) bubbles[i].pos = tg.pos; bubbles[i].visible = tg.off <= 0; }),
      onHit: (g, i) => { if (i % 2) cin.play('laugh', { dur: 1 }); } }), { on: { 'show.3': () => { cin.pose(null); cin.play('curtsy'); }, 'show.3+': () => { cheer(g, G_, { sound: 'applause' }); } } }),
      { face: STAGE, cam: () => cam(g, [1.3, 1.7, -1.8], [0, 1.3, -6.2], 48) });
    suds.stop(); bubbles.forEach(b => g.removeProp(b)); cheer(g, G_, { sound: 'applause' }); await beat(g, 0.8);
    each(G_, a => a.pose(null)); vanish(g, cin);

    // Two: Snow White and her housemates.
    show(g, m, 'snowwhite');
vision(g, sw); dw.forEach(d => vision(g, d));
    await during(g, 'show:4-5', async () => {
      await errands(g, [], dw.map((d, i) => ({ at: d, label: ['Shoo a housemate', 'Dismiss a housemate', 'Wave off a housemate', 'Send a housemate packing'][i], anim: 'dismiss', sound: 'poof', fx: 'poof', r: 1.1, do: () => d.remove() })),
        { text: 'Clear Snow White\'s housemates out of the way', label: 'Housemates' });
      await stepTo(g, at(0, -5.2, PI));
      lie(sw, at(0, -6.4, PI / 2), 0, 'sleep');
      await here(g, () => g.games.steady({ dur: 7, text: 'Coax the heavy sleeper awake. Hold {use} to call, let go to soften', label: 'Volume', goalLabel: 'Awake', button: 'Call',
        onUpdate: st => { sw.roll = Math.sin(st.t * 8) * 0.08 * st.v; if (st.inside && !q.act) q.play('beckon', { dur: 1 }); if (Math.floor(st.t / 2) !== st.k) { st.k = Math.floor(st.t / 2); g.sound('snore', { vol: 0.5 }); } } }),
        { face: sw, cam: () => cam(g, [2.8, 1.6, -4.2], [0, 0.7, -5.8], 48) });
    }, { parts: 1.4 });
    sw.roll = 0; stand(sw); sw.turn(q, true); sw.play('curtsy'); cheer(g, G_, { sound: 'applause' }); await beat(g, 1);
    each(G_, a => a.pose(null)); vanish(g, sw);

    // Three: Fiona, behind a wall of conjured fire.
    show(g, m, 'fiona');
    await stepTo(g, at(0, -3.6, PI));
    vision(g, fi);
    g.sound('dragon_roar', { vol: 0.6 });
    await during(g, 'show.6', () => sidestep(g, { at: at(0, -3.6), yaw: PI, lane: 1.3, count: 6, gap: 1.1, text: 'Dodge the conjured dragon fire with {move}!', label: 'Unsinged', warnSound: 'fire_whoosh', missSound: 'fire_whoosh',
      cam: () => cam(g, [0.6, 2.4, -0.9], [0, 1.0, -6], 52),
      strike: (g, pos) => { g.fx('fire_burst', { pos: P(g, pos, 0, 0.5, 0), from: [0, 2.2, -8.3] }); } }));
    await stepTo(g, at(0, -4.4, PI));
    fi.play('wave');
    const candles = [-1.2, -0.6, 0.6, 1.2].map((x, i) => shape(g, 'cyl', [x, 0.9 + (i % 2) * 0.4, -5.6], [0.14, 0.4, 0.14], { color: '#f4e8c8', glow: 0.25 }));
    const flames = [];
    await here(g, () => during(g, 'show.7', () => swat(g, { targets: candles.map(k => P(g, k, 0, 0.4, 0)), need: 6, respawn: 2.5, botEvery: 1.4, anim: 'snap', sound: 'chime', hitSound: 'ignite', fx: 'sparkle', button: 'Light', text: 'Keep the dinner candles lit with {hit}',
      onHit: (g, i, pos) => { const e = g.emit('candle', { pos, scale: 2 }); flames.push(e); g.after(2.5, () => e.stop()); fi.emote('smile'); if (!fi.act) fi.play('laugh', { dur: 1 }); } })),
      { face: fi, cam: () => cam(g, [1.2, 1.9, -2.4], [0, 1.3, -6.2], 50) });
    cheer(g, G_, { sound: 'cheer' }); t.pose('cheer'); await beat(g, 1);
    flames.forEach(f => f.stop()); candles.forEach(k => g.removeProp(k)); vanish(g, fi);
    each([...G_, t], a => a.pose(null)); cap.play('nod');
    show(g, m, 'bachelorettes');
  }),

  scene('pick', 'Number Three', [1182, 1237], 'duloc-dungeon', async g => {
    const q = g.hero('farquaad', at(0, -4.6, PI), { kit: 'stroll' }), m = fixed(g, 'mirror', 'mirror', { solid: false, data: { picture: 'bachelorettes' } });
    const t = g.add('thelonius', at(-2, -5.4, 1.6)), cap = g.add('captain', at(2.4, -3.4, -2)), G_ = guards(g);
    g.prop('legs').show(false); jar(g, top(0, -0.5));
    g.music('gameshow', { energy: 0.8 });
    await chat(g, 'show.8', { on: { 'show.8': () => cam(g, [1.4, 1.6, -2.6], [0, 1.8, -8.6], 45, { on: m }) } });
    each(G_, (a, i) => { a.turn(q); a.pose(i % 2 ? 'cheer' : 'wave_loop'); });
    await film(g, async () => {
      cam(g, [0.5, 1.4, -6.8], [0, 1.1, -4], 50, { on: q });
      await g.say('pick.1');
      t.turn(q, true); await talk(g, 'pick.2', { on: { 'pick.2': () => t.play('fist_pump') } });
    });
    const no = pic => ({ me: 'smug point', them: 'sheepish', then: async () => { show(g, m, pic); await film(g, async () => { mirrorShot(g, m); g.sound('ui_no'); await g.say('pick.3'); show(g, m, 'bachelorettes'); }); } });
    await persuade(g, 'Which bachelorette will it be?', [
      { text: 'Number one: Cinderella', ...no('cinderella') },
      { text: 'Number two: Snow White', ...no('snowwhite') },
      { text: 'Number three: Princess Fiona', right: true, line: 'chosen.1', me: 'determined', sound: 'sting_win' },
    ], { with: m });
    show(g, m, 'fiona'); cheer(g, [...G_, t]); g.fx('confetti', { pos: [0, 3, -6], scale: 1.5 });
    await g.reach(at(0.3, -6.8), { text: 'Take a closer look at your bride', r: 0.8 });
    each([...G_, t], a => a.pose(null)); q.turn(m, true);
    await chat(g, 'chosen.2', { on: { 'chosen.2': () => { q.emote('dreamy'); } } });
    m.data.picture = null;
    await here(g, async () => {
      const w = g.say('chosen.3');
      await g.until(() => !g.line || g.line.t > g.line.dur * 0.7, 8);
      await press(g, 'Silence the mirror!', { window: 3 });
      await w;
    }, { face: m, cam: () => cam(g, [1.8, 1.5, -4.6], [0, 1.6, -8], 48) });
    q.emote('neutral'); g.music('villain', { energy: 0.8 });
    await chat(g, 'chosen:4-5', { on: { 'chosen.5': () => { q.turn(0, true); g.cam.frame(q, 'low', { push: 0.1, dur: 5 }); } } });
    await g.use(cap, 'Summon your captain', { text: 'Give the captain his orders', r: 2.5 });
    await approach(g, q, cap, 2);
    await chat(g, 'chosen.6', { turn: true, after: async () => { g.music('fanfare'); g.sound('trumpet'); cap.play('bow'); await beat(g, 1.2); } });
  }),
]);
