import lines from './lines/storybook.js';
import { BOOK, bookShot, onBook, readSpread } from './sets/book.js';
import { EASEL_YAW, SLIDE_PATH, WATER_Y, easelAt, mirrorAt, outAt, showerAt } from './sets/home.js';
import { SWAMP, clearAway, lens, lensOf, on, reachTo, shift, tall, tmp, tool, wade } from './common.js';
import { G, act, alongPath, around, beat, burst, chapter, cheer, chores, cover, crank, crowd, dip, each, film, follow, follow3, frameOn, fry, gag, go, grip, heard, impact, mash, mix, mix3, offset, open, pathLength, pour, press, quip, rel, reveal, scene, scrub, sit, stand, swing, talkLen, tick, trace } from './kit/index.js';

export default chapter('storybook', lines, 'shrek villager villagerf', [
  scene('book', 'Once Upon a Time', [62, 117], 'swamp-book', async g => {
    const s = g.hero('shrek', [0, 0, -6, 0], { control: 'none' }); s.show(false);
    const page = g.prop('page'), cover = g.prop('cover'), hand = g.prop('hand'), torn = g.prop('torn'), { w, h } = BOOK;
    cover.set({ state: 1 });
    g.music('fairytale');
    bookShot(g, [w / 2, 0, w * 1.5, h * 1.7, { lean: 0.5, side: -0.3 }], [w / 2, 0, w * 1.25, h * 1.3, { lean: 0.38, side: -0.12 }], { dur: 3.5, ease: 'out' });
    await beat(g, 1.2);
    await g.use(null, 'Open the book');
    g.sound('creak'); g.sound('page');
    readSpread(g, 0, talkLen(g, 'book.1') + 1.8, { blend: 1.8 });
    await cover.to({ state: 0 }, 1.8);
    g.sound('thud', { vol: 0.3 });
    for (let i = 0; i < 5; i++) {
      await g.say('book.' + (i + 1));
      if (i < 4) {
        await g.use(null, 'Turn the page', { sound: 'page_turn' });
        readSpread(g, i + 1, talkLen(g, 'book.' + (i + 2)) + 1.4, { blend: 1.4 });
        await page.to({ state: i + 1 }, 1.4, 'inOut');
      }
    }
    g.music('none', { fade: 0.3 });
    const said = g.say('rip.1');
    const tall = g.aspect < 1.1, tx = tall ? w * 0.55 : w * 0.42, tw = tall ? w * 1.2 : w * 1.5;
    bookShot(g, [tx, -0.04, tw, h * 1.2, { lean: 0.3, side: -0.12 }], [tx + 0.03, -0.03, tw * 0.95, h * 1.14, { lean: 0.3, side: -0.05 }], { dur: 3, blend: 0.6 });
    await hand.to({ state: 1 }, 0.8, 'out'); g.sound('page');
    let k = 0;
    await mash(g, 'Tear out the page', { count: 5, during: v => { torn.state = Math.max(torn.state, v * 0.45); const n = Math.floor(torn.state / 0.11); if (n > k) { k = n; g.sound('paper_rip', { vol: 0.5, rate: 1 + n * 0.06 }); g.shake(0.12); } } });
    g.sound('paper_rip'); g.fx('paper', { pos: onBook(0.1, 0.1, 0), scale: 0.5 }); g.shake(0.25);
    await torn.to({ state: 0.5 }, 0.2, 'linear');
    await torn.to({ state: 1 }, 0.55, 'in');
    await said; await beat(g, 0.3); g.sound('flush'); await g.fadeOut(0.7);
  }),

  scene('morning', 'A Filthy Morning', [117, 162], 'swamp-home', async g => {
    const s = g.hero('shrek', 'outIn', { control: 'none' });
    g.music('romp', { energy: 0.4 });
    // Low and wide on the outhouse, as the door flies open.
    const doorway = { from: outAt(-2.6, 0.9, 10.6), at: outAt(0.4, 1.9, 1) };
    s.place([...outAt(0, 0, 0.5), 1.35]);
    await film(g, async () => {
      lens(g, doorway.from, doorway.at, 34, { wide: 5.2, back: 1.5, blur: 0.2, subject: s, light: { preset: 'three', side: 'right' } });
      g.energy(0.8); s.play('kick_door', { dur: 0.6 }); await beat(g, 0.12);
      swing(g, 'outdoor', 1, 0.25, 'door_burst'); impact(g, outAt(0, 1.5, 1.4), { sound: 'wood_crack', shake: 0.35 });
      g.fx('leaves', { pos: outAt(0, 3.4, 1.4), scale: 1.5 });
      await go(g, s, [...outAt(-0.2, 0, 2.2), 1.2], { direct: true, max: 1.2, speed: 3.4 }); s.turn(1.15, true);
      s.emote('grin'); s.play('stretch'); await beat(g, 1.1);
      frameOn(g, s, 'bust', { ang: 0.35, lift: -0.3, push: 0.08, dur: 3, light: 'three' });
      await g.say('out.1');
      s.emote('neutral');
      open(g); await reveal(g, [3, 2.4, 21], [1, 3.2, 15], [0, 5.6, -12], 3.6, { fov: 42 });
    });
    g.control = 'walk';
    g.secret('snail', 'secret3', 'A prize-winning swamp snail');
    gag(g, [-2.6, -3.4], 'Taste the brew', async () => { s.hold('tankard'); s.play('drink'); g.sound('slurp'); await beat(g, 1.2); s.hold(null); await g.say('gag.1'); }, { r: 2 });
    await chores(g, 'Enjoy your morning routine', {
      mud: ['showerLever', 'Take a mud shower', async () => {
        const bucket = g.prop('bucket'), toggle = g.prop('toggle');
        const H = grip(g, s, showerAt(0.78, 1.75, 0.25), { hand: 'handL', grip: 0.9 });
        s.emote('grin'); s.look(showerAt(0, 3.2, 0.6));
        const gush = tmp(g, 'sv_gush', showerAt(0, 2.15, 0.12), [0.3, 1, 0.3], { data: { from: showerAt(0, 3.25, 0.42), r: 0.12, color: '#4a301c' } });
        let coat = 0;
        await pour(g, { text: 'Hold {use} to pour the mud. Let go at the line', label: 'Mud', button: 'Pour', rounds: 2, sound: 'mud_squelch', world: true, body: false, rate: 0.45,
          onUpdate: (st, g, dt) => {
            gush.state = st.flow; bucket.state = follow(bucket.state, 0.25 + st.flow * 0.65, 8, dt); toggle.state = st.flow;
            H.move(showerAt(0.78, 1.75 - st.flow * 0.35, 0.25));
            coat = Math.max(coat, Math.min(0.5, (st.r + st.v) / 3)); s.fx('mud', coat);
            reachTo(s, 'handR', 0.35 + Math.sin(st.t * 7) * 0.12, 1.25 + Math.cos(st.t * 7) * 0.15, 0.55);
            if (st.flow > 0.4 && tick(st, 'k', 0.5)) g.fx('mud_splash', { pos: showerAt(0, 2.1, 0.15), scale: 0.35 });
          },
          onRound: (g, i) => { burst(g, 'mud_splash', s, 'splash', { up: 1.8 }); if (i === 0) quip(g, 'mud.1'); } });
        clearAway(g, gush); H.off(); s.reach = {}; s.look(null);
        bucket.to({ state: 0 }, 0.5); toggle.to({ state: 0 }, 0.4);
        s.play('shake_off'); g.fx('mud_splash', { at: s, up: 1.4, scale: 1.4 }); g.tween(0.8, u => s.fx('mud', mix(coat, 0.3, u))); await heard(g); await beat(g, 0.5); s.emote('neutral');
      }, { stand: 'shower', cam: lensOf(g, showerAt(1.3, 1.6, 2.8), showerAt(0.05, 2.1, 0), 42, { wide: 2.4, back: 1.3, subject: s }) }],

      teeth: ['basin', 'Brush your teeth', async () => {
        // fish a grub out of the stump and squeeze it onto the brush
        const bowl = [-11.5, 1.17, 18.5], brush = tool(g, 'hp_toothbrush', on(s, 'handR'), s.at(0.0, 1.3, 0.8), { len: 0.42 });
        reachTo(s, 'handR', 0.4, 1.25, 0.7);
        const H = grip(g, s, bowl, { hand: 'handL' }); await beat(g, 0.45); H.off();
        const grub = tmp(g, 'hp_grub', bowl, [0.1, 0.1, 0.3], { scale: 1.3 }); grub.carry(s, 'handL', { at: [0, 0.04, 0] });
        reachTo(s, 'handL', -0.08, 1.5, 0.8); s.look(s.at(0, 1.3, 0.8)); g.sound('plop', { vol: 0.5 });
        lens(g, s.at(-1.2, 2.0, 2.4), s.at(0, 1.6, 0.5), 38, { on: s });
        await beat(g, 0.4);
        await press(g, 'Squeeze the grub', { window: 4 });
        g.sound('mud_squelch'); g.fx('goo', { pos: s.at(0, 1.4, 0.8), scale: 0.12, color: '#7aa82a' }); clearAway(g, grub); s.touch('handL', null); s.look(null);
        quip(g, 'teeth.1'); s.emote('grin');
        frameOn(g, s, 'close', { ang: 0.35, x: -0.15, zoom: 1.2 });
        brush.data.tip = on(s, 'mouth', [0, -0.02, 0.1]); brush.data.face = on(s, 'head'); brush.data.pin = 'tip';
        await scrub(g, { text: 'Scrub those teeth with {move}', label: 'Sparkle', world: true, body: false,
          onUpdate: st => { reachTo(s, 'handR', 0.42 + st.x * 0.07, 1.7, 0.6); brush.data.tip = on(s, 'mouth', [st.x * 0.06, -0.02, 0.1]); },
          onStroke: (g, n) => { if (n % 4 === 0) g.fx('goo', { pos: s.at(0, 1.84, 0.45), scale: 0.08, color: '#7aa82a' }); } });
        clearAway(g, brush); s.reach = {}; await heard(g);
        // admire the result
        await go(g, s, mirrorAt(0.2, 0, 1.9), { max: 2.5, direct: true }); s.turn(mirrorAt(0, 0, 0), true);
        s.emote('grin');
        frameOn(g, s, 'face', { ang: 0.3, x: 0.22, lift: -0.1, zoom: 1.3, top: 0.45, push: 0.08, dur: 2.5, fixed: true, light: 'three' });
        await g.say('teeth.2'); s.emote('grin'); g.fx('glint', { pos: s.at(0.05, 1.88, 0.4) }); g.sound('twinkle'); await beat(g, 0.5);
        lens(g, mirrorAt(-1.0, 2.1, 1.7), mirrorAt(0, 1.95, 0), 42);
        await beat(g, 0.35);
        g.prop('mirror').show(false); g.prop('shards').show(true);
        burst(g, 'glass_break', mirrorAt(0, 1.95, 0.1), 'glass_break', { up: 0 }); g.shake(0.2); await beat(g, 0.8);
        frameOn(g, s, 'bust', { ang: 0.5 }); s.play('laugh'); await beat(g, 1); s.emote('neutral');
      }, { stand: [...rel(g, [-11.5, 0, 18.5, Math.atan2(0.9, -1.1)], 0, 1.15, 'back')], cam: lensOf(g, [-9.6, 2.0, 19.6], [-11.2, 1.5, 18.0], 40) }],

      burp: [[-8, 8], 'Let out a mighty burp', async () => {
        const bugs = g.emit('gnats', { pos: s.at(0, 2.0, 1.3), scale: 1.5 });
        await g.games.charge({ text: 'Hold {use} and release for a mighty burp', label: 'Burp', button: 'Burp', rounds: 2,
          onUpdate: st => { s.fx('inflate', st.v * 0.6); s.emote(st.v > 0.3 ? 'effort' : 'neutral'); if (st.v > 0.1) { reachTo(s, 'handR', 0.25, 1.1, 0.62); reachTo(s, 'handL', -0.25, 1.1, 0.62); } else s.reach = {}; },
          onRound: (g, i) => { s.play('burp'); g.sound('burp', { rate: 1 - i * 0.15 }); g.fx('stink', { pos: s.at(0, 1.9, 0.9), scale: 0.5 }); g.fx('leaves', { pos: s.at(0, 2.2, 2.5), scale: 1.5 }); g.shake(0.3); if (i) bugs.stop(); } });
        bugs.stop(); s.reach = {}; s.fx('inflate', 0); s.emote('smug'); await beat(g, 0.7); s.emote('neutral');
      }, { face: [-4, 9], cam: () => frameOn(g, s, 'medium', { ang: 0.6, blend: 0.5 }) }],
    }, { label: 'Chores' });
  }),

  scene('fishing', 'Ogre-Style Fishing', [162, 192], 'swamp-home', async g => {
    const s = g.hero('shrek', [5, 0, 6, 1.57]);
    g.music('romp');
    g.secret('boot', 'secret2', 'A very old left boot');
    const W = WATER_Y, deep = W - SWAMP.wadeDepthM, pail = tmp(g, 'hp_bucket', [11.2, g.world.base(11.2, 6.6), 6.6], [0.5, 0.4, 0.5]);
    await g.use('shore', 'Go fishing', { text: 'Catch some supper in the pond' });
    g.control = 'none';
    // wade out until the water is up to his chest
    s.mode = 'fixed'; s.turn(null); s.place([11.8, g.world.base(11.8, 5), 5], Math.PI / 2);
    lens(g, [10.5, 1.3, 7.2], [17, -0.1, 5], 44, { track: s, to: { from: [13, 1.0, 6.8] }, dur: 3 });
    await g.tween(g.quick ? 0.2 : 3, u => {
      const x = mix(11.8, 19, u); s.pos = [x, Math.max(deep, g.world.base(x, 5)), 5]; s.speed = 2.4;
      const k = Math.floor(u * 7); if (k !== s.data.k) { s.data.k = k; if (x > 13.5) { g.fx('splash', { pos: [x + 0.4, W, 5], scale: 0.8 }); g.sound('splash', { vol: 0.4, rate: 0.8 + k * 0.04 }); } }
    }, 'linear');
    s.speed = 0; s.fx('wet', 0.6);
    const C = [19.5, deep, 5], camYaw = -1.5;
    s.place([...C, camYaw]);
    const high = offset([C[0], W, C[2]], camYaw + 0.3, 0, 2.0, 2.6);
    lens(g, high, [C[0], W + 0.4, C[2]], 32, { on: s, hold: false, push: 0.1, dur: 3 });
    const bub = tmp(g, 'sv_bubbles', [C[0], W, C[2]], [3, 0.3, 3], { data: { r: 1.8 } });
    await g.say('fish.1');
    await g.games.charge({ text: 'Build up pressure with {use}, then let go', label: 'Pressure', button: 'Squeeze', zone: [0.7, 0.95], rate: 0.5, sound: 'bubble',
      onUpdate: st => { s.fx('inflate', st.v * 0.5); s.emote(st.v > 0.15 ? 'effort' : 'sly'); bub.state = st.v * 0.7; s.pos = [C[0] + Math.sin(st.t * 50) * st.v * 0.015, deep - st.v * 0.12, C[2]]; if (st.v > 0.2 && tick(st, 'b', 0.35)) g.sound('bubble', { rate: 0.7 + st.v }); },
      onMiss: () => { g.sound('squeak'); g.fx('bubbles_pop', { pos: [C[0], W, C[2]] }); } });
    s.fx('inflate', 0); s.pos = [...C]; bub.state = 1;
    g.sound('fart'); g.sound('splash_big'); g.shake(0.5); s.emote('dreamy');
    lens(g, offset([C[0], W, C[2]], camYaw, 0, 3.4, 5.6), [C[0], W, C[2]], 46, { wide: 6, back: 1.3 });
    for (let i = 0; i < 6; i++) { const q = offset([C[0], W, C[2]], i * 1.05, 0, 0, 1.6); g.fx('bubbles_pop', { pos: q, scale: 2 }); g.fx('ripple', { pos: q, scale: 2.5 }); }
    g.fx('stink', { pos: [C[0], W + 0.4, C[2]], scale: 1 });
    const spots = [[-1.9, 0.5], [1.8, 0.9], [-1.2, -1.8], [2.0, -1.2], [0.2, 1.7]];
    const fish = spots.map(([r, f], i) => {
      const q = offset([C[0], W - 0.02, C[2]], camYaw, r, 0, f), p = tmp(g, 'hp_fish', [q[0], W - 0.8, q[2]], [0.3, 0.3, 0.7], { scale: 1.1, rot: [0, i * 1.3, 1.4] });
      g.after(0.1 + i * 0.15, () => { g.fx('splash', { pos: q, scale: 0.7 }); g.sound('plop', { rate: 0.9 + i * 0.08 }); g.arc(p, q, 0.55, { height: 1.1 }); });
      return p;
    });
    await beat(g, 1.4);
    fish.forEach((p, i) => { p.pos = offset([C[0], W - 0.02, C[2]], camYaw, spots[i][0], 0, spots[i][1]); });
    g.tween(1, u => { bub.state = 1 - u; }).then(() => clearAway(g, bub));
    s.emote('grin');
    // look down on him from above the water
    lens(g, offset([C[0], W, C[2]], camYaw, 0, 2.7, 3.3), offset([C[0], W + 0.2, C[2]], camYaw, 0.4, 0, 0), 38, { on: s, hold: false, push: 0.06, dur: 2 });
    await g.say('fish.2');
    // follow him loosely while he gathers the catch
    let look = [C[0], W, C[2]];
    g.cam.drive((c, dt) => { look = follow3(look, mix3([C[0], W, C[2]], [s.pos[0], W, s.pos[2]], 0.6), 3, dt); c.pos = offset(look, camYaw, 0, tall(g) ? 5.5 : 3.6, tall(g) ? 5.5 : 4.2); c.look = look; c.fov = 44; c.roll = 0; }, { blend: 0.6, subject: s });
    let caught = null;
    await wade(g, s, fish, { centre: C, r: 3.2, water: W, label: 'Fish', text: 'Wade after the fish with {move}',
      onGet: (g, p, n) => {
        const h = s.nearHand(p.pos); s.touch(h, p, 'top', { lean: false }); g.fx('splash', { pos: p.pos, scale: 0.8 }); g.sound('plop', { rate: 1 + n * 0.07 });
        g.after(0.25, () => { s.touch(h, null); if (caught) clearAway(g, caught); caught = p; p.carry(s, 'handL', { at: [0, 0.1, 0], yaw: 1.57 }); });
      } });
    await beat(g, 0.4); await heard(g);
    lens(g, offset([s.pos[0], W, s.pos[2]], s.yaw + 0.4, 0, 0.9, 2.8), [s.pos[0], W + 0.45, s.pos[2]], 30, { on: s });
    s.play('laugh'); await beat(g, 1.1); s.emote('neutral');
    await dip(g, () => { clearAway(g, fish, pail); s.mode = 'walk'; s.place('shore', -1.57); tmp(g, 'hp_pail', [11.2, g.world.base(11.2, 6.6), 6.6], [0.5, 0.5, 0.5]); g.cam.follow({ snap: true, yaw: 2.6 }); }, 0.3);
    g.control = 'walk';

    // the log slide
    await g.use('slide', 'Climb up to the log slide', { text: 'Take the muddy way down' });
    g.control = 'none';
    const trunk = [15.7, 0, -7.5], foot = [14.6, 0, -6.0];
    await go(g, s, foot, { max: 2, direct: true }); s.turn(trunk, true); s.mode = 'fixed'; s.pose('climb');
    lens(g, [11, 1.4, -6.5], [15, 3, -6.8], 48, { track: s });
    await shift(g, s, [14.7, 3.2, -6.1], g.quick ? 0.1 : 1.3, 'linear');
    const path = SLIDE_PATH.slice(4).map(([x, y, z]) => [x, y - 0.15, z]), L = pathLength(path);
    const top = alongPath(path, 0);
    await dip(g, () => { s.place([...top.pos, top.yaw]); s.pose('slide'); s.emote('grin'); const f4 = alongPath(path, 4.5).pos; lens(g, [f4[0], f4[1] + 2.2, f4[2]], offset(top.pos, top.yaw, 0, 0.8, 0), 50); }, 0.25);
    // the first stretch is seen from ahead, low in the chute
    const lead = g.quick ? 0 : SWAMP.slideLeadM;
    quip(g, 'slide.1', { now: true }); g.sound('whoosh_big'); g.energy(0.9);
    await beat(g, 0.3);
    if (lead) {
      let d0 = 0, t0 = 0; s.pose('sit_ground'); s.play('fist_pump', { upper: true, dur: 1.6 });
      g.cam.drive((c, dt) => { t0 += dt; d0 = Math.min(lead, 2.2 * t0 * t0 + 1.5 * t0); const q = alongPath(path, d0), f = alongPath(path, d0 + 3.0);
        s.pos = [...q.pos]; s.yaw = q.yaw; c.pos = offset(f.pos, f.yaw, 1.0, 1.2, 0); c.look = [q.pos[0], q.pos[1] + 1.05, q.pos[2]]; c.fov = 40; c.roll = 0.05; }, { subject: s });
      await g.until(() => d0 >= lead, 4); s.pose('slide');
    }
    // fractions of the full chute, mapped onto the ridden stretch
    const full = pathLength(SLIDE_PATH), skip = full - L + lead, at = u => (u * full - skip) / (L - lead);
    const obstacles = [[0.2, 0.8], [0.3, -0.8], [0.48, 0, 'low'], [0.58, 0.8], [0.78, -0.8], [0.87, 0, 'low']].map(([u, x, kind]) => ({ at: at(u), x, kind: kind || 'block', w: kind ? 3 : undefined }));
    const pickups = [[0.2, -0.6], [0.25, -0.2], [0.3, 0.6], [0.4, 0], [0.53, -0.5], [0.58, -0.6], [0.69, 0], [0.78, 0.6], [0.92, 0]].map(([u, x]) => ({ at: at(u), x }));
    const lift = x => 2.3 - Math.sqrt(2.3 * 2.3 - x * x);
    const ridden = lead ? [alongPath(path, lead).pos, ...path.filter((_, i) => pathLength(path.slice(0, i + 1)) > lead + 0.5)] : path;
    const ride = g.games.course({ path: ridden, mode: 'slide', rail: true, speed: SWAMP.slideMps, width: SWAMP.slideHalfWidthM, ow: SWAMP.slideBlockM, obstacles, pickups, obstacle: 'hp_snag', low: 'hp_logbar', pickup: 'hp_toadstool',
      text: 'Steer with {move}, hop logs with {jump}', label: 'Slide', keepCam: true, stay: true,
      cam: { back: SWAMP.slideCamBackM, up: SWAMP.slideCamUpM, fov: 60 },
      events: [{ at: at(0.37), do: () => g.sound('whoosh') }, { at: at(0.67), do: () => { g.sound('whoosh_big'); s.play('fist_pump', { upper: true }); } }],
      onHit: () => { s.play('hit', { dur: 0.4 }); g.fx('leaves', { pos: s.chest, scale: 1.5 }); },
      onUpdate: st => {
        s.pos = [s.pos[0], s.pos[1] + lift(st.x * SWAMP.slideHalfWidthM), s.pos[2]];
        if (SWAMP.on.spray && st.jy <= 0 && tick(st, 'spray', SWAMP.slideSpraySec)) g.fx('mud_splash', { pos: s.at(0, 0.1, 0.6), scale: 0.7 });
        if (tick(st, 'sq', 0.7)) g.sound('mud_squelch', { vol: 0.35, rate: 0.7 });
      } });
    // keep the lens inside the chute
    const full0 = d => alongPath(SLIDE_PATH, Math.max(0, skip + d));
    let side = 0;
    g.cam.drive((c, dt) => { const st = g.ui.game; if (!st || st.d === undefined) return; side = follow(side, st.x * 0.5, 4, dt);
      const b = full0(st.d - SWAMP.slideCamBackM), a = full0(st.d + 7); c.pos = offset(b.pos, b.yaw, side, SWAMP.slideCamUpM + st.jy * 0.3, 0); c.look = [a.pos[0], a.pos[1] + 0.9, a.pos[2]]; c.fov = 62 + st.boost * 8; c.roll = 0; }, { subject: s });
    for (const p of g.props.values()) if (p.model === 'hp_toadstool') { p.pos = [p.pos[0], p.pos[1] + 0.7, p.pos[2]]; p.scale = 1.6; }
    await ride;
    s.mode = 'fixed'; s.pose(null);
    const pit = [14.3, -0.4, 27.3];
    lens(g, [10.2, 2.2, 25.2], [14, 0.9, 27.3], 44);
    g.sound('whoosh'); await g.arc(s, pit, 0.6, { height: 0.8, stay: true });
    impact(g, pit, { sound: 'splash_big', fx: 'mud_splash', scale: 3, shake: 0.45 }); g.sound('land_heavy'); s.fx('mud', 0.6); s.fx('wet', 0);
    s.play('celebrate'); g.energy(0.6); await beat(g, 1.3); await heard(g); s.emote('neutral'); s.fx('mud', 0.25);
    s.mode = 'walk'; g.control = 'walk'; g.cam.follow({ blend: 0.6 });

    // the warning sign
    const board = easelAt(0, 1.07, 0.31), S = 1.2;
    const pts = [[0.22, 0.86], [0.42, 0.86], [0.6, 0.86], [0.78, 0.86], [0.68, 0.6], [0.62, 0.4], [0.5, 0.36], [0.38, 0.4], [0.32, 0.6], [0.5, 0.5], [0.25, 0.15], [0.45, 0.15], [0.62, 0.15], [0.78, 0.15]];
    const onBoard = ([u, v], out = 0) => easelAt((u - 0.5) * S, 1.07 + v * S, 0.31 + out);
    await act(g, 'easel', 'Paint a warning sign', async () => {
      const paint = tmp(g, 'sv_painted', board, [S, S, 0.05], { yaw: EASEL_YAW, data: { tex: 'keepout', pts, r: 0.16 } });
      const world = pts.map(q => onBoard(q));
      const brush = tool(g, 'hp_paintbrush', on(s, 'handR'), world[0], { len: 0.58, pin: 'tip' });
      quip(g, 'sign.1');
      const aim = k => { const [u, v] = pts[Math.min(k, pts.length - 1)], q = onBoard([0.55 + u * 0.45, 0.2 + v * 0.6], 0.5); s.reach = { handR: q }; brush.data.tip = world[Math.min(k, pts.length - 1)]; };
      aim(0);
      await trace(g, { text: 'Paint over the glowing points', label: 'Menace', sound: 'scrub', world, painted: true, tapAfter: 1.2, radius: 0.2,
        onPoint: (g, k) => { paint.state = k + 1; g.fx('goo', { pos: world[k], scale: 0.08, color: k > 3 && k < 10 ? '#6a8a2a' : '#9a1e18' }); aim(k + 1); } });
      paint.state = pts.length; clearAway(g, brush); s.reach = {}; await heard(g);
      await go(g, s, easelAt(1.5, 0, 1.3), { max: 1.5, direct: true }); s.turn(EASEL_YAW - 0.5, true);
      lens(g, easelAt(0.0, 1.4, 4.8), easelAt(0.7, 1.72, 0.6), 31, { wide: 3.2, on: s, hold: false, push: 0.06, dur: 4, light: 'three' });
      s.emote('smug'); await g.say('sign.2');
    }, { text: 'Paint a fresh warning sign', stand: easelAt(0.95, 0, 1.05), face: easelAt(0.1, 0, 0.3), cam: lensOf(g, easelAt(-1.5, 1.8, 3.0), easelAt(0.35, 1.7, 0.5), 40, { wide: 2.2, tall: [easelAt(-0.5, 1.8, 3.6), easelAt(0.1, 1.7, 0.4), 40] }) });
    await g.fadeOut(0.6);
  }),

  scene('village', 'The Mob Gathers', [192, 214], 'swamp-village', async g => {
    const v = g.hero('villager:farmer', 'start', { id: 'v1', name: 'Farmer', kit: 'stroll' });
    const mob = crowd(g, ['villager', 'villager:old', 'villagerf', 'villager:farmer'], around(g, 'map', 3, 5, 0.6, 5), { held: ['torch', 'pitchfork'], ids: ['man2'] });
    g.music('mischief');
    await film(g, () => reveal(g, [4, 9, 32], [2, 4, 26], [0, 1, 0], 3));
    g.secret('pitchfork', 'secret', 'A bent pitchfork tine');
    await g.tasks({
      torch: { at: 'torch', label: 'Grab a torch', anim: 'pick_up', do: () => { v.hold('torch'); g.sound('ignite'); } },
      fork: { at: 'fork', label: 'Grab a pitchfork', anim: 'pick_up', do: () => { v.hold('pitchfork', 'handL'); } },
      board: { at: 'board', label: 'Read the reward notice', do: () => { g.toast('Reward: one sack of turnips for the ogre.'); } },
    }, { text: 'Get ready for the ogre hunt', label: 'Ready' });
    await g.use(G(g, 'map', 0, 3), 'Join the mob', { text: 'Join the mob' });
    await film(g, async () => {
      g.cam.shot({ from: [5, 2.5, 7], at: [0, 1.3, 0], fov: 45 });
      await g.say('village.1'); cheer(g, mob, { sound: 'boo' }); await g.say('village.2');
      each(mob, (a, i) => { a.pose('march'); a.walk(G(g, 'map', (i - 2) * 1.5, 25)); });
      await reveal(g, [3, 1.5, 12], [5, 6, 16], [0, 1.5, 4], 2.5);
      await g.fadeOut(0.5);
    });
  }),

  scene('evening', 'Supper for One', [214, 233], 'swamp-hut', async g => {
    const s = g.hero('shrek', 'start', { kit: 'stroll', cam: { dist: 3.6 } });
    g.music('swamp', { energy: 0.3 });
    const pan = g.pos('pan');
    tmp(g, 'hp_skillet', pan, [1, 1, 1], { yaw: 0.4 }); g.emit('fire', { pos: [pan[0], 0.1, pan[2]], scale: 0.45, light: 0.5 });
    await act(g, 'hearth', 'Fry the fish', () => fry(g, pan, { pan: false, cam: false, n: 3, sides: 1, kind: 'fish', size: 0.3, text: 'Flip each fish while it is golden', ang: -1.3 }),
      { text: 'Cook your supper', pose: 'cook', stand: [0.7, 0, -3.75, Math.PI], cam: lensOf(g, [2.7, 2.3, -4.9], [0.8, 1.4, -4.3], 46, { wide: 2.2, subject: s, light: { preset: 'under', side: 'right', color: '#ff9a50' } }) });
    await act(g, 'tableBy', 'Make an earwax candle', async () => {
      const spot = g.pos('waxSpot');
      // dig the wax out of his ear
      s.data.still = true;
      lens(g, s.at(0.75, 2.0, 2.1), s.at(0.18, 1.98, 0.2), 26, { on: s, hold: false, light: { preset: 'side', side: 'right' } });
      const ear = [0.3, 2.08, 0.16], wax = tmp(g, 'hp_wax', s.at(...ear), [0.14, 0.14, 0.14], { scale: 0.2 });
      reachTo(s, 'handR', 0.45, 2.02, 0.05); s.emote('effort'); s.look(s.at(-1, 1.9, 2));
      let k = 0;
      await mash(g, 'Dig out some earwax', { count: SWAMP.waxTaps, during: v => {
        const n = Math.floor(v * SWAMP.waxTaps + 0.01); wax.scale = Math.max(wax.scale, 0.2 + v * 0.9);
        reachTo(s, 'handR', 0.44 + v * 0.12, 2.0 + Math.sin(g.time * 30) * 0.03, 0.05);
        wax.pos = s.at(ear[0] + v * 0.1, ear[1] + 0.02, ear[2] + 0.06);
        if (n > k) { k = n; g.sound('mud_squelch', { vol: 0.6, rate: 1.2 + n * 0.08 }); }
      } });
      g.sound('cork'); g.sound('pop'); s.emote('grin'); wax.scale = 1.1;
      wax.carry(s, 'handR', { at: [0, 0.14, 0.05] }); reachTo(s, 'handR', 0.3, 1.75, 0.75); s.look(s.at(0.3, 1.8, 0.75));
      await beat(g, 0.9);
      // roll it into a candle on the table
      s.reach = {}; s.look(spot); clearAway(g, wax);
      const c = tmp(g, 'hp_waxcandle', spot, [0.25, 0.36, 0.25], { scale: 0.5 });
      lens(g, s.at(-1.7, 2.0, 2.4), s.at(0, 1.5, 0.6), 38, { on: s, hold: false, wide: 1.8, light: { preset: 'candle', from: [spot[0], 1.4, spot[2]] } });
      await crank(g, { world: true, body: false, text: 'Roll the earwax into a candle', label: 'Candle', turns: 3, sound: 'mud_squelch', button: 'Roll',
        onUpdate: st => { c.scale = 0.4 + st.p * 0.7; c.rot[1] = st.shown; const w = Math.sin(st.shown) * 0.06;
          s.reach = { handR: offset(spot, s.yaw, 0.16, 0.15 + st.p * 0.15, w - 0.05), handL: offset(spot, s.yaw, -0.16, 0.15 + st.p * 0.15, -w - 0.05) }; } });
      c.scale = 1.1; s.reach = {}; await beat(g, 0.3);
      g.sound('ignite'); g.fx('sparks', { pos: [spot[0], spot[1] + 0.4, spot[2]], scale: 0.4 });
      // hold it up and admire it in its own light
      const up = s.at(0.4, 1.6, 0.62);
      c.set({ pos: up, rot: [0, 0, 0], scale: 0.9 }); reachTo(s, 'handR', 0.44, 1.56, 0.6);
      const flame = g.emit('candle', { pos: [up[0], up[1] + 0.31, up[2]], scale: 2, light: 0.5 });
      s.look([up[0], up[1] + 0.35, up[2]]); s.emote('grin');
      lens(g, s.at(-0.5, 1.95, 2.6), s.at(0.2, 1.88, 0.4), 26, { on: s, hold: false, push: 0.06, dur: 3, light: { preset: 'candle', side: 'left', angle: 60, elevation: 5, ev: -0.6 } });
      await beat(g, 0.3); await g.say('wax.1');
      c.set({ pos: spot }); s.reach = {}; flame.set({ pos: [spot[0], spot[1] + 0.31, spot[2]] });
      s.emote('neutral'); s.look(null); delete s.data.still;
    }, { text: 'Make a candle from earwax', stand: 'waxBy', face: 'waxSpot' });
    await g.use('chairBy', 'Settle into your chair', { text: 'Put your feet up' });
    await film(g, async () => {
      sit(s, 'chair', 0.58); s.emote('dreamy');
      const lamp = { preset: 'side', from: [-2.4, 2.1, -4.1], angle: 70, elevation: 25 };
      // the whole corner: chair, lamp and side table
      lens(g, s.at(-0.5, 1.35, 4.6), s.at(-0.55, 1.3, 0), 34, { on: s, hold: false, wide: 3.6, back: 1.3, push: 0.12, dur: 5, light: lamp });
      s.play('yawn'); await beat(g, 0.8);
      await g.say('supper.1');
      frameOn(g, s, 'close', { ang: 0.25, x: -0.2, light: lamp });
      g.music('none'); g.sound('boo', { vol: 0.5 }); g.sound('knock'); s.emote('annoyed'); await beat(g, 0.8);
      s.look('door'); await g.say('supper.2'); stand(s, 'chairBy'); s.turn('door', true); frameOn(g, s, 'bust', { ang: 0.5, light: 'side' });
    });
  }),
], { sets: ['swamp-village'] });
