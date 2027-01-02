// Standard review sets for review.mjs.
const T = (id, mood, x = {}) => ({ id, talk: 1, mood, look: 0, every: 0.6, ...x });
export default {
  talk: [T('luoji', 'tell'), T('shi', 'joke'), T('say', 'firm'), T('beihai', 'grave'), T('hines', 'angry')],
  talk2: [T('yan', 'warm'), T('ye', 'wistful'), T('tyler', 'fear'), T('xiaoming', 'eager'), T('diaz', 'scorn')],
  gesture: [T('luoji', 'joke', { gesture: 'laugh', warm: 0.3, every: 0.4 }), T('luoji', 'wry', { gesture: 'shrug', warm: 0.2, every: 0.3 }), T('say', 'calm', { gesture: 'nod', warm: 0.2, every: 0.3 }), T('shi', 'weary', { gesture: 'sigh', warm: 0.2, every: 0.4 })],
  people: ['luoji', 'shi', 'beihai', 'say', 'ye', 'chang'].map(id => ({ id, n: 4, every: 1.5, look: 0.3 })),
  old: [{ id: 'luoji', ch: 30, n: 4, every: 1.5 }, { id: 'hines', ch: 23, n: 4, every: 1.5 }, { id: 'hines', ch: 29, n: 4, every: 1.5 }, { id: 'xia', n: 4, every: 1 }],
  listen: [{ id: 'luoji', listen: 1, mood: 'warm', look: 0.6, warm: 0.2 }, { id: 'shi', listen: 1, mood: 'angry', look: -0.8 }, { id: 'yan', listen: 1, mood: 'sad', look: 1.3 }],
  sit: [{ id: 'luoji', pose: 'sit', yaw: 0.9 }, T('shi', 'tell', { pose: 'sit', yaw: 0.7 }), T('zhang', 'firm', { pose: 'sit', table: 0.75, yaw: 0.9 }), { id: 'xiong', pose: 'sit', seat: 0.72, yaw: 1.2 }, T('say', 'wry', { pose: 'sit', gesture: 'shrug', warm: 0.2, every: 0.4 })],
  float: [{ id: 'beihai', pose: 'float', every: 1.5 }, T('dongfang', 'tell', { pose: 'float' }), T('luoji', 'urgent', { pose: 'float', yaw: 1.1 }), { id: 'levine', pose: 'float', seed: 5, every: 1.5, yaw: 1.3 }, T('xizi', 'awe', { pose: 'float', set: 'mantis' })],
  move: [{ id: 'luoji', speed: 1.4, travel: 1, yaw: 1.4, every: 0.2 }, { id: 'luoji', speed: 2.7, travel: 1, yaw: 1.4, every: 0.13 }, { id: 'luoji', speed: 3.6, travel: 1, yaw: 1.4, every: 0.13 }, { id: 'luoji', speed: 7, travel: 1, yaw: 1.4, every: 0.1 }, { id: 'yan', speed: 1.4, travel: 1, yaw: 1.2, every: 0.2 }],
  turn: [{ id: 'luoji', spin: 1.6, warm: 0.9, every: 0.15 }, { id: 'luoji', slope: 0.4, yaw: 0.2, n: 3 }, { id: 'luoji', then: { at: 1.2, talk: true, mood: 'angry' }, warm: 1.1, every: 0.12 }],
  act: [{ id: 'father', pose: 'lie', seat: 0.55, yaw: 1.3, pitch: 0.4, n: 4 }, { id: 'luoji', ch: 31, pose: 'kneel', yaw: 1.1, n: 4 }, { id: 'luoji', pose: 'haul', yaw: 1.1, every: 0.3 }, { id: 'luoji', pose: 'work' }, { id: 'luoji', pose: 'pickup', warm: 0.1, every: 0.45, yaw: 1.2 }],
  act2: [{ id: 'luoji', pose: 'point', n: 4 }, { id: 'luoji', pose: 'look', n: 4 }, { id: 'luoji', pose: 'crouch', n: 4 }, { id: 'luoji', o: { walk: 'sneak' }, speed: 2.2, travel: 1, yaw: 1.4, every: 0.2 }, { id: 'civ2', pose: 'cheer', every: 0.3 }, { id: 'civ1', pose: 'clap', every: 0.2 }],
  act3: ['salute', 'atease', 'clasp', 'akimbo', 'pockets', 'mourn', 'worship', 'gazeup'].map(pose => ({ id: 'chang', pose, n: 3, every: 1 })),
};
