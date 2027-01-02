// Every playable set piece in the story.
const pct = v => `${Math.round(v)}%`;
const cr = v => `${Math.round(v)} cr`;
const usd = v => `$${Math.round(v)}k`;
const bn = v => `$${Math.round(v)}B`;

// A conduit from (x, y) along moves R L U D.
const W = 7;
const line = (x, y, moves) => { const p = [y * W + x]; for (const m of moves) { x += m === 'R' ? 1 : m === 'L' ? -1 : 0; y += m === 'D' ? 1 : m === 'U' ? -1 : 0; p.push(y * W + x); } return [p[0], p[p.length - 1], p]; };
const cells = (...c) => c.map(([x, y]) => y * W + x);

// lon/lat to the flat world map used by the operations view
const geo = (lon, lat) => [lon * 3.2, -(lat - 12) * 3.6];
const world = list => list.map(([n, lon, lat, k, v]) => [n, ...geo(lon, lat), k, v]);

export const MISSIONS = {
  // ------------------------------------------------------------ 1
  skywatch: { kind: 'sort', set: 'scope', par: 50, n: 14, every: 2.4, goal: 'Sort tonight’s contacts before they leave the scope.', tip: 'File known rocks, flag new ones, discard glitches.',
    bins: [['File', 'In the catalogue'], ['Flag', 'New and real'], ['Discard', 'Glitch or satellite']],
    kinds: [
      { name: 'Slow steady streak', text: 'Matches catalogue entry 4179. Right where it should be.', bin: 0, look: 'streak', why: 'That one was already in the catalogue.' },
      { name: 'Faint mover', text: 'Catalogued comet, on its predicted track.', bin: 0, look: 'streak', why: 'Known comets just get filed.' },
      { name: 'Unlisted mover', text: 'Steady motion across four frames. No catalogue match.', bin: 1, look: 'new', why: 'A real, unlisted object should be flagged.' },
      { name: 'Fast unlisted object', text: 'Consistent track, moving quickly. Not in any catalogue.', bin: 1, look: 'new', sp: 1.4, why: 'Fast and unknown is exactly what you flag.' },
      { name: 'Single bright pixel', text: 'Appears in one frame only.', bin: 2, look: 'glitch', why: 'One frame only means a cosmic ray. Discard it.' },
      { name: 'Blinking line', text: 'Crosses the whole frame in seconds. Transponder active.', bin: 2, look: 'sat', sp: 1.5, why: 'That was a satellite.' }],
    final: { name: 'Impossible return', text: 'Albedo 0.73. A perfect circle ten kilometres wide. No match anywhere.', bin: 1, look: 'ring', sp: 0.6, why: 'Strange, but it is in every frame. Look again.' } },
  track: { kind: 'track', set: 'scope', par: 45, n: 5, goal: 'Predict where the Gudrum Ring will appear next.', tip: 'Each gap is shorter than the last. Mark the next position and observe.',
    notes: ['Found it, a little short of a natural orbit.', 'It is falling in from above the planets.', 'Slower again.', 'Nothing natural brakes like this.'] },
  tribute: { kind: 'ops', mode: 'gather', set: 'globe', par: 90, time: 150, units: 3, cap: 2, need: 16, speed: 75, workS: 2, unit: 'Convoy', icon: 'ingot', statName: 'Tons delivered', workText: 'Loading bullion', rotate: true, abil: { rush: 2 }, rush: 'Emergency airlift',
    goal: 'Deliver 16 loads of precious metal to the Horvath pickup points.', tip: 'Send convoys to vaults and mines. Loaded convoys head for the nearest pickup.', late: 'The deadline passed with the tribute unpaid.',
    nodes: world([['South Africa pickup', 28, -26, 'depot'], ['Russia pickup', 60, 56, 'depot'], ['Fort Knox', -86, 38, 'site', 3], ['Ottawa', -76, 46, 'site', 2], ['Lima', -77, -12, 'site', 2], ['London', 0, 51, 'site', 3], ['Zurich', 9, 47, 'site', 2], ['Norilsk', 88, 68, 'site', 3], ['Mumbai', 73, 19, 'site', 2], ['Beijing', 116, 40, 'site', 2], ['Kalgoorlie', 121, -31, 'site', 2], ['Harare', 31, -17, 'site', 2]]), reach: 200 },

  // ------------------------------------------------------------ 2
  firewood: { kind: 'chop', set: 'woods', par: 30, n: 16, bar: 'Cord stacked', strain: 'Fatigue', goal: 'Split sixteen logs. Swing as the marker crosses the notch.' },
  miracon: { kind: 'deal', set: 'con', me: 'ty', par: 60, target: 0.55, walk: false, goal: 'Convince Wathaet to gamble on human goods.', open: 'Wathaet eyes you over his translator collar.',
    scale: [0, 100, pct], labels: { offer: 'Interest', press: 'Pitch', give: 'Sympathize', read: 'Size him up', bluff: 'Talk big', close: 'Shake on it' },
    parties: [{ who: 'wat', name: 'Wathaet', offer: 0.1, limit: 0.5, trust: 40, moods: ['wary', 'eager', 'pressed', 'calm'], first: 'wary' }],
    cards: [{ label: 'Quote Rule Nine', vs: ['wary', 'calm', 'eager'], hit: '“Never assume the hold is empty.” His mane ripples with delight.', trust: 15, set: 'eager' },
      { label: 'Mention his debts', hidden: true, vs: ['pressed', 'calm', 'wary'], hit: 'You guess at the mortgage on his ship. He stops pretending.', set: 'pressed' },
      { label: 'Two hundred samples', cost: 1, hit: 'One afternoon, two hundred chances. Even a long shot looks cheap.', lift: 0.2 }] },

  // ------------------------------------------------------------ 3
  samples: { kind: 'search', set: 'hold', par: 50, time: 100, a: 'Scan cup', title: 'Two hundred paper cups', goal: 'Find the few samples a Glatun might value.', tip: 'Sweep the scanner over the cups. Probe where the signal peaks.',
    items: [['Black pepper', 'Fabet sneezes for a full minute. Promising?'], ['Cheddar', 'Compatible with Rangora digestion. A modest market.'], ['Cinnamon', 'The scanner hums approvingly.'], ['Vanilla', 'Wathaet calls it “interesting, for soap.”'], ['Cup 156', 'Dark, thick and sweet. The scanner has no category for it.']],
    duds: ['Ketchup. Mildly corrosive.', 'A cup of cola. Violently toxic!', 'Instant noodles. Inert.', 'Pickle brine. Just sad.'] },
  deal1: { kind: 'deal', set: 'hold', me: 'ty', par: 60, target: 0.55, goal: 'Trade syrup for Glatun circuitry.', open: 'Drath is trying very hard to look sober.',
    scale: [0.1, 3.5, v => `${v.toFixed(1)} : 1`], labels: { offer: 'Chips per syrup' },
    parties: [{ who: 'drath', name: 'Drath', offer: 0.05, limit: 0.45, trust: 25, moods: ['greedy', 'wary', 'eager', 'proud'], first: 'greedy' }],
    cards: [{ label: 'Pour another round', hit: 'Drath accepts a second cup. His mane softens.', calm: 25, trust: 15, gain: 0.08, set: 'eager' },
      { label: '“Those chips are scrap”', hidden: true, cost: 1, hit: 'You repeat what Fabet let slip. Drath deflates.', lift: 0.25, gain: 0.25 },
      { label: 'Only source on Earth', vs: ['greedy', 'proud'], hit: 'Nobody else is selling. Drath knows it.', set: 'pressed' }] },
  deal2: { kind: 'deal', set: 'office', me: 'ty', par: 60, target: 0.55, goal: 'Get seed money from Weasley Rayl on fair terms.', open: 'Rayl folds his newspaper.',
    scale: [200, 1100, usd], labels: { offer: 'Advance' },
    parties: [{ who: 'rayl', name: 'Rayl', offer: 0.05, limit: 0.5, trust: 30, moods: ['calm', 'greedy', 'proud', 'eager'], first: 'calm' }],
    cards: [{ label: 'Hand him a chip', hit: 'He turns the sliver of alien circuitry in the light.', lift: 0.15, set: 'eager' },
      { label: 'Flatter the firm', vs: ['proud', 'calm'], hit: '“The house that opened the stars.” He likes the sound of that.', trust: 15, calm: 15 },
      { label: 'A rival in New York', hidden: true, cost: 1, hit: 'His oldest rival would kill for this. The number jumps.', lift: 0.2, set: 'pressed' }] },

  // ------------------------------------------------------------ 4
  smuggle: { kind: 'ops', mode: 'run', set: 'nightmap', par: 50, time: 120, eyes: 4, eyeR: 80, unit: 'Truck', statName: 'Delivered', speed: 70, abil: { decoy: 1 }, decoy: 'Fake phone rant', decoyText: 'You curse the aliens into your phone. Attention drifts elsewhere.',
    goal: 'Get six barrels to Homer’s Field without being noticed.', tip: 'Pick a destination. The main road is fast but watched. Take cover when a patrol nears.',
    names: ['Franconia', 'Sugar Hill', 'Mill Road', 'Bethlehem', 'Carroll', 'Homer’s Field', 'Easton', 'Covered Bridge', 'Twin Mountain', 'Bretton Woods', 'Crawford Notch', 'Bartlett', 'Landaff', 'Route 3', 'Route 302', 'Fabyan', 'Jackson', 'Glen', 'Benton', 'Kinsman Notch', 'Lincoln', 'Sawyer River', 'Bear Notch', 'Conway'] },
  auction: { kind: 'auction', set: 'office', par: 80, stock: 26, lots: 9, unit: 100, goal: 2300, goalText: 'Auction 26 cases of Glatun chips for a fortune.',
    bidders: [['Zurich Capital', 1400, 1.15], ['Pacific Dynamics', 1800, 1.0], ['Meridian Labs', 900, 1.3], ['Northgate Group', 1600, 0.95], ['Halvorsen AG', 1100, 1.1], ['Orbital Ventures', 800, 1.25]] },

  // ------------------------------------------------------------ 5
  deal3: { kind: 'deal', set: 'bar', me: 'wat', par: 60, target: 0.55, goal: 'Sell Kolu a barrel of Dragon’s Tears.', open: 'Kolu folds his arms.', scale: [200, 750, cr], labels: { offer: 'Price per barrel' },
    parties: [{ who: 'kolu', name: 'Kolu', offer: 0.1, limit: 0.45, trust: 15, moods: ['greedy', 'wary', 'proud', 'pressed'], first: 'wary' }],
    cards: [{ label: 'Settle your tab', hit: 'Fifty credits, paid in full. Kolu blinks.', trust: 25, calm: 20, gain: 0.06 },
      { label: 'Listen to the crowd', vs: ['greedy', 'pressed', 'proud'], hit: 'Through the door comes a chant for more.', lift: 0.2, set: 'pressed' },
      { label: 'The bar down the corridor', hidden: true, cost: 1, hit: 'His competitor would love an exclusive.', lift: 0.2 }] },
  market1: { kind: 'hype', set: 'station', par: 90, time: 130, stock: 150, base: 20, goal: 6500, debt: 1200, due: 50, party: 600, goalText: 'Build a craze for Dragon’s Tears, clear the debt, then cash in.',
    districts: [['Kolu’s Row', 0, 0, 0.9, [1, 2, 3]], ['Dock Ward', -22, 8, 0.8, [0, 4]], ['Merchant Ring', 20, 10, 1.3, [0, 5]], ['Low Stacks', -4, 22, 0.8, [0, 4, 5]], ['Embassy Tier', -26, 28, 1.6, [1, 3]], ['Gilded Spire', 22, 30, 1.8, [2, 3]]] },
  land: { kind: 'land', set: 'daymap', par: 70, time: 180, cash: 1500, goal: 0.6, goalText: 'Quietly acquire 60% of the maple land.', late: 'The season turned before you held enough land.' },

  // ------------------------------------------------------------ 6
  smuggle2: { kind: 'ops', mode: 'run', set: 'nightmap', par: 70, time: 150, units: 2, strict: true, rotate: true, eyes: 5, eyeR: 80, unit: 'Truck', statName: 'Trucks through', speed: 75, abil: { decoy: 2 }, decoy: 'Decoy convoy', decoyText: 'Empty trucks with their lights blazing draw the watchers off.',
    goal: 'Bring both truckloads to the landing field unseen.', tip: 'Switch trucks with the tabs. Hide one while the other moves.',
    names: ['Colebrook', 'Errol', 'Dixville', 'Upton', 'Andover', 'Rumford', 'Pittsburg', 'Millsfield', 'Dummer', 'Berlin', 'Bethel', 'Byron', 'Stratford', 'Groveton', 'Milan', 'Gorham', 'Gilead', 'Hanover', 'Lancaster', 'Whitefield', 'Jefferson', 'Randolph', 'Shelburne', 'Success'] },
  deal4: { kind: 'deal', set: 'office', me: 'ty', par: 80, target: 0.55, lev: 2, goal: 'Play three trading houses against each other.', open: 'Three houses, one seller.', scale: [10, 82, v => `${Math.round(v)} cr/gal`], labels: { offer: 'Bid' },
    parties: [{ who: 'hetun', name: 'Gorku Corp', offer: 0.15, limit: 0.42, trust: 35, moods: ['proud', 'calm', 'greedy'] }, { who: 'hurin', name: 'Hurin', voice: 'hetun', offer: 0.2, limit: 0.45, trust: 40, moods: ['eager', 'calm', 'pressed'] }, { who: 'limaror', name: 'Limaror', voice: 'drath', offer: 0.1, limit: 0.4, trust: 25, moods: ['greedy', 'pressed', 'wary'] }],
    cards: [{ label: 'Reveal the 60% stake', all: true, hit: 'Every house recalculates at once.', lift: 0.12, gain: 0.12 }, { label: 'Twenty years to regrow', vs: ['greedy', 'proud', 'calm'], hit: 'Scarcity, guaranteed by nature.', lift: 0.15 }, { label: 'Price of a cheap meal', hidden: true, cost: 1, hit: 'You show them you know what a credit buys.', lift: 0.15, set: 'pressed' }] },

  // ------------------------------------------------------------ 7
  industry1: { kind: 'industry', set: 'system', par: 150, time: 360, goal: 'Build an eight-beam array and prove it can pay.', home: 'Venus array', res: { cr: 700, metal: 120, pgm: 6, fuel: 150 }, have: { mirrors: 20, collector: 2, tug: 2 }, income: 3, rate: 1.3, sun: 1.1,
    builds: ['mirrors', 'collector', 'tug', 'refinery'], start: [[0, 2, 2]],
    rocks: [['Icarus', 1.0, 0.4, 500, { metal: 0.7, fuel: 0.28, pgm: 0.02 }], ['Aten 7', 1.3, 2.2, 600, { metal: 0.95, pgm: 0.05 }], ['Hathor', 1.5, 4.0, 500, { fuel: 0.8, metal: 0.2 }], ['Midas', 1.8, 5.3, 400, { metal: 0.85, pgm: 0.15 }, false]],
    goals: [{ k: 'beams', need: 8, text: 'Eight working beams' }, { k: 'made', what: 'metal', need: 500, text: 'Metal mined' }, { k: 'made', what: 'cr', need: 1200, text: 'Credits earned' }], botBeams: 8 },
  heat1: { kind: 'heat', set: 'rock', par: 45, time: 120, work: 10, cover: 0.7, band: [0.4, 0.85], power: 1.3, spot: 0.6, body: 'rock', bar: 'Surface warmed', strain: 'Boil-off', goal: 'Warm Icarus evenly with the first beams.', fail: 'Icarus vented and tumbled off. Spread the heat around.' },

  // ------------------------------------------------------------ 8
  sabotage: { kind: 'ops', mode: 'raid', set: 'snowmap', par: 80, time: 170, units: 2, sites: 7, stock: 1, need: 5, eyes: 4, eyeR: 75, eyeSp: 38, workS: 2.5, speed: 80, unit: 'Crew', home: 'Sugar house', icon: 'tree', statName: 'Stands spoiled', workText: 'Pulling taps', abil: { decoy: 2 }, decoy: 'Invite them to supper', decoyText: 'Word of a hot supper draws the patrols away.',
    goal: 'Quietly spoil five tapped stands. Nobody gets hurt.', tip: 'Send crews to tapped stands. Hide when patrols come close.', fail: 'Too many crews were picked up.' },

  // ------------------------------------------------------------ 9
  evade: { kind: 'ops', mode: 'run', set: 'snowmap', par: 60, time: 120, chain: 3, strikes: 3.6, unit: 'Team', statName: 'Shelters reached', speed: 85, abil: { rush: 2 }, rush: 'Sprint', legText: 'Into the old mine, and out the back. Keep moving.',
    goal: 'Move between three mine shelters ahead of the bombardment.', tip: 'Red circles mark incoming strikes. Route around them.', fail: 'The bombardment caught the team in the open.', late: 'The Horvath found the last transmitter.' },
  climb: { kind: 'fly', mode: 'course', set: 'slope', ground: true, ship: 'atv', par: 60, time: 100, gates: 14, gap: 160, gateR: 16, speed: 48, bend: 0.4, hazards: 4, hazardK: 0.3, misses: 7, turn: 1.1, size: 0.4, hpName: 'ATV', end: 'The summit',
    goal: 'Race the ATV up Mount Moriah before the Horvath ship comes over.', fail: 'The ATV is wrecked. Steer around the boulders.', late: 'The Horvath ship passed overhead before you reached the top.' },
  harvest: { kind: 'ops', mode: 'gather', set: 'daymap', par: 80, time: 150, units: 3, sites: 7, stock: 3, cap: 3, need: 18, workS: 1.6, speed: 75, rotate: true, unit: 'Crew', home: 'Sugar house', icon: 'drop', statName: 'Sap hauled', workText: 'Emptying buckets', abil: { rush: 3 }, rush: 'Call the neighbours', bark: 'ops.good',
    goal: 'Haul eighteen loads of sap to the sugar house.', tip: 'Each crew carries three loads and brings them home on its own.' },

  // ------------------------------------------------------------ 10
  mapping: { kind: 'trace', set: 'neural', par: 40, time: 100, work: 32, path: 'wave', wobble: 0.12, radius: 1.2, a: 'Focus', body: 'neural', bar: 'Mapped', strain: 'Feedback', goal: 'Keep your focus on the drifting memory.', fail: 'Feedback overload. Louisa resets the mapping.' },
  research: { kind: 'leads', set: 'neural', par: 60, pts: 16, goal: 'Learn how the galaxy really works.', tip: 'Follow leads with insight. Some pay you back; some are advertisements.',
    leads: [['Who are the Horvath?', -0.7, -0.5, 2, 'Squid-like, raised in creches, uplifted long ago by the Glatun.'], ['Big Bargo’s Bargains', -0.1, -0.75, 2, 'An advertisement. You now know where to buy a used grav plate.', [], 'dud'], ['The Glatun Federation', 0.6, -0.5, 2, 'Thirty-two systems, fourteen trading species, and a shrinking fleet.'],
      ['How ships fight', -0.75, 0.1, 3, 'Lasers, missiles and gravity guns, all fed by enormous power plants.', [0]], ['Galactic market prices', 0.05, -0.1, 1, 'Knowing the going rates saves hours. +4 insight.', [0, 2], 'bonus'], ['Nine hungry neighbours', 0.7, 0.1, 3, 'Expansionist powers ring the Federation. The Rangora are strongest.', [2]],
      ['Celebrity gossip', 0.85, 0.6, 2, 'Saenc Mori is apparently feuding with a slug.', [5], 'dud'], ['What drives a starship', -0.4, 0.55, 3, 'Helium-three conversion. A single freighter juggles half a terawatt.', [3]], ['Why platinum?', 0.25, 0.6, 3, 'Reactors are spheres of platinum-group metal. Whoever refines it holds real power.', [7, 5], 'key']] },

  // ------------------------------------------------------------ 11
  ascent: { kind: 'fly', mode: 'course', set: 'ascent', ship: 'tug', par: 60, time: 120, gates: 16, gap: 450, gateR: 50, hazards: 4, hazard: 'sat', drift: true, rise: 0.12, bend: 0.3, end: 'Dock with Monkey Business', goal: 'Fly Paw Four up through the debris belt and dock.' },
  haul: { kind: 'fly', mode: 'haul', set: 'earth', ship: 'tug', par: 100, time: 200, items: 12, cap: 3, item: 'mirror', what: 'mirrors', dock: 'the assembly point', hazards: 14, hazard: 'sat', arena: 1100, goal: 'Gather twelve mirrors, three at a time, and bring them to the assembly point.' },

  // ------------------------------------------------------------ 12
  peel: { kind: 'trace', set: 'rock', par: 45, time: 110, work: 36, path: 'spiral', wobble: 0.14, body: 'iron', bar: 'Iron peeled', strain: 'Tangle', goal: 'Draw a clean strand of molten iron off Icarus.', fail: 'The strand wrapped back around the core.' },
  repair: { kind: 'rings', set: 'hold', par: 50, time: 130, stages: [3, 4, 5], goal: 'Realign the separator’s counter-rotating plates.', tip: 'Turn the chosen ring until its notch meets the mark, then seat it. Neighbours drag along.', between: 'First stage seated. Now the inner stack.' },
  spin: { kind: 'spin', set: 'rock', par: 40, time: 110, work: 28, body: 'glass', bar: 'Disc formed', strain: 'Fractures', goal: 'Spin the molten glass into a disc. Keep spin and heat in their bands.' },

  // ------------------------------------------------------------ 13
  hover: { kind: 'fly', mode: 'hover', set: 'range', ship: 'fury', par: 50, time: 110, gates: 10, gap: 260, gateR: 42, speed: 80, turb: 0.45, bend: 0.3, hazards: 0, end: 'Landing pad', goal: 'Wrestle the prototype through the test course.', fail: 'The gravity field collapsed.' },

  // ------------------------------------------------------------ 14
  industry2: { kind: 'industry', set: 'system', par: 200, time: 480, goal: 'Melt Connie whole, bank an artificial comet and raise a great mirror.', home: 'Distributed Solar Array', res: { cr: 900, metal: 200, pgm: 10, fuel: 200 }, have: { mirrors: 40, collector: 4, tug: 4 }, income: 5, rate: 1.5, sun: 1.1,
    builds: ['mirrors', 'collector', 'tug', 'refinery', 'depot', 'guard'], start: [[1, 2, 2]], raids: { first: 70, every: 80, n: 1, max: 2, hp: 1.2 },
    rocks: [['Connie', 1.4, 0.8, 1600, { metal: 0.93, pgm: 0.07 }], ['Aten 12', 1.0, 2.6, 700, { metal: 0.8, fuel: 0.2 }], ['2006 WQ29', 1.7, 3.9, 900, { fuel: 0.9, metal: 0.1 }], ['Nereus', 1.2, 5.2, 600, { metal: 0.9, pgm: 0.1 }, false], ['Eros Deep', 2.0, 1.9, 1200, { metal: 0.9, pgm: 0.1 }, false]],
    projects: [{ name: 'Artificial comet', text: 'Stores volatiles for the whole fleet.', cost: { cr: 500, metal: 250, fuel: 300 }, work: 60, beam: true, gives: { fuel: 2 }, orbit: 1.9, ang: 3.2, look: 'comet' },
      { name: 'Great mirror', text: 'One vast reflector spun from spare iron.', cost: { cr: 1200, metal: 800, pgm: 30 }, work: 110, beam: true, gives: { income: 10 }, orbit: 0.75, ang: 4.4, look: 'mirror' }],
    goals: [{ k: 'melt', i: 0, need: 1, text: 'Melt Connie' }, { k: 'project', i: 0, text: 'Artificial comet' }, { k: 'project', i: 1, text: 'Great mirror' }] },

  // ------------------------------------------------------------ 15
  clinic: { kind: 'sort', set: 'clinic', look: 'clinic', par: 50, n: 14, every: 2.6, goal: 'Triage the waiting room and isolate the strange cases.', tip: 'A painless sore on the left wrist is the marker.',
    bins: [['Isolate', 'Matches the pattern'], ['Urgent care', 'Other emergency'], ['Send home', 'Routine']],
    kinds: [{ name: 'Patient, 34', text: 'Small sore inside the left wrist. Says it doesn’t hurt at all.', bin: 0, look: 'mark', why: 'Painless, left wrist. That is the pattern.' }, { name: 'Patient, 61', text: 'Came in for a cough. Painless mark on the left wrist.', bin: 0, look: 'mark', why: 'Look past the cough to the wrist.' },
      { name: 'Patient, 45', text: 'Crushing chest pain, sweating. Wrists clear.', bin: 1, look: 'urgent', sp: 1.3, why: 'That was a cardiac emergency.' }, { name: 'Patient, 19', text: 'Deep cut on the right hand from a saw.', bin: 1, look: 'urgent', why: 'A serious wound, but not the pattern.' },
      { name: 'Patient, 28', text: 'Itchy rash on both ankles after gardening.', bin: 2, look: 'calm', why: 'Just a rash.' }, { name: 'Patient, 52', text: 'Sore throat, mild fever, no marks.', bin: 2, look: 'calm', why: 'A routine infection.' }],
    final: { name: 'One more wrist', text: 'You glance down at your own left hand.', bin: 0, look: 'mark', sp: 0.6, why: 'Look again.' } },
  relief: { kind: 'ops', mode: 'relief', set: 'globe', par: 100, time: 200, units: 4, need: 480, rate: 2.2, toll: 70, speed: 110, rotate: true, unit: 'Med ship', icon: 'cross', statName: 'Millions reached', workText: 'Treating', abil: { air: 3, rush: 1 }, rush: 'Open every airlane',
    goal: 'Reach 480 million people in the hardest-hit regions.', tip: 'Send ships where severity is highest. Tug drops reach places governments block.',
    nodes: world([['Atlantic staging', -40, 30, 'depot'], ['Indian Ocean staging', 75, -10, 'depot'], ['Central America', -95, 17, 'site', 60], ['Andes', -72, -10, 'site', 60], ['Brazil', -50, -12, 'site', 70], ['Sahel', 5, 13, 'site', 80], ['Congo Basin', 23, -2, 'site', 80], ['Horn of Africa', 42, 8, 'site', 70], ['Eastern Europe', 30, 50, 'site', 50], ['South Asia', 78, 24, 'site', 90], ['Southeast Asia', 102, 14, 'site', 70], ['Inland China', 105, 33, 'site', 70], ['Indonesia', 115, -3, 'site', 60]]), reach: 220 },

  // ------------------------------------------------------------ 16
  refit: { kind: 'outfit', set: 'works', par: 70, test: 'Roll it out', goal: 'Turn a broken prototype into a two-seat fighter in two weeks.',
    plans: [{ name: 'Airframe', text: 'Seat two, stay light, and have it flying within fourteen days.', need: { Seats: [2, null], Mass: [null, 10], Days: [null, 14], Thrust: [6, null] },
      slots: [['Cockpit', [['Original pod', { Seats: 1, Mass: 2, Days: 1 }], ['New-build cabin', { Seats: 2, Mass: 3, Days: 20 }], ['Salvaged Blackbird cockpit', { Seats: 2, Mass: 4, Days: 5 }]]],
        ['Joining', [['Precision welds', { Mass: 1, Days: 9 }], ['Rivets', { Mass: 3, Days: 3 }], ['Adhesive', { Mass: 1, Days: 2, Thrust: -3 }]]],
        ['Drive', [['Stock plates', { Thrust: 5, Mass: 2, Days: 1 }], ['Overclocked plates', { Thrust: 8, Mass: 3, Days: 4 }], ['Twin drive', { Thrust: 11, Mass: 7, Days: 8 }]]]] },
    { name: 'Systems', text: 'Enough control to fly, a gun that bites, and some hope of coming home.', need: { Control: [8, null], Punch: [6, null], Cooling: [4, null], Mass: [null, 12] },
      slots: [['Computers', [['Mil-spec avionics', { Control: 3, Mass: 2 }], ['One Glatun core', { Control: 6, Mass: 1, Cooling: -1 }], ['Glued-together chips', { Control: 9, Mass: 2, Cooling: -3 }]]],
        ['Gun', [['Autocannon', { Punch: 2, Mass: 2 }], ['Breacher cannon', { Punch: 7, Mass: 5, Cooling: -2 }], ['Twin breachers', { Punch: 12, Mass: 10, Cooling: -5 }]]],
        ['Radiators', [['Vents', { Cooling: 4, Mass: 1 }], ['Cryo loop', { Cooling: 10, Mass: 3 }], ['Heat sink block', { Cooling: 12, Mass: 7 }]]],
        ['Flight code', [['Hand-written', { Control: -2 }], ['Athelkau’s “test” code', { Control: 2, Cooling: 1 }]]]] }] },
  sync: { kind: 'fly', mode: 'sync', set: 'moonrun', ship: 'tub', par: 60, gates: 18, gap: 480, speed: 150, bend: 0.3, goal: 'Fly in step with Astro all the way to the Moon.' },

  // ------------------------------------------------------------ 17
  tub: { kind: 'fly', mode: 'attack', set: 'moon', ship: 'tub', gun: true, ammo: 90, nodes: 6, drones: 3, rate: 2.2, par: 90, arena: 1800, hpName: 'The Tub', goal: 'Break the cruiser’s six shield nodes. Dodge when its guns flare.' },
  sapl1: { kind: 'command', set: 'battle', par: 100, arrays: 6, dps: 7, abil: ['salvo', 'vent'], goal: 'Hold forty arrays’ worth of light on the Horvath cruiser.', waves: [[['raider', 2, 3]], [['cruiser', 1], ['missile', 4, 2]], [['cruiser', 1], ['raider', 2, 4], ['missile', 5, 1.5]]] },

  // ------------------------------------------------------------ 18
  survey: { kind: 'fly', mode: 'survey', set: 'wolf', ship: 'explorer', par: 90, time: 200, items: 7, itemR: 40, item: 'world', scanS: 3, arena: 1800, hazards: 10, speed: 170, goal: 'Survey the worlds of Wolf 359. Fly close to each and hold.',
    names: ['Wolf 359 b: a scorched giant.', 'Wolf 359 c: banded storms.', 'A warm moon with standing water.', 'Second habitable moon logged.', 'Third habitable moon. Mathilda claims naming rights.', 'A ringed giant rich in helium.', 'Deep layer sampled: breathable air.'] },
  sapl2: { kind: 'command', set: 'battle', par: 120, arrays: 7, dps: 9, salvoDmg: 60, abil: ['salvo', 'vent'], swarms: 0.25, goal: 'Destroy four Horvath cruisers and stop what missiles you can.', waves: [[['cruiser', 1], ['missile', 4, 1.5]], [['cruiser', 1], ['escort', 1, 3], ['swarm', 2, 3]], [['cruiser', 2, 8], ['missile', 6, 1.2]]] },

  // ------------------------------------------------------------ 19
  drill: { kind: 'trace', set: 'belt', par: 45, time: 120, work: 36, path: 'circle', radius: 1.1, slag: 0.16, body: 'troyrock', bar: 'Depth', strain: 'Shaft damage', goal: 'Bore a shaft to Troy’s core. Circle the beam and clear the slag.' },
  comet: { kind: 'pull', set: 'belt', par: 45, time: 120, work: 26, gust: 1.1, a: 'Haul in', body: 'comet', bar: 'Ice in the core', strain: 'Ice lost', flex: 'Tractor load', goal: 'Keep the outgassing comet over the shaft and haul it in.', fail: 'The comet broke up. Steady it before hauling.' },
  deal5: { kind: 'deal', set: 'office', me: 'ty', par: 70, target: 0.55, goal: 'Sell Troy to Space Command.', open: 'General DeGraff is still staring at the model.', scale: [20, 95, bn], labels: { offer: 'Contract' },
    parties: [{ who: 'degraff', name: 'DeGraff', offer: 0.1, limit: 0.45, trust: 45, moods: ['wary', 'calm', 'eager', 'pressed'], first: 'wary' }],
    cards: [{ label: 'Cost plus eight percent', hit: 'Open books. The general’s shoulders drop.', trust: 20, calm: 20, set: 'eager' }, { label: 'A kilometre of armour', vs: ['eager', 'calm', 'wary'], hit: 'Nothing in any fleet can crack it.', lift: 0.18 }, { label: 'The next Horvath fleet', hidden: true, cost: 1, hit: 'You both know what is coming through that gate.', lift: 0.2, set: 'pressed' }] },

  // ------------------------------------------------------------ 20
  vda: { kind: 'align', set: 'rock', par: 50, time: 130, segs: 8, targets: 10, body: 'vda', bar: 'Test complete', strain: 'Phase error', goal: 'Bring the sapphire array into phase, then fire on the test rocks.' },
  shape: { kind: 'heat', set: 'belt', par: 60, time: 150, work: 10, cover: 0.85, band: [0.5, 0.85], power: 1.5, spot: 0.6, swap: true, body: 'troyrock', bar: 'Melt front', strain: 'Runoff', goal: 'Soften all of Troy. Swap mirrors before they overheat.' },

  // ------------------------------------------------------------ 21
  deal6: { kind: 'deal', set: 'lounge', me: 'ty', par: 70, target: 0.55, goal: 'Seal an alliance with Niazgol Gorku.', open: 'Gorku pours for you both.', scale: [0, 100, pct], labels: { offer: 'Commitment', close: 'Seal the alliance' },
    parties: [{ who: 'gorku', name: 'Gorku', offer: 0.15, limit: 0.45, trust: 55, moods: ['calm', 'proud', 'wary', 'eager'], first: 'proud' }],
    cards: [{ label: 'Toast old friendship', vs: ['proud', 'calm', 'wary'], hit: 'Thirteen years since a nervous trader dined at his table.', trust: 15, calm: 20, set: 'eager' }, { label: 'Allies, not mercenaries', hit: 'You offer partnership between equals.', lift: 0.18 }, { label: 'Ldria’s forecast', hidden: true, cost: 1, hit: 'Without Earth, the Federation falls. He has read the same numbers.', lift: 0.2, set: 'pressed' }] },
  hearing: { kind: 'deal', set: 'hearing', me: 'degraff', par: 90, target: 0.5, need: 2, lev: 2, goal: 'Win at least two of the three committee members.', open: 'The general has three minutes.', scale: [0, 100, pct], labels: { offer: 'Support', press: 'Argue', give: 'Acknowledge', read: 'Study', bluff: 'Warn' },
    parties: [{ who: 'lamarche', name: 'Lamarche', offer: 0.2, limit: 0.6, trust: 45, moods: ['calm', 'eager', 'proud'] }, { who: 'voss', name: 'Voss', voice: 'lamarche', offer: 0.05, limit: 0.5, trust: 30, moods: ['wary', 'greedy', 'calm'] }, { who: 'crosslin', name: 'Crosslin', voice: 'lamarche', offer: 0.1, limit: 0.55, trust: 35, moods: ['pressed', 'wary', 'eager'] }],
    cards: [{ label: 'Cheaper than a fleet', vs: ['greedy', 'wary', 'calm'], hit: 'Sixty billion for what would cost trillions to build.', lift: 0.15, gain: 0.25 }, { label: 'A shield for cities', vs: ['pressed', 'wary', 'eager'], hit: 'Troy stands between the gate and every city on Earth.', lift: 0.15, gain: 0.25 }, { label: 'Show the scale model', all: true, hit: 'The room goes quiet.', lift: 0.1, gain: 0.15, calm: 10 }] },

  // ------------------------------------------------------------ 22
  balloon: { kind: 'heat', set: 'belt', par: 60, time: 160, work: 30, inflate: true, start: 0.5, band: [0.55, 0.9], power: 1.1, spot: 0.7, spread: 1.5, coolK: 0.45, body: 'balloon', bar: 'Expansion', strain: 'Wall stress', goal: 'Inflate Troy. Keep the whole shell evenly hot as it swells.' },
  industry3: { kind: 'industry', set: 'wolfsys', par: 220, time: 520, goal: 'Stand up a fuel industry at Wolf 359.', home: 'Wolf array', res: { cr: 1200, metal: 250, pgm: 12, fuel: 200, carbon: 0 }, have: { mirrors: 40, collector: 4, tug: 4 }, goods: ['metal', 'pgm', 'fuel', 'carbon'], income: 8, rate: 2.2, sun: 1.2, buyers: ['Gorku Corp', 'Troy supply office', 'Rangora broker'],
    builds: ['mirrors', 'collector', 'tug', 'refinery', 'lens', 'depot'], start: [[0, 2, 2]],
    rocks: [['Fenrir', 1.0, 0.5, 1200, { metal: 0.94, pgm: 0.06 }], ['Soot', 1.3, 2.0, 1000, { carbon: 0.8, fuel: 0.2 }], ['Rime', 1.6, 3.4, 900, { fuel: 0.85, carbon: 0.15 }], ['Garm', 1.5, 4.8, 900, { metal: 0.6, carbon: 0.4 }], ['Hati', 1.9, 5.8, 800, { metal: 0.88, pgm: 0.12 }, false]],
    projects: [{ name: 'Carbon spinners', text: 'Spin nanotube cable by the thousand kilometres.', cost: { cr: 300, metal: 200, carbon: 150 }, work: 25, gives: { income: 5 }, orbit: 0.8, ang: 2.8, look: 'yard' },
      { name: 'Steel rings', text: 'Two seamless rings the size of lakes.', cost: { cr: 400, metal: 500, carbon: 100 }, work: 60, beam: true, after: 0, orbit: 2.1, ang: 4.1, look: 'ring' },
      { name: 'Skyhook refinery', text: 'Drops a tether into the clouds and lifts fuel out.', cost: { cr: 600, carbon: 250, pgm: 20 }, work: 40, after: 1, gives: { fuel: 8 }, orbit: 2.2, ang: 1.2, look: 'ring' }],
    goals: [{ k: 'project', i: 0, text: 'Carbon spinners' }, { k: 'project', i: 1, text: 'Steel rings' }, { k: 'project', i: 2, text: 'Skyhook refinery' }] },

  // ------------------------------------------------------------ 23
  wolves: { kind: 'outfit', set: 'fabber', par: 80, test: 'Submit to Granadica', goal: 'Design capable ships that still look strictly civilian.',
    plans: [{ name: 'Emergency rescue shuttle', text: 'Carries a platoon of “rescue workers” and opens hulls. Must not alarm Granadica.', need: { Rescue: [6, null], Punch: [7, null], Suspicion: [null, 4] }, done: 'Approved as a rescue shuttle.',
      slots: [['Hull', [['Cargo pod', { Rescue: 4 }], ['Armoured lifeboat', { Rescue: 6, Punch: 1, Suspicion: 1 }], ['Gunship frame', { Rescue: 3, Punch: 4, Suspicion: 5 }]]],
        ['Lighting', [['Floodlights', { Rescue: 1 }], ['5 TW searchlights', { Punch: 4, Suspicion: 2 }], ['Laser battery', { Punch: 7, Suspicion: 6 }]]],
        ['Docking', [['Soft collar', { Rescue: 2 }], ['Breaching cutter', { Punch: 3, Rescue: 1, Suspicion: 1 }], ['Ram prow', { Punch: 4, Suspicion: 3 }]]]] },
    { name: 'Sensor support ship', text: 'Deploys “buoys” at six hundred gravities.', need: { Sensors: [6, null], Punch: [9, null], Suspicion: [null, 5] }, done: 'Approved for search and rescue.',
      slots: [['Launcher', [['Survey rack', { Sensors: 3 }], ['Mass driver', { Punch: 6, Sensors: 1, Suspicion: 3 }], ['Missile tubes', { Punch: 9, Suspicion: 7 }]]],
        ['Payload', [['Weather buoys', { Sensors: 4 }], ['Dense penetrator buoys', { Punch: 4, Sensors: 1, Suspicion: 2 }], ['Warheads', { Punch: 6, Suspicion: 5 }]]],
        ['Array', [['Whip antenna', { Sensors: 1 }], ['Deep-space dish', { Sensors: 5, Suspicion: -1 }], ['Targeting radar', { Sensors: 4, Punch: 1, Suspicion: 3 }]]],
        ['Livery', [['Navy grey', { Suspicion: 2 }], ['Rescue orange', { Suspicion: -2 }]]]] }] },
  steel: { kind: 'spin', set: 'wolf', par: 45, time: 120, work: 32, body: 'steel', bar: 'Ring formed', strain: 'Cracks', goal: 'Cast a seamless two-kilometre steel ring on the fly.', fail: 'The ring cracked. Keep the pressure and heat steady.' },

  // ------------------------------------------------------------ 24
  billiards: { kind: 'billiards', set: 'belt', par: 40, body: 'troy', bar: 'Course set', strain: 'Wasted rocks', shots: [[0.3, 3.3], [2.2, -0.6], [-1.2, 1.6]], goal: 'Strike Troy so that it drifts along the marked course.' },
  levers: { kind: 'pull', set: 'belt', par: 45, time: 120, work: 28, gust: 1.0, a: 'Push', body: 'levers', bar: 'Spin removed', strain: 'Lever damage', flex: 'Lever flex', goal: 'Balance ninety-six tugs on two levers to stop Troy’s spin.', fail: 'A lever sheared off. Keep the load balanced.' },

  // ------------------------------------------------------------ 25
  fitout: { kind: 'route', set: 'troybay', par: 90, names: ['Missile tube', 'Beam lane', 'Transit', 'Coolant'], goal: 'Route Troy’s conduits. None may cross, and none may run straight.', tip: 'Select cells to extend the chosen conduit from its source to the matching outlet.',
    levels: [{ w: W, h: 6, bends: 2, block: cells([3, 0], [3, 5], [6, 2]), lines: [line(0, 0, 'RRDDRRUURR'), line(0, 5, 'RRUURRDDRR')] },
      { w: W, h: 6, bends: 2, block: cells([5, 1], [2, 4], [0, 5]), lines: [line(0, 1, 'RURRD'), line(6, 0, 'DDLLDL'), line(0, 3, 'RDDRRRRU')] },
      { w: W, h: 6, bends: 2, block: cells([0, 3], [5, 3]), lines: [line(0, 0, 'DDRRUURR'), line(6, 1, 'LDLLD'), line(0, 5, 'URRDR'), line(6, 5, 'ULLD')] }] },
  plug: { kind: 'trace', set: 'troybay', par: 50, time: 130, work: 34, path: 'box', knots: [0.2, 0.5, 0.8], knotText: 'The cut has fused here. Hold steady on it.', slag: 0.1, b: 'Haul', body: 'plug', bar: 'Plug freed', strain: 'Binding', goal: 'Cut the command plug free while the tugs haul.' },

  // ------------------------------------------------------------ 26
  industry4: { kind: 'industry', set: 'wolfsys', par: 240, time: 560, goal: 'Arm the system before the Devastators come.', home: 'Wolf array', res: { cr: 1500, metal: 400, pgm: 20, fuel: 400, carbon: 150 }, have: { mirrors: 60, collector: 6, tug: 6, guard: 1 }, goods: ['metal', 'pgm', 'fuel', 'carbon'], income: 10, rate: 1.8, sun: 1.2, botBeams: 7,
    builds: ['mirrors', 'collector', 'tug', 'refinery', 'lens', 'guard'], start: [[0, 3, 3], [1, 2, 2]], raids: { first: 60, every: 65, n: 2, max: 4, hp: 1.5, name: 'Rangora scout' }, buyers: ['Space Command', 'Troy arsenal', 'Gorku remnant'],
    rocks: [['Skoll', 1.0, 0.3, 2000, { metal: 0.93, pgm: 0.07 }], ['Cinder', 1.3, 1.8, 1500, { carbon: 0.7, metal: 0.3 }], ['Floe', 1.6, 3.0, 1200, { fuel: 0.9, metal: 0.1 }], ['Anvil', 1.2, 4.3, 1500, { metal: 0.9, pgm: 0.1 }], ['Hoard', 1.9, 5.4, 1000, { metal: 0.85, pgm: 0.15 }, false]],
    projects: [{ name: 'Missile works', text: 'Five missiles an hour, around the clock.', cost: { cr: 900, metal: 700, carbon: 300 }, work: 45, gives: { guard: 1 }, orbit: 0.8, ang: 2.6, look: 'yard' },
      { name: 'Fuel convoy', text: 'Tankers to keep Sol’s fleet flying.', cost: { cr: 600, fuel: 600, metal: 400 }, work: 40, gives: { income: 15 }, orbit: 2.2, ang: 0.9, look: 'comet' },
      { name: 'Fabber shell', text: 'A steel sphere big enough to hold Granadica’s twin.', cost: { cr: 1500, metal: 1200, pgm: 50, carbon: 300 }, work: 160, beam: true, after: 0, orbit: 1.9, ang: 3.8, look: 'shell' }],
    goals: [{ k: 'project', i: 0, text: 'Missile works' }, { k: 'project', i: 1, text: 'Fuel convoy' }, { k: 'project', i: 2, text: 'Fabber shell' }] },

  // ------------------------------------------------------------ 27
  bypass: { kind: 'trace', set: 'troy', par: 40, time: 100, work: 30, path: 'line', wobble: 0.08, slag: 0.2, b: 'Catch slag', radius: 1.15, body: 'wall', bar: 'Feed line cut', strain: 'Breach risk', goal: 'Burn an emergency feed line through Troy’s wall.' },
  gap: { kind: 'fly', mode: 'course', set: 'gaprun', ship: 'myrmidon', par: 45, time: 75, gates: 12, gap: 480, gateR: 55, speed: 190, squeeze: true, hazards: 3, hazard: 'wreck', bend: 0.22, end: 'Through the door!', hpName: 'Myrmidon 33', goal: 'Get fifty-three civilians through Troy’s closing door.', late: 'The door sealed before you reached it.', fail: 'Myrmidon 33 was hit short of the door.' },
  troy: { kind: 'command', set: 'troybattle', par: 180, arrays: 6, dps: 14, troy: true, lance: 650, knock: true, salvoDmg: 90, abil: ['salvo', 'vent', 'wing'], swarms: 0.4, overlap: 55, goal: 'Hold the gate. Break the Devastators and let nothing reach Earth.',
    waves: [[['escort', 2, 3], ['dread', 1]], [['dread', 2, 6], ['swarm', 3, 2]], [['escort', 3, 2], ['dread', 2, 5]], [['dread', 3, 5], ['raider', 3, 2], ['swarm', 3, 2]], [['dread', 2, 4], ['escort', 2, 3], ['missile', 8, 1]]] },

  // ------------------------------------------------------------ 28
  salvage: { kind: 'fly', mode: 'haul', set: 'wreck', ship: 'myrmidon', par: 100, time: 220, items: 8, first: 2, cap: 4, item: 'salvage', what: 'salvage', dock: 'Troy’s recovery point', hazards: 26, hazard: 'wreck', arena: 1200, goal: 'Recover the survivors first, then bring in the salvage.' },
};
