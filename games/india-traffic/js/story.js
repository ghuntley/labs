// The Kesarabad job book. Each job is a list of steps the mission runner plays in order.
import { PLACES as P } from './places.js';
import { city } from './city.js';

export const CAST = {
  usha: { name: 'Usha Aunty', color: '#ff8a3d', look: 'aunty', tag: 'U' },
  salim: { name: 'Salim Bhai', color: '#35c4b5', look: 'kurta', tag: 'S' },
  pinky: { name: 'Pinky', color: '#ff5fa2', look: 'salwar', tag: 'P' },
  iyer: { name: 'Mr. Iyer', color: '#c5b8ff', look: 'shirt' },
  bhatia: { name: 'D.K. Bhatia', color: '#b388ff', look: 'goon' },
  golu: { name: 'Golu', color: '#ffd54f', look: 'kurta' },
  you: { name: 'You', color: '#ffffff' },
  insp: { name: 'Insp. D’Souza', color: '#82b1ff', look: 'cop' },
};

const at = (x, z, o) => ({ x, z, ...o });
const ramp = (name) => city.ramps.find((r) => r.name === name);

export const STORY = [
  {
    id: 'tiffin', calm: true, title: 'Tiffin Express', giver: 'usha', reward: 800,
    start: at(-115.2, 62), npc: at(-119.6, 64),
    blurb: 'Four hot lunches. Four hungry customers. Zero patience.',
    intro: [['usha', 'Beta, finally! The dal is hot and my customers are hotter-tempered.'], ['usha', 'Four tiffins, right across town, before they go cold. And use the horn. It’s not a decoration.']],
    steps: [
      { t: 'car', hint: 'Get in a vehicle' },
      { t: 'deliver', limit: 150, label: 'Tiffins', text: 'Deliver the tiffin', par: 100, drops: [
        at(-60, -107.5, { say: ['usha', 'One down! Traffic ahead? Lean on that horn and they’ll make room. Probably.'] }),
        at(170, -215.5, { say: ['usha', 'Slip past the traffic nice and close to build up josh. Then boost! Close, but not touching.'] }),
        at(60, 111.5, { say: ['usha', 'Last one goes all the way to the sea. Captain Fernandes likes his fish curry on the dot.'] }),
        at(-334, 160, { say: ['usha', 'Delivered with the tadka still crackling. Shabash!'] }),
      ] },
    ],
    outro: [['usha', 'Not a drop spilled. Well, not many. Come back, I have proper work for you.']],
  },
  {
    id: 'local', calm: true, title: 'Catching the 9:15', giver: 'salim', reward: 1000, needs: [0],
    start: at(-160, 104.5), npc: at(-160, 100.6),
    blurb: 'Mr. Iyer must not miss his train. Or his composure.',
    intro: [['salim', 'My auto’s been clamped by Bhatia’s tow-wallahs. Again! Can you take my regular?'], ['salim', 'Mr. Iyer. Very particular. Get him to the Junction fast, but gently, haan?']],
    steps: [
      { t: 'car', hint: 'Get a vehicle with a spare seat', seats: 2 },
      { t: 'pickup', at: at(-326, 270), who: 'iyer', text: 'Pick up Mr. Iyer', say: [['iyer', 'The 9:15 to Pune. My mother-in-law is on the platform. Drive like the wind. A careful wind.']] },
      { t: 'goto', at: at(P.station.x, -5), r: 9, limit: 100, text: 'Rush Mr. Iyer to Kesarabad Junction', care: 'Composure', stop: true, needCar: true,
        midway: ['iyer', 'That was a red light! …Was it? Nobody looked. Why does nobody look?'],
        bumps: ['Careful! My spectacles!', 'This is a taxi, not a tabla!', 'I am writing a letter to the editor.'] },
    ],
    outro: [['iyer', 'Two minutes early. In thirty years this has never happened.'], ['salim', 'Ustad driving! Bhatia can’t clamp that.']],
  },
  {
    id: 'gauri', calm: true, title: 'Gauri Goes Home', giver: 'usha', reward: 1500, needs: [0],
    start: at(-115.2, 62), npc: at(-119.6, 64),
    blurb: 'The neighbourhood cow has sat down in the junction. Bhatia wants to tow her.',
    intro: [['usha', 'Disaster! Gauri is sitting in the middle of the road and Bhatia’s men want to tow her.'], ['usha', 'Tow a cow! Have you heard such nonsense? Take this fresh grass and walk her home.']],
    steps: [
      { t: 'goto', at: at(-112, 132), r: 16, text: 'Find Gauri at the junction', setup: 'gauri' },
      { t: 'foot', text: 'Hop out and walk' },
      { t: 'talk', who: 'cow', text: 'Offer Gauri some fresh grass', label: 'Tempt Gauri with grass', say: [['you', 'Come on, Gauri. Lovely grass. Five-star grass.']] },
      { t: 'lead', to: at(-112, 180), r: 7, text: 'Lead Gauri down the road' },
      { t: 'fight', at: at(-112, 190), group: ['goon', 'goon', 'goon', 'goon'], text: 'See off the Clamp Crew', say: [['bhatia', '(on speakerphone) That cow is illegally parked! Clamp her! Clamp all four legs!'], ['you', 'She has right of way. She has always had right of way.']] },
      { t: 'lead', to: at(-80, 214), r: 7, text: 'Keep Gauri moving' },
      { t: 'fight', at: at(-66, 216), group: ['goon', 'thrower', 'goon', 'goon'], text: 'Deal with the welcoming committee', say: [['usha', 'One of them is throwing tomatoes! Throw a coconut back. From a distance, just swing at him.']] },
      { t: 'lead', to: at(P.gaushala.x, P.gaushala.z), r: 7, text: 'Bring Gauri into the gaushala' },
    ],
    outro: [['usha', 'Home safe. Gauri gets extra jaggery tonight, and so do you.'], ['bhatia', 'Who is this driver? Find out. Then clamp their house.']],
  },
  {
    id: 'stunt', calm: true, title: 'Single Take', giver: 'pinky', reward: 2000, needs: [1],
    start: at(P.studioGate.x, -208.5), npc: at(P.studioGate.x + 5, -203.8),
    blurb: 'The hero’s stunt double has food poisoning. The cameras are rolling.',
    intro: [['pinky', 'You! Can you ride? Our stunt double ate prawns at a wedding.'], ['pinky', 'I need near misses, I need air, I need the audience to spill their popcorn. Action!']],
    steps: [
      { t: 'car', spawn: { key: 'bike', x: -160, z: -209, a: -Math.PI / 2, v: 1, tough: 0.15 }, hint: 'Get on the stunt bike' },
      { t: 'style', goal: 1200, limit: 110, text: 'Show off for the camera: speed, near misses, drifts, boost', needCar: true, say: [['pinky', 'Closer! If the mirror survives it’s a retake!']] },
      { t: 'jumps', limit: 160, ramps: [ramp('Server Farm Jump'), ramp('Filmi Flying Car'), ramp('Studio Leap')], text: 'Hit the ramp', needCar: true, say: [['pinky', 'Cut! Gorgeous! Now the jumps. Full speed, no brakes, no fear.']] },
      { t: 'goto', at: at(P.studio.x, P.studio.z), r: 8, text: 'Ride back to the set for the close-up', stop: true, needCar: true },
    ],
    outro: [['pinky', 'BLOCKBUSTER. The hero will say he did it himself, of course.'], ['pinky', 'Listen, my cousin’s getting married this week. I may need a driver…']],
  },
  {
    id: 'lorry', title: 'Repossess the Repossessed', giver: 'salim', reward: 3000, needs: [2],
    start: at(-160, 104.5), npc: at(-160, 100.6),
    blurb: 'Liberate Salim’s brother’s lorry from Bhatia’s impound yard.',
    intro: [['salim', 'They took my brother’s lorry, Rani. Forty years of paintwork. Every flower done by hand.'], ['salim', 'She’s in Bhatia’s yard in Transport Nagar. Go on foot, keep it quiet. Or don’t.']],
    steps: [
      { t: 'goto', at: at(P.towyardGate.x + 1, P.towyardGate.z), r: 10, text: 'Get to Bhatia’s impound yard', setup: 'lorry' },
      { t: 'fight', at: at(P.towyard.x - 18, P.towyard.z - 8), group: ['goon', 'goon', 'thrower', 'brute'], text: 'Flatten the yard guards', pre: true, say: [['salim', 'The big fellow in the vest? That’s Pehelwan. Hit him with a full combo or roll clear.']] },
      { t: 'car', key: 'lorry', hint: 'Climb into Rani the lorry' },
      { t: 'heat', stars: 2, hold: 14, say: [['bhatia', 'THIEF! Police! Somebody is stealing the truck I stole!'], ['insp', 'All units, one very colourful lorry. Should be… extremely easy to spot.']] },
      { t: 'escape', text: 'Lose the police', needCar: true, key: 'lorry' },
      { t: 'goto', at: at(P.dhaba.x, P.dhaba.z), r: 10, text: 'Deliver Rani to the highway dhaba', stop: true, needCar: true, key: 'lorry' },
    ],
    outro: [['salim', 'Not a scratch on her. My brother is crying into his lassi. Happy tears!'], ['insp', '(over radio) Strange. The seizure papers on that lorry were forged. Look into this Bhatia.']],
  },
  {
    id: 'baraat', calm: true, title: 'The Groom Is Late', giver: 'pinky', reward: 3500, needs: [3],
    start: at(-218.5, -20), npc: at(-214.2, -22),
    blurb: 'Beat Bhatia’s nephew to the mandap with the real groom in the back.',
    intro: [['pinky', 'Emergency! Bhatia’s nephew is driving to MY cousin’s wedding to object at the mandap.'], ['pinky', 'The band is stuck in traffic, the horse ran off. Take Golu in the decorated car and get there first!']],
    steps: [
      { t: 'car', spawn: { key: 'classic', x: -218.5, z: -8, a: 0, v: 0, wedding: true }, hint: 'Get in the wedding car' },
      { t: 'race', text: 'Beat the rival to the wedding', rivals: 2, par: 0,
        say: [['golu', 'Bhaiya, please hurry. If I’m late again her father will garland the caterer.']],
        route: [[-222, 108], [-222, 214], [-112, 214], [-112, 322], [-330, 322], [-330, 108], [-330, -104], [-330, -212], [-222, -212], [-222, -104], [-180, -104]],
        banter: [[3, 'golu', 'Is this the scenic route? Why are we taking the scenic route?'], [7, 'pinky', 'I can see his SUV from the gate! Overtake! OVERTAKE!']] },
      { t: 'goto', at: at(P.wedding.x, P.wedding.z + 14), r: 9, text: 'Pull up at the mandap', stop: true, needCar: true },
    ],
    outro: [['golu', 'I’m getting married! Somebody find my other shoe!'], ['pinky', 'You’re invited. Obviously. You’re family now, no arguments.']],
  },
  {
    id: 'finale', calm: true, title: 'Tow-tally Finished', giver: 'salim', reward: 8000, needs: [4, 5],
    start: at(-160, 104.5), npc: at(-160, 100.6),
    blurb: 'Bhatia is fleeing town with the forged papers. Stop his car.',
    intro: [['insp', 'We have the warrant, but Bhatia has a head start and a very fast sports car.'], ['salim', 'Every honest horn in Kesarabad is with you. Go and bring him back!'], ['usha', 'And eat something first. …Fine, after.']],
    steps: [
      { t: 'car', spawn: { key: 'suv', x: -150, z: 104.5, a: Math.PI / 2, v: 1, tough: 0.35 }, hint: 'Take the union’s SUV' },
      { t: 'chase', key: 'sports', hp: 100, from: at(-60, 108), text: 'Ram Bhatia’s getaway car off the road', limit: 200,
        route: [[0, 108], [118, 108], [118, 0], [226, 0], [334, 0], [334, -212], [226, -318], [0, -318], [-222, -318], [-330, -212], [-330, 0], [-222, 108], [-112, 214], [0, 322], [226, 322], [226, 214]],
        escorts: 2,
        say: [['bhatia', 'You can’t catch me! I own every parking space in this city!']],
        banter: [[0.7, 'bhatia', 'That bumper is Italian! Do you know what Italian costs?'], [0.4, 'insp', 'He’s heading nowhere fast. Keep the pressure on!'], [0.15, 'bhatia', 'Let’s talk! I can offer you a lifetime no-clamping pass!']] },
      { t: 'foot', text: 'Step out' },
      { t: 'fight', near: 'target', group: ['brute', 'goon', 'thrower'], text: 'Handle Bhatia’s last bodyguards' },
    ],
    outro: [['insp', 'D.K. Bhatia, you are under arrest. And this is a no-parking zone, so we’re towing your car.'], ['bhatia', 'Towing? Do you know who I… oh. The irony.'], ['usha', 'The whole mohalla is eating at mine tonight. Gauri too.']],
  },
];
