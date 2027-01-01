// The chronicle of Aeon Requiem: cast, scenes, and what lives on each map.
// Scenes are async functions over a small director API (see game.js).
import { has, flag, inRoster, rosterOf, setRoster, MAPLIST } from './state.js';
import { HEROES } from './data.js';

export const ST = {
  PROLOGUE: 0, WAKE: 1, FAIR: 2, VALE: 3, BRAM: 4, FORD: 5, SLUICE: 6, ASH: 7, HOB: 8, TRUTH: 9, STILL: 10,
  OPERA: 11, ARIA: 12, RAFTERS: 13, MAESTRO: 14, SKY: 15, MEMORY: 16, THRONE: 17, RUIN: 18, GATHER: 19, SPIRE: 20, DONE: 21,
};

export const CAST = {
  lyra: { name: 'Lyra', look: 'lyra', color: '#ffab7a' },
  tam: { name: 'Tamsin', look: 'tam', color: '#ffd25a' },
  bram: { name: 'Sir Bram', look: 'bram', color: '#8ae08a' },
  isolde: { name: 'Isolde', look: 'isolde', color: '#cdb4ff' },
  hob: { name: 'Hob', look: 'hob', color: '#7adcf4' },
  rictus: { name: 'Maestro Rictus', look: 'rictus', color: '#ff7ab8' },
  cael: { name: 'Cael', look: 'cael', color: '#9aa8ff' },
  regent: { name: 'Dusk Regent', look: 'cael', color: '#9aa8ff' },
  wick: { name: 'Old Wick', look: 'wick', color: '#e0c8ff' },
  queen: { name: 'Queen Solenne', look: 'queen', color: '#ffe08a' },
  aurenne: { name: 'Aurenne', look: 'aurenne', color: '#fff0b0' },
  voice: { name: '???', color: '#a8d8ff' },
  dunn: { name: 'Trooper Dunn', look: 'trooper', color: '#c8c0a8' },
  pell: { name: 'Trooper Pell', look: 'trooper', color: '#c8c0a8' },
  inkwell: { name: 'Count Inkwell', look: 'inkwell', color: '#d8a0ff' },
  mira: { name: 'Mira', look: 'woman2', color: '#a8e0d0' },
  vance: { name: 'Captain Vance', look: 'vance', color: '#f0a0a0' },
  rosalind: { name: 'Rosalind', look: 'diva', color: '#ff9aa8' },
  imp: { name: 'Impresario', look: 'noble', color: '#e0d0b0' },
  tenor: { name: 'Tenor (as Aldric)', look: 'tenor', color: '#a8c8ff' },
  odo: { name: 'Odo', look: 'odo', color: '#c8d0d8' },
  pip: { name: 'Pip', look: 'kid2', color: '#e0c0ff' },
  edda: { name: 'Edda', look: 'survivor', color: '#d8c8b0' },
  rec: { name: 'Recording', color: '#70f0b0' },
  erebon: { name: 'Erebon', color: '#ff8060' },
};

export const CHAPTERS = {
  [ST.PROLOGUE]: ['Prologue', 'The Longest Night'],
  [ST.WAKE]: ['Chapter I', 'Lanterns in the Snow'],
  [ST.VALE]: ['Chapter II', 'The Oath of Aldermoor'],
  [ST.ASH]: ['Chapter III', 'Ashes of Tomorrow'],
  [ST.STILL]: ['Interlude', 'The Still Hour'],
  [ST.OPERA]: ['Chapter IV', 'The Understudy'],
  [ST.SKY]: ['Chapter V', 'Throne Above the Clouds'],
  [ST.RUIN]: ['Chapter VI', 'A World in Cinders'],
  [ST.SPIRE]: ['Final Chapter', 'The Last Hour'],
};
export function chapterOf(st) { let k = 0; for (const s of Object.keys(CHAPTERS)) if (+s <= st) k = +s; return CHAPTERS[k]; }

const GATHER = [['gotTam', 'ash', 'Tamsin', 'the Cinder Wastes'], ['gotBram', 'vale', 'Sir Bram', 'Aldermoor Vale'], ['gotHob', 'sky', 'Hob', 'the Shards of Ilios'], ['gotLyra', 'pass', 'Lyra', 'Frostfang Pass']];
export const gathered = s => GATHER.filter(g => has(s, g[0])).length;

// [text, map, x, y]
export function objective(s) {
  const o = s.stage === ST.SPIRE && gathered(s) < 4 && MAPLIST[s.map] !== 'spire' && GATHER.some(g => !has(s, g[0]) && g[1] === MAPLIST[s.map]) ? null : {
    [ST.PROLOGUE]: ['March north to the frozen shrine', 'pass', 20, 13],
    [ST.WAKE]: ['Speak with Tamsin', 'hearth', 17, 19],
    [ST.FAIR]: ['Join Tamsin at the Farstep in the plaza', 'hearth', 28, 25],
    [ST.VALE]: ['Follow the road north', 'vale', 29, 44],
    [ST.BRAM]: ['Cross the old bridge', 'vale', 28.5, 41],
    [ST.FORD]: ['Find the source of the poison, east over the river', 'vale', 54, 23],
    [ST.SLUICE]: ['Destroy the Bile Engine', 'vale', 56, 24],
    [ST.ASH]: ['Search the dome for survivors', 'ash', 15, 35],
    [ST.HOB]: ['Examine the old terminal', 'ash', 22, 34.5],
    [ST.TRUTH]: ['Reach the rift on the northern rail', 'ash', 28, 21],
    [ST.STILL]: ['Speak with the old man', 'still', 22, 17],
    [ST.OPERA]: ['Find a way aboard the airship Halcyon', 'opera', 22, 39],
    [ST.ARIA]: ['Take the stage', 'opera', 22, 17],
    [ST.RAFTERS]: ['Stop the saboteur in the east wing', 'opera', 39, 16],
    [ST.MAESTRO]: ['Face Maestro Rictus', 'opera', 22, 16],
    [ST.SKY]: ['Seek answers on the western isle', 'sky', 14, 37],
    [ST.MEMORY]: ['Climb toward the palace', 'sky', 30.5, 28],
    [ST.THRONE]: ['Confront Queen Solenne', 'sky', 30.5, 16],
    [ST.RUIN]: ['Look for survivors in the plaza', 'ruin', 26, 27],
    [ST.SPIRE]: ['Climb to the heart of the Spire', 'spire', 22, 17],
    [ST.DONE]: ['The chronicle is complete', 'still', 22, 17],
  }[s.stage];
  if (o) return { text: o[0], map: o[1], x: o[2], y: o[3] };
  const left = GATHER.filter(g => !has(s, g[0]));
  const spots = { ash: [36, 31], vale: [12, 22], sky: [30.5, 28], pass: [20, 13] };
  if (!left.length) return { text: 'All are gathered. Enter the Spire through the northern arch', map: 'still', x: 22.5, y: 6 };
  const n = left.find(g => g[1] === MAPLIST[s.map]) ?? left[0];
  return { text: `Find ${n[2]} in ${n[3]} (${4 - left.length}/4 found)`, map: n[1], x: spots[n[1]][0], y: spots[n[1]][1] };
}

export function mapVariant(s, id) {
  if (id === 'vale') return s.stage >= ST.VALE && s.stage <= ST.SLUICE ? { clean: false } : {};
  if (id === 'ash') return has(s, 'clean') ? { clean: true } : {};
  if (id === 'sky') return s.stage >= ST.RUIN ? { fallen: true } : {};
  return {};
}
// Per-visit mood and extra scenery.
export function mapMood(s, id) {
  const m = { extra: [], hide: [] };
  const grown = has(s, 'seed');
  const treeAt = { vale: [18, 29.5], hearth: [6, 27], ruin: [6, 27], ash: [8, 44] }[id];
  if (treeAt) {
    const [x, y] = treeAt;
    if (id === 'vale') m.extra.push({ k: 'sapling', x, y, stage: grown ? 1 : 0 });
    else if (grown) m.extra.push({ k: 'bigtree', x, y: y + 0.5 });
  }
  if (id === 'pass' && s.stage >= ST.RUIN) Object.assign(m, { name: 'The Frozen Instant', era: 'Between Seconds', music: 'sorrow', amb: [0.5, 0.56, 0.86], weather: 'motes' });
  if (id === 'hearth' && s.stage > ST.FAIR) { m.hide.push('farstep'); }
  if (id === 'sky' && s.stage >= ST.RUIN) m.hide.push('ship');
  if (id === 'vale' && s.stage >= ST.GATHER) Object.assign(m, { amb: [0.95, 0.8, 0.78], music: 'sorrow' });
  return m;
}

// ------------------------------------------------------------------ helpers for scenes
async function quip(g, lines) { for (const [who, t] of Object.entries(lines)) if (inRoster(g.s, who)) return g.say(who, t); }

// ------------------------------------------------------------------ scenes
export const SCENES = {
  // ============ PROLOGUE
  async intro(g) {
    g.music('march');
    await g.narrate(['A thousand years ago, the War of Aeons burned the sky.', 'When the ash settled, magic vanished from the world, and humanity learned to live by steam and iron.', 'But now an Empire has found the old gods sleeping under the ice…']);
    await g.card(...CHAPTERS[ST.PROLOGUE]);
    await g.say('dunn', 'There. Hearthmoor’s shrine, just over the ridge. Hard to believe a god’s been napping up a goat track.');
    await g.say('pell', 'And this one’s supposed to sniff it out? She gives me the creeps. They say she melted fifty Striders before breakfast.');
    await g.say('dunn', 'Relax. With that crown on her head she won’t blink unless we tell her. Right, witch?');
    await g.say('lyra', '……');
    await g.say('dunn', 'See? Move out. Approach from the south and keep the boilers hot.');
    flag(g.s, 'met');
    g.tip('move');
  },
  async p_wolves(g) {
    await g.say('pell', 'Rimefangs! On the ridge!');
    await g.say('dunn', 'Witch! Weapons free!');
    g.tip('battle');
    await g.fight('p1');
    flag(g.s, 'tut1');
  },
  async p_guards(g) {
    await g.say('dunn', 'Shrine wardens. Brave idiots. Burn through them.');
    await g.fight('p2');
    flag(g.s, 'tut2');
    await g.say('pell', '…She didn’t even raise her voice.');
  },
  async p_shrine(g) {
    await g.walk('player', 20, 14);
    g.face('player', 1);
    await g.cam(20, 11, 1.2);
    g.music(null);
    await g.say('pell', 'By the Emperor’s beard. It’s beautiful.');
    await g.say('dunn', 'It’s salvage. Witch, step closer.');
    await g.walk('player', 20, 12.8, 30);
    g.sfx('chime'); g.glow(20, 9, '#ffb080', 2.5);
    await g.say('voice', '…Lyra…');
    g.emote('player', '!');
    await g.say('lyra', '…That name. How do you know that name?');
    await g.say('dunn', 'It’s reacting! Pull back! PULL BACK!');
    g.shake(0.8); g.sfx('rumble');
    await g.say('voice', 'Child of two worlds… the Hollow Star is waking. Remember us.');
    g.sfx('shatter');
    await g.flash('#ffffff', 1.6);
    await g.fade(1, 0.1, '#ffffff');
    g.stage(ST.WAKE);
    await g.warp('hearth', 'start');
    await SCENES.wake(g);
  },

  // ============ I
  async wake(g) {
    g.actor('tam', 'tam', 17, 19.2, 2);
    g.pose('player', 'kneel'); g.face('player', 3);
    g.music('sorrow');
    await g.fade(0, 1.5, '#ffffff');
    await g.say('tam', 'Whoa, easy! Don’t stand up too fast. Or do. I’m an engineer, not a doctor.');
    g.pose('player', null);
    await g.say('lyra', 'Where… is this? My head feels so light.');
    await g.say('tam', 'That’s because I pried this off it.');
    g.sfx('clink');
    await g.say('tam', 'A leash-crown. Imperial make. Nasty little gears. Whoever wore it did exactly what they were told.');
    await g.say('lyra', 'I remember fire. People running. Did I… do that?');
    await g.say('tam', 'The crown did that. I’m Tamsin, by the way. Inventor. Liberator of rare mechanisms.');
    await g.say('lyra', 'A thief?');
    await g.say('tam', 'Treasure engineer! And you are?');
    await g.say('lyra', 'Lyra. Only Lyra. Everything before that is snow.');
    await g.say('tam', 'Then Lyra’s a fine place to start. I promise nobody puts that thing on you again.');
    g.music('jubilee');
    await g.card(...CHAPTERS[ST.WAKE]);
    await g.say('tam', 'You picked a good night to wake up. It’s the Millennial Jubilee! A thousand years since the war ended.');
    await g.say('tam', 'And yours truly is unveiling the Farstep: a door from here to there with nothing in between. Mostly safe. Sixty percent safe.');
    await g.say('tam', 'Have a look around the fair. Meet me in the plaza when you’re ready.');
    g.give('tonic', 2);
    await g.walk('tam', 24, 24, 110);
    g.remove('tam');
    g.stage(ST.FAIR);
    g.tip('talk');
  },
  async fair(g) {
    g.actor('tam', 'tam', 28, 25, 0);
    await g.walk('player', 26.5, 26.5);
    g.face('player', 3); g.face('tam', 2);
    await g.say('tam', 'Ladies, gentlemen, assorted uncles! Behold the Farstep! Who wants to be first through the—');
    g.music(null); g.sfx('laugh');
    g.emote('tam', '!'); g.emote('player', '!');
    await g.say('rictus', 'Fwee hee hee! Oh, don’t stop the music on MY account.');
    g.music('rictus');
    g.actor('rictus', 'rictus', 28, 36, 1); g.actor('t1', 'trooper', 26, 37, 1); g.actor('t2', 'trooper', 30, 37, 1);
    g.cam(28, 29, 1);
    await Promise.all([g.walk('rictus', 28, 30), g.walk('t1', 25.5, 30.5), g.walk('t2', 30.5, 30.5)]);
    g.face('player', 0); g.face('tam', 0);
    await g.say('rictus', 'Snow. In my slippers. Do you know what snow does to silk? I shall have this entire town set on fire just to dry them.');
    await g.say('tam', 'Maestro Rictus. The Emperor’s court conductor.');
    await g.say('rictus', 'And there she is! My favourite instrument, wandered off without her sheet music. Come along, Lyra. The orchestra misses you.');
    await g.say('lyra', 'I don’t know you.');
    await g.say('rictus', 'No? How delicious. I was there when they screwed the crown in. You screamed in B flat.');
    await g.say('tam', 'She’s not going anywhere with you, greasepaint.');
    await g.say('rictus', 'A heckler! Troopers, remove her. Remove several of her.');
    g.join('tam', true);
    g.remove('tam');
    g.cam(null);
    await g.fight('f1');
    g.remove('t1'); g.remove('t2');
    await g.say('rictus', 'Ugh. Amateurs. Bring out the PERCUSSION!');
    g.shake(0.6); g.sfx('stomp');
    g.actor('mech', 'm:b_strider', 28, 33, 3);
    await g.wait(0.6);
    await g.say('tam', 'That’s a Siege Strider. When its cannon starts glowing, hit it with lightning or a combo to break the charge!');
    await g.fight('b1');
    g.remove('mech');
    g.music('rictus');
    await g.say('rictus', 'My beautiful Strider! Do you have any idea what those cost? I’ll dock it from an orphanage.');
    await g.say('tam', 'More of them on the south road. Lyra, the Farstep! Now!');
    await g.walk('player', 26.6, 23.6, 120);
    g.sfx('charge'); g.glow(28, 22, '#60e0ff', 2);
    await g.say('lyra', 'Tamsin… my locket. It’s singing.');
    await g.say('tam', 'Lockets don’t sing. Lockets are famously— oh no.');
    g.sfx('portal'); g.shake(0.7);
    await g.portal(27, 23);
    await g.say('rictus', 'A door in TIME? Wait for me! I never miss a premiere!');
    g.stage(ST.VALE);
    await g.timewarp('vale', 'start');
    await SCENES.vale(g);
  },

  // ============ II
  async vale(g) {
    g.pose('player', 'kneel');
    await g.wait(0.5); g.pose('player', null);
    await g.card(...CHAPTERS[ST.VALE]);
    await g.say('tam', 'Okay. That was not the other platform. That was not even the same climate.');
    await g.say('lyra', 'The air smells of cut grass. And look, that ridge. It’s the same mountain.');
    await g.say('tam', 'Same valley, different… when? The Farstep must have thrown us backward. Centuries backward!');
    await g.say('tam', 'If I’m right, that’s Aldermoor. The kingdom that stood here six hundred years ago.');
    await g.say('lyra', 'Then we find out why the locket brought us here.');
  },
  async meetBram(g) {
    g.actor('i1', 'm:imp', 27, 40.5, 0); g.actor('i2', 'm:imp', 31.5, 41, 2); g.actor('i3', 'm:shroom', 29, 40, 0);
    g.emote('player', '!');
    await g.say('tam', 'Imps! And they’ve brought a mushroom. I hate it when they bring a mushroom.');
    g.music('hero');
    await g.say('voice', 'Stand fast, travellers!');
    g.actor('bram', 'bram', 36, 42, 2);
    await g.jump('bram', 30.5, 42.5);
    g.shake(0.4); g.sfx('slam');
    await g.say('bram', 'Foul things of the mire, you trespass on the King’s road. Have at you!');
    await g.say('tam', 'Is that… a frog? In a cape?');
    await g.say('bram', 'A KNIGHT, madam. The frog is incidental.');
    g.join('bram', true); g.remove('bram');
    for (const i of ['i1', 'i2', 'i3']) g.remove(i);
    await g.fight('v1');
    g.music('vale');
    await g.say('bram', 'Well struck. I am Sir Bram of Aldermoor, once captain of this realm’s guard.');
    await g.say('lyra', 'Once?');
    await g.say('bram', 'Ten years past, the Dusk Regent came against us. My brother-in-arms, Sir Corin, fell to his scythe. I was spared, and shaped into this, as a jest.');
    await g.say('bram', 'Now the river runs black and the lower ward sickens. The court names it the Regent’s work. Yet I saw soldiers in strange iron wading upstream, led by a laughing man in motley.');
    await g.say('tam', 'Rictus! He jumped in right after us.');
    await g.say('bram', 'He has been here a full month.');
    await g.say('tam', 'A month? Time is slippery. I really need to write that down.');
    await g.say('lyra', 'Then let us help you, Sir Bram.');
    await g.say('bram', 'You have my blade, Lady Lyra. For what a frog’s oath is worth.');
    g.stage(ST.BRAM);
    g.tip('party');
  },
  async ford(g) {
    await g.walk('player', 28.5, 41.5); g.face('player', 1);
    g.music('inkwell');
    g.actor('ink', 'm:b_inkwell', 28.5, 36.5, 3);
    g.splash(28.5, 36.5); g.sfx('splash'); g.shake(0.3);
    await g.cam(28.5, 37, 0.6);
    await g.say('inkwell', 'HALT! None cross the Inkwell Memorial Bridge without paying tribute to its devastatingly handsome proprietor!');
    await g.say('bram', 'That bridge was built by my grandfather.');
    await g.say('inkwell', 'And improved immeasurably by my standing on it. The giggling fellow pays me in pearls to guard this crossing.');
    await g.say('tam', 'You’re working for Rictus? He’ll poison you too, calamari.');
    await g.say('inkwell', 'CALAMARI?! I am a COUNT! My monocle alone is worth more than your bloodline! En garde!');
    g.cam(null);
    await g.fight('b2');
    g.music('inkwell');
    await g.say('inkwell', 'This is an outrage! I shall write a memoir! You will all be portrayed VERY unflatteringly!');
    g.splash(28.5, 36.5); g.sfx('splash'); g.remove('ink');
    g.music('vale');
    await g.say('bram', 'I suspect we have not seen the last of him.');
    g.give('rime');
    await g.say('lyra', 'Something was left in the silt. A shard, cold as starlight. There’s someone inside it.');
    await g.say('tam', 'An Aeon? Like in the old stories?');
    await g.say('lyra', 'Nivara. She wants to lend us her strength.');
    g.tip('aeon');
    g.stage(ST.FORD);
  },
  async sluice(g) {
    await g.walk('player', 52.5, 23); g.face('player', 3);
    g.actor('rictus', 'rictus', 56.5, 24.5, 2); g.actor('isolde', 'isolde', 54.5, 25.5, 3); g.actor('eng', 'm:b_engine', 60, 31.5, 2);
    await g.cam(56, 26, 1);
    g.music('rictus');
    await g.say('rictus', 'One turn of the wheel, General, and the whole kingdom goes quiet. Think of it! No more off-key peasants!');
    await g.say('isolde', 'There are children in that valley, Rictus. We came through the rift to retrieve one fugitive, not to murder history.');
    await g.say('rictus', 'History, mystery, blistery. Open the sluice.');
    await g.say('isolde', 'No.');
    await g.say('rictus', '…I’m sorry, the orchestra missed its cue. What?');
    g.face('isolde', 3); g.pose('isolde', 'ready');
    await g.say('isolde', 'I said no. I have burned enough villages for that throne.');
    await g.say('rictus', 'Treason! From our ice-cold General Isolde! Oh, this IS a good second act.');
    g.face('rictus', 2);
    await g.say('rictus', 'And here’s the chorus. Too late for the first verse, I’m afraid. I emptied a cask into the lower wells at sunrise.');
    g.music('sorrow');
    await g.say('bram', 'The lower wells… Mira’s hospice draws from them.');
    await g.say('rictus', 'Mira? The little healer who took in a talking frog? She drank first, to prove the water was safe. So dedicated! So brief!');
    g.emote('bram', '…');
    await g.say('bram', '……');
    await g.say('bram', 'When every door in Aldermoor was shut to me, she opened hers.');
    await g.say('rictus', 'And now she’s shut. Poetically symmetrical! Engine, be a dear and mulch them.');
    g.sfx('laugh'); g.puff('rictus'); g.remove('rictus');
    await g.say('isolde', 'You three. Hate me later. Right now, help me tear that thing apart.');
    g.join('isolde');
    g.remove('isolde'); g.remove('eng'); g.cam(null);
    await g.fight('b3');
    g.stage(ST.SLUICE);
    await SCENES.afterEngine(g);
  },
  async afterEngine(g) {
    g.music('sorrow');
    await g.say('isolde', 'I am Isolde Varn, general of the Kessarine Empire. Former general, I expect.');
    await g.say('tam', 'The Iron Diva herself. You led the siege of Kaldra.');
    await g.say('isolde', 'I did. I won’t ask you to trust me.');
    await g.say('lyra', 'They put something inside you too. I can hear it. The same song that’s in me.');
    await g.say('isolde', 'Aeon essence, forced in when I was a child. Rictus was the first of us. It broke him. Some days I think it only cracked me.');
    await g.say('lyra', 'You said no to him. That is enough for today.');
    g.give('ember');
    await g.say('isolde', 'Then take this. Pyrrha’s shard. I stole it from his laboratory on my way out.');
    await g.say('bram', 'The engine is dead, but its venom seeps into the spring. Left alone it will sour this land for ages.');
    const c = await g.choose('bram', 'My order’s oath-stone could cleanse it. It is the last relic of Sir Corin I carry.', ['Lay Corin’s stone in the spring', 'Keep the stone. Corin would understand']);
    if (c === 0) {
      flag(g.s, 'clean'); g.sfx('chime'); g.glow(57, 29, '#80d0ff', 2);
      await g.say('bram', 'Rest now, brother. Guard these waters better than I guarded you.');
      await g.narrate(['The spring runs clear. Far downstream, and far ahead in time, something begins to heal.']);
    } else {
      await g.say('bram', '…Forgive me. I am not yet ready to let him go.');
      g.give('aegis');
    }
    g.stage(ST.ASH);
    await g.refresh();
    await g.say('tam', 'Rictus tore another rift on his way out. It’s collapsing! If we’re following, it’s now!');
    await g.say('bram', 'I will see Mira avenged, in whatever age he hides.');
    g.sfx('portal'); await g.portal(56, 25);
    await g.timewarp('ash', 'start');
    await SCENES.ashArrive(g);
  },

  // ============ III
  async ashArrive(g) {
    await g.card(...CHAPTERS[ST.ASH]);
    await g.say('isolde', 'What burned here?');
    await g.say('bram', 'That ruin on the hill. Those are Aldermoor’s towers.');
    await g.say('tam', 'This isn’t the past.');
    if (has(g.s, 'clean')) await g.say('lyra', 'But look at the river. Even here, the water is clear.');
    else await g.say('lyra', 'The river… it’s the same poison. It never left.');
    await g.say('tam', 'There’s a light in that dome. Come on.');
  },
  async meetHob(g) {
    await g.say('edda', 'Travellers? With clean clothes? You must have come from very far away.');
    await g.say('tam', 'What year is this?');
    await g.say('edda', 'Twenty-three hundred, near enough. We stopped counting carefully after the sky fell.');
    await g.say('edda', 'If you want to know more, ask the old monk. He’s lain by the terminal longer than any of us have lived.');
    g.actor('hob', 'hob', 20, 35, 0); g.pose('hob', 'kneel');
    await g.cam(20, 34, 0.8);
    await g.say('tam', 'An automaton! Kessarine chassis, but somebody’s rebuilt him with prayer beads. Hand me that spanner.');
    for (let i = 0; i < 3; i++) { g.sfx('clink'); g.emote('hob', '♪'); await g.wait(0.35); }
    g.pose('hob', null); g.sfx('charge');
    await g.say('hob', '…Good morning. I am Hob. Forgive me, I appear to have been meditating for three hundred years.');
    await g.say('hob', 'Are you injured? I was built to break walls. I later trained at a monastery to mend them. I am proficient at both.');
    await g.say('lyra', 'You were made to be a weapon. Like me.');
    await g.say('hob', 'Then you know the first lesson, friend. What we were made for is only the first page.');
    g.join('hob'); g.remove('hob'); g.cam(null);
    g.give('storm');
    await g.say('hob', 'The brothers entrusted this shard to me. I believe it has been waiting for you.');
    g.stage(ST.HOB);
    g.tip('swap');
  },
  async truth(g) {
    g.music(null);
    await g.say('hob', 'This terminal holds the last broadcast of the old world. Brace yourselves.');
    g.sfx('charge');
    await g.fade(1, 0.6);
    await g.vision('doom');
    await g.say('rec', 'Midwinter. Year 1000. The night of the Jubilee.');
    await g.say('rec', 'At the stroke of midnight the ground beneath the capital opened, and the Hollow Star rose.');
    await g.say('rec', 'A single figure stood laughing at its heart, conducting the fire. By dawn, the world was cinders.');
    await g.endVision();
    await g.say('tam', 'Midwinter. That’s TONIGHT. Our tonight!');
    await g.say('isolde', 'The Hollow Star. Erebon. The thing that fell from the sky before history. Every scrap of magic the Empire mines leaks from its body.');
    await g.say('lyra', 'And Rictus means to take its heart.');
    await g.say('bram', 'So this is the future. Our failure, written in ash.');
    const c = await g.choose('lyra', 'Everyone is looking at you.', ['“Then we rewrite it.”', '“I won’t let this happen.”']);
    g.music('hero');
    await g.say('lyra', c === 0 ? 'This is only one draft. We have seen the ending early. Now we go back and rewrite it.' : 'I don’t remember who I was. But I know I won’t let this happen.');
    await g.say('hob', 'A rift flickers on the northern rail. Be warned: the Mourning Express still runs that line, carrying the restless dead.');
    await g.say('hob', 'I have long wished to suplex it.');
    await g.say('tam', 'You want to suplex. A train.');
    await g.say('hob', 'It is a spiritual matter.');
    g.stage(ST.TRUTH);
  },
  async train(g) {
    g.sfx('whistle'); g.shake(0.5);
    g.actor('train', 'm:b_train', 8, 19.6, 3);
    await g.cam(24, 19, 0.5);
    await g.walk('train', 22, 19.6, 220);
    g.shake(0.5); g.sfx('slam');
    await g.say('hob', 'All aboard. Or rather, all up, over, and down.');
    if (!g.s.party.includes(4)) { g.force('hob'); await g.say('hob', 'Please. Allow me this one.'); }
    g.cam(null);
    await g.fight('b4');
    g.remove('train');
    if (has(g.s, 'suplex')) await g.say('tam', 'He did it. He actually suplexed a locomotive. I’m putting that in my memoirs.');
    else await g.say('hob', 'A pity. I never did get a proper grip on it.');
    g.stage(ST.STILL);
    g.sfx('portal'); await g.portal(28, 20);
    await g.timewarp('still', 'start');
    await g.card(...CHAPTERS[ST.STILL]);
    await g.say('isolde', 'A platform in the middle of nothing. And someone has left a lamp on.');
  },

  // ============ STILL HOUR
  async wick(g) {
    const s = g.s;
    if (s.stage === ST.STILL) {
      await g.say('wick', 'Ah, five at once. When too many souls crowd one rift, they spill out here.');
      await g.say('wick', 'Welcome to the Still Hour, where every moment leans against every other. Call me Wick.');
      await g.say('lyra', 'You knew we were coming.');
      await g.say('wick', 'I know a great many things too late. That is the curse of clocks.');
      await g.say('wick', 'Erebon fell upon this world in the dawn of ages. It drinks life and sweats magic. Tonight, in your year, the laughing man will wake it.');
      await g.say('tam', 'So how do we stop a star?');
      await g.say('wick', 'By going where it first was fed. But that age is shut to walking feet. You will need a ship that sails the hours. The Halcyon would do.');
      await g.say('isolde', 'The Halcyon belongs to Captain Vance, the sky-pirate. And Vance has sworn to abduct the diva Rosalind from the Opera Vesperine. Tonight.');
      await g.say('tam', '…Isolde. Has anyone ever told you that you look exactly like—');
      await g.say('isolde', 'No.');
      await g.say('tam', 'I’m just saying—');
      await g.say('isolde', 'Absolutely not.');
      await g.say('wick', 'Heh. The gates around this platform lead across the ages. Rest here whenever you wish.');
      await g.say('wick', 'And that bell to the south-east? Ring it, and you may challenge Erebon at once. I would not. But the choice of when to end a story is yours.');
      g.give('plume', 2);
      g.stage(ST.OPERA);
      g.tip('gates');
      return;
    }
    if (s.stage === ST.GATHER) {
      if (!has(s, 'wickGift')) {
        flag(s, 'wickGift');
        await g.say('wick', 'So the hour came, and broke.');
        await g.say('isolde', 'Where are the others? Where is Lyra?');
        await g.say('wick', 'Scattered across the ages like sparks. Tamsin in the ashes of 2300. The knight in his own twilight. The monk among the shards of Ilios.');
        await g.say('wick', 'And Lyra stands in the instant she was lost, at the shrine where your story began. Take this ember. It may be enough to call her back.');
        g.give('dusk');
        await g.say('wick', 'Nocturne’s shard. Her brother left it in my keeping, long ago.');
        await g.say('wick', 'The northern arch now opens on Rictus’s Spire. You may climb it whenever you dare. Go alone, and the song will be shorter.');
        return;
      }
      const n = gathered(s);
      if (n === 4) return g.say('wick', 'Five voices. I had forgotten what a full chord sounds like. Go on, then. Finish it.');
      return g.say('wick', `${['', 'One has', 'Two have', 'Three have'][n] || 'None have'} returned. The arch to the Spire stands open regardless. I leave the arithmetic of courage to you.`);
    }
    if (s.stage >= ST.SPIRE) return g.say('wick', 'The Last Hour waits at the top of the Spire. Mind the stairs.');
    const lines = ['Gates remember where you have been. They are sentimental that way.', 'Through the northern arch drifts an Echo of Erebon. Other travellers fight it too. Strike together.', 'I once had students. Three of them built ships, one built clocks, and one built a better kettle. I miss the kettle.'];
    await g.say('wick', lines[(s.secs >> 3) % 3]);
  },
  async bell(g) {
    if (g.s.stage >= ST.GATHER) return g.say('wick', 'That road is closed from here now. The northern arch leads to the Spire.');
    const c = await g.choose(null, 'The Bell of the Last Hour. Ring it to challenge Erebon now, before the story is done?', ['Not yet', 'Ring the bell']);
    if (c !== 1) return;
    g.sfx('bell'); await g.wait(1.2);
    await g.say('wick', 'So soon? Well. Every ending is an ending.');
    await g.fight('early');
    await g.ending(has(g.s, 'cat') && g.s.stage < ST.SKY ? 4 : 0);
  },
  async rift(g) {
    if (g.s.stage === ST.GATHER || g.s.stage === ST.SPIRE) {
      const n = gathered(g.s);
      const opts = n === 4 || g.s.stage === ST.SPIRE ? ['Climb the Spire', 'Battle the Echo of Erebon (co-op raid)', 'Stay'] : ['Climb the Spire now, without everyone', 'Battle the Echo of Erebon (co-op raid)', 'Stay'];
      const c = await g.choose(null, 'Beyond the arch, Rictus’s Spire claws at the sky.', opts);
      if (c === 0) {
        if (g.s.stage === ST.GATHER) { g.stage(ST.SPIRE); await g.timewarp('spire', 'start'); await SCENES.spire(g); }
        else await g.timewarp('spire', 'start');
      } else if (c === 1) await g.raid();
      return;
    }
    const c = await g.choose(null, 'An Echo of the Hollow Star stirs beyond the arch. Travellers from other timelines fight it at your side.', ['Join the raid', 'Not now']);
    if (c === 0) await g.raid();
  },

  // ============ IV OPERA
  async opera(g) {
    await g.card(...CHAPTERS[ST.OPERA]);
    g.actor('imp', 'noble', 22, 40, 0);
    await g.walk('player', 22, 42); g.face('player', 1);
    await g.say('imp', 'Ruined! Ruined! Rosalind has locked herself in the cellar and this pirate Vance will be here at the second act!');
    g.face('imp', 0); g.emote('imp', '!');
    await g.say('imp', 'That profile! That frost! Madame, have you ever considered a career on the stage? In the next four minutes?');
    g.actor('isolde', 'isolde', 23.5, 42, 1);
    await g.say('isolde', 'I am a soldier.');
    await g.say('imp', 'So is the heroine! Act two: the general’s daughter waits for her beloved to return from a war across the sea. Here is the libretto.');
    await quip(g, { tam: 'We need that airship, Isolde.', bram: 'A true knight walks any stage duty demands.', hob: 'I find courage and stage fright share a pulse.' });
    await g.say('isolde', '…Give me the libretto.');
    await g.say('imp', 'Memorise these lines! “Oath upon the water, carry him home.” Then: “Though the years turn to winter, my lantern stays lit.” And at the last: “If time should part us, I will cross it.”');
    await g.say('imp', 'Walk up the aisle and onto the stage when you are ready. And project!');
    g.remove('imp'); g.remove('isolde');
    g.force('isolde');
    g.stage(ST.ARIA);
  },
  async aria(g) {
    await g.fade(1, 0.8);
    g.solo('isolde', 22, 16);
    g.lights(0.45);
    await g.cam(22, 14.5, 0);
    g.music('aria');
    await g.fade(0, 1.5);
    await g.narrate(['“The Far Shore.” Act the Second.']);
    await g.say('isolde', '(Breathe. It is only another battlefield. With better lighting.)');
    const verses = [
      ['aria1', 'The tide goes out, my love, and takes your sail…', ['Oath upon the water, carry him home.', 'Oats upon the water, carry his comb.', 'Surrender the fortress or be destroyed.'], 0],
      ['aria2', 'The war drums fade beyond the western shore…', ['Though the gears need a spanner, my lantern’s a kit.', 'Though the years turn to winter, my lantern stays lit.', 'Though I skipped all rehearsal, please clap a bit.'], 1],
      ['aria3', 'And should the stars grow old before you come…', ['If time should part us, I’ll just take a loss.', 'If guards should spot us, kindly toss the boss.', 'If time should part us, I will cross it.'], 2],
    ];
    let score = 0;
    const spots = [[19, 15], [25, 15], [21, 15.5]];
    for (let i = 0; i < 3; i++) {
      await g.walk('player', spots[i][0], spots[i][1], 40);
      g.face('player', 0);
      const [f, lead, opts, right] = verses[i];
      if (i === 2) { g.actor('tenor', 'tenor', 32, 15.5, 2); await g.walk('tenor', 23.5, 15.5, 60); g.face('player', 3); await g.say('tenor', 'My lady! No sea, no century, could hold me from this shore!'); }
      const c = await g.choose('isolde', `♪ ${lead}`, opts.map(o => '♪ ' + o));
      if (c === right) { score++; flag(g.s, f); g.pose('player', 'cheer'); g.petals(); g.sfx('chime'); await g.say('isolde', `♪ ${opts[right]} ♪`); g.pose('player', null); }
      else { flag(g.s, f, false); g.sfx('buzz'); g.emote('player', '…'); await g.say('isolde', `♪ ${opts[c]} ♪`); await g.say('imp', '(From the wings.) That is NOT in the libretto!'); }
    }
    if (score === 3) { flag(g.s, 'perfectAria'); g.sfx('applause'); await g.narrate(['For one held breath the house is silent. Then it rises as one.']); }
    else if (score > 0) { g.sfx('applause'); await g.narrate(['Warm, if slightly puzzled, applause.']); }
    else await g.narrate(['A single cough echoes through the Opera Vesperine. Somewhere, a tomato is weighed in the hand.']);
    await g.say('isolde', '(Why did that feel less like a part, and more like a promise?)');
    g.music('inkwell'); g.shake(0.3);
    await g.say('inkwell', 'BORING! Derivative! Where is the spectacle? Where, above all, am I?');
    await g.say('tenor', 'Is… is that in this version?');
    await g.say('inkwell', 'I loosened every sandbag in the flies! In five minutes the chandelier drops, and the reviews will be MURDEROUS!');
    g.lights(1); g.remove('tenor'); g.solo(null); g.cam(null);
    if (score === 3) g.give('ribbon'); else if (score > 0) g.give('ether', 2); else g.give('glove');
    g.stage(ST.RAFTERS);
    await quip(g, { tam: 'He’s in the east wing! After him!', lyra: 'The east wing. Quickly!', bram: 'To the east wing!', hob: 'East. Briskly.' });
  },
  async rafters(g) {
    g.actor('ink', 'm:b_inkwell', 36, 17, 2);
    await g.say('inkwell', 'You again! Have you been following my tour?');
    await g.say('isolde', 'You interrupted my aria.');
    await g.say('inkwell', 'I ELEVATED your aria. Nobody remembers the soprano. They remember the octopus!');
    await g.fight('b5');
    g.music('inkwell');
    await g.say('inkwell', 'Mummy always said I should have gone into accountancy. Curse you! Curse the arts!');
    g.puff('ink'); g.remove('ink'); g.sfx('splash');
    g.music(null); await g.wait(0.5); g.sfx('laugh');
    g.stage(ST.MAESTRO);
    await g.say('rictus', 'Brav-O! Brav-issimo! I wept. Mostly at the costumes.');
    await quip(g, { lyra: 'He’s on the stage.', tam: 'Center stage. Of course he’s center stage.', bram: 'The fiend stands upon the stage.' });
  },
  async maestro(g) {
    await g.walk('player', 25, 18); g.face('player', 2);
    g.actor('rictus', 'rictus', 18, 18, 3);
    g.music('rictus');
    await g.cam(21.5, 17, 0.8);
    await g.say('rictus', 'Do you know why I adore the opera? Everyone dies in the end, and the audience CLAPS.');
    await g.say('isolde', 'Why, Rictus? Why burn the world that made you?');
    await g.say('rictus', 'Because it hums, General. Day and night. Hope, love, Tuesday. Such a tedious little tune. I am going to rest my hands on the keys until it stops.');
    await quip(g, { lyra: 'You’ll have to get through us.', bram: 'You will answer for Mira, butcher.' });
    await g.say('rictus', 'Then let’s rehearse!');
    g.cam(null);
    await g.fight('b6');
    g.music('rictus');
    await g.say('rictus', 'Hah! Spirited! Save some of that for the finale. I have a star to wake and a queen to flatter. Ta-ta!');
    g.sfx('portal'); g.puff('rictus'); g.remove('rictus');
    g.music('hero');
    g.actor('vance', 'vance', 22, 12, 0);
    await g.jump('vance', 21.5, 16.5);
    g.face('player', 2);
    await g.say('vance', 'Captain Sorrel Vance, at your service. I came to steal a diva and found a revolution. Much better bargain.');
    await g.say('isolde', 'We need the Halcyon, Captain.');
    await g.say('vance', has(g.s, 'perfectAria') ? 'After a performance like that? Madame, I’d fly you into the sun. The Halcyon is yours.' : 'A woman who fights like that can borrow anything I own. Except my comb.');
    await quip(g, { tam: 'Give me an hour with her engines and she’ll sail through next week.' });
    await g.say('vance', 'Try not to scratch the paint. Actually, scratch it. Adds character.');
    g.give('hourglass');
    g.stage(ST.SKY);
    await g.fade(1, 1);
    await g.flight();
    await g.timewarp('sky', 'start');
    await SCENES.skyArrive(g);
  },

  // ============ V ILIOS
  async skyArrive(g) {
    await g.card(...CHAPTERS[ST.SKY]);
    await g.say('hob', 'We stand above the clouds, twelve thousand years before the first of us was born.');
    await g.say('lyra', 'I know this place.');
    g.emote('player', '!');
    await g.say('lyra', 'The bells. The smell of the wind. I grew up here.');
    await g.say('tam', 'Grew up here? Lyra, “here” is older than pottery.');
    await g.say('lyra', 'There was a garden on the western isle. My mother used to sing there.');
  },
  async memory(g) {
    await g.walk('player', 14, 37.5); g.face('player', 1);
    g.music('sorrow');
    g.glow(13, 35, '#ffe0a0', 3); g.sfx('chime');
    g.actor('aur', 'a:aurenne', 13, 35.5, 0); g.alpha('aur', 0.75);
    await g.cam(13.5, 34, 1);
    await g.say('aurenne', 'If you are hearing this, little ember, then the long winter has passed and you have found your way home.');
    await g.say('lyra', 'Mother…');
    await g.say('aurenne', 'I am Aurenne. I was mortal once, before Queen Solenne bound the Hollow Star beneath Ilios and remade her people into Aeons to drink its power.');
    await g.say('aurenne', 'You and your brother Cael were born of both worlds. When the Queen comes for you, I will send you forward along the river of years, beyond her reach.');
    await g.say('aurenne', 'You will forget. I am sorry for that. Remember only this: you asked me once what love was. I told you it is the reason anyone reaches forward in the dark.');
    await g.vanish('aur');
    g.give('aurenne');
    await g.wait(0.6);
    await g.say('lyra', 'Cael. My little brother. He was holding my hand when the light took us. And then he wasn’t.');
    await quip(g, { bram: 'A brother lost to time, with a twin locket… I pray he found kinder hands than yours did.' });
    await g.say('isolde', 'Whatever waits up there, you won’t face it alone.');
    g.cam(null); g.music('sky');
    g.stage(ST.MEMORY);
  },
  async warden(g) {
    g.actor('war', 'm:b_warden', 30.5, 26, 3);
    g.shake(0.4); g.sfx('stomp');
    await g.say('queen', '(A voice like cold glass.) The lost ember returns, trailing dirt from lesser ages. Warden. Snuff them out.');
    await g.fight('b7');
    g.remove('war');
    g.stage(ST.THRONE);
    await g.say('lyra', 'Up the last stair. Stay close.');
  },
  async throne(g) {
    await g.walk('player', 30.5, 17.5); g.face('player', 1);
    g.actor('queen', 'queen', 30.5, 14.2, 0);
    g.actor('cael', 'cael', 34, 15, 2);
    g.music('tension');
    await g.cam(30.5, 14.5, 1);
    await g.say('queen', 'Aurenne’s daughter. You have her stubborn chin. Kneel, and watch Ilios ascend to eternity.');
    await g.say('bram', 'YOU. The one beside the throne. I would know that scythe in any age!');
    await g.say('regent', 'Still croaking, little knight?');
    await g.say('lyra', 'That locket on his neck. It’s the twin of mine. …Cael?');
    g.emote('cael', '!');
    await g.say('cael', 'Don’t. Don’t say that name here.');
    await g.say('cael', 'I have searched my whole life for you. I raised armies of the dusk for one purpose: to call Erebon up and kill it. Get out of my way before you die with it.');
    await g.say('bram', 'For Corin. For Aldermoor. Draw, Regent!');
    g.cam(null);
    await g.fight('b8');
    // the sundering
    g.music('tension');
    await g.cam(30.5, 12.5, 0.6);
    await g.say('queen', 'Enough bickering. Erebon! Wake and feed me!');
    g.shake(1); g.sfx('roar'); g.tint('#ff3010', 0.35);
    g.actor('ere', 'm:b_shell', 30.5, 13.4, 3); g.alpha('ere', 0.9); g.lift('ere', 14); g.scale('ere', 0.62);
    await g.flash('#ff6030', 0.8);
    await g.say('cael', 'At last! Die, devourer!');
    g.pose('cael', 'cast'); g.sfx('bolt'); await g.flash('#a080ff', 0.4);
    g.shake(0.8); g.pose('cael', 'kneel');
    await g.say('cael', 'Impossible… All those years, and it doesn’t even notice me?');
    g.sfx('laugh'); g.music('rictus');
    g.actor('rictus', 'rictus', 26.5, 15, 3); g.puff('rictus');
    await g.say('rictus', 'Lovely speech, Your Majesty. Terrible blocking. Allow me!');
    await g.say('queen', 'Prophet? What are you—');
    g.sfx('shatter'); g.shake(1); await g.flash('#ffffff', 0.7);
    g.remove('queen');
    await g.say('rictus', 'One cracked shell and one piping-hot heart! Fwee hee hee! Oh, it TICKLES!');
    g.glow(26.5, 14, '#ff40a0', 3);
    await g.say('isolde', 'He’s taking its power for himself. The whole sky is coming apart!');
    g.music('sorrow'); g.tint('#400818', 0.4);
    await g.say('tam', 'The Halcyon can’t lift in this! We need a gate, now!');
    g.actor('lyra2', 'lyra', 30.5, 16.5, 1);
    g.hideHero('lyra');
    await g.say('lyra', 'I can open one. Mother’s light is still in me.');
    await g.say('cael', 'Lyra, no. Holding a gate in this storm will tear you out of time!');
    g.face('lyra2', 0);
    await g.say('lyra', 'Tamsin. You kept your promise. Sir Bram, Isolde, Hob… thank you for walking with me.');
    await g.say('lyra', 'I think I understand now, what Mother meant.');
    g.pose('lyra2', 'cast'); g.sfx('portal'); g.glow(30.5, 16, '#fff0c0', 4);
    await g.say('tam', 'LYRA!');
    await g.say('lyra', 'Live. Find each other. That’s my only wish.');
    g.sfx('shatter');
    await g.fade(1, 2.5, '#ffffff');
    g.tint(null); g.music(null);
    await g.wait(1.5);
    await g.narrate(['On that day, the sky fell.', 'The seas changed their shape. The forests burned where they stood.', 'And a laughing god built himself a throne from the pieces.']);
    setRoster(g.s, ['isolde']);
    g.stage(ST.RUIN);
    await g.warp('ruin', 'south');
    await SCENES.ruin(g);
  },

  // ============ VI
  async ruin(g) {
    g.pose('player', 'kneel');
    g.music('ruin');
    await g.fade(0, 2.5, '#ffffff');
    await g.narrate(['One year later.']);
    await g.card(...CHAPTERS[ST.RUIN]);
    g.pose('player', null);
    await g.say('isolde', 'Ash on the wind. Every morning, the same red sky.');
    await g.say('isolde', 'A year since Ilios. A year of searching these wastes alone.');
    await g.say('isolde', 'Some mornings I wonder why I keep walking. …Then I hear her voice again. “Find each other.”');
    await g.say('isolde', 'So. One more mile.');
    flag(g.s, 'lore3');
  },
  async ruinPlaza(g) {
    g.actor('rv', 'm:revenant', 27, 24, 0);
    await g.say('edda2', 'Stay back! It’s coming through the square!');
    await g.say('isolde', 'Get behind me.');
    g.remove('rv');
    await g.fight('r1');
    g.music('ruin');
    if (has(g.s, 'purse') || has(g.s, 'cat')) {
      await g.say('pip', has(g.s, 'cat') ? 'You’re one of the ones who found Biscuit at the Jubilee! I never forgot. Here, Grandmother kept this for you.' : 'Grandmother said a stranger once returned her purse at the Jubilee. She left this for anyone from that night.');
      g.give('bell');
    } else { await g.say('edda2', 'Thank you, stranger. Take this. It’s all we can spare.'); g.give('hi', 2); }
    await g.say('edda2', 'There’s a strange light hanging over the old plaza. Like a door left ajar.');
    g.stage(ST.GATHER);
    g.sfx('portal'); await g.portal(28, 23);
    await g.say('isolde', 'A rift. Wick… if you’re still out there, I could use a little of that unhelpful wisdom.');
    await g.timewarp('still', 'start');
    await g.walk('player', 22.5, 18.5);
    await SCENES.wick(g);
  },
  async gotTam(g) {
    g.music('sorrow');
    await g.say('tam', 'Don’t touch that! The calibration is— Isolde?!');
    await g.say('isolde', 'Tamsin. You’re alive.');
    await g.say('tam', 'Alive and busy. I’ve rebuilt the Farstep. Look, I can tune it to any second. Any second at all.');
    await g.say('tam', 'My teacher, Odo. The night his boiler burst, I was supposed to check the valve. I was off picking pockets at the fair instead.');
    await g.say('tam', 'I can go back. I can fix it. I can fix HIM.');
    g.actor('odo', 'odo', 38.5, 30.5, 2); g.alpha('odo', 0.6); g.glow(38.5, 29, '#80c0ff', 2);
    await g.say('odo', '…Tam? Is that you, sprout? You’ve got soot on your nose.');
    await g.say('tam', 'Odo! Hold on, I’m coming back for you, I just need—');
    await g.say('odo', 'Hush. Was it the valve? I built that boiler, girl. Knew it was cracked for a month. That was never your weight to carry.');
    await g.say('odo', 'Stop digging through yesterday for me. Go build somebody a tomorrow.');
    await g.vanish('odo');
    await g.say('tam', '…You stubborn old goat.');
    g.shake(0.5); g.sfx('stomp');
    await g.say('isolde', 'The rift-light drew scavengers. Later, for tears?');
    await g.say('tam', 'Later for tears. Now for hitting things.');
    flag(g.s, 'gotTam'); flag(g.s, 'odo');
    g.join('tam');
    await g.fight('q_tam');
    g.give('bangle');
    await g.say('tam', 'Odo’s old bangle. Okay. Let’s go and get Lyra back.');
    await afterGather(g);
  },
  async gotBram(g) {
    g.music('tension');
    g.actor('cael', 'cael', 12, 20.5, 0);
    await g.say('bram', 'You stand upon his grave, Regent.');
    await g.say('cael', 'I came to see the man I killed. I find I cannot remember why it seemed necessary.');
    await g.say('bram', 'Then remember my blade instead!');
    await g.say('isolde', 'Bram! You don’t fight alone. Not today.');
    flag(g.s, 'gotBram');
    g.join('bram', false, true);
    g.remove('cael');
    await g.fight('q_bram');
    g.music('sorrow');
    g.actor('cael', 'cael', 12, 20.5, 0); g.pose('cael', 'kneel');
    g.actor('bram2', 'bram', 12, 23, 1); g.hideHero('bram'); g.pose('bram2', 'ready');
    await g.say('cael', 'Finish it, knight. It is what I would do.');
    await g.say('bram', 'For ten years I have dreamed of this stroke.');
    const c = await g.choose('bram', 'The blade trembles above the Dusk Regent.', ['Spare him', 'Strike him down']);
    if (c === 0) {
      flag(g.s, 'spared'); g.pose('bram2', null);
      await g.say('bram', 'No. Corin did not die so that I could become you. And Mira would never forgive the waste.');
      await g.say('bram', 'Live, Cael. Carry what you have done, and spend it fighting the thing that took your sister.');
      g.pose('cael', null);
      await g.say('cael', '…You are a better man than I, Sir Bram. In any shape.');
      g.sfx('chime'); await g.flash('#c0ffc0', 0.8);
      await g.say('cael', 'The curse was mine. I lift it. Though I suspect the shape was never the measure of you.');
      await g.say('bram', 'Keep the frog a while longer, sorcerer. I find I have grown into it. Besides, it unsettles my enemies.');
      await g.say('cael', 'When you face Rictus, look to the dark. I will be there.');
      g.give('crown');
    } else {
      flag(g.s, 'slew'); g.pose('bram2', 'strike'); g.sfx('crit'); await g.flash('#ff2020', 0.6);
      await g.say('cael', 'Lyra… I’m sorry I let go…');
      await g.vanish('cael');
      g.pose('bram2', 'kneel');
      await g.say('bram', 'It is done, Corin. …Why is the silence so loud?');
      g.give('locket');
    }
    if (c === 0) await g.vanish('cael');
    g.remove('bram2'); g.hideHero(null);
    await afterGather(g);
  },
  async gotHob(g) {
    g.music('sorrow');
    await g.say('hob', 'Friend. You came. I calculated the probability at four percent. I waited anyway.');
    await g.say('isolde', 'What are you doing out here in the wreck of heaven?');
    await g.say('hob', 'Keeping vigil. Beneath this rubble sleep the last Aeons. And something hungry circles them.');
    g.shake(0.6); g.sfx('roar');
    await g.say('hob', 'That would be the something.');
    flag(g.s, 'gotHob');
    g.join('hob', false, true);
    await g.fight('q_hob');
    g.music('vale');
    if (has(g.s, 'seed')) {
      flag(g.s, 'forest');
      await g.say('hob', 'Before we go on. The sapling you planted in Aldermoor. Left alone, the ash will choke it.');
      await g.say('hob', 'I am very patient, and I require no supper. Lend me to the past.');
      await g.fade(1, 1);
      await g.narrate(['Hob walked back into the year 400 with a watering can and a spade.', 'For six hundred years he pulled weeds, mended fences, and sang to the roots.', 'Forests rose around him. Children who had never heard of the war played in their shade.']);
      await g.fade(0, 1);
      await g.say('hob', 'It is done. I have returned by the long way round. You were gone, for me, rather a while. I missed you every day of it.');
      await g.say('isolde', 'Welcome home, Hob.');
      g.give('grove'); g.give('sprout');
    } else {
      await g.say('hob', 'One seed of the old gardens survived here. I will carry it until we find it soil.');
      g.give('grove');
    }
    await afterGather(g);
  },
  async gotLyra(g) {
    await g.walk('player', 20, 14); g.face('player', 1);
    await g.cam(20, 11, 1);
    g.actor('lyra2', 'lyra', 20, 12.3, 0); g.alpha('lyra2', 0.55); g.pose('lyra2', 'cast');
    await g.say('isolde', 'There she is. Frozen in the very second she let us go.');
    await quip(g, { tam: 'Hold on, Lyra. We’ve got you.', bram: 'My lady. Your knight is here.', hob: 'Come back to the morning, friend.' });
    g.shake(0.5); g.sfx('roar');
    await g.say('erebon', 'SHE IS THE HINGE. SHE IS MINE.');
    await g.say('isolde', 'She was never anyone’s. That was the whole point.');
    g.cam(null);
    if (g.s.party.length < 3) {
      await g.say('lyra', '…Isolde? I can hear you. Take my hand!');
      g.remove('lyra2'); g.join('lyra');
      await g.fight('q_lyra');
      g.music('sorrow');
      await g.say('isolde', '“If time should part us, I will cross it.” I think I was always singing that to all of you.');
      await g.say('lyra', 'I reached forward in the dark. And someone reached back.');
      g.music('hero'); flag(g.s, 'gotLyra'); g.lead('lyra');
      await g.say('lyra', 'I’m home.');
      if (has(g.s, 'slew')) await g.say('lyra', 'Cael is gone. I felt it, even in there. …I understand, Bram. I only wish I could have said goodbye.');
      if (has(g.s, 'spared')) await g.say('lyra', 'And Cael is alive. Bram… thank you.');
      return afterGather(g);
    }
    await g.fight('q_lyra');
    g.music('sorrow');
    await g.cam(20, 12, 0.6);
    g.glow(20, 11, '#ffd0a0', 3); g.sfx('chime');
    await g.say('isolde', 'Lyra. It’s Isolde. I walked a long way to tell you something, so you had better be listening.');
    await g.say('isolde', '“If time should part us, I will cross it.” I meant it. I think I was always singing it to all of you.');
    await g.say('lyra', '…I reached forward in the dark. And someone reached back.');
    g.alpha('lyra2', 1); g.pose('lyra2', null);
    await g.flash('#fff4d0', 1.5);
    g.music('hero');
    flag(g.s, 'gotLyra');
    g.remove('lyra2');
    g.join('lyra', false, true);
    g.lead('lyra');
    await g.say('lyra', 'I’m home.');
    if (has(g.s, 'slew')) await g.say('lyra', 'Cael is gone. I felt it, even in there. …I understand, Bram. I only wish I could have said goodbye.');
    if (has(g.s, 'spared')) await g.say('lyra', 'And Cael is alive. Bram… thank you.');
    g.cam(null);
    await afterGather(g);
  },

  // ============ FINALE
  async spire(g) {
    await g.card(...CHAPTERS[ST.SPIRE]);
    await g.say('rictus', '(From everywhere.) Come up, come up! The ushers have been dead for hours!');
    await quip(g, { lyra: 'This is the last road. Let’s walk it together.', isolde: 'The last road. I always did prefer a short march.' });
  },
  async finale(g) {
    await g.walk('player', 22, 17.5); g.face('player', 1);
    g.actor('ere', 'm:b_shell', 22, 12.8, 3); g.scale('ere', 0.8);
    g.actor('rictus', 'rictus', 22, 15, 0);
    await g.cam(22, 13, 1.2);
    g.music('rictus');
    await g.say('rictus', 'Welcome to the final performance! No refunds. No exits. No tomorrow!');
    await g.say('rictus', 'Tell me, before the curtain. Why struggle? Why mend what time will only smash again? All your little hopes, your promises, your lullabies. What are they FOR?');
    await g.say('rictus', 'Nothing! So I shall conduct the grand demolition of everything, and sign my name in the silence.');
    g.music('hero');
    const answers = {
      lyra: 'For each other. I reached out in the dark, and my friends reached back. That is what hope is for.',
      tam: 'Tomorrow’s just a machine nobody’s built yet. I’m not leaving it half-finished on the bench!',
      bram: 'They are a trust, handed down by those before us and kept for those who follow. Not even time can break that oath.',
      isolde: 'I served an empire that believed what you believe. Then I learned one true song outlasts every throne.',
      hob: 'I tended small things for a very long time, Maestro. Nothing loved is ever truly lost. It only changes hands.',
    };
    for (const h of rosterOf(g.s)) await g.say(HEROES[h].id, answers[HEROES[h].id]);
    if (rosterOf(g.s).length === 1) await g.say('isolde', '…And if I am the last one singing, then I will sing loudly.');
    await g.say('rictus', 'Pah! You sound like the back page of a hymnal. Erebon! Tune up!');
    g.remove('rictus'); g.remove('ere'); g.cam(null);
    await g.fight('final1');
    g.music(null);
    g.shake(1); g.sfx('roar'); await g.flash('#ffffff', 1);
    await g.say('rictus', 'Cracked the shell! Clever, clever. But the yolk, my dears… the yolk is ME.');
    if (has(g.s, 'spared')) {
      g.actor('cael', 'cael', 26, 17, 2); g.puff('cael');
      await g.say('cael', 'I told you to look to the dark.');
      g.pose('cael', 'cast'); g.sfx('bolt'); await g.flash('#a080ff', 0.6);
      await g.say('cael', 'I have torn the veil from his wings. Strike now. Strike for all of us!');
      g.remove('cael');
    }
    g.heal();
    await g.fight('final2');
    g.music(null);
    await g.say('rictus', 'No… no, no, NO! I am the finale! I am the last… note…');
    g.shake(1); g.sfx('shatter');
    await g.fade(1, 3, '#ffffff');
    const s = g.s;
    const full = gathered(s) === 4;
    const deeds = ['seed', 'clean', 'spared'].filter(f => has(s, f)).length + (has(s, 'cat') || has(s, 'purse') ? 1 : 0);
    await g.ending(!full ? 1 : deeds >= 4 ? 3 : 2);
  },
};

async function afterGather(g) {
  const n = gathered(g.s);
  g.music(null);
  if (n === 4) { g.music('hero'); await g.narrate(['Five companions. One road left.', 'The Spire of the Last Hour waits beyond the northern arch.']); }
  else g.toast(`${n} of 4 companions found`);
  await g.timewarp('still', 'gate');
}

// ------------------------------------------------------------------ endings
export const ENDINGS = [
  { title: 'Premature Overture', hint: 'Ring the bell before the story is done.', lines: ['Erebon fell before its appointed hour, and history, caught unprepared, had to improvise.', 'With no Hollow Star to covet, the Empire took up competitive gardening. Maestro Rictus was last seen reviewing turnips. Harshly.', 'Old Wick checked his clock, shrugged, and put the kettle on.'] },
  { title: 'Scattered Notes', hint: 'Win the final battle without all your friends.', lines: ['The Spire fell, and dawn came thin and pale over a broken world.', 'Somewhere across the ages, friends still waited for a knock at the door.', 'The song was saved. Not every voice came home to sing it.'] },
  { title: 'Reprise at Dawn', hint: 'Bring every companion to the final battle.', lines: ['As Erebon died, the old magic began to fade from the world like breath from a mirror.', 'Lyra felt her mother’s light loosen its hold, and for a moment she was afraid.', 'Then four hands caught hers, and held on, and she remained. Mortal. Whole. Home.'] },
  { title: 'The Eternal Encore', hint: 'Gather everyone, spare Cael, heal the river, plant the seed, and be kind at the Jubilee.', lines: ['The Hollow Star went out, but the light it had stolen returned to the earth as rain.', 'On the first green morning, an airship crossed a sky no longer owned by anyone.', 'And time, which had been a wound, became a road.'] },
  { title: 'Nine Lives', hint: 'Find a lost cat, then ring the bell far too early.', lines: ['Erebon was destroyed in record time, chiefly, witnesses agree, by a cat.', 'Biscuit was crowned Empress of All Ages. Her reign was just, and mostly naps.', 'The rest of the cast waited backstage for six hundred years. Count Inkwell ate the scenery.'] },
];
export function epilogue(s, e) {
  const L = [...ENDINGS[e].lines];
  if (e === 2 || e === 3) {
    L.push(has(s, 'forest') ? 'In the shade of the Hearthmoor Elder, whose rings number six hundred, Hob teaches children to be gentle and, on Fridays, to suplex haycarts.' : 'Hob planted the last seed of Ilios on the hill. He expects it to be magnificent by the year 3000, and intends to check.');
    L.push(has(s, 'clean') ? 'The Aldermoor river runs so clear that Mira’s name, carved on Corin’s stone, can still be read beneath the water.' : 'Sir Bram hung Corin’s stone above a new hospice in the lower ward, and named the house for Mira.');
    L.push('Tamsin founded a school for engineers. Its first rule, painted over the door: CHECK THE VALVE. Its second: THEN GO TO THE FAIR.');
    L.push(has(s, 'perfectAria') ? 'Isolde never took up a command again. Once a year she sings at the Opera Vesperine, and once a year Captain Vance fails spectacularly to abduct her.' : 'Isolde traded her sword for a ploughshare and sang only when she thought no one was listening. Everyone was listening.');
    L.push(has(s, 'spared') ? 'A lone traveller in a dark coat wanders the ages, mending small things anonymously. Every midwinter, a letter with no name arrives for Lyra.' : 'Lyra keeps two lockets now. On quiet nights she tells the second one about her day.');
    if (e === 3) L.push('And when the last lantern of the next Jubilee went up, five friends and one reluctant sorcerer watched it rise together, with nowhere else in time they would rather be.');
    else L.push('Lyra never did learn everything about her past. She found she was too busy living to mind.');
  }
  if (e === 1) for (const [f, , name, where] of GATHER) if (!has(s, f)) L.push(`${name} is still waiting in ${where}.`);
  return L;
}

// ------------------------------------------------------------------ what lives on each map
// npc: {id, look, x, y, dir, talk, wander, when}
// foe: {id, n, fight, x, y}   n = unique saved bit (0..92)
// chest: {id, n, x, y, loot:[what,count], kind}
// trig: {id, x, y, r, scene}
// spot: {id, x, y, scene, label, glow}
const N = (id, look, x, y, talk, o = {}) => ({ t: 'npc', id, look, x, y, dir: 0, talk, ...o });
const F = (n, fight, x, y, o = {}) => ({ t: 'foe', id: 'f' + n, n, fight, x, y, ...o });
const Ch = (n, x, y, what, count = 1, o = {}) => ({ t: 'chest', id: 'c' + n, n, x, y, loot: [what, count], ...o });
const Tr = (scene, x, y, r = 3, o = {}) => ({ t: 'trig', id: scene, scene, x, y, r, ...o });
const Sp = (id, x, y, label, talk, o = {}) => ({ t: 'spot', id, x, y, label, talk, ...o });
const Gate = (x, y, to = 'still') => ({ t: 'gate', id: 'gate_' + to, x, y, to });
const shop = (stock, hello) => async g => { await g.say('merchant', hello); await g.shop(stock); };
CAST.merchant = { name: 'Peddler', look: 'merchant', color: '#f0c890' };
CAST.edda2 = { name: 'Villager', look: 'woman', color: '#e8c8c0' };
CAST.villager = { name: 'Villager', color: '#e8e0d0' };
const say = (who, ...lines) => async g => { for (const l of lines) await g.say(who, l); };
const V = (name, look, color = '#e8e0d0') => { CAST[name.toLowerCase().replace(/\W/g, '')] = { name, look, color }; return name.toLowerCase().replace(/\W/g, ''); };

export function entities(s, map) {
  const st = s.stage, E = [];
  const add = (...a) => E.push(...a);
  const late = st >= ST.GATHER;

  if (map === 'pass') {
    if (st === ST.PROLOGUE) { if (!has(s, 'tut1')) add(Tr('p_wolves', 15, 46, 6, { zone: (x, y) => y < 48 })); else if (!has(s, 'tut2')) add(Tr('p_guards', 25, 30, 6, { zone: (x, y) => y < 33 })); else add(Tr('p_shrine', 20, 16, 5)); }
    if (late) {
      add(Gate(20, 19.5));
      if (!has(s, 'gotLyra')) add(Tr('gotLyra', 20, 15, 3.5));
      add(Ch(40, 14, 44, 'elixir', 1, { kind: 'gold' }), F(40, 'r3', 15, 40), F(41, 'z1', 25, 29));
    }
  }

  if (map === 'hearth') {
    const fair = st <= ST.FAIR;
    if (st === ST.FAIR) add(N('tamN', 'tam', 28, 25.2, SCENES.fair, { mark: 1 }), Tr('fair', 28, 26.5, 2.2));
    add(N('shopH', 'merchant', 35, 16.5, shop(fair ? ['tonic', 'ether', 'plume', 'gear', 'glove'] : ['tonic', 'ether', 'plume', 'hi', 'mist', 'gear', 'prism', 'locket'], fair ? 'Jubilee prices! Same as normal prices, but I say them cheerfully.' : 'Back again! Mind the scorch marks.')));
    if (fair) {
      const a = V('Old Marta', 'woman'), b = V('Tobble', 'man'), c = V('Fennick', 'elder'), d = V('Baker Oswin', 'man2'), e = V('Liss', 'kid');
      add(N('m1', 'woman', 23, 22.5, async g => {
        if (has(s, 'purse')) return g.say(a, 'Bless you again, dear. I’ll tell my grandchildren about you.');
        if (has(s, 'purseKept')) return g.say(a, 'My purse is gone. Forty years of savings for my granddaughter’s medicine…');
        if (!g.mem.purse) return g.say(a, 'Have you seen a green purse? I had it just by the well…');
        const k = await g.choose(a, 'Oh! Is that my purse?', ['Return it', 'Keep walking']);
        if (k === 0) { flag(s, 'purse'); g.sfx('chime'); await g.say(a, 'Such honest hands. The world needs more of those. Here, for your trouble.'); g.give('ether', 1); }
        else { flag(s, 'purseKept'); g.give('gold', 300); await g.say('lyra', '(It feels heavier than it should.)'); }
      }));
      if (!has(s, 'purse') && !has(s, 'purseKept')) add(Sp('purse', 33.5, 35, 'Green purse', async g => { g.mem.purse = 1; g.sfx('coin'); g.toast('Found a green purse. Someone must be missing it.'); g.drop('purse'); }, { icon: 'purse', gone: g => g.mem.purse }));
      add(N('pipN', 'kid2', 24.5, 36, async g => {
        if (has(s, 'cat')) return g.say('pip', 'Biscuit purrs like a tiny engine! You’re my best friend now. That’s legally binding.');
        if (g.mem.cat) { flag(s, 'cat'); g.sfx('chime'); g.drop('catFollow'); await g.say('pip', 'BISCUIT! You found her! I’m going to remember this for my whole entire life.'); g.give('tonic', 2); return; }
        flag(s, 'catFound');
        await g.say('pip', 'My cat Biscuit ran away! She always hides behind the house across the river. Please find her!');
      }, { mark: !has(s, 'cat') && 2 }));
      if (!has(s, 'cat')) add(N('cat', 'cat', 56.5, 30.5, async g => { g.mem.cat = 1; g.sfx('meow'); g.drop('cat'); g.follow('cat'); g.toast('Biscuit trots after you.'); }));
      add(N('m2', 'man', 32, 22.5, say(b, 'They say the Kessarine Empire runs its war machines on bottled gods. Rubbish, I say. Pass the cider.'), { wander: 2 }));
      add(N('m3', 'elder', 30.5, 36, say(c, 'A thousand years of peace. My grandfather swore the old Aeons only sleep, up in the ice.', 'If you listen on midwinter night, you can hear the mountain humming.')));
      add(N('m4', 'man2', 17, 26, say(d, 'Hot buns! Mind, the north road’s shut. Troopers everywhere since dawn.'), { wander: 2 }));
      add(N('m5', 'kid', 30, 40, say(e, 'When I grow up I’m gonna drive a Strider! Or bake cakes. A cake Strider!'), { wander: 3 }));
    } else {
      add(Gate(28, 24.5));
      add(N('m6', 'elder', 31, 28, say(V('Fennick', 'elder'), has(s, 'seed') ? 'That golden Elder on the west side? Six hundred years old. The children say a brass giant planted it. Or watered it. The song is unclear.' : 'The west knoll’s always been bare. A shame. Good soil for something grand.')));
      add(Ch(41, 55, 13, 'ribbon', 1, { kind: 'gold' }));
    }
    add(Ch(1, 55, 11.5, 'tonic', 3), Ch(2, 5, 36, 'gold', 150));
    add(Sp('tower', 28, 10.5, 'Clocktower', say(null, 'The clocktower bell has rung every midwinter for three hundred years. Its face reads a quarter to twelve.')));
  }

  if (map === 'vale') {
    if (st === ST.VALE) add(Tr('meetBram', 29.5, 45, 4, { zone: (x, y) => y < 46.5 }));
    if (st === ST.BRAM) add(Tr('ford', 28.5, 42, 3, { zone: (x, y) => y < 40.5 && x > 20 && x < 36 || y < 36 }));
    if (st === ST.FORD) add(Tr('sluice', 53.5, 22.5, 2.5, { zone: (x, y) => x > 52.5 && y < 30 }));
    if ((st >= ST.VALE && st < ST.RUIN) || late) {
      add(N('shopV', 'merchant', 38, 46, shop(late ? ['hi', 'ether', 'plume', 'mist', 'elixir', 'gear', 'aegis'] : ['tonic', 'ether', 'plume', 'gear', 'bangle', 'locket'], 'Fresh off the river road! Well. Fresh off the other road.')));
    }
    if (st <= ST.SLUICE) {
      add(F(1, 'v2', 44, 46), F(2, 'v3', 20, 24.5), F(3, 'v4', 37, 25), F(4, 'v2', 53, 40));
      const g1 = V('Gate Warden', 'guard'), w1 = V('Goodwife Annis', 'woman');
      add(N('g1', 'guard', 26, 17.5, say(g1, 'None enter. Half the garrison lies fevered, and the King trusts no strangers.')), N('g2', 'guard', 31, 17.5, say(g1, 'If you seek the poisoner, look east across the upper bridge. Iron men were seen there.')));
      add(N('w1', 'woman', 23, 49, say(w1, st < ST.SLUICE ? 'Sister Mira tends the sick day and night. If anyone can find a cure in this cursed water, she can.' : '…'), { wander: 1.5 }));
    }
    // the seed
    if (!has(s, 'seed')) add(Sp('soil', 18, 30, 'Soft earth', async g => {
      if (!has(s, 'lore1')) { await g.say(null, 'A patch of rich, waiting earth. A sign reads: “Plant for those who come after.”'); }
      if (!has(s, 'lore1')) return g.toast('You need a seed. Perhaps someone nearby has one.');
      const c = await g.choose(null, 'Plant the Elder seed here?', ['Plant it', 'Not now']);
      if (c === 0) { flag(s, 'seed'); g.sfx('chime'); g.glow(18, 29, '#c0ff80', 1.5); await g.refresh(); await g.narrate(['You press the seed into the soil of the year 400. It will be a long time growing.']);
        if (has(s, 'gotHob')) { flag(s, 'forest'); await g.say('hob', 'Then I shall stay and tend it. Do not wait up.'); await g.fade(1, 1); await g.narrate(['Six hundred years of weeding later, Hob strolls back out of the trees.']); await g.fade(0, 1); g.give('sprout'); } }
    }, { mark: has(s, 'lore1') && 2 }));
    else add(Sp('soil', 18, 30, 'Elder sapling', say(null, 'The sapling leans toward the light. In a few centuries it will be enormous.')));
    if (st >= ST.VALE) add(N('gardener', 'elder', 16, 50.5, async g => {
      const k = V('Old Gardener', 'elder');
      if (has(s, 'seed')) return g.say(k, 'Planted, is it? I’ll not live to see its shade. That’s rather the point of trees.');
      if (has(s, 'lore1')) return g.say(k, 'The soft plot lies north of the river, west of the road, by the old graves.');
      await g.say(k, 'This? The last seed of the Elder Wood. My hands shake too much to plant it proper.');
      flag(s, 'lore1'); g.sfx('item'); g.toast('Received the Elder Seed');
      await g.say(k, 'Put it in the soft plot beyond the bridge, west of the King’s road.');
      await g.refresh();
    }, { mark: !has(s, 'lore1') && 2 }));
    // time capsule
    if (!has(s, 'cacheLeft') && !has(s, 'cacheNow')) add(Sp('cache', 59.5, 47, 'Sealed coffer', async g => {
      await g.say(null, 'A coffer bound in Aeon-script: “What waits within grows with the years.”');
      const c = await g.choose(null, 'Open it now, or leave it to ripen for six centuries?', ['Leave it for the future', 'Open it now']);
      if (c === 0) { flag(s, 'cacheLeft'); g.toast('You leave the coffer sealed. It should lie near this spot in later ages.'); }
      else { flag(s, 'cacheNow'); g.give('hi', 1); }
      await g.refresh();
    }, { icon: 'chest' }));
    add(Ch(5, 8, 33, 'ether', 2), Ch(6, 60, 36.5, 'gold', 250), Ch(7, 39, 17, 'plume', 2), Ch(8, 23, 31.5, 'tonic', 3));
    if (st > ST.SLUICE) add(Gate(32.5, 51.5));
    if (late) {
      if (!has(s, 'gotBram')) add(N('bramN', 'bram', 12, 23.5, SCENES.gotBram, { dir: 1, mark: 1 }));
      add(F(42, 'r2', 22, 24.5), F(43, 'r3', 37, 25.5));
    }
    add(Sp('grave', 12, 19.5, 'Memorial', say(null, late && has(s, 'spared') ? '“Sir Corin of Aldermoor.” Fresh river-lilies lie at its foot, left by two different hands.' : '“Sir Corin of Aldermoor, who held the bridge.”')));
  }

  if (map === 'ash') {
    if (st === ST.ASH) add(N('eddaN', 'survivor', 14, 34, SCENES.meetHob, { mark: 1 }), N('hobN', 'hob', 20, 35, SCENES.meetHob, { pose: 'kneel' }));
    else add(N('eddaN', 'survivor', 14, 34, async g => {
      if (has(s, 'clean') && !has(s, 'well')) { flag(s, 'well'); await g.say('edda', 'Strangers, have you tasted the river? Clean, all the way back to the oldest songs. They say a frog knight blessed it. Here. We have enough to share now.'); g.give('mist', 2); g.give('elixir', 1); return; }
      await g.say('edda', has(s, 'clean') ? 'With clean water, we might plant something next spring. Imagine. Next spring.' : 'We boil the green water three times. It still tastes of endings.');
    }));
    add(N('shopA', 'merchant', 11, 34.5, shop(['tonic', 'hi', 'ether', 'plume', 'gear', 'prism', 'hourglass'], 'Salvage! Only slightly haunted. Probably.')));
    if (st === ST.HOB) add(Sp('term', 22, 34, 'Terminal', SCENES.truth, { mark: 1 }));
    else if (st > ST.HOB) add(Sp('term', 22, 34, 'Terminal', say('rec', 'Midwinter. Year 1000. …Signal lost.')));
    if (st === ST.TRUTH) add(Tr('train', 28, 22.5, 4, { zone: (x, y) => y < 24 && x > 18 && x < 44 }));
    if (st <= ST.TRUTH) add(F(10, 'a1', 21, 39), F(11, 'a2', 34, 31), F(12, 'a3', 27, 26));
    add(Ch(10, 40, 46, 'hi', 2), Ch(11, 55, 31, 'gold', 500), Ch(12, 5, 27, 'ether', 2));
    if (has(s, 'clean')) add(Ch(13, 36, 44.5, 'aegis', 1, { kind: 'gold' }));
    if (has(s, 'cacheLeft') && !has(s, 'cacheGot')) add(Sp('cache2', 56, 46, 'Ancient coffer', async g => { flag(s, 'cacheGot'); await g.say(null, 'Nineteen centuries of patience slosh gently inside.'); g.give('elixir', 3); g.give('gold', 2000); await g.refresh(); }, { icon: 'chest', mark: 2 }));
    if (st > ST.TRUTH) add(Gate(17, 47.5));
    if (late) {
      if (!has(s, 'gotTam')) add(N('tamQ', 'tam', 36, 31.5, SCENES.gotTam, { mark: 1, dir: 3 }));
      add(F(44, 'r2', 24, 35), F(45, 'r3', 28, 25));
    }
  }
  if (map === 'hearth' && has(s, 'cacheLeft') && !has(s, 'cacheGot') && st > ST.FAIR) add(Sp('cache2', 56, 40, 'Old coffer', async g => { flag(s, 'cacheGot'); await g.say(null, 'Six hundred years in the dark have made its contents… potent.'); g.give('elixir', 2); await g.refresh(); }, { icon: 'chest', mark: 2 }));

  if (map === 'still') {
    add(N('wickN', 'wick', 22.5, 16.5, SCENES.wick, { mark: (st === ST.STILL || (st === ST.GATHER && !has(s, 'wickGift'))) && 1 }));
    add(Sp('save', 26, 19.5, 'Mending light', async g => { g.heal(); g.sfx('heal'); g.glow(26, 19, '#a0ffd0', 1); g.save(); g.toast('The party is restored. Chronicle saved.'); }, { icon: 'save' }));
    add(N('shopS', 'merchant', 7.5, 27, shop(st >= ST.GATHER ? ['hi', 'ether', 'plume', 'mist', 'elixir', 'gear', 'aegis', 'prism', 'ribbon'] : ['tonic', 'hi', 'ether', 'plume', 'mist', 'gear', 'bangle', 'prism', 'locket'], 'I fell through a rift during a clearance sale. Now I am the clearance sale.')));
    add(Sp('bell', 37.5, 26.5, 'Bell of the Last Hour', SCENES.bell));
    add(Sp('rift', 22.5, 6.5, st >= ST.GATHER ? 'Arch to the Spire' : 'Rift of Echoes', SCENES.rift, { icon: 'rift', mark: st === ST.GATHER && gathered(s) === 4 ? 1 : 0 }));
    if (st >= ST.OPERA) {
      const G = [[7, 11.5, 'vale'], [15, 17, st >= ST.RUIN ? 'ruin' : 'hearth'], [30, 17, 'ash'], [37.5, 11.5, 'opera']];
      if (st >= ST.SKY) G.push([18.5, 14.5, 'sky']);
      if (st >= ST.GATHER) G.push([26.5, 14.5, 'pass']);
      for (const [x, y, to] of G) add(Gate(x, y, to));
    }
  }

  if (map === 'opera') {
    if (st === ST.ARIA) add(Tr('aria', 22, 21, 3, { zone: (x, y) => y < 22.5 }));
    if (st === ST.RAFTERS) add(F(20, 'o1', 30, 18), Tr('rafters', 37.5, 16, 2.5, { zone: (x, y) => x > 35 && y < 22 }));
    if (st === ST.MAESTRO) add(Tr('maestro', 23, 18, 4));
    if (st >= ST.OPERA && st < ST.RAFTERS) {
      add(N('o_a', 'noble', 18, 41, say(V('Patron', 'noble'), 'They say Captain Vance once stole an entire overture. Just the overture. Left the rest out of spite.')));
      add(N('o_b', 'woman', 26, 42, say(V('Usher', 'woman'), 'Forget the words on stage and the whole house will know. Mouth along with the prompter: oath, lantern, time.')));
      add(N('o_c', 'diva', 3.5, 17, say('rosalind', 'A pirate AND a general? I am far too delicate. Tell my understudy to project from the diaphragm.')));
    }
    add(Ch(20, 2.5, 18, 'hi', 2), Ch(21, 42, 18, 'mist', 1));
    if (st > ST.MAESTRO) { add(Gate(24, 44)); add(F(22, 'o2', 22, 16)); }
    if (st > ST.MAESTRO) add(N('vanceN', 'vance', 16, 17, async g => {
      if (has(s, 'feast')) return g.say('vance', 'The Halcyon misses you. So do I, but she has nicer lines.');
      await g.say('vance', 'Care for a little sport? Count Inkwell has challenged you to a rematch. He’s brought his cousin.');
      if (await g.choose('vance', 'The purse is considerable.', ['Accept the challenge', 'Decline']) === 0) { await g.fight('x1'); flag(s, 'feast'); g.give('gold', 3000); g.give('elixir', 2); await g.say('vance', 'Magnificent! I made a fortune betting against the cephalopods.'); }
    }, { mark: !has(s, 'feast') && 2 }));
  }

  if (map === 'sky') {
    if (st === ST.SKY) add(Tr('memory', 15, 37, 3.5, { zone: (x, y) => x < 18 }));
    if (st === ST.MEMORY) add(Tr('warden', 30.5, 30, 3));
    if (st === ST.THRONE) add(Tr('throne', 30.5, 18.5, 2.5));
    if (st < ST.RUIN) {
      add(F(25, 's1', 30.5, 40.5, { hold: 1 }), F(26, 's2', 44, 34), F(27, 's3', 19, 37.5));
      const a = V('Sky Scholar', 'scholar'), b = V('Dreamer', 'scholar');
      add(N('s_a', 'scholar', 26, 50, say(a, 'Earthbound? Here? The Queen draws eternity out of the Star below. We shall never grow old. …I have been thirty-one for six hundred years. I am so tired.')));
      add(N('s_b', 'scholar', 48, 40.5, async g => { await g.say(b, 'There was a boy, the Aeon-witch’s son, who vanished in the first storm. They say a masked prophet now whispers to the Queen, and that he laughs at funerals.'); if (!has(s, 'lore2')) { flag(s, 'lore2'); await g.say(b, 'Take this. Dreams are all I have left to give.'); g.give('locket'); } }));
      add(N('shopK', 'merchant', 34.5, 51, shop(['hi', 'ether', 'plume', 'mist', 'gear', 'aegis', 'ribbon'], 'Starlight, distilled! Also rope.')));
    }
    add(Ch(25, 51, 36, 'elixir'), Ch(26, 9, 38.5, 'gold', 1200), Ch(27, 35, 27, 'mist', 2));
    if (late) {
      add(Gate(28, 52));
      if (!has(s, 'gotHob')) add(N('hobQ', 'hob', 30.5, 28.5, SCENES.gotHob, { mark: 1, pose: 'kneel' }));
      add(F(46, 'r3', 44, 34.5), F(47, 'z1', 16, 37));
    }
  }

  if (map === 'ruin') {
    if (st === ST.RUIN) add(Tr('ruinPlaza', 28, 31, 5, { zone: (x, y) => y < 33 }));
    else {
      add(Gate(28, 24.5), F(48, 'r2', 14, 26), F(49, 'r3', 38, 39));
      add(N('r_a', 'woman', 24, 27.5, say('edda2', has(s, 'forest') ? 'Even under this sky the Elder keeps its leaves. We shelter beneath it when the ash storms come.' : 'We keep one lamp lit in every window that’s left. So the lost can find the road.')));
      add(N('r_b', 'kid2', 30, 28, say('pip', has(s, 'cat') ? 'Biscuit had kittens! Six! We’re going to be okay. Kittens are a sign.' : 'Do you think the snow will ever come back?')));
    }
    add(Ch(30, 55, 12, 'elixir', 1, { kind: 'gold' }), Ch(31, 6, 37, 'mist', 2));
  }

  if (map === 'spire') {
    add(Gate(19.5, 59));
    add(F(50, 'z1', 22, 42), F(51, 'z2', 22, 25));
    add(Ch(50, 7.5, 25.5, 'elixir', 2, { kind: 'gold' }), Ch(51, 29, 44, 'mist', 3));
    add(Sp('save2', 25, 21.5, 'Mending light', async g => { g.heal(); g.sfx('heal'); g.save(); g.toast('A last quiet light. The party is restored.'); }, { icon: 'save' }));
    if (st === ST.SPIRE) add(Tr('finale', 22, 17.5, 3));
  }
  return E;
}
// Scenes that must resume when a map is entered (or a save is loaded) mid-chapter.
export const onArrive = {
  pass: s => (s.stage === ST.PROLOGUE && !has(s, 'met') ? 'intro' : null),
  hearth: s => (s.stage === ST.WAKE ? 'wake' : null),
  vale: s => (s.stage === ST.SLUICE ? 'afterEngine' : null),
  opera: s => (s.stage === ST.OPERA ? 'opera' : null),
  ruin: s => (s.stage === ST.RUIN && !has(s, 'lore3') ? 'ruin' : null),
};
