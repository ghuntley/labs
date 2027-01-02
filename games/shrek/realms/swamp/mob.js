import lines from './lines/mob.js';
import { G, P, beat, burst, camGroup, chapter, chat, choose, crowd, during, each, errands, film, gag, gasp, heard, here, mash, open, prop, quip, roar, scatter, scene, sneakUp, timing } from './kit/index.js';

function mobAt(g, c = 'mob') {
  const spots = [[0, 0], [-1.6, 0.8], [1.7, 0.9], [-3, 2.2], [3.2, 2.4], [-0.6, 2.6], [1, 3.6]].map(([x, z]) => G(g, c, x, z, Math.PI));
  const mob = crowd(g, ['villager', 'villager:farmer', 'villager:old', 'villager', 'villagerf', 'villager:farmer', 'villager'], spots, { ids: ['v0', 'v1', 'v2'], held: ['torch', 'pitchfork', 'torch', 'pitchfork'], prefix: 'mob' });
  const fires = mob.filter(a => a.held.handR === 'torch').map(a => g.emit('torch', { actor: a, socket: 'handR', up: 1.8, scale: 0.7 }));
  return { mob, fires };
}

export default chapter('mob', lines, 'shrek villager villager:farmer villager:old villagerf', [
  scene('creep', 'Behind You', [233, 252], 'swamp-home/night', async g => {
    const s = g.hero('shrek', [-16, 6], { kit: 'sneak' }); s.sneaking = true;
    const { mob } = mobAt(g);
    open(g, 'sneaky');
    g.secret('turnip', [-20, 22], 'The mob\'s sack of reward turnips');
    await during(g, ['gather', 'creep.1'], async () => { await g.reach([-17, 16], { text: 'Circle round behind the mob', r: 3, keep: true }); await g.reach('creep1', { text: 'Circle round behind the mob', r: 3 }); });
    await during(g, 'plot', () => sneakUp(g, ['creep1', 'creep2', G(g, 'mobSneak', 0, 2.5)], mob[5], { text: 'Hold {use} to creep closer. Freeze when they look back!', dur: 8 }));
  }),

  scene('worse', 'Worse Than Giants', [252, 278], 'swamp-home/night', async g => {
    const { mob, fires } = mobAt(g);
    const s = g.hero('shrek', G(g, 'mob', 0.4, 5.5, Math.PI));
    mob.slice(3).forEach((a, i) => a.place(G(g, 'mob', (i - 1.5) * 2.2 + (i > 1 ? 2 : -2), 1.5, Math.PI)));
    g.music('mischief', { energy: 0.3 });
    await chat(g, 'worse:1-2', { turn: true, before: () => { each(mob, a => { a.turn(s); a.emote('shock'); }); gasp(g, mob, s); } });
    await choose(g, 'Put the fear into them', [
      { text: 'Loom over the leader', me: 'sly flex', them: 'fear recoil', sound: 'growl', flag: ['mobStyle', 'loom'] },
      { text: 'Sniff one hungrily', me: 'smirk sniff', them: 'shock gasp', sound: 'sniff', flag: ['mobStyle', 'sniff'] },
      { text: 'Lick your lips', me: 'grin laugh', them: 'disgust cover_mouth', sound: 'slurp', flag: ['mobStyle', 'lick'] },
    ], { with: mob[0] });
    each(mob, a => { a.pose('cower'); a.emote('fear'); });
    quip(g, 'worse.3');
    // prowl among them while boasting
    const scare = (a, label, clip, sound) => ({ at: a, label, r: 2.4, anim: clip, sound, fx: null, do: () => { a.play('startle'); a.emote('fear'); a.run(G(g, a, a.pos[0] > 2 ? 1.5 : -1.5, -1.5)).then(() => a.turn(s)); } });
    await errands(g, 'worse:4-', [scare(mob[3], 'Growl at a villager', 'taunt', 'growl'), scare(mob[6], 'Stomp at a villager', 'stomp_once', 'step_heavy')], { text: 'Prowl among the mob', on: { 'worse.5': () => s.play('shrug') }, todo: (g, i) => ({ label: 'Rattle another villager', anim: 'flex', sound: 'roar_small', fx: null, do: () => mob[1 + (i % 5)].play('recoil') }), spots: [G(g, 'mob', -2, 3), G(g, 'mob', 2.5, 3), G(g, 'mob', 0, 4)] });
    mob[0].pose('brawl_idle');
    await chat(g, 'torch.1');
    await here(g, async () => {
      s.reach = { handR: mob[0].at(0.3, 1.8, 0.4) };
      await timing(g, 'Pinch out the torch', { action: 'grab' }); s.reach = {};
      s.play('grab'); fires[0].stop(); burst(g, 'snuff', mob[0].at(0.3, 1.9, 0.4), 'snuff', { up: 0 });
      await g.say('torch.2');
    }, { face: mob[0] });
  }),

  scene('roar', 'The Roar', [278, 323], 'swamp-home/night', async g => {
    const { mob, fires } = mobAt(g);
    const s = g.hero('shrek', G(g, 'mob', 0.4, 5.5, Math.PI));
    mob.slice(3).forEach((a, i) => a.place(G(g, 'mob', (i - 1.5) * 2.2 + (i > 1 ? 2 : -2), 1.5, 0)));
    fires[0].stop(); each(mob, a => { a.turn(s, true); a.emote('fear'); a.pose('shiver'); });
    g.music('suspense');
    await here(g, async () => {
      await mash(g, 'Fill your lungs and ROAR!', { action: 'roar', count: 10, during: v => { s.emote('angry', v); s.fx('inflate', v * 0.5); } });
      s.fx('inflate', 0); g.cam.frame(s, 'low');
      await roar(g, s, { dur: 3, scale: 2.5, then: () => { g.music('none'); each(mob, a => { a.pose(null); a.play('recoil'); }); g.fx('leaves', { pos: P(g, 'mob', 0, 3, 0), scale: 3 }); } });
    }, { cam: () => g.cam.frame(s, 'medium', { angle: 0.4 }) });
    await film(g, async () => {
      each(mob, a => a.pose('shiver')); await beat(g, 1);
      g.cam.frame(s, 'close'); await g.say('run.1');
      camGroup(g, mob, { yaw: 0.6, up: 2 });
      quip(g, 'run.2', { now: true }); scatter(g, mob, s, { yaw: Math.PI * 0.6, far: 40 });
      await heard(g); g.music('triumph'); g.cam.frame(s, 'medium'); await g.say('run.3');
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
