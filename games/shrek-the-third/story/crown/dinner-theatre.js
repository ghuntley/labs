import lines from './lines/dinner-theatre.js';
import { chapter, sit, pin, react, idle, prop, thud, chat, hush, shot, move, frame, line, fix, unfix, beat, tryQte, go, act, extra, note, trail, end, easeIn, N, W } from './lib/kit.js';
import { lanes, calls } from './lib/games.js';
import { STAGE_Y as Y, TOWER } from './sets/theatre.js';

const SET = 'c-theatre';
function audience(g) {
  const A = {
    gingy: pin(g.spawn('gingy', [-2.2, 0.8, 5.0, N], { face: 'bored' })),
    pin: g.spawn('pinocchio', [-3.4, 0, 5.6, 2.7]),
    pig1: g.spawn('pig1', 'pig:horst', [-1.0, 0, 5.7, -2.7]),
    pig2: g.spawn('pig2', 'pig:dieter', [-2.0, 0, 6.6, N]),
    pig3: g.spawn('pig3', 'pig:heimie', [-2.9, 0, 6.5, 2.9]),
    wolf: g.spawn('wolf', [-4.3, 0, 6.6, 2.8]),
    old: g.spawn('oldlady', 'townswoman:old', 'oldlady'),
    oldman: g.spawn('oldman', 'townsman:old', 'oldman'),
  };
  A.all = Object.values(A);
  return A;
}
function crew(g) {
  return {
    bel: g.spawn('bel', 'actor:stagehand', 'bellows', { base: 'push' }),
    crank: g.spawn('crank', 'actor:stagehand', 'crank', { base: 'hammer_work' }),
    coco: g.spawn('coco', 'actor:stagehand', 'pit', { held: 'coconuts', base: 'play_drum' }),
  };
}
const tableShot = (g, o = {}) => shot(g, [-1.2, 2.1, 1.6], [-2.3, 1.0, 5.8], { fov: 42, ...o });
const wide = (g, o = {}) => shot(g, [0, 3.4, 9], [0, 3.2, -4], { fov: 50, ...o });
function steed(g, ch) {
  const h = prop(g, 'steed', 'c-hobby', ch, { scale: 0.85 });
  // The stick runs between his legs; his free hand holds it in front.
  const put = () => { const b = Math.abs(Math.sin(g.time * 9)) * 0.04, t = 0.85 + b * 2, u = 0.93 + b, f = 0.08, k = 0.27; h.pos = ch.at(0, u, f); h.rot = [t, ch.yaw, 0]; ch.ik.handL = ch.at(-0.07, u + Math.cos(t) * k + 0.09, f + Math.sin(t) * k); };
  put(); const stop = g.every(put);
  return { h, stop() { stop(); delete ch.ik.handL; } };
}
function gallop(g, ch) {
  ch.mode = 'fixed'; const y0 = ch.pos[1]; let k = 0; ch.data.tread = true; ch.pose('skip');
  const stop = g.every(dt => { ch.pos[1] = y0 + Math.abs(Math.sin(g.time * 9)) * 0.06; ch.pitch = Math.sin(g.time * 9) * 0.06; if ((k -= dt) <= 0) { k = 0.7; g.sfx('coconuts', { vol: 0.6 }); } });
  return () => { stop(); delete ch.data.tread; ch.pose('idle'); ch.pos[1] = y0; ch.pitch = 0; ch.mode = 'ground'; };
}

export default chapter({
  id: 'dinner-theatre', lines, cast: ['charming', 'gingy', 'pinocchio', 'pig', 'wolf', 'actor:princess', 'actor:ogre', 'actor:stagehand', 'townsman:waiter', 'townswoman:old', 'townsman:old'],
  fx: ['lightning', 'food_splat', 'confetti'],
  beats: [
    { id: 'ride', title: 'A Hero Rides', film: [0, 100], set: SET, async run(g) {
      const ch = g.hero('charming', [1.5, Y, -4.5, W], { held: 'sword' });
      audience(g); crew(g); g.prop('tower').show(false);
      const st = steed(g, ch), stopG = gallop(g, ch), bd = g.prop('backdrop');
      let speed = 0.25; const stopB = g.every(dt => { bd.state -= dt * speed; });
      g.music('heroic', { level: 0.8 });
      g.post.fade = 1; g.fadeIn(1.5);
      await g.scene(async () => {
        move(g, [0.6, 3.4, -1.4], [0.4, 3.0, -1.6], [1.3, 5.6, -8.6], 5, { look2: [1.3, 2.7, -4.5], fov: 40 });
        g.after(0.4, () => { g.flash(0.7, [0.8, 0.9, 1]); g.sfx('thunder'); });
        await g.say('intro.1');
        shot(g, [0.1, 2.8, -2.0], [1.25, 2.75, -4.5], { fov: 38, to: { pos: [0.4, 2.8, -2.4] }, dur: 5 });
        ch.anim('pose_hero');
        await g.say('ride.1');
      });
      fix(g, [0.2, 2.9, -0.8], [1.2, 2.5, -4.5], { fov: 42 });
      chat(g, 'ride.2');
      await g.game('rhythm', { text: 'Gallop heroically', hint: 'Press {attack} on the beat', bpm: 120, beats: 14, label: 'Gallop', pattern: [1, 1, 0, 1],
        onStep(g, i, ok) { if (ok) { speed = 0.35; ch.boing(0.4); ch.emote('grin'); if (i % 4 === 3) { g.flash(0.4, [0.8, 0.9, 1]); g.sfx('thunder', { vol: 0.5 }); } if (i % 3 === 0) ch.anim('slash', { upper: true }); } else { speed = 0.08; ch.emote('angry'); g.sfx('boing', { vol: 0.4 }); } } });
      await hush(g);
      g.music('mischief');
      await g.scene(async () => {
        move(g, [0.2, 2.9, -0.8], [0, 5.2, 12], [1.2, 2.5, -4.5], 4.5, { look2: [0, 2.6, -4], fov: 40, fov2: 52 });
        await g.say('reveal.1');
        shot(g, [6.5, 3, -2.5], [9.3, 2.4, -5.5], { fov: 45 }); g.sfx('wind_gust'); await beat(g, 1.4);
        shot(g, [-2.6, 1.8, 3.2], [-4, 1.3, 1.3], { fov: 40 }); await beat(g, 1.2);
      });
      stopG(); stopB(); st.stop();
    } },

    { id: 'tower', title: 'The Tower', film: [100, 127], set: SET, async run(g) {
      const ch = g.hero('charming', [5, Y, -5, W]);
      const A = audience(g); crew(g); g.music('mischief');
      const pr = pin(g.spawn('princess', 'actor:princess', 'princess'));
      const st = steed(g, ch);
      await g.scene(async () => {
        tableShot(g, { to: { pos: [-1.5, 1.9, 2.4] }, dur: 5 });
        await line(g, 'reveal.2');
        await line(g, 'reveal.3', 'close', { from: A.gingy });
        g.sfx('nose_grow'); await g.tween(0.5, u => A.pin.effect('nose', u * 0.6)); A.pin.emote('sheepish'); A.gingy.look(A.pin); await beat(g, 0.8);
      });
      g.coinLine([4, Y, -5], [0.5, Y, -3.5], 4);
      g.secret('wings', 'secret');
      extra(g, 'crank', 'Hurry the stagehand', async () => { g.actor('crank').anim('startle'); g.prop('backdrop').to({ state: 1 }, 2); g.toast('The forest lurches forward.'); });
      extra(g, [-12, Y, -2], 'Shake the thunder sheet', async () => { g.sfx('thunder'); g.flash(0.5); g.toast('Very convincing thunder.'); });
      const bob = g.every(() => { if (ch.speed > 0.5 && Math.floor(g.time * 3) !== ch.data.k) { ch.data.k = Math.floor(g.time * 3); g.sfx('coconuts', { vol: 0.4 }); } });
      await go(g, 'hero', 'Ride to the foot of the tower', { r: 1.3 });
      bob();
      await g.scene(async () => {
        ch.place('hero'); wide(g);
        await line(g, 'tower.1');
        st.stop(); st.h.remove(); g.prop('hobby').show(true); g.sfx('thud', { vol: 0.5 });
        ch.turn(pr); pr.anim('wave');
        shot(g, [-1.5, 4.2, -1.5], pr, { fov: 38 });
        await line(g, 'tower.2', null, { to: ch });
      });
      ch.place([0.4, Y, -3, 0.3]);
      fix(g, [1.5, 3, 2.5], [0.2, 2.8, -3], { fov: 45 });
      await calls(g, { text: 'Strike your most heroic poses', labels: { attack: 'Flex', jump: 'Hair flip', heavy: 'Draw sword' },
        calls: [{ a: 'attack', text: 'Puff out that chest!', clip: 'pose_hero' }, { a: 'jump', text: 'Toss those golden locks!', clip: 'hair_flip' }, { a: 'heavy', text: 'Draw your blade!', clip: 'draw' }, { a: 'attack', text: 'Chin up, hero!', clip: 'fist_pump' }],
        onStep(g, i, ok, c) { if (c.a === 'heavy') { ch.hold('sword'); g.sfx('sword_draw'); } if (ok) { ch.anim(c.clip); g.fx('sparkle', { pos: ch.top }); } else { ch.anim('stumble'); g.sfx('laugh_crowd', { vol: 0.5 }); } } });
      ch.hold('sword');
      await g.scene(async () => {
        await line(g, 'tower.3', 'low', { on: ch });
        shot(g, [1.2, 1.9, 2.6], [2.4, 1.3, 6], { fov: 40 });
        await line(g, 'tower.4', null, { to: A.oldman }); A.oldman.anim('shrug');
        frame(g, ch, 'close'); ch.emote('angry'); await beat(g, 1);
      });
    } },

    { id: 'hecklers', title: 'Tough Crowd', film: [127, 153], set: SET, async run(g) {
      const ch = g.hero('charming', [-0.8, Y, -3, 1.2], { held: 'sword' });
      const A = audience(g); crew(g); g.prop('hobby').show(true);
      pin(g.spawn('princess', 'actor:princess', 'princess'));
      const og = g.spawn('ogre', 'actor:ogre', 'wingR');
      g.music('mischief');
      await g.scene(async () => {
        wide(g); await og.walk('ogre', { speed: 3 });
        await line(g, 'monster.1', 'medium', { anim: 'roar' });
        g.call('crowd', 'cheer'); g.sfx('cheer'); g.sfx('applause');
        for (const a of A.all) if (a !== A.old && a !== A.oldman) a.pose('cheer');
        shot(g, [0, 4.5, -5], [0, 1.2, 8], { fov: 55 });
        await g.say('monster.2');
        await line(g, 'monster.3', 'close');
        frame(g, ch, 'close'); ch.emote('disgust'); await beat(g, 1);
      });
      for (const a of A.all) a.pose('idle'); g.call('crowd', 'sit');
      ch.turn(og, true); og.turn(ch, true);
      fix(g, [1.6, 3.2, 3.5], [1.6, 2.6, -3.3], { fov: 48 });
      await g.game('sequence', { text: 'Perform the choreographed duel', hint: 'Follow the moves', label: 'Duel', steps: ['attack', 'jump', 'attack', 'heavy', 'jump', 'heavy'], labels: { attack: 'Slash', jump: 'Twirl', heavy: 'Lunge' },
        onStep(g, i, ok) {
          if (ok) { ch.anim(['slash', 'twirl', 'slash2', 'thrust', 'twirl', 'overhead'][i % 6]); g.sfx('swish'); g.after(0.25, () => { og.anim(i % 2 ? 'dodge' : 'block'); g.sfx('clang', { vol: 0.5 }); g.fx('clang', { pos: og.at(0, 1.3, 0.6) }); }); }
          else { ch.anim('stumble'); og.anim('shrug'); g.sfx('boo', { vol: 0.5 }); }
        } });
      unfix(g);
      const wt = g.spawn('waiter', 'townsman:waiter', [7, 0, 9, -2.4], { base: 'carry' });
      const cake = prop(g, 'cake', 'c-cake', wt, { data: { candles: true }, scale: 0.6 });
      const hold = g.every(() => { cake.pos = wt.at(0, 1.05, 0.5); wt.ik.handL = wt.at(-0.2, 1.1, 0.45); wt.ik.handR = wt.at(0.2, 1.1, 0.45); });
      await g.scene(async () => {
        ch.anim('point');
        await line(g, 'monster.4', 'low', { from: og, gap: 0 });
        wt.walk('cakeAt', { speed: 2.2, gait: 'carry_walk' }).then(() => wt.pose('carry'));
        shot(g, [1, 2.2, 1.5], wt, { fov: 45 });
        await g.say('cake.1');
        ch.turn(wt);
        await line(g, 'cake.2', 'medium');
      });
      // Heckling: dodge the produce.
      fix(g, [0.5, 4.6, 5.5], [0.5, 2.2, -3], { fov: 52 });
      chat(g, 'cake.3', () => { g.sfx('laugh_crowd'); });
      g.call('crowd', 'boo'); g.music('chaos');
      await lanes(g, { mode: 'dodge', text: 'Dodge the hecklers\' vegetables', at: [0.5, Y, -3, N], width: 4, count: 12, kinds: ['c-tomato', 'c-cabbage', 'c-pie'], from: 4.5, height: 3, every: 0.9, dropScale: 2, scales: { 'c-pie': 1.5 },
        onLand: (g, d) => { if (d.i % 4 === 0) g.sfx('boo', { vol: 0.4 }); }, onHit: () => g.sfx('laugh_crowd', { vol: 0.6 }) });
      g.call('crowd', 'sit'); hold(); unfix(g);
    } },

    { id: 'collapse', title: 'Bring Down the House', film: [153, 172], set: SET, async run(g) {
      const ch = g.hero('charming', [0, Y, -3, 1.2], { held: 'sword' });
      const A = audience(g); crew(g); g.prop('hobby').show(true);
      const pr = pin(g.spawn('princess', 'actor:princess', 'princess'));
      const og = g.spawn('ogre', 'actor:ogre', 'ogre');
      const tw = g.prop('tower'); g.music('mischief');
      await g.scene(async () => {
        wide(g);
        const c = prop(g, 'thrown', 'c-chair', [0, 1.5, 6]);
        g.sfx('whoosh'); ch.anim('dodge_l');
        await g.leap(c, [TOWER.x + 0.6, Y, TOWER.z + 0.6], 0.9, { arc: 2, spin: 1 });
        g.sfx('crash'); g.shake(0.3); pr.anim('gasp');
        await g.tween(1, (u, r) => { tw.rot[0] = Math.sin(r * 12) * 0.05; });
        pr.remove();
        shot(g, [2, 3.5, 3], [TOWER.x, 4, TOWER.z], { fov: 50 });
        await tw.to({ rot: [0.12, 0, 0] }, 0.8); g.sfx('creak');
      });
      // Keep the wobbling tower up a little longer.
      await act(g, [TOWER.x, Y, TOWER.z + 1.6], 'Prop up the tower', 'Hold up the wobbling tower!', { r: 2.5 });
      ch.place([TOWER.x, Y, TOWER.z + 1.3, N]); ch.pose('push');
      fix(g, [1.5, 3.6, 1.5], [TOWER.x, 3.6, TOWER.z + 0.5], { fov: 50 });
      await g.game('balance', { text: 'Keep the tower steady', hint: 'Steer with {move} to stay balanced', dur: 6, label: 'Steady', drift: 0.8,
        onTick(g, s) { const v = (s.v ?? 0.5) - 0.5; tw.rot[2] = v * 0.25; tw.rot[0] = 0.1 + Math.abs(v) * 0.2; } });
      tw.rot[2] = 0; ch.pose('idle');
      await g.scene(async () => {
        await tw.to({ rot: [0.03, 0, 0] }, 0.4);
        ch.anim('thumbs_up'); await ch.walk('crush', { speed: 2.5 }); ch.turn(0.5);
        shot(g, [TOWER.x + 2.5, 3, 3], [TOWER.x, 3.4, -4], { fov: 52, keep: [ch, [TOWER.x, 6, -6.5]] });
        const l = g.say('fall.1');
        await g.wait(1); g.sfx('creak'); tw.to({ rot: [0.3, 0, 0] }, 1.5, easeIn); await l;
        ch.look([TOWER.x, 7, -6]); ch.emote('fear');
        await line(g, 'fall.2', 'close');
        shot(g, [TOWER.x + 3.5, 4.5, 4], [TOWER.x, 2.5, -4], { fov: 55 });
        ch.pose('cower');
      });
      fix(g, [TOWER.x + 3.5, 4.5, 4], [TOWER.x, 2.5, -4], { fov: 55, blend: 0 });
      const r = await tryQte(g, 'Brace yourself!', { action: 'jump', window: 1.6 });
      await g.scene(async () => {
        shot(g, [TOWER.x + 3.5, 4.5, 4], [TOWER.x, 2.5, -4], { fov: 55 });
        await tw.to({ rot: [Math.PI / 2 - 0.03, 0, 0], pos: [TOWER.x, Y + 0.05, TOWER.z] }, 0.45, easeIn);
        g.sfx('wall_crash'); g.fx('splinters', { pos: [TOWER.x, Y + 0.3, -4], scale: 2 }); thud(g, [TOWER.x, Y, -3], 0.9);
        ch.look(null); await beat(g, 0.8);
        ch.pose('idle'); ch.emote(r ? 'surprise' : 'dizzy'); if (!r) g.fx('ko_stars', { pos: ch.top });
        g.sfx('laugh_crowd'); g.call('crowd', 'cheer'); react(A.all, 'laugh', 'laugh');
        shot(g, [TOWER.x + 1, 6.5, 0.5], [TOWER.x, Y + 1, TOWER.z + TOWER.win], { fov: 45 }); await beat(g, 1.6);
        await line(g, 'sorry.1', 'medium', { anim: 'fist_pump' });
        shot(g, [TOWER.x, 3.2, -1], [0, 1.2, 9], { fov: 55 });
        await g.say('sorry.2'); g.sfx('laugh_crowd'); await beat(g, 1);
      });
      og.anim('roar'); g.sfx('cheer');
    } },

    { id: 'vow', title: 'The Vow', film: [172, 227], set: SET, async run(g) {
      const ch = g.hero('charming', [-4, Y, -2.5, W], { face: 'sad' });
      g.prop('tower').set({ rot: [Math.PI / 2 - 0.03, 0, 0], pos: [TOWER.x, Y + 0.05, TOWER.z] });
      const A = audience(g); react(A.all, 'laugh'); g.sfx('laugh_crowd', { vol: 0.6 });
      g.spawn('ogre', 'actor:ogre', 'front', { base: 'cheer' });
      g.music('sorrow', { level: 0.4 });
      trail(g, [[-6, Y, -3], [-11, Y, -8], [-11, Y, -17]], 4);
      await go(g, 'stardoor', 'Retreat to your dressing room', { r: 2.5 });
      await act(g, [-11, Y, -21], 'Open the star\'s door', 'Open your dressing room');
      g.sfx('door_open'); await g.prop('stardoor').to({ state: 1 }, 0.8);
      g.look('night', {}, 2); g.ambience('night');
      g.coinLine([-11, 0, -26.5], [-12.5, 0, -30], 3);
      extra(g, [-14.5, 0, -27.5], 'Admire your costumes', async () => { ch.anim('sigh'); g.toast('Sequins. So many sequins.'); });
      await act(g, 'vanity', 'Slump at the vanity', 'Go to your vanity');
      await g.scene(async () => {
        ch.place('vanity'); ch.pose('cry'); ch.emote('cry');
        shot(g, [-11.5, 2.2, -28.5], [-14, 1.5, -31], { fov: 45, to: { pos: [-12.2, 2, -29.3] }, dur: 5 });
        g.sfx('neigh', { vol: 0.4 }); g.sfx('carriage', { vol: 0.4 });
        await g.say('alley.1');
        ch.show(false); shot(g, [-14.2, 2.0, -30.55], [-15.15, 1.95, -30.6], { fov: 35 });
        note(g, 'From Mummy', '"Never give up, my little prince!"', 3.5);
        await beat(g, 2.2); g.screen(null); ch.show(true);
        ch.pose('idle'); ch.emote('determined'); g.music('villain', { level: 0.5 });
        await line(g, 'alley.2', 'close', { angle: 1.2 });
      });
      await go(g, 'vow', 'Face the castle on the hill', { r: 2 });
      ch.place('vow');
      fix(g, [-10.5, 1.2, -32.5], [-12, 6, -60], { fov: 55 });
      await g.game('mash', { text: 'Swear vengeance', hint: 'Tap {attack} rapidly', count: 14, label: 'Vow', anim: 'fist_pump', onStep(g, i) { if (i % 5 === 0) g.intensity(0.5 + i / 30); } });
      await g.scene(async () => {
        g.intensity(1);
        shot(g, [-12.6, 1.0, -38.6], [-11.5, 1.7, -36], { fov: 45, to: { pos: [-12.3, 1.2, -38] }, dur: 6 });
        await g.say('alley.3');
        g.sfx('wind_gust'); g.fx('leaves', { pos: [-11.5, 2, -38] });
        const paper = prop(g, 'news', 'c-paper', [-14, 3, -44], { data: { title: 'Far Far Away Gazette', head: 'KING AILING', sub: 'Ogre takes the reins' } });
        await g.leap(paper, ch.at(0, 1.45, 0.22), 0.8, { arc: 0.5, spin: 2 });
        paper.set({ rot: [0, ch.yaw, 0] }); g.sfx('paper'); ch.anim('recoil'); await beat(g, 0.7);
        await paper.to({ pos: ch.at(0, 1.05, 0.55), rot: [-0.5, ch.yaw + Math.PI, 0] }, 0.4);
        ch.show(false); shot(g, ch.at(0, 1.75, -0.2), ch.at(0, 1.3, 0.42), { fov: 45 });
        note(g, 'Far Far Away Gazette', 'KING AILING. An ogre and his bride will handle royal duties.', 0);
        await beat(g, 2.6); g.screen(null);
        paper.remove(); ch.show(true); ch.hold('newspaper');
        await line(g, 'alley.4', 'close', { angle: 0.3 });
        g.sfx('rip'); ch.hold(null); ch.anim('fist_pump'); g.fx('confetti', { pos: ch.chest, color: '#e8e0d0' });
        move(g, [-11, 2, -33], [-11.5, 5, -40], [-14, 30, -190], 3.5, { fov: 45, fov2: 30 });
        await beat(g, 3);
        await end(g, 1.2);
      });
    } },
  ],
});
