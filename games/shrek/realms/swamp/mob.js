import lines from './lines/mob.js';
import { G, P, banter, beat, burst, camGroup, camOn, chapter, chat, choose, crowd, each, film, finish, gag, gasp, heard, here, mash, open, prop, quip, roar, scatter, scene, sneakUp, talk, timing } from './kit/index.js';

function mobAt(g, c = 'mob') {
  const spots = [[0, 0], [-1.6, 0.8], [1.7, 0.9], [-3, 2.2], [3.2, 2.4], [-0.6, 2.6], [1, 3.6]].map(([x, z]) => G(g, c, x, z, Math.PI));
  const mob = crowd(g, ['villager', 'villager:farmer', 'villager:old', 'villager', 'villagerf', 'villager:farmer', 'villager'], spots, { ids: ['v0', 'v1', 'v2'], held: ['torch', 'pitchfork', 'torch', 'pitchfork'], prefix: 'mob' });
  const fires = mob.filter(a => a.held.handR === 'torch').map(a => g.emit('torch', { actor: a, socket: 'handR', up: 1.8, scale: 0.7 }));
  return { mob, fires };
}

export default chapter('mob', lines, 'shrek villager villager:farmer villager:old villagerf', [
  scene('creep', 'Behind You', [233, 252], 'swamp-home/night', async g => {
    const s = g.hero('shrek', 'hide', { kit: 'sneak' });
    const { mob } = mobAt(g);
    open(g, 'sneaky');
    await film(g, async () => { camGroup(g, mob, { yaw: Math.PI + 0.5 }); await talk(g, 'gather', { cam: false }); camOn(g, s, { ang: 0.5 }); await g.say('creep.1'); });
    g.secret('turnip', [-20, 22], 'The mob\'s sack of reward turnips');
    await g.reach('creep1', 'Sneak toward the mob');
    const b = banter(g, 'plot');
    await sneakUp(g, ['creep1', 'creep2', G(g, 'mobSneak', 0, 2.5)], mob[5], { text: 'Hold {use} to creep closer. Freeze when they look back!', dur: 8 });
    await finish(g, b);
  }),

  scene('worse', 'Worse Than Giants', [252, 278], 'swamp-home/night', async g => {
    const { mob, fires } = mobAt(g);
    const s = g.hero('shrek', G(g, 'mob', 0.4, 5.5, Math.PI));
    mob.slice(3).forEach((a, i) => a.place(G(g, 'mob', (i - 1.5) * 2.2 + (i > 1 ? 2 : -2), 1.5, Math.PI)));
    g.music('mischief', { energy: 0.3 });
    await chat(g, 'worse:1-2', { turn: true, before: () => { each(mob, a => { a.turn(s); a.emote('shock'); }); gasp(g, mob, s); } });
    await choose(g, 'How do ogres treat villagers?', [
      ['Winter coats', null, async () => { s.play('flex'); }],
      ['Pickled toes', null, async () => { s.play('taunt'); }],
      ['Eyeball jam', null, async () => { s.play('hands_out'); }],
    ]);
    each(mob, a => { a.pose('cower'); a.emote('fear'); });
    await chat(g, 'worse:3-', { on: { 'worse.5': () => s.play('shrug') } });
    mob[0].pose('brawl_idle');
    await chat(g, 'torch.1');
    await here(g, async () => {
      await timing(g, 'Pinch out the torch', { action: 'grab' });
      s.play('grab'); fires[0].stop(); burst(g, 'snuff', mob[0].at(0.3, 1.9, 0.4), 'snuff', { up: 0 });
      await g.say('torch.2');
    }, { face: mob[0], cam: () => camGroup(g, [s, mob[0]], { yaw: 1.3 }) });
  }),

  scene('roar', 'The Roar', [278, 323], 'swamp-home/night', async g => {
    const { mob, fires } = mobAt(g);
    const s = g.hero('shrek', G(g, 'mob', 0.4, 5.5, Math.PI));
    mob.slice(3).forEach((a, i) => a.place(G(g, 'mob', (i - 1.5) * 2.2 + (i > 1 ? 2 : -2), 1.5, 0)));
    fires[0].stop(); each(mob, a => { a.turn(s, true); a.emote('fear'); a.pose('shiver'); });
    g.music('suspense');
    await here(g, async () => {
      await mash(g, 'Fill your lungs and ROAR!', { action: 'roar', count: 10, during: v => { g.cam.fovKick = 0; s.emote('angry', v); } });
      camOn(g, s, { ang: 0.25, d: 4, up: 1.0, look: 1.8 });
      await roar(g, s, { dur: 3, scale: 2.5, then: () => { g.music('none'); each(mob, a => { a.pose(null); a.play('recoil'); }); g.fx('leaves', { pos: P(g, 'mob', 0, 3, 0), scale: 3 }); } });
    }, { cam: () => camOn(g, s, { ang: 2.6, d: 6, up: 2.5 }) });
    await film(g, async () => {
      each(mob, a => a.pose('shiver')); await beat(g, 1);
      g.cam.frame(s, 'close'); await g.say('run.1');
      camGroup(g, mob, { yaw: 0.6, up: 2 });
      quip(g, 'run.2', { now: true }); scatter(g, mob, s, { yaw: Math.PI * 0.6, far: 40 });
      await heard(g); g.music('triumph'); camOn(g, s, { ang: 0.6 }); await g.say('run.3');
    });
    const poster = prop(g, 'poster', 'sw_poster', G(g, 'mob', 1, -1), [0.5, 0.1, 0.6], { scale: 1.6 });
    prop(g, 'boot', 'sw_boot', G(g, 'mob', -5, -3), [0.3, 0.4, 0.4], { scale: 1.5 });
    gag(g, 'boot', 'Inspect the boot', 'gag.1', { anim: 'pick_up' });
    g.secret('torch', [10, 24], 'A soggy torch');
    await g.use(poster, 'Pick up the notice', { text: 'See what the mob dropped', anim: 'pick_up' });
    poster.show(false); s.hold('page');
    await chat(g, 'poster', { after: () => { s.hold(null); s.play('toss'); g.fx('paper', { pos: s.eye }); } });
  }),
]);
