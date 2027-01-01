// All the words in the game. There are deliberately few.

export const TITLE = 'Princess Flickerbeams';
export const SUBTITLE = 'and the Glitching Sea';

// Opening cards: [big line, small line]
export const INTRO = [
  ['VESPER', 'A kingdom that kept every evening it had ever lived beneath the sea.'],
  ['ONE NIGHT', 'The Queen asked the tide to hold a single evening still.'],
  ['IT HELD', 'And held. And held. Until the water began to tear.'],
  ['FB-09', 'Wake up, little light.'],
];

export const HINTS = {
  move: ['{move}', 'Walk'],
  dash: ['{dash}', 'Flicker across the gap'],
  dash2: ['{dash}', 'Each gap you clear returns the charge'],
  slash: ['{slash}', 'Cut. Three strokes make a verse'],
  shoot: ['{shoot}', 'Fire at the red eye across the water. Cutting things recharges it'],
  court: ['{use}', 'Speak with the Lamplighter'],
  heal: ['{heal}', 'Your light is low. Spend a repair cell'],
  empty: ['{slash}', 'Sidearm spent. Strike foes or blue crystal to refill'],
  shield: ['{dash}', 'Shielded. Flicker behind it, or strike after it lunges'],
  chain: ['{dash}', 'Press again as a flicker ends to chain it for half the cost'],
  perfect: ['', 'A flicker through the blow. Charge returned'],
  burst: ['{burst}', 'Chorus ready. Release it together'],
  swap: ['{swap}', 'Change sidearm'],
  forge: ['{map}', 'You carry enough filament. The Tinker waits in the Court and at every waylamp'],
  revive: ['', 'Stand beside a fallen sister to relight her'],
};

// Memories, in world order.
export const MEMORIES = [
  { code: 'LOG 09-A', title: 'Cradle manifest', art: 'cradles', text: 'Eight cradles open. One sealed.\nOn the lid, in a hand that is almost mine: ninth broadcast. Do not tell her about the others.' },
  { code: 'LOG 00-C', title: 'Under the white tree', art: 'tree', text: 'She was afraid of the dark between waves, so I built her a crown that could never quite go out.\nThe court laughed and called her Flickerbeams. She kept the name.' },
  { code: 'LOG W-17', title: 'Harbourmaster, final entry', art: 'harbour', text: 'Order from the Throne: no ship leaves tonight. Hold the tide at the evening mark.\nThe tide has been at the evening mark for four hundred years.' },
  { code: 'TAPE 42', title: 'Cold storage', art: 'reels', text: 'We record the evening again each dusk. Each copy loses a little.\nFirst the gulls went. Then the colour of the west pier. Mother Reel splices in whatever the water brings.' },
  { code: 'TAPE 07', title: 'In the grove', art: 'sisters', text: 'FB-07 reached the Gardens. FB-08 reached the stair.\nThey were not sent to save the kingdom. They were sent so that someone would come home for supper.' },
  { code: 'UNSENT', title: 'In the Queen’s hand', art: 'crown', text: 'If you are reading this, you crossed the whole sea on your own.\nThen you are not my recording any more. Come up and open the curtains. I have forgotten how.' },
];

// The Lamplighter speaks in pictures, with one line beneath.
export function keeperLines(prog) {
  const b = prog.bosses, n = (b & 1) + ((b >> 1) & 1);
  if (b & 4) return [{ art: 'dawn', text: 'Morning. I had forgotten the colour of it.' }];
  if (n === 2) return [{ art: 'throne', text: 'Both relays burn. The north stair is open. She has been waiting at the top of it.' }];
  if (n === 1) return [{ art: b & 1 ? 'east' : 'west', text: b & 1 ? 'The harbour breathes again. East, now. The Gardens still repeat themselves.' : 'The tapes have stopped. West, now. The harbour still holds the tide.' }];
  return [
    { art: 'sea', text: 'Another one wakes. Good. The sea is remembering wrong again.' },
    { art: 'relays', text: 'Two relays, west and east. Each sleeps behind a warden, and each warden behind a lock.' },
    { art: 'keys', text: 'Three sigils to a shore. Two will turn its lock. The third is for the curious.' },
    { art: 'throne', text: 'Relight both, and the way to your mother opens.' },
  ];
}

export const BOSS_LINES = {
  harbour: { intro: 'NO SHIP LEAVES TONIGHT', phase: ['', 'ALL MOORINGS CUT'], death: 'The tide… may go out.' },
  reel: { intro: 'PLAY IT AGAIN', phase: ['', 'FROM THE TOP'], death: 'Side B… was always blank.' },
  queen: { intro: 'STAY FOR SUPPER', phase: ['', 'YOU CAME BACK WRONG', 'DON’T LET IT END'], death: 'There you are.' },
};

export const WHISPERS = {
  1: ['COURT OF VESPER // ONE LAMP LEFT', 'Someone has kept a place for you.'],
  2: ['WEST RELAY // TIDE HELD AT 19:40', 'Gulls: missing since revision 212.'],
  3: ['EAST ARCHIVE // COPY 146,097 OF 1', 'Something in the reeds is humming your name.'],
  4: ['CARRIER DEPTH // 19:40:00', 'Wipe your feet. Supper is warm.'],
};

export const ENDING = {
  base: [
    ['19:41', 'For the first time in four hundred years, a minute passes.'],
    ['LOW TIDE', 'The sea lets go of every evening it was keeping.'],
    ['SOLENNE', '“Will you be all right, out there where I can’t see?”'],
    ['FB-09', 'She flickers once. It has always meant yes.'],
  ],
  full: ['MORNING', 'On the pier below, eight small lights she thought were lost come on, one by one, to see her off.'],
};

export const OBJECTIVES = {
  armory: 'Find what was left for you',
  switch: 'Shoot the red eye to raise the bridge',
  fight: 'Climb toward the Court',
  west: 'Go west to the Saltworks Relay',
  east: 'Go east to the Tape Gardens',
  key: 'Recover relay sigils',
  boss: 'Face the warden',
  home: 'Return by waylamp to the Court',
};
