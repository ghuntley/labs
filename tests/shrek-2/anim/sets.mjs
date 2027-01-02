// Fixed sets of review strips, one per area of animation. `ref` is a film second showing similar motion.
export const COLS = 8;
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const gait = (name, ref, o) => ({ name, ref, cells: range(COLS, i => ({ yaw: 65, ...o, ph: i / COLS, label: i ? '' : name })) });
const seq = (name, ref, o, ts) => ({ name, ref, cells: ts.map((t, i) => (i ? { next: 1, t, label: `${t}s` } : { warm: 10, ...o, t, label: name })) });
const move = (name, ref, o, a = 0.08, b = 0.92) => ({ name, ref, cells: range(COLS, i => { const u = +(a + ((b - a) * i) / (COLS - 1)).toFixed(2); return { ...o, u, label: i ? `${u}` : name }; }) });
const grid = (name, ref, list) => ({ name, ref, cells: list.map(o => ({ label: `${o.ref} ${o.move || o.say || o.pose || ''}`, ...o })) });
const lens = (r, u, f, look = 0.55, fov = 40) => `({ pos: p.at(${r}, ${u}, ${f}), look: p.at(0, p.height * ${look}, 0), fov: ${fov} })`;

const TS = [0.3, 0.6, 0.9, 1.3, 1.8, 2.3, 2.9, 3.6];
const say = (name, ref, who, mood, text, o = {}) => seq(name, ref, { ref: who, yaw: 25, zoom: 1.2, ...o, script: [[0, 'say', mood, text, o.power ?? 0.8]] }, o.ts || TS);
const hear = (name, ref, who, other, mood, text, o = {}) => seq(name, ref, { ref: who, pair: other, gap: 1.8, yaw: 50, zoom: 1.25, at: [0, 1.05, -0.9], look: 1, ...o, script: [[0, 'say2', mood, text, 0.9]] }, [0.2, 0.5, 0.8, 1.1, 1.4, 1.8, 2.4, 3.2]);

// One moment seen from several sides.
const around = (name, ref, o, yaws = [90, 50, 130, 20, 160, 230, 270, 320]) => ({ name, ref, cells: yaws.map((yaw, i) => ({ zoom: 1.15, ...o, yaw, label: i ? `${yaw}°` : name })) });
const doing = (id, m) => `g.actor('${id}').move?.name === '${m}'`;

const DT = [0.2, 0.6, 1.0, 1.5, 4.6, 5.1, 8.7, 9.3];
const groove = (name, ref, o, ts = DT) => seq(name, ref, { yaw: 20, zoom: 1.1, script: [], ...o }, ts);
const shot = (name, ref, o) => move(name, ref, { yaw: 25, zoom: 1.05, hold: false, ...o }, 0.1, 0.85);

// A strike as a fight plays it, landing on the other.
const duel = (name, ref, who, other, m, gap, o = {}) => {
  const dur = o.dur || 0.6, h = dur * 0.4;
  return seq(name, ref, { ref: who, pair: other, gap, duel: 1, pose: 'fight_idle', pairPose: 'fight_idle', yaw: o.yaw ?? 75, zoom: o.zoom ?? 1.05, held: o.held, side: o.side,
    script: [[0, 'play', m, { dur, hitAt: 0.4, fade: 0.05 }], [h, 'strike', o.react || 'hit', o.heavy]] }, [0.3, 0.6, 0.85, 1, 1.2, 1.5, 1.9, 2.4].map(k => +(k * h).toFixed(3)));
};
const foes = `const p = g.player, a = g.actor('npc0'); p.f = { kind: {}, tgt: a }; a.f = { kind: {}, tgt: p }; p.idle('fight_idle'); a.idle('fight_idle');`;

export const SETS = {
  brawl: {
    rows: [
      duel('Shrek punches', 2050, 'shrek', 'guard', 'punch', 1.8),
      duel('uppercut', 3920, 'shrek', 'guard', 'uppercut', 1.7, { heavy: 1, react: 'hit_heavy' }),
      duel('Fiona kicks', 4685, 'fiona', 'guard', 'kick_high', 1.7),
      duel('sword cut', 2029, 'charming', 'guard', 'slash', 2.2, { held: 'sword', zoom: 1 }),
      duel('struck from the side', 3934, 'shrek:human', 'charming', 'hook', 1.6, { side: 1.57 }),
      duel('Donkey bucks', 2047, 'donkey', 'guard', 'buck', 2.1, { dur: 0.7, zoom: 0.85, heavy: 1, react: 'hit_heavy' }),
      gait('Donkey walks', 2160, { ref: 'donkey', speed: 1.7, yaw: 75 }),
      gait('stallion gallops', 3247, { ref: 'donkey:stallion', speed: 10, yaw: 75 }),
      say('Donkey, excited', 2964, 'donkey', 'excited', 'Oh man, look at that castle over there! This is the greatest day of my whole life, can you believe it?', { yaw: 35, zoom: 1.1, power: 0.95 }),
      say('Donkey, afraid', 2044, 'donkey', 'panicked', 'No, no, no! Get it off me! Somebody help, that crazy cat is going to eat us alive!', { yaw: 35, zoom: 1.1, power: 0.95 }),
    ],
    game: [
      { id: 'brawl-kick', stage: 'palace-front', cast: 'fiona,guard', ref: 4685, at: 0.27, warm: 0.27,
        eval: foes + `p.place([0, 0, 10, 0]); a.place([0, 0, 11.7, Math.PI]); p.play('kick_high', { dur: 0.6, hitAt: 0.4 });`,
        lens: '({ pos: p.at(4.2, 1.3, 1.6), look: p.at(0, 1.0, 0.85), fov: 42 })' },
      { id: 'brawl-gallop', stage: 'palace-front', cast: 'shrek:human,donkey:stallion', ref: 3247, at: 1.3, warm: 1.3,
        eval: `const p = g.player, a = g.actor('npc0'); a.place([0, 0, 4, 0]); p.ride(a, 'saddle', { pose: 'ride_gallop' }); a.go([0, 0, 40], { direct: true, speed: 10 });`,
        lens: `({ pos: g.actor('npc0').at(5.5, 1.6, 2.5), look: g.actor('npc0').at(0, 1.3, 0.2), fov: 42 })` },
    ],
  },
  perform: {
    rows: [
      groove('Shrek dances', 4916, { ref: 'shrek', move: 'dance_party' }),
      groove('Fiona dances', 4943, { ref: 'fiona', move: 'dance_party' }),
      grid('each dances their own way', 4928, ['puss', 'lillian', 'pig', 'gingy', 'pinocchio', 'wolf', 'charming', 'harold'].map((ref, i) => ({ ref, move: 'dance_party', u: 0.7 + i * 0.4, yaw: 20, zoom: 1.1, label: ref }))),
      grid('four cheers in a row', 3405, [0, 1, 2, 3].flatMap(n => [0.3, 0.55].map(u => ({ ref: 'shrek:human', move: 'cheer', n, u, hold: false, yaw: 20, zoom: 1.05, label: `cheer ${n + 1}` })))),
      shot('celebrate', 4970, { ref: 'fiona', move: 'celebrate', zoom: 0.95 }),
      groove('singing', 4312, { ref: 'godmother', move: 'sing', held: 'wand' }, [0.3, 1, 1.8, 2.6, 3.5, 4.5, 5.5, 7]),
      groove('at work', 2510, { ref: 'chef', move: 'work', yaw: 35 }, [0.3, 0.7, 1.1, 1.6, 2.2, 3, 4, 5]),
      move('knockdown', 2046, { ref: 'guard', move: 'knockdown', yaw: 70, zoom: 0.95 }, 0.08, 1),
      move('knocked flat forward', 2061, { ref: 'shrek', move: 'ko_front', yaw: 70, zoom: 0.95 }, 0.08, 1),
      seq('getting up', 3143, { ref: 'charming', yaw: 70, zoom: 0.95, script: [[0, 'play', 'knockdown'], [1.3, 'play', 'get_up']] }, [1.3, 1.5, 1.7, 1.9, 2.1, 2.3, 2.6, 3]),
    ],
    game: [
      { id: 'show-party', ch: 'fiesta', scene: 3, game: 'rhythm', at: 4.0, warm: 1.5, ref: 4928 },
      { id: 'show-dance2', stage: 'palace-front', cast: 'shrek,fiona,puss,charming', ref: 4916, at: 2.2, warm: 2.2,
        eval: `const all = [g.player, g.actor('npc0'), g.actor('npc1'), g.actor('npc2')]; [[0, 10], [1.9, 9.6], [-1.5, 10.8], [-3, 9.6]].forEach(([x, z], i) => { all[i].place([x, 0, z, 0]); all[i].idle('dance_party'); });`,
        lens: '({ pos: p.at(1.0, 1.4, 5.6), look: p.at(0.5, 1.05, 0), fov: 45 })' },
      { id: 'show-down2', stage: 'palace-front', cast: 'shrek,guard,guard', ref: 2046, at: 0.5, warm: 0.5,
        eval: `const p = g.player, a = g.actor('npc0'), b = g.actor('npc1'); p.place([0, 0, 10, 0]); a.place([-1.2, 0, 11.8, Math.PI - 0.3]); b.place([1.6, 0, 12.6, Math.PI + 0.2]); a.play('knockdown'); b.play('launched'); p.play('cheer');`,
        lens: '({ pos: p.at(-5.2, 2.6, 2.2), look: p.at(0, 1.0, 2.0), fov: 48 })' },
    ],
  },
  touch: {
    rows: [
      around('hug', 880, { ref: 'lillian', pair: 'fiona', move: 'hug', gap: 1.1, u: 0.6 }),
      around('kiss', 286, { ref: 'shrek', pair: 'fiona', move: 'kiss', gap: 1.2, u: 0.6 }),
      around('dip', 4455, { ref: 'charming:ball', pair: 'fiona:ball', move: 'dip_kiss', gap: 1.0, u: 0.6 }),
      move('ballroom', 4452, { ref: 'charming:ball', pair: 'fiona:ball', move: 'dance_ball', gap: 1.0, yaw: 60, zoom: 1.15 }, 0.2, 3),
      around('carried', 170, { ref: 'fiona:white', mount: 'shrek', seat: 'carry', pose: 'carried', zoom: 1.3 }, [0, 30, 60, 90, 150, 210, 270, 320]),
      around('riding', 3395, { ref: 'shrek:human', mount: 'donkey:stallion', zoom: 1.2 }, [0, 30, 60, 90, 150, 180, 270, 320]),
      grid('seated', 913, [{ ref: 'shrek', move: 'sit_table', seatH: 0.52, table: [0.9, 0.55], yaw: 60 }, { ref: 'harold', move: 'sit_table', seatH: 0.52, table: [0.9, 0.38], yaw: 60 }, { ref: 'fiona', move: 'sit_table', seatH: 0.52, table: [0.9, 0.35], yaw: 40 }, { ref: 'lillian', move: 'sit_table', seatH: 0.52, table: [0.9, 0.32], yaw: 70 },
        { ref: 'shrek', move: 'sit', yaw: 30 }, { ref: 'fiona', move: 'sit', yaw: 40 }, { ref: 'charming', move: 'sit_floor', yaw: 50 }, { ref: 'shrek', move: 'kneel', yaw: 40 }].map(o => ({ zoom: 1.15, ...o }))),
      grid('food and drink', 2984, [{ ref: 'shrek', move: 'drink', held: 'potion', u: 0.6, yaw: 25 }, { ref: 'shrek', move: 'drink', held: 'mug', u: 0.5, yaw: 30 }, { ref: 'fiona:human', move: 'drink', held: 'teacup', u: 0.55, yaw: 40 }, { ref: 'harold', move: 'drink', held: 'goblet', u: 0.6, yaw: -50 },
        { ref: 'puss', move: 'drink', held: 'mug', u: 0.5, yaw: -50 }, { ref: 'charming', move: 'eat', held: 'burger', u: 0.27, yaw: -50 }, { ref: 'harold', move: 'eat', held: 'food', u: 0.27, yaw: -40 }, { ref: 'lillian', move: 'eat', held: 'fork', u: 0.27, yaw: -50 }].map(o => ({ frame: 'bust', zoom: 0.95, label: `${o.ref} ${o.held}`, ...o }))),
      grid('two-handed props', 426, [{ ref: 'herald:trumpeter', move: 'play_trumpet', held: 'trumpet', yaw: -60 }, { ref: 'shrek', move: 'read', held: 'diary', yaw: 30 }, { ref: 'lillian', move: 'read', held: 'book', yaw: 30 }, { ref: 'fiona', move: 'idle', held: 'book', yaw: 30 },
        { ref: 'guard', move: 'crossbow_aim', held: 'crossbow', yaw: 50 }, { ref: 'servant', move: 'sweep_floor', held: 'broom', yaw: -50 }, { ref: 'guard', move: 'fence_idle', held: 'spear', yaw: -60 }, { ref: 'guard', move: 'idle', held: 'halberd', yaw: -30 }].map(o => ({ zoom: 1.1, label: `${o.move} ${o.held}`, ...o }))),
      grid('hands on oneself', 1936, [{ ref: 'shrek', move: 'hands_hips' }, { ref: 'fiona', move: 'beg' }, { ref: 'shrek', move: 'facepalm' }, { ref: 'harold', move: 'cry' }, { ref: 'lillian', move: 'gasp' }, { ref: 'shrek', move: 'think' }, { ref: 'charming', move: 'think' }, { ref: 'charming', move: 'yawn' }].map(o => ({ frame: 'bust', zoom: 0.8, yaw: 25, ...o }))),
    ],
    game: [
      { id: 'touch-carry', ch: 'honeymoon', scene: 0, line: 'cottage.1', at: 0.9, ref: 170 },
      { id: 'touch-hug', ch: 'arrival', scene: 6, until: doing('fiona', 'hug'), at: 1.0, warm: 1.0, ref: 880 },
      { id: 'touch-dip2', stage: 'palace-front', cast: 'charming:ball,fiona:ball', ref: 4455, at: 1.4, warm: 1.4, eval: `const p = g.player, f = g.actor('npc0'); p.place([0, 0, 10, 0]); f.place([0, 0, 11, Math.PI]); p.play('dip_kiss', { hold: true });`, lens: '({ pos: p.at(3.6, 1.4, 1.6), look: p.at(0, 1.0, 0.5), fov: 40 })' },
    ],
  },
  loco: {
    rows: [
      gait('Shrek walks', 1981, { ref: 'shrek', speed: 1.7 }),
      gait('Shrek runs', 2030, { ref: 'shrek', speed: 4.6 }),
      gait('human Shrek runs', 3451, { ref: 'shrek:human', speed: 4.6 }),
      gait('Puss struts', 2028, { ref: 'puss', speed: 1.0 }),
      gait('Harold walks', 861, { ref: 'harold', speed: 1.7 }),
      seq('start from rest', 3450, { ref: 'shrek:human', yaw: 80, script: [[0, 'drive', 4.6, 0]] }, [0.02, 0.08, 0.14, 0.2, 0.26, 0.32, 0.4, 0.5]),
      seq('stop from a run', 2034, { ref: 'shrek', yaw: 80, script: [[0, 'drive', 4.6, 0], [1, 'drive', 0]] }, [1.0, 1.07, 1.14, 1.21, 1.3, 1.4, 1.55, 1.8]),
      seq('turn on the spot', 1994, { ref: 'charming', yaw: 30, script: [[0.1, 'turn', 2.6]] }, [0.1, 0.18, 0.26, 0.34, 0.42, 0.5, 0.65, 0.9]),
    ],
    game: [{ id: 'loco-walk', stage: 'palace-front', cast: 'shrek,fiona,puss', ref: 1981, at: 1.6, warm: 1.6,
      eval: `const p = g.player; p.place([0, 0, 10, 0]); g.actor('npc0').place([2, 0, 9, 0]); g.actor('npc1').place([-1.6, 0, 10.5, 0]); p.go([0, 0, 30], { direct: true }); g.actor('npc0').go([2, 0, 30], { direct: true }); g.actor('npc1').go([-1.6, 0, 30], { direct: true, speed: 1.7 });`,
      lens: lens(-3.5, 1.4, 5.5) }],
  },
  act: {
    rows: [
      say('Shrek, angry', 1349, 'shrek', 'angry', 'I never asked for this! You dragged me all the way here, and now you want me to change?'),
      say('Fiona, pleading', 486, 'fiona', 'pleading', 'Please, just give them one chance. They are my family, and I really want this to work.'),
      say('Charming, grandiose', 4269, 'charming', 'grandiose', 'Behold! The greatest hero in the whole kingdom has finally arrived to claim his prize!'),
      say('Harold, anxious', 1936, 'harold', 'anxious', 'Oh dear, what am I going to do? She will find out everything, and then we are all finished!'),
      say('Puss, smug', 2076, 'puss', 'smug', 'Fear me, if you dare. No one escapes the blade of the famous outlaw, my large green friend.'),
      say('seated, annoyed', 1000, 'harold', 'annoyed', 'That is quite enough of your manners at my table, young man. Put that down at once!', { pose: 'sit_table' }),
      hear('Fiona listens to anger', 1369, 'fiona', 'shrek', 'furious', 'Enough! I am done with this castle and everyone in it! We are leaving right now!'),
      hear('human Shrek listens to a joke', 3366, 'shrek:human', 'charming', 'joking', 'Ha! Look at you, my friend. That ridiculous outfit is the funniest thing I have ever seen!'),
      say('face over a line', 334, 'shrek', 'surprised', 'What? My own mother would never believe how beautiful this whole place looks today!', { frame: 'face', yaw: 15, ts: [0.1, 0.22, 0.35, 0.5, 0.9, 1.6, 2.6, 4.2] }),
      say('lip shapes', 4010, 'fiona:human', 'warm', 'Maybe we should go home soon, before the moon comes up over the old oak tree.', { frame: 'face', yaw: 10, ts: [0.08, 0.16, 0.26, 0.4, 0.55, 0.7, 0.95, 1.2] }),
    ],
    game: [
      { id: 'act-quarrel', ch: 'godmother', scene: 4, line: 'fight2.3', at: 1.0, ref: 1369 },
      { id: 'act-garden', ch: 'morning', scene: 1, line: 'carpets.8', at: 1.0, ref: 2329 },
    ],
  },
};
