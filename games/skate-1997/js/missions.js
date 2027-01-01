// The six stories of the week. Each is a list of steps the runner plays in order.
// Step types: goto, do, smash, skitch, score, combo, gap, evade, heat.
const E = Math.PI / 2, N = Math.PI, S = 0;

export const CAST = {
  trish: { name: 'Trish Malone', role: 'News 3 reporter', look: 'reporter', col: '#ff5a6e', tag: 'T' },
  kel: { name: 'Kel', role: 'Crew', look: 1, col: '#3fd0c0', tag: 'K' },
  mo: { name: 'Big Mo', role: "Macka's night shift", look: 2, col: '#ffc21a', tag: 'M' },
  bazza: { name: 'Bazza', role: 'Cameraman', look: 'camera', col: '#8fa0ff', tag: 'B' },
  mayor: { name: 'Mayor Grubb', role: 'Mayor of Port Hunter', look: 'mayor', col: '#c8c8d8', tag: 'G' },
  ranger: { name: 'Ranger Doyle', role: 'Council ranger', look: 'ranger', col: '#d8f020', tag: 'D' },
  you: { name: 'You', role: '', col: '#ffffff', tag: '' },
};

export const MISSIONS = [
  {
    id: 'tape', title: 'Caught on Tape', giver: 'trish', reward: 150, mood: 'overcast', par: 150,
    at: { x: -70, z: 8.6 }, start: { x: -80, z: 2.5, yaw: E }, calm: true,
    blurb: 'Give News 3 something worth airing.',
    intro: [
      ['trish', 'You! Bucket hat! That shot was gold. I need more of it for tonight.'],
      ['you', 'More what? I was just going to the servo.'],
      ['trish', 'The Mayor wants skating banned by Friday. Show this town what it would lose.'],
      ['you', 'So... muck around on camera?'],
      ['trish', 'Professionally. Bazza, keep rolling!'],
    ],
    steps: [
      { t: 'goto', x: -50, z: 3, r: 5, text: 'Push off down King St', hint: 'push' },
      { t: 'do', what: 'ollie', n: 2, text: 'Ollie twice for the camera', hint: 'jump' },
      { t: 'do', what: 'flip', n: 3, text: 'Land three flip tricks', hint: 'flip' },
      { t: 'do', what: 'grab', n: 1, text: 'Pull off a grab', hint: 'grab' },
      { t: 'goto', x: -90, z: 28.5, r: 5, text: 'Head into Civic Park', say: ['kel', 'Over here! There\'s a rail with your name on it.'] },
      { t: 'do', what: 'grind', n: 1, text: 'Grind a rail or ledge', hint: 'grind', mark: { x: -80, z: 30.5 } },
      { t: 'do', what: 'boost', n: 1, text: 'Crack a Fizz and boost', hint: 'boost', fizz: 60 },
      { t: 'combo', n: 800, text: 'Bank an 800 point combo', hint: 'combo', say: ['trish', 'String a few together. Viewers love a combo.'] },
      { t: 'goto', x: -28, z: 60, r: 5, text: 'Meet Kel by the rotunda' },
    ],
    outro: [['kel', 'You\'re gonna be on telly, legend.'], ['trish', 'Six o\'clock. Try to find a shirt. Actually, don\'t.']],
  },
  {
    id: 'drive', title: 'Drive-Thru', giver: 'mo', reward: 250, mood: 'clear', par: 130, limit: 180,
    at: { x: 1, z: -19 }, start: { x: -4, z: -18, yaw: E },
    blurb: 'Deliver five orders before the chips go cold.',
    intro: [
      ['mo', 'Mate. Delivery van\'s cactus and I\'ve got five Big Macka meals going cold.'],
      ['you', 'I\'m on a skateboard, Mo.'],
      ['mo', 'Then grab a bumper. Hang off the back of a car. It\'s called skitching.'],
      ['you', 'I know what it\'s called.'],
      ['mo', 'Then you know it\'s free. Go!'],
    ],
    steps: [
      { t: 'goto', x: 20, z: -3.5, r: 6, text: 'Get out onto King St', spawn: { kind: 'wagon', from: [-100, 0], to: [30, 0], at: 0.62, path: [[110, 0], [172, 0]] } },
      { t: 'skitch', sec: 2.5, text: 'Skitch off the back of a car', hint: 'skitch', any: true },
      { t: 'goto', x: 70, z: -12, r: 5, text: 'Deliver to Hunter Mall', drop: true },
      { t: 'goto', x: 186, z: 4, r: 6, text: 'Deliver to Southside Beach', drop: true, say: ['mo', 'Chips for the lifeguards. Don\'t eat any.'] },
      { t: 'goto', x: 100, z: -104, r: 6, text: 'Deliver to the Foreshore', drop: true },
      { t: 'goto', x: -20, z: -104, r: 6, text: 'Deliver to the wharfies', drop: true, say: ['mo', 'Wharfies ordered six. They tip in coins.'] },
      { t: 'goto', x: 64, z: 19, r: 5, text: 'Deliver to Town Hall', drop: true, say: ['mo', 'Last one\'s for the Mayor. Extra pickles. Unfortunately.'] },
    ],
    outro: [['mayor', 'A skateboarder? On MY steps? Rangers!'], ['you', 'That\'ll be four-fifty, mate.']],
  },
  {
    id: 'signs', title: 'No Skateboarding', giver: 'kel', reward: 350, mood: 'golden', par: 160, limit: 210,
    at: { x: -132, z: 38 }, start: { x: -128, z: 40, yaw: E },
    blurb: 'Flatten the council\'s new signs, then lose the rangers.',
    intro: [
      ['kel', 'Council put up "No Skating" signs all over town overnight.'],
      ['you', 'Even in The Yard?'],
      ['kel', 'They\'re sending bulldozers Friday. I reckon those signs look better lying down.'],
      ['you', 'Ranger Doyle\'s gonna love this.'],
    ],
    steps: [
      { t: 'smash', n: 10, text: 'Smash 10 No Skating signs', hint: 'smash', heatAt: 5 },
      { t: 'heat', stars: 2, say: ['ranger', 'That\'s council property! All units, we\'ve got a menace!'] },
      { t: 'evade', text: 'Lose the rangers', hint: 'evade' },
      { t: 'goto', x: -128, z: 38, r: 6, text: 'Get back to The Yard' },
    ],
    outro: [['kel', 'Ten signs! That\'s going straight in the video.'], ['you', 'Speaking of... where\'s Bazza?']],
  },
  {
    id: 'seized', title: 'Exhibit A', giver: 'bazza', reward: 450, mood: 'golden', par: 130, limit: 200,
    at: { x: -142, z: -19 }, start: { x: -140, z: -3, yaw: E },
    blurb: 'Chase down the ranger ute and take back the tape.',
    intro: [
      ['bazza', 'Doyle confiscated my tape. The whole week\'s footage. Called it "Exhibit A".'],
      ['you', 'Where\'s he taking it?'],
      ['bazza', 'Round and round town till knock-off. It\'s in the back of his ute.'],
      ['you', 'The back of a moving ute. Right up my alley.'],
    ],
    steps: [
      { t: 'skitch', sec: 6, text: 'Skitch the ranger ute to grab the tape', hint: 'skitch', hold: true,
        spawn: { kind: 'ranger', from: [-170, 0], to: [-100, 0], at: 0.75, cruise: 9.5, loop: [[30, 0], [30, -92], [-100, -92], [-100, 0]], target: true } },
      { t: 'heat', stars: 3, say: ['ranger', 'He\'s got Exhibit A! Call the police!'] },
      { t: 'goto', x: 150, z: 41, r: 7, text: 'Get the tape to Vinnie at Pacific Bowl', keepHeat: true, say: ['bazza', 'Vinnie\'s at the Bowl with a twin-deck VCR. Go!'] },
      { t: 'goto', x: 4, z: 175, r: 7, text: 'Take the copy up to The Lookout', keepHeat: true, say: ['kel', 'Copy\'s rolling. Get the original up the hill!'] },
      { t: 'evade', text: 'Shake off the police', hint: 'evade' },
    ],
    outro: [['bazza', 'Not a scratch on it. You beautiful menace.'], ['trish', 'Ratings are through the roof. One more push.']],
  },
  {
    id: 'ratings', title: 'Ratings War', giver: 'trish', reward: 600, mood: 'dusk', par: 150,
    at: { x: 64, z: 19 }, start: { x: 56, z: 20, yaw: E },
    blurb: 'Put on a show on the Mayor\'s own steps.',
    intro: [
      ['mayor', 'Skateboarding is a blight. A menace. A... what is that camera doing here?'],
      ['trish', 'Live cross, Mr Mayor. The public gets to vote.'],
      ['mayor', 'Then let the public watch this hooligan fall flat on his face.'],
      ['you', 'Keep rolling, Bazza.'],
    ],
    steps: [
      { t: 'score', n: 10000, limit: 120, zone: { x: 70, z: 34, r: 42 }, text: 'Score 10,000 at Town Hall', hint: 'combo', calm: true },
      { t: 'goto', x: 70, z: 40, r: 6, text: 'Get to the top of the steps', say: ['trish', 'Now give them a finish!'] },
      { t: 'gap', gap: 'Town Hall Fifteen', text: 'Jump the Town Hall stairs', hint: 'jump', mark: { x: 70, z: 22 } },
    ],
    outro: [['trish', 'Ninety-one percent say let them skate!'], ['mayor', 'Recount! I demand a recount! And arrest that camera!']],
  },
  {
    id: 'live', title: 'Live at Six', giver: 'kel', reward: 1500, mood: 'night', par: 150, limit: 240,
    at: { x: 152, z: 41 }, start: { x: 172, z: 60, yaw: N },
    blurb: 'Get the master tape across town before the news goes to air.',
    intro: [
      ['kel', 'Grubb\'s called in every cop in the district. They want the master tape.'],
      ['trish', 'We go to air in four minutes. No tape, no story. No story, no Yard.'],
      ['you', 'Then I\'d better make an entrance.'],
      ['mo', 'There\'s a ramp behind the studio. And two buses. Just saying.'],
    ],
    steps: [
      { t: 'heat', stars: 3, floor: 3, say: ['ranger', 'All units. Stop that skateboard.'] },
      { t: 'goto', x: 172, z: -60, r: 8, text: 'Race up Pacific St', keepHeat: true },
      { t: 'goto', x: 110, z: -92, r: 8, text: 'Cut west along Wharf Rd', keepHeat: true },
      { t: 'goto', x: 110, z: 0, r: 8, text: 'Double back down Watt St', keepHeat: true, say: ['kel', 'Roadblock ahead! Cut back through town!'] },
      { t: 'goto', x: 70, z: -14, r: 8, text: 'Swing past Hunter Mall', keepHeat: true },
      { t: 'heat', stars: 4, floor: 4, say: ['trish', 'We\'ve got the chopper on you! The whole city is watching!'] },
      { t: 'goto', x: 30, z: 60, r: 8, text: 'Head south on Darby St', keepHeat: true },
      { t: 'goto', x: -60, z: 84, r: 8, text: 'Tear along Church St', keepHeat: true },
      { t: 'goto', x: -100, z: -20, r: 8, text: 'Make for Channel 3', keepHeat: true },
      { t: 'goto', x: -115, z: -58, r: 7, text: 'Reach the ramp behind the studio', keepHeat: true, say: ['mo', 'Hit it flat out!'] },
      { t: 'gap', gap: 'Bus Jump', text: 'Jump the buses, live on air', hint: 'boost', mark: { x: -115, z: -40 }, finale: true, retry: { x: -115, z: -60, yaw: S } },
    ],
    outro: [['trish', 'He\'s done it! Live at six! The ban is dead!'], ['you', 'Same time next week?']],
  },
];

// Spots where a photographer waits for The Pose.
export const PHOTOS = [
  { name: 'King St Classic', x: -78.7, z: -1.9, hero: true },
  { name: 'Fountain Court', x: -28, z: 38 },
  { name: 'Under the Cranes', x: 12, z: -118 },
  { name: 'Southside', x: 192, z: 14 },
  { name: 'Top of the World', x: 4, z: 186 },
  { name: 'Mall Rats', x: 70, z: -31 },
];

export const SHOP = {
  decks: [
    { name: 'Servo Special', cost: 0, perk: {}, desc: 'Trusty. Slightly warped.' },
    { name: 'Hot Chook', cost: 150, perk: { speed: 1.06 }, desc: '+6% top speed' },
    { name: 'Milk Bar', cost: 200, perk: { pop: 1.08 }, desc: '+8% pop' },
    { name: 'Nobbys Swell', cost: 300, perk: { turn: 1.15, balance: 1.3 }, desc: 'Sharper carving, steadier grinds' },
    { name: 'Bin Night', cost: 400, perk: { grind: 1.4 }, desc: '+40% grind points' },
    { name: 'Southerly', cost: 500, perk: { fizz: 1.6 }, desc: '+60% Fizz from combos' },
    { name: 'Prime Time', cost: -1, perk: { speed: 1.08, pop: 1.08, fizz: 1.3 }, desc: 'Finish the story. A bit of everything.' },
    { name: 'Crossing', cost: 800, perk: { flip: 0.85, accel: 1.2 }, desc: 'Faster flips and push' },
  ],
  looks: [
    { name: 'Dazza', cost: 0 }, { name: 'Kel', cost: 0 }, { name: 'Big Mo', cost: 0 }, { name: 'Shazza', cost: 200 },
    { name: 'Trent', cost: 250 }, { name: 'Vinnie', cost: 300 }, { name: 'Jet', cost: 400 }, { name: 'Prime Time', cost: -1 },
  ],
};
