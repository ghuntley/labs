// Book Two: Alpha. Chapters 20 to 26.
import { say, over, card, doc, go, explore, gather, debate, choose, act, drive, stealth, follow, fx, wait, move, scene, chapter, lines } from './dsl.js';

const O = { opt: true };
const CAR = (at = 'car', m = 'renault_s') => ({ car: [m, at, { solid: [0.95, 2.1, 1.4] }] });

export default [
  chapter(20, 'Return to Oxford', 'Autumn 2021', [
    scene('basilica', 'day', { place: "St Peter's, Rome, in August", music: 'choir', amb: 'chapel', mem: 0.4, inside: 'dim', me: ['theo', 'start'],
      cast: { w0: ['woman', 'w0', 'pray'], w1: ['oldwoman', 'w1', 'reach'], w2: ['omegaf', 'w2', 'pray'], w3: ['woman2', 'w3', 'pray'], w4: ['woman3', 'candles@1,0', 'bow'] } }, [
      card('Book Two', 'Alpha\nOctober 2021'),
      say(`All summer I drove through Europe, ticking off the sights like a schoolboy: Carcassonne, Florence, Venice, Ravenna, Paestum. Only one of them stayed with me.`),
      go('front', "Approach Michelangelo's Pietà"),
      say(`Women knelt before the marble mother and her dead son, their palms flat against the glass. The murmur of their prayers sounded like a single voice carrying all the longing in the world.`),
      explore('Stay a while', [['candles@-0.8,0', 'Light a candle', `I lit one without knowing for whom.`], ['$w1', 'An old woman praying', `w1(Old woman): Let it come in my lifetime. Only let me see one child.`, O]]),
      act('hold', 'Hold the taper to the wick', { n: 1, verb: 'Light', sfx: 'match', anim: 'offer', at: 'candles@-0.8,0' }),
    ]),
    scene('sitting', 'autumn', { place: 'St John Street', music: 'mystery', amb: 'room', season: 'autumn', show: ['letters'], me: ['theo', 'start'] }, [
      say(`No one had stopped me leaving England and no one welcomed me back.`),
      gather('Pick up the post', [['mat', 'Gather the letters', `Bills, circulars, nothing in a hand I hoped to see.`, { tag: 'letters' }]]),
      explore('Open up the house', [
        ['window', 'Draw back the curtains', `n!weary: The house smelled of damp and soot, as though it had been shut up for years. Oxford lay bleached after the long summer.`],
        ['desk', 'The travel diary', `n!wistful: I had gone abroad to escape. The part of me I most needed to escape had stayed behind in Oxford.`],
        ['cabinet', 'Think of your colleagues', `n!anxious: In the common room my colleagues asked after my travels without meeting my eyes. No word from Xan. No word from Jasper.`, O],
      ], { need: 2 }),
      say(`n!sad: After a week of it I found, to my surprise, that I wanted to hear Helena's voice.`),
      go('phone', 'Telephone Helena'), fx({ anim: { me: 'phone' } }),
      say(`theo: Has anything happened while I was away?
        helena: Why ask me? There's talk of dissidents. The news says they mean to let the convicts off the Isle of Man and overthrow the Warden.
        theo: That's absurd.
        helena!anxious: Well, they shouldn't put such things on the news if they aren't true. It only upsets people.
        theo!tense: Do they know who these dissidents are?
        helena: So Rupert says. I have to go, Theo. Mathilda's ill and I'm waiting for the vet.`),
    ]),
    scene('church_in', 'dream', { place: 'A dream', music: 'danger', amb: 'drone', show: ['dreamcar'], me: ['theo', 'mid@0,-3.2'], cast: { rolf: ['rolf', 'mid@1.8,0,-1.57', 'talkAngry'], luke: ['luke', 'front@0,0.5,3.14', 'offer'] } }, [
      say(`n!fear: On the tenth night the old nightmare came back. This time my car stood in the nave of Binsey church, and it was Luke who pointed at me.`),
      say(`rolf!angry: You've killed her! You've killed Julian!`),
      act('effort', 'Struggle to wake', { verb: 'Wake', gain: 0.1, decay: 0.25, anim: 'talkNervous' }),
      fx({ flash: 0.5, sfx: 'gasp' }),
    ]),
    scene('binsey', 'dawn', { place: 'The lane to Binsey', music: 'mystery', amb: 'wind', season: 'autumn', me: ['theo', 'village'], cast: { u1: ['man2', 'van@1.8,0'], u2: ['man', 'van@1.8,1.2'] }, props: { van: ['van_s', 'van', { solid: [1, 2.4, 2] }] } }, [
      say(`Two weeks after my return I ran out once more toward Binsey.`),
      go('gate', 'Run down the avenue to the church', { speed: 3.2, lines: lines(`The boughs had knitted together overhead. It was like running down a tunnel.
        n!anxious: It was unwise to come. But wherever they were, I knew they were in terrible danger.`) }),
      go('$u1', 'Ask the men by the van'),
      say(`theo: Is the old priest dead?
        u1(Undertaker): He'd better be. He's in the box.`),
      explore('Look inside the church door', [['porch', 'The open door', `Dead leaves in the aisle, stains on the chancel floor, strange signs daubed before the altar. I closed the door on it.`]]),
      say(`I had learned nothing. The sense of something coming only grew.`),
    ]),
  ]),

  chapter(21, 'A Knock in the Night', 'October 2021', [
    scene('kitchen', 'night', { place: 'St John Street, 8.30 p.m.', music: 'calm', amb: 'room', me: ['theo', 'mid'], cast: { miriam: ['miriam', 'french', 'nervous', { hidden: true }] } }, [
      explore('Prepare a solitary dinner', [['counter', 'Dress the salad', `Olive oil, wine vinegar, measured as carefully as a footnote.`], ['stove', 'See to the lamb', `One chop. One glass of claret.`]]),
      fx({ sfx: 'knock4', music: 'tense' }),
      say(`A knock at the garden door: once, then three times quickly.`),
      go('french', 'Unbolt the door'),
      fx({ show: ['miriam'], place: { me: 'guest', miriam: 'french@0,0.3,3.14' }, sfx: 'door' }),
      say(`miriam!fear: Are you alone? They've taken Gascoigne. Julian said to fetch you if ever she needed you. She needs you now.
        theo: Where is she?
        miriam: A chapel at Widford, beyond Swinbrook. The SSP know Rolf's car. We need yours.`),
      say(`theo!curious: How did you get here?
        miriam!irritated: By bicycle. Your gate was locked, so I climbed over on your neighbour's dustbin.`),
      gather('Pack what you can carry', [['larder', 'Empty the larder', `miriam: Tins, bread, anything.`], ['chair3@0.6,0', 'Cork the wine', `Waste not.`], ['cupboard', 'Take the bag', null, { show: 'bag' }], ['door', 'Fetch your coat and diary', `I slipped the diary into my pocket without asking myself why.`]], { limit: 60, why: 'Headlights slowed in the street outside.' }),
    ]),
    scene('street', 'night', { place: 'Toward Pusey Lane', music: 'tense', amb: 'night', me: ['theo', 'home'], cast: { miriam: ['miriam', 'home2', 'idle', { follow: true }] }, props: { car: ['rover_s', [-2.8, 14, 0], { solid: [1, 2.3, 1.4] }] } }, [
      say(`miriam!whisper: It looks clear. Come on.`),
      say(`From one lit window drifted a Mozart quartet. For a moment it was the Oxford I first knew.`),
      stealth('Reach the garage unseen', { at: [-4.8, 14], guards: [{ path: [[1, -50], [1, -10]], model: 'ssp', hold: 'flashlight' }, { path: [[-1, 20], [2, -5]], model: 'grenadier', hold: 'flashlight', speedMax: 1.2 }], why: 'A torch beam caught you in the open.' }),
    ]),
    scene('road', 'night', { place: 'West out of Oxford', music: 'tense', amb: 'night', me: ['theo', 'start'] }, [
      drive('Drive Miriam toward Swinbrook', { car: 'rover', from: 0.02, to: 0.98, max: 17, hazards: 10, lines: lines(`miriam: They were waiting for him at Shoreham two hours ago.
        miriam!tense: Luke went round to his lodgings. Someone had already searched them.
        theo!irritated: That was hardly sensible of Luke.
        miriam!firm: None of it has been sensible. Only necessary.
        theo: Who are you people, really?
        miriam: Gascoigne drove lorries. Rolf's an electrical engineer. Luke works at the Botanic Garden. I run a supermarket.
        theo!cold: You have lasted this long only because Xan finds you useful at large.
        miriam: Our code names? Rudd, Loach, Gudgeon, Minnow. Julian had to be John Dory.
        theo!amused: Rudd calling Minnow. That must have baffled the security police.
        miriam!irritated: Spare me the clever talk, and don't provoke Rolf. Not if you care about Julian.
        theo: And why does Julian need me?
        miriam!tense: You won't believe me. In half an hour you'll see for yourself.
        miriam: Julian is pregnant.
        theo: That delusion was common once. You know it can't be true.
        miriam!wry: I've had months to get used to the wonder of it. Now I worry about the practical side.
        miriam: I was a midwife. In 1995 I watched the appointment book go blank. I was there at the end. I'll be there at the beginning.`) }),
    ]),
    scene('swinbrook', 'summer', { place: 'Swinbrook, thirty years before', music: 'memory', amb: 'river', season: 'summer', mem: 0.45, me: ['theo_y', 'river', 'sitGround'], cast: { xan: ['xan_y', 'river2', 'sitGround'] } }, [
      fx({ cam: { at: [-26.5, 82], look: [-30.5, 86.5], h: 1.5, lh: 0.6, cut: true } }),
      say(`I had been here once before, with Xan, on a perfect summer day out of Oxford.`),
      say(`xan!smile: Strawberries and wine by the river. How terribly Brideshead. I'm thinking of joining the army.
        theo: Whatever for?
        xan: And afterwards, politics perhaps. You'll get your First, write your books, come back to Oxford in the end.`),
      choose('Xan tosses a strawberry stalk into the stream.', [['"You have no political convictions."', `xan: I can pick some up.`], ['"They will never take you."', `xan: Oh, they'll take me.`]]),
    ]),
    scene('swinbrook', 'night', { place: 'Swinbrook', music: 'mystery', amb: 'night', torch: true, me: ['theo', 'start'], cast: { miriam: ['miriam', 'start@1.2,0.5', 'idle', { hold: 'flashlight' }] }, props: CAR('car', 'rover_s') }, [
      say(`Half a moon over the green. The same pond, the same tree.`),
      follow('miriam', ['grid', [8, 20], [-6, -20], [4, -55], 'porch2'], 'Follow Miriam up to Widford', { escort: true, speed: 3.0, lines: lines(`miriam: Mind the cattle grid.
        n!wistful: Xan and I had walked this same lane, past the old post office and the ivy on the wall.
        miriam: That farmhouse has been empty for years. Keep going.
        theo!tense: The Warden knows this chapel.
        miriam!firm: He doesn't know that we do. Neither does Gascoigne. Rolf kept this place back in case one of us was taken.`) }),
    ]),
    scene('widford', 'dark', { place: "St Oswald's Chapel, Widford", inside: 'vigil', music: 'hope', amb: 'chapel', show: ['candles'], me: ['theo', 'start'],
      cast: { julian: ['julianc', 'g2', 'idle'], rolf: ['rolfw', 'g1', 'arms'], luke: ['luke', 'g0'], miriam: ['miriam', 'g4'] } }, [
      say(`Eight night-lights in a row before the altar. Rolf in a sheepskin coat, Luke muffled in black, and between them Julian in a long cloak.`),
      go('g', 'Go to Julian'),
      fx({ place: { luke: [-2.1, -1.6, 1.8], miriam: [1.8, -0.4, -2.3], rolf: [-1.9, -0.2, 2.4] } }),
      say(`julian: Give me your hand.`),
      act('hold', 'Wait with your hand where she placed it', { n: 1, verb: 'Feel', sec: 2.4, sfx: 'heart', anim: 'feel', at: 'g2@0,0.72,3.14', view: -1.5 }),
      fx({ sfx: 'heart', anim: { julian: 'laugh' }, place: { me: 'g' } }),
      say(`Under my palm, unmistakable, the child kicked. Julian laughed aloud and the sound filled the chapel.
        julian!smile: Listen. You can hear the heartbeat.`),
      fx({ anim: { me: 'kneelUp', julian: 'idle' } }), wait(2),
      say(`n!awe: I knelt without thinking. Wonder and terror went through me together, and left me weak.`),
      fx({ anim: { me: 'idle' } }),
      say(`luke!pleading: Now you see why we had to run. We must keep her safe.`),
      debate('What is to be done?', [
        ['julian', 'Now do you believe it?', [['This changes everything, for the whole world. You should be in hospital.', 2, 'rolf: And in the Warden\'s hands before morning.'], ['I believe it. I don\'t understand it.', 1, 'miriam: Neither do we.'], ['Who else have you told?', 0, 'rolf: Nobody. Not even Gascoigne.']]],
        ['rolf', 'We need somewhere remote for four weeks. A forest. Food, water, your car.', [['Let me call Xan. No one will care about leaflets now.', 1, 'julian: He would be there at the birth. He would always be there.'], ['The child belongs to all mankind.', 2, 'luke: The child belongs to God.\nmiriam: The child belongs to herself. And her mother decides where she is born.'], ['This is madness and you will kill them both.', 0, 'miriam: I\'ve delivered two hundred and eighty babies. Mind your manners.']]],
        ['julian', 'Please don\'t make me. I don\'t want him near my baby.', [['Then I will do what I can to keep him away.', 2, 'Thank you.'], ['He would protect you.', 1, 'He would own us.'], ['You are being irrational.', 0, 'Perhaps. It\'s still my choice.']]],
      ], { why: 'Rolf ordered you out of the chapel.' }),
      say(`theo!stern: And when Gascoigne talks? The Council will hunt you with everything it has.
        luke!calm: They know nothing of the baby. Gascoigne was never told.
        julian!guilty: He had never seen a pregnant woman. Nobody has, for twenty-five years.
        rolf!proud: I won't have the Warden holding my child up to the cameras. That's for me to do.`),
      say(`julian!pleading: Please come with us, Theo. Please help us.`),
      say(`rolf!angry: He's coming whether he likes it or not. He knows too much.
        theo: Don't threaten me. If I come, it will be because I choose to.`),
      choose('Julian is waiting.', [['"I choose to come."', `julian: Then come.`]]),
    ]),
  ]),

  chapter(22, 'Jasper\'s Stores', 'October 2021', [
    scene('swinbrook', 'night', { place: 'Below Widford', music: 'tense', amb: 'night', torch: true, me: ['theo', 'field'], cast: { rolf: ['rolfw', 'field2', 'idle', { hold: 'flashlight' }], miriam: ['miriam', 'field@-1.5,-1', 'idle', { follow: true }], julian: ['julianc', 'field@-2.2,-1.8', 'idle', { follow: true }], luke: ['luke', 'field@1.5,-2', 'idle', { follow: true }] }, props: CAR('car', 'rover_s') }, [
      say(`We blew out the candles and stumbled back across the field behind Rolf's torch.`),
      follow('rolf', [[8, 20], 'grid', 'green2'], 'Follow Rolf back to the car', { escort: true, speed: 2.6, lines: lines(`n!awe: The torch picked out daisies in the grass. I had never known such wonder, nor felt so unequal to it.
        miriam!earnest: There must be somewhere for us. An empty cottage, deep in some wood.
        theo: I suppose you picture a cottage in a clearing, with a goat for milk and a pram left in the shed.
        miriam: We picture getting through tonight.`) }),
      fx({ place: { me: 'green', miriam: 'green@-1.2,0.4', julian: 'green@-1.8,-0.6', luke: 'green@0.5,-1.8' }, stay: ['miriam', 'julian', 'luke'] }),
      say(`rolf: Give me the keys.
        theo: I'll drive. You navigate.`),
      debate('Stand your ground with Rolf', [
        ['rolf', 'You look down on all of us. No wonder you picked museums. Gascoigne was worth two of you.', [['Gascoigne was brave. He was also caught.', 2, 'n: Rolf\'s fists closed.'], ['Very likely he was.', 1, 'Don\'t patronise me.'], ['Gascoigne was a fool who doomed you all.', 0, 'Say that again!']]],
        ['rolf', 'What have you ever made? You talk about dead people for a living.', [['And tonight I am driving live ones. Shall we go?', 2, 'miriam: Enough. If we fight among ourselves we\'re finished.'], ['Nothing you would value.', 1, 'miriam: Stop it, both of you.'], ['More than your pamphlets achieved.', 0, 'miriam: Theo, that\'s enough!']]],
      ], { why: 'The quarrel boiled over.' }),
      say(`rolf: North-west, into Wales. We travel by night.
        theo: First we need supplies. I know a man near Asthall who has hoarded for years.`),
    ]),
    scene('jasperhouse', 'night', { show: ['open'], place: "Outside Asthall", music: 'mystery', amb: 'night', torch: true, me: ['theo', 'start'], cast: { miriam: ['miriam', 'gate2'] }, props: CAR('car', 'rover_s') }, [
      say(`The gates stood open. That alone was wrong.`),
      go('door', 'Go up to the house alone'),
      fx({ sfx: 'door' }),
      say(`I found Jasper in his chair. He had been dead for some time. I will not set down more than that.
        Whatever drove him there, grief or fear or loneliness, I had refused him the one thing he asked of me.`),
    ]),
    scene('jasper', 'night', { place: "Jasper's kitchen", music: 'sorrow', amb: 'night', inside: 'candle', show: ['stove', 'tin', 'maps', 'emma', 'gun', 'fuel', 'linen', 'meds'], me: ['theo', 'start'], cast: { miriam: ['miriam', 'door', 'idle', { hidden: true }] } }, [
      say(`In the kitchen the mugs hung in a perfect row. I kept the others out of the front room.`),
      gather("Load Jasper's provisions", [
        ['store', 'Tins of food', `Meat, milk powder, coffee, sugar, rice, each label in Jasper's elegant hand.`],
        ['table', 'Stove, compass and matches', `The little single-burner stove. And a copy of Emma, which I pocketed for no good reason.`, { tag: 'stove' }],
        ['fuel', 'Two gallons of petrol', null, { tag: 'fuel' }],
        ['counter', "Jasper's revolver", `One round left in it. I told no one, and put it in my coat.`, { tag: 'gun' }],
        ['store2', 'Water tablets and tea', null, O],
      ], { limit: 75, why: 'Rolf leaned on the horn. Too long had passed.' }),
      fx({ show: ['miriam'], place: { miriam: 'linen' }, hide: ['linen', 'meds'] }),
      say(`miriam: Four pillows, towels, sheets, and everything from the medicine chest. Don't argue about the pillows.`),
    ]),
    scene('jasperhouse', 'night', { show: ['shut'], place: "Jasper's gate", music: 'tense', amb: 'night', me: ['theo', 'gate'], cast: { rolf: ['rolfw', 'gate2', 'arms'] }, props: CAR('car') }, [
      say(`rolf: You took your time. Is your friend lending us the Renault?
        theo: He has no further use for it.`),
      act('effort', 'Lock the gate and throw the key over', { verb: 'Heave', gain: 0.25, decay: 0.1, anim: 'work', at: [0, 28.8, 3.14], view: 1.9 }),
      fx({ sfx: 'lock' }),
    ]),
  ]),

  chapter(23, 'Two Leaders', 'October 2021', [
    scene('road', 'night', { place: 'North-west by night', music: 'tense', amb: 'night', me: ['theo', 'start'] }, [
      drive('Head north-west on the back roads', { car: 'renault', from: 0.5, to: 0.8, hazards: 7, lines: lines(`n!weary: We kept to the minor roads, stopping again and again for Julian.
        miriam: We'll need to stop again soon. It's normal this late on.
        rolf: Another stop. Marvellous.`) }),
    ]),
    scene('ambush', 'night', { place: 'A roadside halt', music: 'mystery', amb: 'night', me: ['theo', 'road'], cast: { rolf: ['rolfw', 'road@-1.6,0.5'] }, props: CAR('road@2.5,-4,3.14') }, [
      say(`At the third halt Rolf came and stood beside me under the stars. I thought I could smell bean flowers, impossible in October.`),
      debate("Rolf's pact", [
        ['rolf', 'We can\'t have two leaders.', [['Call yourself leader if you like. Just don\'t expect blind obedience.', 2, 'Fair enough.'], ['I am only here because Julian asked.', 1, 'You\'re here because I allowed it.'], ['Then follow my lead.', 0, 'Yours?']]],
        ['rolf', 'I want to drive from now on.', [['You will be hailed as the father of a new race, and you fret about driving?', 2, 'n: He almost laughed.\nAll right. A pact. I may need an adviser, when the time comes.'], ['Take the wheel, then.', 1, 'I intend to.'], ['Not while I have the keys.', 0, 'Hand them over, Faron.']]],
        ['rolf', 'When the child is born the people will give me power. What else can they do?', [['And what will you do with it?', 2, 'Appoint my own Council. The island can rot. Sojourners get fair, firm treatment. We breed from the best.'], ['Replace one tyrant with another?', 1, 'With a better one.'], ['Xan will never let you near it.', 0, 'Xan won\'t have a choice.']]],
        ['rolf', 'Every plan depends on the boy being healthy. He will be healthy. Why shouldn\'t he be?', [['No reason at all.', 2, 'n: For a moment I pitied him, and held my tongue.'], ['Let us hope so.', 1, 'Hope. Yes.'], ['And if not, what are you then?', 0, 'Shut your mouth.']]],
      ], { why: 'Rolf swore and walked off into the dark.' }),
      say(`His programme was Xan's in every particular. He had one qualification Xan lacked.`),
      fx({ cast: { luke: ['luke', 'road@-3,-6'], julian: ['julianc', 'road@-4,-7'], miriam: ['miriam', 'road@-4.6,-7.4'] } }),
      fx({ moves: [['luke', 'road@-1,-2'], ['julian', 'road@-2,-3'], ['miriam', 'road@-2.6,-3.4']] }),
      say(`rolf: Right. I'm driving.`),
    ]),
  ]),

  chapter(24, 'Puncture', 'October 2021', [
    scene('road', 'night', { place: 'Near Stratford', music: 'danger', amb: 'night', me: ['rolfw', 'start'] }, [
      drive('Rolf takes the wheel', { car: 'renault', from: 0.72, to: 0.97, hazards: 12, max: 27, lines: lines(`n!anxious: The moment we pulled away I knew Rolf would drive too fast. The broken road leapt out of the dark like the surface of the moon.
        rolf!smug: We'll be over the border by morning at this rate.
        miriam: Slow down, Rolf! Do you want her in labour?`) }),
      fx({ sfx: 'burst', shake: 0.9 }),
      say(`rolf!angry: Damn it. Front tyre's gone.
        theo!firm: There's a spare in the boot. Get us off the road.`),
    ]),
    scene('beech', 'night', { place: 'A farm track', music: 'tense', amb: 'night', torch: true, me: ['theo', 'gate'], cast: { rolf: ['rolfw', 'gate@1.5,2', 'idle', { hold: 'flashlight' }], julian: ['julianc', 'gate@-1.2,0.5', 'idle', { follow: true }], miriam: ['miriam', 'gate@-2,-0.5', 'idle', { follow: true }], luke: ['luke', 'gate@0.5,-1.5', 'idle', { follow: true }] } }, [
      say(`n!tense: Open country, ten miles or so from Stratford. Julian stood wrapped in her cloak, patient as a child on an outing.`),
      say(`miriam!anxious: How long will it take?
        rolf!calm: Twenty minutes, if we're lucky.`),
      say(`rolf: There's a track here into the trees. We can't sit on the road.`),
      say(`miriam!stern: Don't take us further than you must. It'll ruin the rim.
        rolf!firm: If we can use this road, so can anyone. We need cover.`),
      follow('rolf', [[1, 45], [0, 35], [0, 28], 'wheel2'], 'Get off the road and into the wood', { escort: true, speed: 2.2, lines: lines(`rolf!tense: Wait. There's a gully across the track.
        rolf: Log bridge ahead. Looks sound.`) }),
      fx({ props: { ...CAR(), jack: ['jack', 'wheel@0,0.6'] }, place: { me: 'wheel', miriam: 'wheel@-1.6,0.2', julian: 'p1', luke: 'p3' }, stay: ['julian', 'miriam', 'luke'], hold: { miriam: 'flashlight' } }),
      say(`n!relieved: The beeches closed over us like a carved roof. Dead leaves and split nuts crackled underfoot.`),
      act('timing', 'Loosen the wheel nuts', { n: 3, verb: 'Heave', sfx: 'clank', anim: 'kneel', at: 'wheel', period: 750 }),
      say(`theo!weary: These nuts haven't been touched in years.
        rolf!angry: Hold that torch still!`),
      fx({ torch: false, hold: { miriam: null, rolf: null }, sfx: 'click' }),
      say(`miriam: Battery's flat, and there's no spare. We're here till morning.
        rolf: Then we may as well eat and get some sleep.`),
      say(`n!wry: I waited for the outburst. It never came. I heaped up beech leaves under Jasper's raincoat and slept.`),
    ]),
  ]),

  chapter(25, 'Morning in the Beech Wood', 'October 2021', [
    scene('beech', 'dawn', { place: 'The beech wood', music: 'hope', amb: 'forest', weather: 'leaves', me: ['theo', 'bed', 'lie'],
      cast: { rolf: ['rolfw', 'wheel', 'kneel'], miriam: ['miriam', 'p2', 'work'], julian: ['julianc', 'altar2', 'pray'], luke: ['luke', 'altar', 'pray'] },
      props: { ...CAR(), coat: ['raincoat', 'bed'], mugs: ['mugs', [-6, -5, 0.6], { y: 0.58 }], altar: ['campaltar', 'altar@0,0.7'] } }, [
      fx({ anim: { me: 'getup' } }), wait(2.2), fx({ anim: { me: 'idle' } }),
      say(`I woke under a roof of bronze leaves, with light falling through it in slanting rods.`),
      explore('Morning tasks', [['mugs', 'Pour a mug of tea', `rolf!warm: Help yourself.
        Five coronation mugs in a row on a log. They looked absurdly festive.`], ['$miriam', 'Miriam', `miriam!smile: Sleep well? You snore like a bishop.`]]),
      go('wheel2', 'Help Rolf with the wheel'),
      act('timing', 'Change the wheel together', { n: 5, verb: 'Turn', sfx: 'clank', anim: 'kneel', at: 'wheel2' }),
      fx({ anim: { rolf: 'idle' }, face: { rolf: '$me', me: '$rolf' } }),
      say(`In daylight it took ten minutes. Rolf's broad hands were quick and sure.`),
      say(`theo!anxious: Where are Julian and Luke? We ought to stay together.
        rolf!wry: Saying their prayers, same as every day. I've put Luke in charge of the rations. Gives him something useful to do.
        rolf!amused: Go and join them, if you're worried. They might convert you.`),
      debate('What Rolf believes', [
        ['rolf', 'They\'re off praying again. Are you a religious man, Faron?', [['No. But how we ought to live still matters.', 2, 'So what are you sure of?'], ['I was brought up in it.', 1, 'Weren\'t we all.'], ['I think it is nonsense.', 0, 'Plain enough.']]],
        ['rolf', 'What do you actually know?', [['That once I did not exist, that now I do, and that one day I won\'t.', 2, 'Ha! Nobody can argue with that.'], ['Very little.', 1, 'Honest, anyway.'], ['More than Luke, I expect.', 0, 'Leave Luke be. He does no harm.']]],
        ['rolf', 'I lost my faith at twelve. Woke up one day and it was gone.', [['And what took its place?', 2, 'Nothing. There was no gap. As for the Devil, the Warden will do for me.'], ['Does that trouble you?', 1, 'Not for a minute.'], ['How convenient.', 0, 'Wasn\'t it just.']]],
        ['rolf!curious', 'And the Warden of England? What does he believe?', [['!calm I have no idea. We never spoke of it.', 2, '!amused That figures.'], ['!wry In himself, I imagine.', 1, '!contempt Don\'t they all.'], ['!cold Ask him yourself, when you meet.', 0, '!menace Maybe I will.']]],
      ], { why: 'Rolf lost interest and turned away.' }),
      go('watch', 'Look for Julian and Luke', { lines: lines(`n!irritated: She should have known better than to wander off. My anger surprised me. Perhaps it was only fear.`) }),
      fx({ cam: { at: [-10.5, 10.8], look: 'altar', h: 1.5, lh: 0.9 } }),
      say(`On a patch of moss Luke had made an altar of a ration tin and a tea towel: one candle, two crumbs of bread, a mug of wine. He wore a cream stole over his coat.
        luke!solemn: Hear us, O merciful Father, we most humbly beseech thee.
        I remembered Sunday mornings in Surrey and my mother's bowed head. I had been an outsider then, too.`),
      fx({ cam: null }),
      go('camp', 'Slip back to the clearing'),
      say(`theo!calm: They've nearly finished.
        rolf!amused: They never take long. We'll hold breakfast for them.`),
    ]),
  ]),

  chapter(26, 'One Perfect Day', 'October 2021', [
    scene('beech', 'autumn', { place: 'The beech wood, afternoon', music: 'hope', amb: 'forest', weather: 'leaves', me: ['theo', 'camp'],
      cast: { rolf: ['rolfw', 'wheel', 'work'], miriam: ['miriam', 'p1', 'sitGround'], julian: ['julianc', 'p4', 'sitGround'], luke: ['luke', 'p2', 'table'] },
      props: { ...CAR(), t1: ['tins', 'p2@0,0.7'], t2: ['stones', 'p3'] } }, [
      say(`We had meant to hide for a night. We stayed the whole day, and it was the happiest I can remember.`),
      say(`n!warm: Nobody spoke of plans or of danger. I think we all wanted to keep that one day whole.`),
      explore('Spend the afternoon', [
        ['$luke', "Help Luke sort the stores", `luke!smile: Fresh food first, then the tins by date. I've drawn up menus. I find I'm rather good at this.`],
        ['$rolf', 'Rolf polishing the car', `rolf: If we're going to arrive, we'll arrive clean.
        n!wry: Watching him polish every inch, I could hardly believe this was the man who had talked of ruling England.`],
        ['$julian', 'Read aloud from Emma', `julian!smile: Go on. What does Mr Knightley say to her?
        theo!tender: If I loved you less, I might be able to talk about it more.
        julian!amused: Poor Mr Knightley. He does make heavy weather of it.`],
        ['$miriam', 'Miriam', `miriam: Found a pencil torch down the back seat this afternoon. Thank heaven I didn't find it last night.`],
      ]),
      say(`miriam!playful: Right. We need something to play with. Stones, twigs, anything flat.`),
      gather('Collect stones and twigs for a game', [['g0', 'Flat stones', `n!amused: I even tore pages out of my diary for counters. It was the best use I had found for them.`, { prop: 'stones', over: true }], ['g2', 'Kindling twigs', null, { prop: 'stones', ps: 0.7 }], ['g4', 'More stones', null, { prop: 'stones', ps: 0.8 }]]),
      go('p3', 'Bring them back'),
      act('timing', 'Skip stones with Luke and Rolf', { n: 4, verb: 'Toss', sfx: 'tick', period: 850, anim: 'windUp', stroke: 'throw', at: 'p3', lines: lines(`rolf!playful: Come on, Professor. Show us how they do it in Oxford.`) }),
      say(`luke!joy: Did you see that? Three bounces!`),
      fx({ place: { me: 'bed' }, anim: { me: 'sitGround' }, look: 'golden' }),
      doc('The last entry', `Evening, in the beech wood. I think this will be the last page I write.

I used to write a note on every student I admitted, and three years later I was seldom proved wrong. I prided myself on judging people at a glance. Of these four I know almost nothing, and I have never been so easy in anyone's company. One of them I am learning to love.

Whatever is waiting on the road tonight, I am glad of this day.`, { tone: 'warm' }),
    ]),
  ]),
];
