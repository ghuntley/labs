import { objs, tools, seq, any, ask, P, talk, lab, dial, scan, path, fly, beat, grow, echo, hear, speak, make } from './dsl.js';

export default {
  trade: P('An even trade', 'Rocky is building something odd. Find out what he wants.', { partner: 'rocky' },
    talk('Strike a bargain between worlds.', [
      hear('give science ask', ['give fuel ask', 'stop science ask'], { cue: 'a', mean: { 'give science ask': 'Will you give me a machine full of human science?', 'give fuel ask': 'Will you give me fuel?', 'stop science ask': 'Should we stop doing science?' } }),
      speak('yes give science', 'Agree to give him all of human science.', ['no', 'fuel', 'stop']),
      speak('you give me', 'Ask him for something in return.', ['sleep', 'eat', 'bad'], { cue: 'b' }),
      hear('yes me give', ['no me give', 'yes you wait'], { cue: 'c', mean: { 'yes me give': 'Yes, I will give it.', 'no me give': 'No, I will not.', 'yes you wait': 'Yes, but you must wait.' } }),
    ])),

  scrub: P('Housekeeping', 'Scrape the sludge out of the fuel bays and sterilise each one.', { partner: 'rocky' },
    path('Clean out the fuel bays.', {
      theme: 'bays', map: ['S.a.b.c', '.#.#.#.', '..d...e'], order: 'abcde',
      items: { a: { name: 'Bay 1', look: 'sludge', skill: 'hold' }, b: { name: 'Bay 3', look: 'sludge', skill: 'hold', cue: 'c2' }, c: { name: 'Bay 4', look: 'sludge', skill: 'hold', cue: 'c3' }, d: { name: 'Bay 6', look: 'sludge', skill: 'hold', cue: 'c4' }, e: { name: 'Bay 5', look: 'sludge', skill: 'tap', cue: 'c5' } },
      cues: { 0: 'c1' }, early: 'Work through the bays in order.',
    })),

  install: P('Spare tanks', 'Bolt Rocky\'s replacement tanks into the empty bays while he tends the breeders.', { partner: 'rocky' },
    path('Fetch each tank and fit it to a mount.', {
      theme: 'bays', map: ['a..m...', '.#.#.#.', 'S.....m', '.#.#.#.', 'a..m..a'],
      items: { a: { name: 'Tank', look: 'fuel', say: 'One tank in hand.' }, m: { name: 'Mount', look: 'mount', uses: 'a', skill: 'tap', wait: 'Fetch a tank first.', say: 'Bolted down.', becomes: 'fuel' } },
      cues: { 1: ['i1', 'i2'], 4: 'i3', end: 'i4' },
    })),

  final: P('Taumoeba-82.5', 'The last stretch: from Venus-tough to Threeworld-tough.', { partner: 'rocky' },
    grow('Push the strain past 8% nitrogen.', { tanks: 6, gens: 10, from: 3.5, to: 8.25, unit: '%', lucky: 4, split: 1, marks: [[0.7, 'f1']], cues: { end: ['f2', 'f3'] } })),

  ritual: P('Daily ritual', 'Cut the engines and look back along the course for one familiar spark.',
    scan('Find Rocky\'s engine flare.', { theme: 'ir', cues: { 0: 'r1', end: ['r2', 'r3'] }, kinds: { f: { name: 'Engine flare', look: 'flare2', want: 1, at: [610, 330] }, n: { name: 'noise', look: 'noise', n: 10, no: 'Only noise.' } } })),

  balance: P('Mini-farms', 'Hang a farm under each beetle and trim the balance with a counterweight.',
    dial('Trim each beetle so its centre of mass stays put.', {
      theme: 'balance', cues: { 0: 'b1' },
      dials: [{ name: 'Counterweight', min: 0, max: 10, at: 0 }, { name: 'Offset', min: 0, max: 8, at: 0 }],
      gauges: [{ name: 'Pitch trim', mix: [10, -5], unit: 'g' }, { name: 'Added mass', mix: [20, 0], unit: 'g' }],
      goals: [{ want: [40, 120], cue: 'b2', say: 'John first.' }, { want: [55, 160], cue: 'b3', reset: 1, say: 'Now Paul.' }, { want: [30, 100], reset: 1, say: 'And Ringo.', done: 'All three trimmed.' }],
    })),

  contain: P('Containment', 'Cut every path the infection could take to the main tanks.',
    lab('Isolate the fuel.', {
      theme: 'panel', objs: objs('h:Heater:heater:on', 'b:Breaker:switch:on', 'f:Fuel sensors:gauge', 'e:Engines:engine:on', 'v:Vents:vent:on'),
      steps: seq(['h', 'Heater off.', { st: '' }], ['b', 'Breaker pulled.', { cue: 'k1', st: '', fx: 'clunk' }], ['f', 'All bays read 96.415 °C.', { cue: 'k2', st: 'on' }], ['e', 'Engines cold.', { cue: ['k3', 'k4', 'k5'], st: '', fx: 'clunk' }]),
      traps: { v: 'The vents do not reach the fuel. Think about what connects the two halves.' }, early: 'The heater line is the direct route. Deal with that first.', list: 1,
    })),

  purge: P('Emptying the ship', 'Vent the cabin air, then fill the ship with pure nitrogen.',
    dial('Vent down, seal, and flood.', {
      theme: 'gauge', cues: { 0: 'p1' },
      dials: [{ name: 'Vent', min: 0, max: 10, at: 0 }, { name: 'Nitrogen feed', min: 0, max: 10, at: 0 }],
      gauges: [{ name: 'Air left', mix: [-10, 0], base: 100, unit: '%' }, { name: 'Cabin pressure', mix: [-10, 10], base: 100, unit: '%' }],
      goals: [{ want: [50, null], cue: 'p2', say: 'Open the vent halfway.' }, { want: [10, null], cue: 'p3', say: 'Take it down to ten percent.' }, { want: [10, 100], cue: 'p4', say: 'Now flood with nitrogen back to full pressure.' }],
    })),

  quarantine: P('Thirteen boxes', 'Seal every farm inside its own nitrogen-filled box.',
    lab('Box, flood and tape each group of farms.', {
      theme: 'bench', objs: objs('a:Beetle farms:farm', 'b:Breeders 1–5:tank', 'c:Breeders 6–10:tank'), tools: tools('n:Nitrogen box:box', 't:Duct tape:tape'),
      steps: ['a', 'b', 'c'].flatMap((o, i) => [{ do: 'n>' + o, id: 'n' + o, say: 'Boxed in nitrogen.', st: 'dim', cue: i === 0 ? 'q1' : undefined }, { do: 't>' + o, id: 't' + o, if: 'n' + o, say: 'Taped to the wall.', st: 'on', cue: i === 0 ? 'q2' : undefined, wait: 'Box it before you tape it.' }]),
      cues: { end: 'q3' },
    })),

  hunt: P('Which farm?', 'One of these farms let the Taumoeba out. Check them all.',
    lab('Check each farm, then set a bait slide beside it.', {
      theme: 'bench', objs: objs('a:Steel mini-farms:farm', 'b:Xenonite breeders:tank'), tools: tools('r:Read gauge:gauge', 's:Bait slide:slide'),
      steps: [{ do: 'r>a', id: 'ra', say: 'Healthy.', fact: 'Steel farms healthy' }, { do: 'r>b', id: 'rb', say: 'Healthy.', fact: 'Xenonite farms healthy' },
        { do: 's>a', id: 'sa', if: ['ra', 'rb'], say: 'After a day the slide is untouched.', cue: 'h3', st: 'on', wait: 'Read the gauges first.' }, { do: 's>b', id: 'sb', if: 'sa', say: 'Bait set beside the breeders.', cue: 'h4', st: 'dim', wait: 'Rule out the beetle farms first.' }],
      cues: { 2: ['h1', 'h2'] },
    })),

  reveal: P('Morning results', 'Check the bait slides beside the xenonite breeders.',
    scan('Inspect the slides.', { theme: 'benchrow', layout: 'grid', cols: 5, cues: { 1: 'x1', end: 'x2' }, need: 5, kinds: { c: { name: 'Cleared slide', look: 'clearslide', n: 10, want: 1, say: 'Eaten clean.' } } })),

  maze: P('Tennis balls in a jungle', 'At molecular scale xenonite is a thicket. A gas molecule bounces off. Something alive can feel its way through.',
    path('Steer a Taumoeba through the xenonite lattice.', { theme: 'lattice', map: ['S.#....#...', '.##.##.#.#.', '....#..#.#G', '.####.##.#.', '......#..#.', '###.......#'], goalLook: 'dot', goalName: 'Food', cues: { 0: 'm1', end: 'm3' }, marks: { 8: 'm2' } })),

  sandwich: P('The sandwich test', 'Two strains, two barriers. Find out what evolved.',
    lab('Expose each sealed sample.', {
      theme: 'bench', objs: objs('x:Behind xenonite:disc', 'p:Behind plastic:plastic'), tools: tools('w:Wild strain:vial', 'b:Bred strain:vial2'),
      steps: [{ do: 'w>x', id: 'a', say: 'The wild strain stays out.', fx: 'look', fact: 'Wild strain blocked by xenonite' }, { do: 'w>p', id: 'b', say: 'The wild strain is blocked by plastic.', fact: 'Wild strain blocked by plastic' }, { do: 'b>p', id: 'c', if: ['a', 'b'], say: 'Plastic holds against the bred strain.', fact: 'Bred strain blocked by plastic' }, { do: 'b>x', id: 'd', if: 'c', say: 'The black layer vanishes. They came straight through.', cue: 's3', st: 'bad', fx: 'zap', fact: 'Bred strain crosses xenonite', wait: 'Check the bred strain against plastic first.' }],
      cues: { 0: 's1', 2: 's2' }, early: 'Controls first: try the wild strain.', soft: 1,
      asks: [ask('Why can only the bred strain cross xenonite?', ['Breeding in xenonite tanks also selected for hiding inside it', 'Xenonite dissolves in nitrogen', 'The wild strain was dead'], { why: { 1: 'The tanks are intact and airtight.', 2: 'The wild controls were thriving.' } })],
    })),

  silence: P('No light', 'Look for the flare where it ought to be.',
    scan('Search the patch of sky where Rocky should be.', { theme: 'ir', waves: [{ empty: 4, pre: 'n1', none: 'Dark.' }, { empty: 4, say: 'The next day.', none: 'Still dark.' }], cues: { end: 'n2' } })),

  launch: P('Go home, little guys', 'Load the findings and send all four beetles to Earth.',
    lab('Arm and launch the beetles.', {
      theme: 'panel', objs: objs('j:John:beetle', 'p:Paul:beetle', 'g:George:beetle', 'r:Ringo:beetle'),
      steps: any(...['j', 'p', 'g', 'r'].map(k => [k, 'Away.', { st: 'gone', fx: 'heat' }])), cues: { 0: 'l1', end: ['l2', 'l3'] },
    })),

  sweep: P('The biggest flashlight', 'Sweep the drive plume around the sky and watch for a reflection.',
    fly('Swing the ship through a full search circle.', { theme: 'space', from: [50, 12], to: [[80, 30, 8], [50, 48, 8], [20, 30, 8]], cues: { 0: 'w1', 2: 'w2' } }),
    scan('Watch for the echo.', { theme: 'ir', cues: { end: 'w3' }, kinds: { e: { name: 'Echo', look: 'blink', want: 1, at: [700, 210] }, n: { name: 'noise', look: 'noise', n: 12, no: 'Nothing reflected there.' } } }),
    lab('Range the echo.', { theme: 'panel', objs: objs('e:Echo delay 28 s:screen:on'), asks: [ask('Light covers 300,000 km a second and the echo took 28 s for the round trip. How far?', ['About 4 million km', 'About 8 million km', 'About 400,000 km'], { cue: ['w4', 'w5'], why: { 1: 'That is there and back. Halve it.', 2: 'Check your zeros.' } })] })),

  approach: P('By thruster light', 'Close in on steering thrusters alone so the scope stays live.',
    fly('Creep up on the contact and stop alongside.', { theme: 'space', from: [8, 30], cap: 4, to: [[45, 22, 7], [82, 34, 6]], slow: 2, cues: { 0: 'a1', 1: 'a2', end: 'a3' } })),

  leap: P('Fifty metres of dark', 'One jump across the gap to a ship you can barely see.',
    fly('Push off and drift across to the Blip-A.', { theme: 'leap', from: [10, 30], to: [[86, 30, 9]], cap: 6, cues: { 0: 'j1', end: 'j2' }, edge: 'You sail wide. Reel in and jump again.' }),
    beat('Loop the tether over the antenna.', { theme: 'lasso', rounds: [{ n: 2, kind: 'stop', speed: 0.9, zone: 1.2, pre: 'j3', cue: 'j4' }], no: 'The loop slips off. Again.' })),

  decon: P('Clean crossing', 'Nothing from the Blip-A comes aboard until it is sterile.', { partner: 'rocky' },
    lab('Sterilise everything that crosses over.', {
      theme: 'tunnel', split: 1, cues: { 0: 'd1', end: 'd2' }, objs: objs('l:Laptop case:box', 't:Tools:wrench', 'r:Travel ball:ball'), tools: tools('n:Nitrogen bath:flask:1', 'c:Check:ray:0'),
      steps: ['l', 't', 'r'].flatMap(o => [{ do: 'n>' + o, id: 'n' + o, say: 'Bathed in nitrogen.', st: 'dim', fx: 'cool' }, { do: 'c>' + o, id: 'c' + o, if: 'n' + o, say: 'Clean.', st: 'on', wait: 'Rocky has not sterilised that yet.' }]),
    })),

  supper: P('What\'s for dinner?', 'Earth food is gone and Eridian food is poison. Rocky has one more idea.', { partner: 'rocky' },
    talk('Follow Rocky\'s train of thought.', [
      hear('eat life ask', ['eat fuel ask', 'save life ask'], { cue: 'a', mean: { 'eat life ask': 'Could you eat life from Adrian?', 'eat fuel ask': 'Could you eat fuel?', 'save life ask': 'Should we save that life?' } }),
      speak('astrophage heat', 'Object that Astrophage is far too hot.', ['cold', 'good', 'sleep'], { cue: 'b' }),
      hear('eat predator', ['eat astrophage', 'predator eat you'], { cue: 'c', mean: { 'eat predator': 'No. Eat the Taumoeba.', 'eat astrophage': 'Eat the Astrophage.', 'predator eat you': 'The Taumoeba will eat you.' } }),
    ])),

  garden: P('Morning walk', 'Take the path through your rock garden to the meeting room.',
    path('Stroll to the meeting room.', { theme: 'garden', map: ['S...#....', '.##.#.##.', '..a...#..', '#.###...G', '....b.#..'], items: { a: { name: 'Banded stones', look: 'gems', cue: 'g1' }, b: { name: 'Resting bench', look: 'bench', cue: 'g2' } }, goalLook: 'door', goalName: 'Meeting room', cues: { end: 'g3' }, notYet: 'No rush. Enjoy the garden.' })),

  lesson: P('Class is in session', 'Settle thirty excited students and open the lesson in their own language.', { partner: 'kids' },
    talk('Speak to the class on the organ.', [
      speak('many stop', 'Settle the class: "everyone, stop".', ['go', 'eat', 'big'], { pre: 't1', after: 'Mostly settled.' }),
      hear('ask time', ['sleep time', 'eat time'], { cue: 't2', mean: { 'ask time': 'Is it question time?', 'sleep time': 'Is it time to sleep?', 'eat time': 'Is it lunch?' } }),
      make('light', 'Play the word for light.', ['heat', 'see', 'air'], { cue: 't3' }),
      echo('hurry', { cue: 't4', after: 'The whole front row bounces.' }),
      speak('light hurry ask', 'Ask how fast light goes: "light, fast, question".', ['sleep', 'world', 'me'], { after: 'Hands, or rather claws, start to rise.' }),
    ], { theme: 'organ' })),
};
