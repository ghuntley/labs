// 18. Knock Next Time.
import { scene, pass, planet } from '../../core/blocking.js';

const TOP = 0.78, K = 0.16;
// Who Helmet is voicing on each line of `play`.
const VOICE = ['h', 'v', 'h', 's', 'h', 's', 'h', 's', 'b', 'h', 'b', 'd', 'v', 'h', 'v'];

function toys(g) {
  const helmet = g.spawn('helmet', 'helmet', 'chair', { pose: 'sit', solid: false, st: { visor: 1 } });
  const mk = (id, cast, x, z, yaw, o = {}) => { const a = g.spawn('toy_' + id, cast, [x, TOP, z, yaw], { scale: K, fixed: true, solid: false, r: 0.2, attend: false, ...o }); a.data.home = [x, TOP, z, yaw]; return a; };
  const D = { h: mk('h', 'helmet', 0.3, 0.3, -1.9), v: mk('v', 'vespa', -0.05, 0.25, 1.3), s: mk('s', 'starr', -0.5, 0.1, 1.4), b: mk('b', 'barf', -0.7, 0.3, 1.4), d: mk('d', 'dot', -0.85, 0.05, 1.4) };
  D.h.hold('saber'); D.h.set('blade', 1);
  return { helmet, D };
}
// Waggle whichever doll is "speaking".
function waggle(g, a, s = 1.2) {
  const y = a.y, r = a.roll; a.do(g.rand.pick(['point', 'gasp', 'taunt', 'shrug', 'recoil']));
  g.tween(s, u => { a.y = y + Math.abs(Math.sin(u * 12)) * 0.03 * (1 - u); a.roll = r + Math.sin(u * 15) * 0.12 * (1 - u); }, 'linear');
}
const toyCam = (g, a, o = {}) => { const yaw = a.yaw + (o.angle ?? 0.5), d = o.d || 0.55; g.cam.shot({ pos: [a.x + Math.sin(yaw) * d * 0.6, TOP + 0.2, Math.min(a.z - 0.3, a.z + Math.cos(yaw) * d)], at: [a.x, TOP + 0.15, a.z], fov: 38, dof: 0.5 }); g.cam.s.auto = true; };

function playCover(g, helmet, D) {
  return {
    turn: false,
    each: L => { const k = VOICE[+L.id.split('.')[1] - 1], a = D[k]; if (['s', 'b', 'd'].includes(k) && a.x < -0.45) { a.place([-0.3, TOP, 0.15, 1.4]); a.do('jump'); } waggle(g, a); if (k !== 'h') helmet.do('nod', { upper: true }); },
    cover: (a, L, pre) => { const n = +L.id.split('.')[1], k = VOICE[n - 1]; if (pre || n % 4 === 3) { g.cam.frame(helmet, pre ? 'close' : 'mcu', { angle: 0.3, side: n % 2 ? 1 : -1, lift: 0.15 }); return true; } if (n % 4 === 1) { g.cam.shot('desk'); g.cam.s.auto = true; } else toyCam(g, D[k]); return true; },
  };
}
async function zap(g, D, k) {
  const a = D[k]; g.cam.shot('toys'); D.h.do('cast'); g.fx('zap', { at: D.h.chest, to: a.chest, scale: 0.15 }); g.sfx('zap', { rate: 1.6, vol: 0.6 });
  await g.wait(0.3); a.do('knock'); g.fx('smoke', { at: a.chest, scale: 0.15 }); await g.wait(0.5);
}

const playtime = scene('playtime', 'The dreaded Dark Helmet', 50, [3213, 3262], 'space', async g => {
  g.music('villain');
  await g.cut(() => pass(g, 'spaceball1', { cut: true, dur: 3, speed: 60, sfx: 'rumble', shot: { a: 1.3, a2: 1.5, d: 0.5, d2: 0.45, h: -0.12 } }));
  await g.stage('quarters');
  const { helmet, D } = toys(g), C = playCover(g, helmet, D);
  await g.chat('play', { ...C, upto: 7, zap: () => {}, cover: (a, L, pre) => { if (L.id === 'play.1') { g.cam.frame(helmet, 'close', { angle: 0.2, push: 0.15, lift: 0.15 }); return true; } return C.cover(a, L, pre); },
    reveal: async () => { g.music('circus'); await g.cam.shot({ pos: { ...g.cam.pos }, at: { ...g.cam.at }, fov: g.cam.fov, to: { pos: [0.4, 1.5, -1.9], at: [0, 1.0, 0.5], fov: 45 }, dur: 1.6 }); await g.wait(0.4); } });
  // The player works the villain doll.
  g.possess(helmet, { control: 'none' }); g.cam.shot('toys');
  let i = 0;
  const victims = [D.s, D.b, D.d];
  victims.forEach((a, n) => a.place([-0.3 - n * 0.2, TOP, 0.05 + (n % 2) * 0.25, 1.4]));
  g.bark('bop.1', { force: true });
  await g.play('mash', { text: 'Defeat the heroes. Thoroughly.', label: 'Zap!', goalLabel: 'Villainy', color: '#60e070', need: 12, sfx: 'zap', decay: 0.05,
    onPress: (g, s, n) => { const a = victims[i++ % 3]; D.h.do(n % 2 ? 'cast' : 'slash', { speed: 1.6 }); g.fx('zap', { at: D.h.chest, to: a.chest, scale: 0.12 }); a.do('hit'); helmet.do('press', { upper: true, speed: 1.5 }); if (n === 7) g.bark('bop.2'); } });
  await g.chat('play', { ...C, after: 7, upto: 8, zap: () => zap(g, D, 's') });
  D.b.place([-0.3, TOP, 0.15, 1.4]); g.cam.shot('toys');
  await g.play('rhythm', { text: 'Bonk the dolls together', hint: 'Bonk on the beat.', bpm: 112, pattern: 'a.b.a.b.aab.', names: ['Bonk', 'Kablooey'], sfx: ['bonk', 'explode'], act: null, missAct: null,
    onBeat: (g, s, n, r) => { if (r === 'miss') { D.h.do('bump'); return; } D.h.do(n % 2 ? 'punch' : 'kick', { speed: 1.5 }); D.b.do('hit'); g.fx(n % 3 ? 'bonk' : 'explode', { at: D.b.chest, scale: 0.12 }); if (n === 3) g.bark('bop.3'); } });
});

const caught = scene('caught', 'Knock next time', 50, [3262, 3300], 'quarters', async g => {
  g.music('circus');
  const { helmet, D } = toys(g), C = playCover(g, helmet, D);
  D.s.place([-0.55, TOP, -0.2, 1.4]); D.s.pose('faint'); D.b.place([-0.3, TOP, 0.15, 1.4]);
  let n = 0;
  await g.chat('play', { ...C, after: 8, upto: 12, zap: () => zap(g, D, n++ ? 'd' : 'b') });
  g.possess(helmet, { control: 'none' }); g.cam.shot('desk');
  await g.act('Make the princess swoon', async () => { D.v.do('twirl'); g.fx('hearts', { at: D.v.head, scale: 0.3 }); });
  await g.chat('play', { ...C, from: 13 });
  let sandurz;
  await g.cut(async () => {
    await g.talk('caught', { upto: 1, door: async () => { g.music('none'); g.cam.shot({ pos: [-0.6, 1.4, -2], at: [0.8, 1.2, 2], fov: 45 }); await g.door('door', 1, 0.4); sandurz = g.spawn('sandurz', 'sandurz', 'door'); sandurz.face(helmet, true); g.emote(helmet, 'panic', 2, 3); } });
  });
  g.cam.shot('desk');
  await g.play('steps', { text: 'Hide the evidence!', limit: 2.5, steps: [
    { label: 'Sweep the dolls away', sfx: 'whoosh', fn: () => { helmet.do('shove', { upper: true }); for (const a of [D.s, D.b, D.d]) g.slide(a, [a.x, 0, -1], 0.4).then(() => a.hide()); } },
    { label: 'Sit on the princess', button: 'b', sfx: 'squeak', fn: () => { D.v.hide(); D.h.hide(); helmet.hold('doll'); } },
    { label: 'Look innocent', button: 'c', sfx: 'boing', fn: () => { helmet.do('startle', { upper: true }); } },
  ] });
  await g.cut(async () => {
    await g.talk('caught', { after: 1, turn: false, hide: async () => { for (const a of Object.values(D)) a.hide(); helmet.hold(null); helmet.pose('idle'); helmet.place([1.7, 0, 0.9]); sandurz.place([2.3, 0, 2.5]); g.pair(helmet, sandurz, true); g.cam.frame(helmet, 'medium'); await g.wait(0.3); } });
    await g.merchChance('Spaceballs: the limited edition action figure', 'Pocket one last doll', helmet);
    g.cam.shot('est'); sandurz.go('door'); await helmet.hurry('door');
  });
});

const washroom = scene('washroom', 'The unlisted wall', 51, [3300, 3343], 'space', async g => {
  g.music('villain');
  const w = planet(g, 'spaceballWorld', [0, -900, 900]);
  await g.cut(() => g.shipShot(w, { a: 0.6, a2: 0.7, d: 0.7, d2: 0.6, h: 0.5, dur: 2.5 }));
  await g.stage('washroom'); g.music('none');
  const skroob = g.spawn('skroob', 'skroob', 'stall');
  await g.cut(async () => { g.cam.shot('roll'); await g.wait(1.8); g.cam.shot('est'); g.fx('notes', { at: skroob.head, scale: 0.6 }); await g.wait(1); });
  g.possess(skroob, { control: 'none' });
  await g.act('Whistle a presidential tune', async () => { g.fx('notes', { at: skroob.head }); g.sfx('slideUp', { vol: 0.4 }); await g.wait(0.6); });
  let f;
  const cover = a => { if (a !== skroob) return false; g.cam.shot('face'); g.cam.s.auto = true; return true; };
  await g.chat('bathroom', { turn: false, cover, upto: 5,
    screen: async () => { g.sfx('intercom'); f = g.feed('main', 'comms', { zircon: 'host' }); f.close('zircon', 1.8); g.cam.shot('est'); skroob.do('startle'); g.shake(0.3); await g.wait(0.6); } });
  await g.cut(async () => {
    g.cam.shot('est'); f.actors.zircon.do('saluteOnce');
    await g.press({ kind: 'tap', label: 'Return the salute' });
    await g.talk('bathroom', { after: 5, turn: false, cover,
      salute: async () => { g.cam.shot('face'); await skroob.do('saluteOnce'); },
      oops: async () => { g.cam.frame(skroob, 'close', { angle: 0.5 }); g.emote(skroob, 'panic', 2, 3); await g.wait(0.5); g.sfx('slideDown'); skroob.do('gasp'); g.emote(f.actors.zircon, 'smug'); f.frame('zircon', 'close'); g.cam.shot('feed'); await g.wait(0.9); f.end(); g.sfx('tvOff'); },
      flush: async () => { g.cam.shot('est'); skroob.do('press'); g.sfx('flush'); await g.wait(1.2); await skroob.hurry('door'); } });
  });
});

export default { id: 'dolls', cast: ['helmet', 'sandurz', 'vespa', 'starr', 'barf', 'dot', 'skroob', 'zircon'], models: ['spaceball1', 'spaceballWorld'], optional: ['bop'], scenes: [playtime, caught, washroom] };
