import lines from './lines/frog-king.js';
import { chapter, chaseCam, sit, lie, stand, pin, react, prop, breakables, toss, pop, thud, chat, hush, shot, move, frame, line, intro, fix, beat, tryQte, mustQte, go, act, extra, trail, end, staged, take, change, pair, floor_, rise, mount, carry, drop, easeIn, easeOut, linear, N, S, E, W } from './lib/kit.js';
import { ferry, timing, calls, seek } from './lib/games.js';
import { WATER, BLUFF } from './sets/pond.js';

const NIGHT = { variant: 'night' }, KING = { variant: 'king' };
const doors = (g, v, d = 0.4) => { g.sfx(v ? 'door_open' : 'door_slam'); return g.prop('doors').to({ state: v }, d, easeOut); };

function sickroom(g, at = 'start') {
  const sh = g.hero('shrek', at, { cam: { dist: 4.4 }, walkOnly: true });
  const ha = pin(g.spawn('harold', 'harold', { face: 'sad' }));
  const qu = g.spawn('lillian', 'queen', { face: 'sad' });
  const fi = g.spawn('fiona', 'fiona', { face: 'sad' });
  const dk = g.spawn('donkey', 'donkey', { face: 'sad' }), pu = g.spawn('puss', 'puss', { face: 'sad' });
  g.music('sorrow', { level: 0.4 });
  return { sh, ha, qu, fi, dk, pu, all: [sh, qu, fi, dk, pu] };
}
const onKing = (g, o = {}) => shot(g, [0.45, 1.5, -2.4], [0, 1.32, -3.35], { fov: 34, to: { pos: [0.38, 1.48, -2.55] }, dur: 6, linear: true, reframe: false, ...o });
const onShrek = (g, sh) => shot(g, [-0.6, 1.9, -3.9], sh, { fov: 42 });
const roomWide = g => shot(g, [3.5, 2.6, 3.2], [0.3, 1.2, -2.6], { fov: 48 });
async function cough(g, ha, n = 2) { for (let i = 0; i < n; i++) { g.sfx('cough', { rate: 1.3, vol: 0.7 }); ha.boing(-0.5); ha.anim('cough', { speed: 1.5 }); await beat(g, 0.5); } }
const slump = (g, ha) => { ha.emote('sleep'); return g.tween(0.8, u => { ha.pitch = -u * 0.5; }); };
const perk = (g, ha) => { ha.emote('neutral'); ha.boing(0.6); return g.tween(0.25, u => { ha.pitch = -(1 - u) * 0.5; }); };

export default chapter({
  id: 'frog-king', lines, cast: ['shrek', 'shrek:royal', 'fiona', 'fiona:royal', 'donkey', 'puss', 'harold', 'lillian', 'lillian:mourning', 'townsman:page', 'townsman', 'townswoman', 'knight', 'charming:cloak', 'charming', 'horse:chauncey', 'gingy', 'pinocchio', 'pig', 'wolf', 'snow', 'cinderella', 'doris'],
  beats: [
    { id: 'packing', title: 'Pack Your Bags', film: [487, 503], set: 'c-bedroom', stage: NIGHT, async run(g) {
      const sh = g.hero('shrek:royal', 'outside', { cam: { dist: 4.6 }, fx: { soot: 0.5 } });
      const fi = g.spawn('fiona:royal', [12.6, 0, 2.6, W], { fx: { soot: 0.4 } });
      g.music('mischief', { level: 0.5 });
      await g.scene(async () => {
        shot(g, [1, 2.2, 4.5], [7, 1.6, 2], { fov: 50 });
        await beat(g, 0.5); doors(g, 1, 0.25); g.sfx('door_bash');
        sh.run([2.5, 0, 1, W], { speed: 5 }); fi.walk([5.5, 0, 2.4, W], { speed: 3.5 });
        await g.say('storm.1');
        sh.place([2.5, 0, 1, E]); fi.place([5.3, 0, 2.2, -1.9]);
        await line(g, 'storm.2', 'medium', { to: sh });
      });
      sh.place([2.5, 0, 1, E]); fi.place([5.3, 0, 2.2, -1.9]); g.prop('doors').set({ state: 1 });
      fix(g, [3.5, 2.2, 5.5], [3.5, 1.5, 1.5]);
      await mustQte(g, 'Tear off that ridiculous wig', { action: 'attack' });
      await g.scene(async () => {
        sh.anim('throw'); toss(g, 'c-wig', sh.top, [-5, 0, 3], 0.8, { arc: 2, spin: 2, keep: true, scale: 1.5 });
        sh.effect('soot', 0); await change(g, sh, 'tunic');
        await line(g, 'storm.3', 'medium', { to: fi, anim: 'tantrum' });
        fi.effect('soot', 0); await change(g, fi, 'dress'); fi.walk([-1, 0, 1.5, E], { speed: 2 });
      });
      sh.wear('tunic'); fi.wear('dress');
      const bag = prop(g, 'bag', 'c-suitcase', [0.5, 0, -2.2], { scale: 1.6, data: { color: '#6a4a2a' } });
      const stuff = [['c-clothes', [-4.5, 0, 5.2], 'Grab your tunic'], ['c-onion', [6.2, 0, -3.5], 'Pack the onions'], ['c-bucket', [-6.5, 0, -1], 'Pack the mud bucket']].map(([k, p, label], i) => ({ from: p, prop: prop(g, 'st' + i, k, p, { scale: k === 'c-onion' ? 3 : 1.5 }), label }));
      g.secret('nook', 'secret');
      breakables(g, [[6.5, 0, -0.8], [-6.8, 0, 3.5]], 'c-vase', { size: [0.5, 0.8, 0.5], mat: 'glass', breakSfx: 'pottery_break' });
      extra(g, 'hearth', 'Warm your hands', async () => { sh.anim('sigh'); g.toast('Even the fire is too fancy.'); });
      trail(g, [[1, 0, 0], [-4, 0, 4]], 4);
      await ferry(g, { text: 'Pack for the swamp', items: stuff, to: [0.5, 0, -1.6], dropLabel: 'Stuff in bag', count: 'Packed', auto: true, sfx: 'thud',
        onDrop(g, it, i) { it.prop.remove(); bag.to({ scale: 1.7 + i * 0.15 }, 0.3); g.toast(['One vest. That covers the wardrobe.', 'Onions. For emergencies.', 'A little taste of home.'][i]); } });
    } },

    { id: 'intruders', title: 'Uninvited Guests', film: [503, 519], set: 'c-bedroom', stage: NIGHT, async run(g) {
      g.prop('doors').set({ state: 1 });
      const sh = g.hero('shrek', [0, 0, -1.6, N], { cam: { dist: 4.6 } });
      const fi = g.spawn('fiona', [-3.5, 0, 1, 2.4]);
      const dk = pin(g.spawn('donkey', [0.8, 0.8, -4.6, -0.6], { face: 'grin' }));
      const pu = lie(g.spawn('puss', [-0.8, 0, -5.2, S]), 0.85); pu.show(false);
      prop(g, 'bag', 'c-suitcase', [2.6, 0, -2.4], { scale: 1.8, data: { color: '#6a4a2a' } });
      g.music('mischief', { level: 0.5 });
      await g.scene(async () => {
        shot(g, [-1.6, 2.5, -0.6], [0.6, 1.9, -4.3], { fov: 42 });
        await line(g, 'intruders.1', null, { to: sh });
        sh.anim('startle'); await line(g, 'intruders.2', 'close', { to: dk });
      });
      await act(g, [0.8, 0, -2.3], 'Grab Donkey', 'Remove Donkey from your bed');
      carry(dk, sh, { off: [0, 0.9, 0.9], socket: null, yaw: 1.57 }); g.sfx('bray');
      g.kit('explore', { base: 'carry', speed: 0.8, noFight: true });
      await act(g, [5.5, 0, 2], 'Toss out', 'Carry Donkey to the door');
      await g.scene(async () => {
        sh.place([5.2, 0, 2, E]); shot(g, [3, 2.6, 5.5], [8, 1.4, 2], { fov: 50 });
        drop(g, dk, [5.8, 1, 2]); sh.anim('hurl'); g.sfx('whoosh_heavy');
        await g.leap(dk, [12, 0, 2], 0.7, { arc: 1.2, spin: 1 }); thud(g, dk, 0.3); g.sfx('bray');
        await doors(g, 0, 0.2); g.shake(0.3); dk.remove();
        pu.show(true); sh.turn(W);
        shot(g, [-0.2, 1.9, -3.2], [-0.8, 1.05, -5.3], { fov: 36 });
        await line(g, 'intruders.3', null, { to: sh });
      });
      dk.remove(); g.prop('doors').set({ state: 0 }); pu.show(true);
      g.kit('explore', { base: undefined, speed: 1, noFight: false }); sh.pose('idle');
      await act(g, [-0.8, 0, -2.3], 'Grab Puss', 'Now deal with Puss');
      delete pu.data.seat; carry(pu, sh); g.sfx('meow'); g.kit('explore', { base: 'carry', speed: 0.9, noFight: true });
      await act(g, 'window', 'Put outside', 'Carry Puss to the balcony');
      await g.scene(async () => {
        sh.place([-6.3, 0, -1, W]); drop(g, pu, [-6.8, 1.2, -1]); pu.pose('idle'); g.kit('explore', { base: undefined, speed: 1, noFight: false }); sh.pose('idle'); sh.anim('throw');
        shot(g, [-4, 2, 1.5], [-9, 1, -1], { fov: 45 });
        await g.leap(pu, [-9.4, 0, -1], 0.6, { arc: 0.8, stay: true }); pu.turn(E, true); pu.pose('beg'); g.sfx('meow', { rate: 1.2 });
      });
      pu.place([-9.4, 0, -1, E]); pu.mode = 'fixed'; pu.pose('beg'); sh.place([-6.3, 0, 1.2, -2.2]);
      fix(g, [-7.6, 0.8, -1.2], [-9.4, 0.5, -1], { fov: 40, tall: 1 });
      pu.effect('bigeyes', 1); pu.emote('pleading'); g.sfx('aww', { vol: 0.6 }); g.sfx('meow', { rate: 1.4, vol: 0.6 });
      await staged(g, 'balance', { text: 'Resist the big sad eyes', label: 'Willpower', dur: 5, drift: 0.7, quiet: true, onStep(g, i, ok) { if (!ok) { g.sfx('purr'); g.fx('hearts', { pos: pu.top, scale: 0.5 }); } } });
      await g.scene(async () => {
        const c = prop(g, 'blind', 'c-blind', [-7.6, 4.8, -1, E]);
        shot(g, [-4.5, 1.8, -1], [-9, 1.2, -1], { fov: 45 });
        g.sfx('curtain'); await c.to({ state: 1 }, 0.6, easeIn); g.sfx('thud', { vol: 0.5 });
        pu.remove(); await beat(g, 0.5);
      });
    } },

    { id: 'home', title: 'Talk of Home', film: [519, 598], set: 'c-bedroom', stage: NIGHT, async run(g) {
      const sh = sit(g.hero('shrek', [-0.8, 0, -3.3, S], { cam: { dist: 4.6 } }), 0.8);
      const fi = sit(g.spawn('fiona', [0.8, 0, -3.3, S]), 0.8);
      const two = () => shot(g, [0.3, 2.3, 0.6], [0, 1.6, -3.3], { fov: 42, to: { pos: [0.2, 1.9, 0.1] }, dur: 8, linear: true });
      const onS = () => shot(g, [0.7, 1.95, -0.9], [sh.eye[0], sh.eye[1] - 0.15, sh.eye[2]], { fov: 38 }), onF = () => shot(g, [-0.7, 1.85, -1.1], [fi.eye[0], fi.eye[1] - 0.12, fi.eye[2]], { fov: 38 });
      g.music('tender', { level: 0.4 }); sh.emote('angry');
      await g.scene(async () => { two(); await line(g, 'home.1', null, { to: sh }); });
      fix(g, [0.3, 2.4, 0.8], [0, 1.5, -3.3], { fov: 45, keep: [sh, fi] });
      await seek(g, { text: 'Breathe slowly and picture that lovely sludge', label: 'Calm', dur: 4, drift: 0.3, sfx: 'bubble', onTick(g, s) { sh.emote(s.v > 0.5 ? 'love' : 'neutral'); } });
      await g.scene(async () => {
        onS(); await line(g, 'home.2', null, { to: fi });
        onF(); await line(g, 'home.3', null, { to: sh });
        onS(); await line(g, 'home.4', null, { to: fi, anim: 'laugh' });
        two(); await line(g, 'home.5', null, { to: sh });
      });
      await tryQte(g, 'Keep a straight face', { action: 'use', window: 1.5 });
      await g.scene(async () => {
        two(); g.music('none'); g.sfx('slide_down');
        delete sh.data.seat; sh.pose('idle');
        await g.leap(sh, [-2.8, 0, -2.6], 0.6, { arc: 0.5, face: false }); floor_(g, sh);
        stand(fi); fi.place([0.8, 0, -1.8, W]);
        await beat(g, 0.8); rise(g, sh); sh.place([-2.6, 0, -1.6, E]); await beat(g, 0.6);
        g.music('mischief', { level: 0.3 });
        await line(g, 'home.6', 'medium', { to: fi, anim: 'tantrum' });
      });
      stand(sh); stand(fi); sh.place([-2.6, 0, -1.6, E]); fi.place([1.5, 0, 0.5, -2]);
      await act(g, fi, 'Take her hand', 'Go to Fiona');
      await g.scene(async () => {
        sh.place([-0.4, 0, 0.3, E]); fi.place([1.3, 0, 0.3, W]); g.music('tender', { level: 0.5 });
        await line(g, 'home.7', 'close', { to: sh });
        await line(g, 'home.8', 'close', { to: fi });
        pair(g, sh, fi, { yaw: 0.2, min: 4.5 }); sh.anim('hug'); fi.anim('hug'); await beat(g, 1.5);
        g.sfx('knock'); g.music('none'); await beat(g, 0.6);
        doors(g, 1, 0.2); g.sfx('door_bash');
        const pg = g.spawn('page', 'townsman:page', 'outside', { face: 'fear' }); pg.run([6.5, 0, 2, W], { speed: 6 });
        sh.stopAnim(); fi.stopAnim(); sh.turn(E);
        await line(g, 'home.9', 'medium', { to: pg });
        frame(g, pg, 'close'); await beat(g, 1);
      });
    } },

    { id: 'bedside', title: 'The King\'s Bedside', film: [598, 670], set: 'c-bedroom', stage: KING, async run(g) {
      const { sh, ha, qu, fi, dk, pu, all } = sickroom(g, 'outside');
      g.prop('doors').set({ state: 1 });
      await g.scene(async () => {
        move(g, [12, 2.4, 2.5], [4, 2.4, 1.5], [0, 1.3, -3.3], 3.5, { fov: 45 }); await beat(g, 2.5);
        onKing(g); await cough(g, ha); await line(g, 'bedside.1');
        sh.place([6.5, 0, 2, W]); sh.emote('sheepish'); frame(g, sh, 'close'); await beat(g, 1.3);
      });
      sh.place([6.5, 0, 2, W]);
      await go(g, 'kneel', 'Approach the King\'s bedside', { r: 1 });
      await g.scene(async () => {
        sh.place([0.3, 0.3, -1.7, N]);
        onKing(g); await line(g, 'bedside.2', null, { to: fi });
        fi.emote('cry'); frame(g, fi, 'close', { from: ha }); g.fx('tears', { pos: fi.eye, scale: 0.5 }); await beat(g, 1);
        onShrek(g, sh); await line(g, 'bedside.3', null, { to: ha });
      });
      sh.place([0.3, 0.3, -1.7, N]);
      sh.place([1.0, 0.3, -1.9, -2.5]); fi.place([2.2, 0.3, -3.3, -1.6]);
      fix(g, [-1.4, 2.7, 1.4], [0.6, 1.3, -2.7], { fov: 50, keep: [sh, ha] });
      await calls(g, { text: 'Mind your bedside manners', window: 2.6, gap: 0.9, labels: { attack: 'Pat gently', jump: 'Nod', heavy: 'Offer water' },
        calls: [{ a: 'jump', text: 'The King looks your way', clip: 'nod' }, { a: 'heavy', text: 'Another coughing fit!', clip: 'give', cough: 1 }, { a: 'attack', text: 'Fiona sniffles', clip: 'reach' }, { a: 'heavy', text: 'More coughing!', clip: 'give', cough: 1 }],
        onCall(g, c) { if (c.cough) { g.sfx('cough', { rate: 1.3 }); ha.anim('cough'); } else if (c.a === 'attack') g.fx('tears', { pos: fi.eye, scale: 0.5 }); else ha.look(sh); },
        onStep(g, i, ok, c) { sh.anim(ok ? c.clip : 'shrug'); if (!ok) { qu.anim('shush'); g.toast('The Queen glares.'); } } });
      await g.scene(async () => {
        onKing(g); await cough(g, ha, 3); await slump(g, ha); g.music('none');
        await beat(g, 0.8);
        pu.anim('hat_off', { hold: true });
        await line(g, 'false.1', 'full', { from: dk, zoom: 0.75 });
        fi.pose('cry');
        onKing(g); await beat(g, 0.7); g.sfx('cough', { rate: 1.2 }); await perk(g, ha); ha.anim('cough');
        fi.pose('idle'); react([sh, fi, qu], 'gasp', 'surprise');
        await line(g, 'false.2', 'medium', { to: pu });
        pu.stopAnim(); pu.anim('hat_on'); pu.emote('sheepish'); await beat(g, 1);
      });
    } },

    { id: 'heir', title: 'The Heir', film: [670, 788], set: 'c-bedroom', stage: KING, async run(g) {
      const { sh, ha, qu, fi, dk, pu, all } = sickroom(g, [0.3, 0.3, -1.7, N]);
      await g.scene(async () => {
        roomWide(g); await beat(g, 0.8);
        onKing(g); await line(g, 'heir.1', null, { to: sh });
        onShrek(g, sh); await line(g, 'heir.2', null, { to: ha, anim: 'plead' });
        onKing(g); await line(g, 'heir.3', null, { to: sh });
      });
      sh.place([1.3, 0.3, -2.3, -2.2]); sh.pose('kneel'); fi.place([2.3, 0.3, -3.8, -1.6]);
      fix(g, [-1.3, 2.1, -0.4], [0.6, 1.4, -2.9], { fov: 45, keep: [sh, ha] });
      qu.place([-1.9, 0.3, -4.2, 1.2]);
      chat(g, 'heir.4');
      await timing(g, { text: 'Lean in closer for every wheeze', rounds: 3, label: 'Lean in', button: 'Lean', speed: 0.8, onStep(g, i, ok) { sh.pitch = 0.07 * (i + 1); sh.mode = 'fixed'; g.sfx('cough', { rate: 1.3 + i * 0.1, vol: 0.6 }); ha.boing(-0.4); } });
      sh.pitch = 0; sh.mode = 'ground'; await hush(g);
      const fly = prop(g, 'fly', 'c-fly', ha.eye, { scale: 2.5 });
      await g.scene(async () => {
        onKing(g); await cough(g, ha, 2); await slump(g, ha); g.music('none');
        g.tween(2, u => { fly.pos = [Math.sin(u * 9) * 0.3, 1.35 + u * 0.5, -3.2 + u * 0.4]; });
        await beat(g, 1.2);
        frame(g, pu, 'medium', { from: dk }); pu.anim('hat_off', { hold: true, speed: 0.6 }); await beat(g, 1.2);
      });
      const buzz = g.every(() => { fly.pos = [Math.sin(g.time * 5) * 0.35, 1.8 + Math.sin(g.time * 7) * 0.1, -2.9]; });
      fix(g, [-0.6, 1.8, -1.9], [0, 1.5, -3.2], { fov: 40, tall: 1 });
      await tryQte(g, 'Catch the fly!', { action: 'attack', window: 1.6 });
      buzz();
      await g.scene(async () => {
        shot(g, [-0.7, 1.7, -2.1], [0, 1.5, -3.1], { fov: 40 });
        const t = prop(g, 'tongue', 'c-tongue', [0, 1.3, -3.25]); const d = [fly.pos[0], fly.pos[1] - 1.3, fly.pos[2] + 3.25], L = Math.hypot(...d);
        t.rot = [-Math.asin(d[1] / L), Math.atan2(d[0], d[2]), 0]; t.scale = L; g.sfx('stretch', { rate: 1.6 });
        await beat(g, 0.15); t.remove(); fly.remove(); await perk(g, ha); g.sfx('gulp');
        pu.stopAnim(); pu.anim('hat_on');
        await line(g, 'heir.5');
        onShrek(g, sh); sh.emote('confused'); await beat(g, 1);
        g.music('sorrow', { level: 0.6 });
        onKing(g, { dur: 8 }); await line(g, 'heir.6', null, { to: sh });
        await slump(g, ha); await beat(g, 1.5);
        qu.pose('cry'); fi.emote('cry');
        await line(g, 'heir.7', 'close', { to: pu });
      });
      take(g, pu); pu.turn(0.8, true); fix(g, pu.at(0.4, 0.8, 1.8), pu.at(0, 0.5, 0), { fov: 40, tall: 1 });
      await mustQte(g, 'Remove your hat', { kind: 'hold', action: 'use', holdSec: 1.2 });
      await g.scene(async () => {
        frame(g, pu, 'medium'); pu.anim('hat_off', { hold: true }); pu.emote('sad'); await beat(g, 1.6);
        sh.pose('idle'); sh.place([1.2, 0, 0, 0.6]); fi.place([2.2, 0, 0.6, -2.2]); fi.anim('hug', { hold: true }); sh.emote('sad');
        move(g, [4, 2.2, 4], [5.5, 3.2, 5], [0.5, 1.2, -2], 4, { fov: 48 }); await beat(g, 3);
        await g.fadeOut(1.2);
      });
    } },

    { id: 'mourning', title: 'A Kingdom in Mourning', film: [788, 815], set: 'rodeo', stage: { variant: 'mourning' }, async run(g) {
      const sh = g.hero('shrek', [0, 0, 18, S], { walkOnly: true, speed: 1.3, base: 'idle_sad', face: 'sad' });
      const fi = g.spawn('fiona', [1.8, 0, 17, S], { follow: sh, face: 'sad', base: 'idle_sad' });
      g.music('funeral', { level: 0.6 });
      const folk = g.extras('f', ['townsman', 'townswoman', 'townsman:old'], [[7.5, 0, 30, W], [-7.5, 0, 38, E], [7.5, 0, 48, W]], { face: 'sad', base: 'idle_sad' });
      const knights = g.extras('k', 'knight', [[-2, 0, 50, S], [2, 0, 50, S], [-2, 0, 53, S], [2, 0, 53, S]], { held: 'halberd' });
      await intro(g, 'funeral.1', { reframe: false, pos: [8, 22, -30], look: [0, 4, 20], to: { pos: [4, 8, 5], look: [0, 6, 50] } }, { pad: 1.5, also: () => { knights.forEach(k => k.walk([k.pos[0], 0, k.pos[2] + 14], { speed: 1.3, gait: 'march' })); } });
      let n = 0; const stop = g.every(() => { for (const f of folk) if (!f.data.b && f.distTo(sh) < 10) { f.data.b = 1; f.turn(sh); f.anim(f.cast === 'townswoman' ? 'curtsy' : 'bow'); if (!n++) g.sfx('bell', { vol: 0.6 }); } });
      extra(g, folk[1], 'Accept condolences', async () => { sh.anim('nod'); g.toast('She presses a handkerchief into your hand.'); });
      await go(g, [0, 0, 58], 'Walk with Fiona to the castle', { r: 3 });
      stop();
      await g.scene(async () => {
        g.call('flag', 0); shot(g, [10, 70, 90], [4, 88, 150], { fov: 45, to: { pos: [8, 72, 98] }, dur: 5 });
        g.call('flag', 1); g.sfx('bell'); await beat(g, 4); await g.fadeOut(1);
      });
    } },

    { id: 'funeral', title: 'Upon the Water', film: [815, 857], set: 'c-pond', async run(g) {
      const sh = g.hero('shrek', 'start', { walkOnly: true, speed: 1.3, base: 'idle_sad', face: 'sad', held: 'flowers' });
      const sad = { face: 'sad', base: 'idle_sad' };
      const fi = g.spawn('fiona', 'fiona', sad), qu = g.spawn('lillian:mourning', 'queen', sad);
      const M = [['donkey', 'donkey', 'm1'], ['puss', 'puss', [-6, 0, 18.6, E]], ['gingy', 'gingy', 'm2'], ['pin', 'pinocchio', [5.6, 0, 14.2, W]], ['wolf', 'wolf', [6.5, 0, 12.5, W]],
        ['p1', 'pig:horst', 'm3'], ['p2', 'pig:dieter', [-5, 0, 5, E]], ['p3', 'pig:heimie', [-5.2, 0, 6.8, E]], ['snow', 'snow', [5, 0, 0, -2.4]], ['cind', 'cinderella', [6.3, 0, 0.8, -2.4]], ['doris', 'doris', [7.5, 0, -0.5, -2.4]]].map(([id, c, at]) => g.spawn(id, c, at, sad));
      g.music('funeral', { level: 0.5 });
      await g.scene(async () => { await move(g, [-5, 1.5, 8], [-4, 4, 10], [-10, 5, -1.5], g.dur(4, 0.2), { look2: [-10, 3.5, -1.5] }); });
      const groups = { m1: ['Nod to Donkey and Puss', [0, 1]], m2: ['Comfort Gingy', [2, 3, 4]], m3: ['Console the pigs', [5, 6, 7]] };
      await g.useAll(Object.fromEntries(Object.entries(groups).map(([k, [label, ix]]) => [k, { at: M[ix[0]], label, r: 3 }])), { text: 'Pay your respects on the way to the pond', count: 'Friends', each: async k => {
        sh.anim('nod'); for (const i of groups[k][1]) { M[i].turn(sh); M[i].anim(k === 'm3' ? 'plead' : 'nod'); }
        if (k === 'm3') { g.fx('tears', { pos: M[5].eye }); g.sfx('oink', { vol: 0.4, rate: 0.8 }); }
        g.toast({ m1: 'Donkey leans on you, quiet for once.', m2: 'Gingy salutes with a trembling arm.', m3: 'The pigs share one very damp hanky.' }[k]); await beat(g, 1);
      } });
      await go(g, 'shore', 'Join Fiona at the water\'s edge', { r: 1.5 });
      const bier = g.prop('bier'); bier.set({ scale: 1.6 });
      await g.scene(async () => {
        sh.place('shore'); sh.hold(null);
        shot(g, [3, 1.2, -10], [0, 1.2, -3.8], { fov: 45 });
        qu.anim('give'); await beat(g, 1);
        fi.turn(2.7, true); fi.pose('idle'); shot(g, [2.0, 1.7, -6.6], [1.6, 1.6, -3.6], { fov: 34, to: { pos: [1.95, 1.7, -6.2] }, dur: 4, aperture: 0.6, single: true }); fi.look([1.4, 1.3, -8]); await line(g, 'funeral.3'); fi.look(null); fi.pose('idle_sad'); fi.turn(N, true);
      });
      sh.place('shore');
      fix(g, [2.5, 2.2, -1], [0, 0, -9], { fov: 50 });
      await mustQte(g, 'Set the King adrift', { kind: 'hold', action: 'use', holdSec: 1 });
      // Guide the little bier gently across the pond.
      bier.to({ pos: [0, WATER, -9] }, 1.2); await g.wait(1.2);
      const drift = g.every(dt => { bier.pos[2] -= dt * 0.9; bier.pos[1] = WATER + Math.sin(g.time * 2) * 0.02; });
      chat(g, 'funeral.2'); g.emit('falling_petals', { pos: [0, 5, -10], size: [10, 2, 10] });
      chaseCam(g, () => [[bier.pos[0] * 0.5 + 2.6, 1.3, Math.min(-5.8, bier.pos[2] + 3.8)], [bier.pos[0] * 0.7, -0.4, bier.pos[2] - 1.2], 50]);
      await staged(g, 'balance', { text: 'Let the breeze carry him gently', label: 'Gentle current', dur: 7, drift: 0.35, gusts: false, quiet: true, hint: 'Use {move} to keep him drifting true',
        onTick(g, s) { bier.pos[0] = (s.v - 0.5) * 3; bier.rot[1] = N + (s.v - 0.5); },
        onStep(g, i, ok) { g.fx('ripple', { pos: bier.pos }); if (ok) pop(g, prop(g, 'fc' + i, 'c-floatingcandle', [bier.pos[0] + (i % 2 ? 1.5 : -1.5), WATER, bier.pos[2] + 1])); } });
      await hush(g);
      await g.scene(async () => {
        shot(g, [4.5, 0.9, -11.5], [6, 0.3, -16.5], { fov: 40, to: { pos: [5, 1.6, -12] }, dur: 4 }); g.sfx('ribbit', { vol: 0.5 }); await beat(g, 2.5);
        shot(g, [1, 2.2, -9], [0.8, 1.7, -3.7], { fov: 42 });
        fi.place([1.2, 0, -3.7, N - 0.4]); sh.turn(-0.5 + N); sh.anim('hug', { hold: true }); fi.emote('cry'); await beat(g, 2.5);
        drift();
        // the watcher on the bluff
        g.music('villain', { level: 0.6 });
        const [bx, by, bz] = BLUFF, yaw = Math.atan2(-bx, -bz);
        const horse = pin(g.spawn('horse', 'horse:chauncey', [bx, by, bz, yaw]));
        const ch = g.spawn('charming:cloak', [bx, by, bz, yaw]); mount(ch, horse);
        shot(g, horse.at(-2.5, 5, -6), [0, 0, -5], { fov: 50, to: { pos: horse.at(-2, 4.5, -5) }, dur: 3 }); await beat(g, 2.2);
        shot(g, horse.at(0.9, 2.7, 3.4), horse.at(0, 2.35, 0), { fov: 38 });
        await beat(g, 0.6); ch.wear('doublet'); g.sfx('cloth'); g.sfx('dun', { vol: 0.6 });
        await line(g, 'watcher.1');
        ch.emote('smirk'); await beat(g, 0.8);
        g.sfx('neigh'); horse.anim('rear_up'); await beat(g, 1);
        await end(g, 1);
      });
    } },
  ],
});
