// Names and words. The people and the post are invented.
export const TITLE = 'Until First Light';

export const CAST = {
  you: { name: 'Pte. Ellis Ward', short: 'You', age: 18 },
  officer: { name: 'Lt. Hale', short: 'Hale', full: 'Lieutenant Edmund Hale' },
  pike: { name: 'Pte. Pike', short: 'Pike', full: 'Private Alfred Pike' },
  finch: { name: 'Cpl. Finch', short: 'Finch', full: 'Corporal Walter Finch' },
};

export const PASSWORDS = ['Bristol', 'Canterbury', 'Lantern', 'Manchester', 'Durham'];
export const WRONG_WORDS = ['Brighton', 'Cambridge', 'Liverpool', 'Birmingham', 'Dover'];
export const PATROL = ['Kemp', 'Doyle', 'Marsh', 'Tully', 'Ashby', 'Noakes'];
export const HOME = { Kemp: 'Wigan', Doyle: 'Sheffield', Marsh: 'Norwich', Tully: 'Leeds', Ashby: 'Lincoln', Noakes: 'Ipswich' };
export const OTHER_TOWNS = ['Glasgow', 'Cardiff', 'Exeter'];
export const FOE_NAMES = ['Emil', 'Josef', 'Karl', 'Anton', 'Otto', 'Paul'];

export const POSTS = ['Sap Four', 'Mill Post', 'Chalk Pit', 'Willow Sap', 'Brick Stack', 'Crater Post'];

export const LINES = {
  open: [
    ['officer', 'Ward. Is that you, Ward?'],
    ['officer', 'Come here a moment, lad.'],
  ],
  officerIdle: [
    'What time is it now?',
    'Keep them steady. They’ll watch what you do.',
    'Is it still raining? Foolish question.',
    'My feet have gone. Is that the cold?',
    'Don’t bunch up. Spread them out.',
  ],
  officerBleed: ['Ward… it’s opened again.', 'It’s warm. Something’s come loose.', 'Ward. The dressing’s wet through.'],
  officerWeak: ['Tell them… hold till stand-to…', 'Can’t feel the rain now.', 'Mother? No. No, it’s you.'],
  officerWater: ['The water’s coming in over the sill.', 'Get that pump going, lad. It’s at my back.'],
  officerDead: [['finch', 'He’s gone, Ward. Leave him be now.'], ['pike', 'Sir? …Sir?']],
  officerLast: 'Carry on, Ward. It’s your post.',
  pikeCalm: ['Quiet out there. Don’t like quiet.', 'I keep counting the sandbags.', 'My brother’s in the next company. I think.'],
  pikeShaken: ['We’re going to drown in this hole.', 'I can’t stop shaking. Look at my hands.', 'Nobody’s coming up that trench. Nobody.'],
  pikePanic: ['They’re in the wire! They’re everywhere!', 'I’m not staying here! I’m not!'],
  pikeSteadied: ['All right. All right, Ellis.', 'Stay near me, will you?', 'Right. Right. I’ve got my bay.'],
  finchCalm: ['Thirty years down the pit. Never this wet.', 'Save your rounds. Make each one mean it.', 'Watch the low ground. They’ll come by the low ground.'],
  finchShaken: ['I’ve seen this before. It ends badly.', 'How old are you really, Ward?', 'We’re strung out too thin and they know it.'],
  finchPanic: ['That’s it. The post is finished.', 'Pull back! I said pull back!'],
  finchDoubt: ['Don’t pat my shoulder, boy.', 'I’ve buried steadier men than you.'],
  finchSteadied: ['…Aye. Happen you’re right.', 'Get on, then. I’m all right.', 'You’ve a cool head. I’ll say that.'],
  soothe: {
    pike: ['Look at me, Alf. Breathe when I breathe.', 'Four hours. Then breakfast. Stay with me.', 'Your brother will ask after you. Be here.'],
    finch: ['I need you, Corporal. I can’t hold it alone.', 'You’ve come through worse ground than this.', 'Watch the left with me. Just watch it with me.'],
  },
  contact: {
    finch: ['Movement. Front.', 'Wire’s shaking. Stand to.', 'Someone’s out there in the open.'],
    pike: ['I saw something! By the stumps!', 'Did you hear that? Did you?'],
  },
  repelled: [['finch', 'They’ve had enough. Going back.'], ['pike', 'They’re going! They’re going back!'], ['finch', 'That’ll hold them a while.']],
  shell: [['finch', 'Incoming! Get down!'], ['pike', 'Down! Get down!'], ['finch', 'Heads down!']],
  smell: [['pike', 'Can you smell that?'], ['finch', 'Something on the wind.'], ['pike', 'That’s gas. That’s gas, isn’t it?']],
  falseAlarm: [['pike', 'Gas! Gas!'], ['pike', 'Masks! Oh God, masks on!']],
  gasTrue: [['finch', 'Hear that? Soft bursts. Gas shells.'], ['finch', 'Those aren’t high explosive. Gas!']],
  allClear: [['finch', 'It’s passing. Air’s clearing.'], ['pike', 'Is it gone? Can I take it off?']],
  noGas: [['finch', 'Only the old stuff in the craters. Rain stirs it up.'], ['finch', 'Nothing. Just a stink off the mud.']],
  breach: [['finch', 'Wall’s gone in! Water’s pouring through!'], ['pike', 'The bank’s burst!']],
};

export const pickLine = (r, list) => list[Math.floor(r() * list.length)];

// What the morning made of it. Returns { title, kicker, paras: [] }.
export function epilogue(w) {
  const o = w.over, v = w.voice, c = v.c, s = w.stats, P = [];
  const men = ['pike', 'finch'].map(id => w.men[id]);
  const here = men.filter(m => w.present(m.id));
  let title, kicker = o.won ? '06:00 · Relieved' : `${o.clock} · The post is lost`;
  if (o.won) {
    title = here.length === 2 && w.officer.alive ? 'First light' : 'What the morning found';
    P.push('At six the relief came up the communication trench, clean-shaven and complaining of the mud. Their officer asked who was in command here. After a moment you understood that it was you.');
  } else {
    const F = {
      gas: ['The sweet air', 'The sweetish smell thickened in the bottom of the trench long before you understood it. Your chest closed. The respirator was still in its bag when they found you.'],
      broken: ['The post breaks', 'Somewhere before morning the last of the heart went out of the post. Men who had held all night simply put down their rifles and walked, or sat in the water and would not be moved.'],
      overrun: ['Overrun', 'Too many came over the parapet in the dark. By the time the neighbouring posts looked across, your bay was held by other men.'],
      shell: ['Under the barrage', 'You were on the fire step when the shell came in. There is very little to tell after that.'],
      sniper: ['A head too long above the bags', 'Across the wire a patient man had been watching the same stretch of parapet. You stayed up a moment too long.'],
      open: ['Out in the open', 'The light caught you between the craters. In the morning there were two shapes lying out there where one had been.'],
      bomb: ['In the bottom of the bay', 'The bomb lay hissing in the water at your feet for two seconds. It was not long enough, or you were looking the wrong way.'],
      raider: ['Over the parapet', 'He came down off the bags faster than you could turn.'],
      struggle: ['Hand to hand', 'You had held them off with the butt of the rifle more times than anyone should have to. The last time your arms would not answer.'],
    };
    const [t, d] = F[o.why] ?? F.overrun; title = t; P.push(d);
    if (o.why === 'shell' && !w.flags.wasUp) P[0] = 'Shell after shell walked along the parapet through the small hours. The last of them found you.';
  }
  // The officer.
  if (w.officer.alive) P.push(o.won ? (s.dressed ? 'They carried Lieutenant Hale down on a stretcher, your dressings still on him. He lived to come home lame, and wrote to your mother that her son had kept him alive.' : 'Lieutenant Hale was alive when the bearers lifted him, more by stubbornness than by anything in the field kit. He gripped your wrist and could not speak.') : 'Lieutenant Hale was still breathing when it ended.');
  else P.push(`Lieutenant Hale died in the shelter at ${w.flags.officerClock ?? 'some hour before dawn'}. ${o.won ? 'You closed his eyes and took his pocket book back to company headquarters yourself. His last order had been carried out.' : 'His watch had stopped at the same minute, or so it seemed to you afterwards.'}`);
  // The men.
  const fate = m => {
    const n = CAST[m.id].full;
    if (m.state === 'gone') return `${n} ran in the night. ${o.won ? 'He was picked up behind the support line at noon. When they asked you about it, you said you had sent him back with a message.' : 'Nobody knows how far he got.'}`;
    if (m.state === 'down') return m.why === 'gas' ? `${n} breathed the gas before his mask was on. ${o.won ? 'He was carried out blind and choking; whether his sight came back you never learned.' : ''}` : `${n} was struck down in the fighting${o.won ? ' and went back with the walking wounded, grey and silent' : ''}.`;
    return null;
  };
  const lines = men.map(fate).filter(Boolean).map(l => l.trim());
  if (o.won && here.length === 2) lines.unshift('Pike and Corporal Finch walked out beside you. Finch, who had not trusted you at two o’clock, carried your rifle part of the way without being asked.');
  else if (o.won && here.length === 1) lines.unshift(`${CAST[here[0].id].full} came through it with you.`);
  if (lines.length) P.push(lines.join(' '));

  // The voice.
  const who = { own: `It was Private ${c.man} of ${HOME[c.man]}, from the wiring party.`, foe: `It was ${c.foeName}, ${c.foeAge} years old, a soldier of the other side with both legs broken.`, lure: 'There was no wounded man. A raiding party had been lying in that crater, calling in borrowed English.', none: 'There was nobody there: a dead man’s greatcoat on the wire, and the wind working in it.' }[c.kind];
  const F2 = {
    saved: c.kind === 'own' ? `${who} ${w.rescued?.carried ? 'You went out over the top and dragged him in through the mud.' : 'He crawled the whole way to the sound of your voice.'} He lived. For forty years a letter came from ${HOME[c.man]} every October.`
      : `${who} You brought him into your own shelter and gave him water.${w.flags.foeWarned ? ' The warning he gave you helped hold the post.' : ''} The prisoners’ escort took him away at noon. You never learned his surname, and you never regretted it.`,
    shot: c.kind === 'lure' ? `${who} Your bullet broke the ambush before it closed.` : c.kind === 'none' ? `${who} You fired at a sound, and the sound stopped.` : `${who} You fired at the voice. ${o.won ? 'At daylight a patrol found him with one hand still raised toward your line. You did not tell them, then or ever.' : ''}`,
    left: c.kind === 'lure' ? `${who} You stayed where you were, and they went home with nothing.` : c.kind === 'none' ? `${who} Leaving it alone cost nothing but sleep.` : `${who} He called until a little after ${w.flags.voiceClock ?? 'four'}, and then no more. ${o.won ? 'You told yourself you could not have known. Most days you believe it.' : ''}`,
    lured: `${who} ${s.wentOut ? 'You were halfway to him when they rose.' : 'You called him in, and his friends rose with him.'}`,
    empty: `${who} You crossed that ground on your belly to be sure. Some would call it foolish. ${c.man} and ${c.other} had been found on the wire by another company; it might so easily have been one of them.`,
    killedComing: `${who} He was crawling in toward you when their machine gun found him in the open.`,
    unknown: `${who} He was still calling when your own night ended.`,
    never: '',
  };
  if (v.fate === 'saved' && !o.won) P.push(`${who} You had brought him in alive. What became of him after, no one could say.`);
  else if (F2[v.fate]) P.push(F2[v.fate].trim());
  if (s.aided + s.covered + s.warnedLine > 0) P.push(`Along the line they remembered that your post ${[s.aided && 'sent help when it had little to spare', s.covered && 'lent its fire to its neighbours', s.warnedLine && 'sounded the alarm in time'].filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' and $1')}.`);
  return { title, kicker, paras: P };
}
