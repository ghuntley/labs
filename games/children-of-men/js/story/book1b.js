// Book One: Omega. Chapters 8 to 13.
import { say, over, card, doc, go, explore, gather, debate, choose, act, drive, stealth, follow, surf, aim, fx, wait, move, scene, chapter, lines } from './dsl.js';

const O = { opt: true };
const crowd = (models, prefix, anim = 'idle', o) => Object.fromEntries(models.map((m, i) => [prefix + i, [m, prefix + i, Array.isArray(anim) ? anim[i % anim.length] : anim, o]]));

export default [
  chapter(8, 'St Margaret\'s, Binsey', 'Sunday 31 January 2021', [
    scene('binsey', 'winter', { place: 'Port Meadow', music: 'mystery', amb: 'winter', me: ['theo', 'start'],
      cast: { d1: ['duck', 'ducks'], d2: ['duck', 'ducks@1,0.6'], d3: ['goose', 'ducks@-1,1'], d4: ['goose', 'ducks@2,-0.5'], d5: ['duck', 'ducks@0.5,-1.2'], priest: ['priest', 'gate@1.5,-1'], julian: ['julian', 'priest'] } }, [
      say(`Half past nine on a Sunday morning. The frost crackled underfoot all the way across Port Meadow.`),
      go('bridge', 'Cross the bridge over the Thames'),
      say(`Ducks and a pair of geese came clamouring for crusts, as though there were still children to throw them.`),
      go('village', 'Walk on into Binsey', { lines: lines(`The hamlet was deserted. Boarded farmhouses, slates slipping, old flowered wallpaper peeling in the gaps.`) }),
      explore('Look around the abandoned village', [['h0', 'The Perch', `The Perch, where generations of undergraduates drank in the garden. Shuttered now.`], ['h2', 'A broken window', `Strips of flowered wallpaper stirred in the draught.`, O]], { need: 1 }),
      go('avenue', 'Follow the chestnut avenue', { lines: lines(`Half a mile of ancient chestnuts, choked now with elder and ash. I have never liked woods.`) }),
      go('gate@0,-3', 'Approach the church'),
      say(`priest!angry: No service! No service today. I've a christening at eleven.
        theo: I'm only visiting.
        priest: That's what they all say. They held a black Mass in here on Wednesday. Black candle grease everywhere. Everyone out by eleven!`),
      explore('The churchyard', [['well', "St Frideswide's well", `The holy well of St Frideswide, where pilgrims once came to be healed.`, O], ['house', 'The cottage with the smoking chimney', `One inhabited house: runner bean canes, cabbages, sprouts. The old priest's, presumably.`, O], ['porch@0,-1.5', 'Go to the porch', `Two terracotta pots of winter roses stood either side of the door.`]]),
      say(`julian: Thank you for coming. We're all here.`),
    ]),
    scene('church_in', 'winter', { place: "Inside St Margaret's", music: 'mystery', amb: 'chapel', me: ['theo', 'start'],
      cast: { rolf: ['rolf', 'g2', 'arms'], julian: ['julian', 'g1'], miriam: ['miriam', 'g0'], luke: ['luke', 'g3'], gascoigne: ['gascoigne', 'g0@-0.3,-0.9'] } }, [
      say(`Incense, cold stone, and four strangers.`),
      go('g', 'Join the group'),
      say(`rolf: I'm Rolf. I lead this group. Julian you've met. This is Miriam, Luke and Gascoigne. Miriam was a midwife. Luke's a priest. That's all you need to know.
        Only Miriam came forward to shake my hand.`),
      explore('Take the measure of each of them', [
        ['$gascoigne', 'Gascoigne', `gascoigne: If anyone asks, we're the Cranmer Club. We study the old prayer book. That's our cover.
          theo: And if the SSP ask you for the Collect for the first Sunday in Advent?
          julian: You don't have to despise us, Dr Faron.`],
        ['$miriam', 'Miriam', `miriam: All kinds of eccentrics meet in churches. Nobody asks questions. Three of us voted to approach you. I was the third.`],
        ['$luke', 'Luke', `luke: We only want you to carry a message. Before we do anything else.`],
        ['$rolf', 'Rolf', `rolf: It wasn't my idea to bring you in. I'll be honest about that.`],
      ], { need: 3 }),
      debate('What do you want from the Warden?', [
        ['rolf', 'He was elected fifteen years ago and hasn\'t faced an election since. He\'s a despot.', [['It would take a brave messenger to tell him so.', 2, 'gascoigne: And the Grenadiers are his private army now. My granddad served in the real Grenadiers.'], ['The people seem content enough.', 1, 'Content people don\'t need secret police.'], ['Then stand against him yourself.', 0, 'Is that Oxford wit?']]],
        ['luke', 'End the compulsory testing. End the examinations of women. And end the Quietus. Would the old go to it if they had any hope?', [['Hope of what, in this world?', 1, 'Hope that they are still valued.'], ['Tell me what else you would change.', 2, 'julian: The Sojourners. Brought in to do our dirty work, kept in camps, shipped home at sixty. It is legalised slavery.'], ['The Sojourners are glad to come.', 0, 'julian: They come in order to eat.']]],
        ['rolf', 'You grew up with him. All that power. Does he enjoy it?', [['Presumably. He shows no wish to give it up.', 2, 'That\'s what I thought.'], ['I have no key to his mind.', 1, 'You have more of one than we do.'], ['You sound as if you would like it yourself.', 0, 'Careful, Faron.']]],
        ['luke', 'Protection, comfort, pleasure. Surely there must be more than that.', [['What more can a government offer?', 2, 'Compassion, justice, love.\ntheo: No state has ever dealt in love.\njulian: But it can deal in justice.'], ['Start with your local council.', 1, 'rolf: With Reggie Dimsdale? He only does it for the double petrol allowance.'], ['Most people want nothing more.', 0, 'Then most people are wrong.']]],
      ], { why: 'Rolf brought the meeting to an end.' }),
      say(`julian: Miriam, tell him about Henry.`),
      fx({ music: 'sorrow' }),
    ]),
    scene('home', 'night', { place: "Miriam's story", music: 'sorrow', amb: 'night', mem: 0.5, me: ['miriam', 'mid'], cast: { henry: ['henry', 'door', 'idle', { hidden: true }] } }, [
      say(`miriam: My brother Henry was sent to the Isle of Man eighteen months ago. He snatched a bag in Ladbroke Grove and pushed the woman down. For that, a life sentence.`),
      fx({ sfx: 'knock2' }), say(`miriam: On the third of January he got away in a patched-up dinghy. He walked from the Cumbrian coast. After midnight I heard two knocks.`),
      go('door', 'Open the door'),
      fx({ show: ['henry'], sfx: 'door', place: { henry: 'mid2' }, anim: { henry: 'sitGround' } }),
      gather('Take care of Henry', [['counter', 'Heat some soup', `miriam: I fed him soup and a little brandy.`, { prop: 'bowl', on: [-1.4, -2.9, 0], py: 0.86 }], ['case', 'Fetch blankets', `miriam: I washed him and bound up his feet.`, { prop: 'blankets', ps: 0.7 }]]),
      go('$henry', 'Sit with your brother'),
      say(`henry!fear: It's hell there, Miriam. The strong take the food. The rest starve.
        miriam: They came at dawn. Twelve of them for one exhausted man. They had followed him the whole way, just to see where he would go.`),
      fx({ sfx: 'knock', shake: 0.3, hide: ['henry'] }),
      say(`miriam: A week later a parcel arrived. "Killed while attempting to escape." I buried his ashes in the garden, in the rain.`),
    ]),
    scene('church_in', 'overcast', { place: "St Margaret's", music: 'sorrow', amb: 'chapel', me: ['theo', 'g'], cast: { rolf: ['rolf', 'g2', 'arms'], julian: ['julian', 'g1'], miriam: ['miriam', 'g0', 'sad'], luke: ['luke', 'g3'], gascoigne: ['gascoigne', 'g0@-0.3,-0.9'] } }, [
      say(`julian: How would you begin?
        theo: I wouldn't. Look what happens to those who try. You wear the reminder round your neck.
        She touched the little cross at her throat.`),
      choose('They are waiting for your answer.', [['"Before I decide, I want to see a Quietus."', `julian: There's one at Southwold this Wednesday.`], ['"I make no promises. But I will look."', `julian: Then look at Southwold, on Wednesday.`]]),
      say(`theo: I'll leave word in the Cast Museum in Pusey Lane, under the head of the Diadoumenos. Catalogue number C-38.
        julian!smile: Luke's age. That's easy to remember.
        rolf: Give it a fortnight.
        theo: Then the Pitt Rivers, at noon. And Julian comes alone.`),
    ]),
    scene('binsey', 'overcast', { place: 'Binsey churchyard', music: 'calm', amb: 'winter', me: ['theo', 'porch@0,-1,3.14'], cast: { w1: ['woman', 'gate', 'cradle', { hold: 'bundle' }], w2: ['woman3', 'gate@1,0.5', 'cradle', { hold: 'bundle' }] } }, [
      go('$w1', 'Leave the churchyard'),
      say(`w1(Woman)!smile: Do look! Aren't they precious?
        Two kittens in lace christening robes gazed out, appalled. A fitting end, I thought, to a morning of folly.`),
    ]),
  ]),

  chapter(9, 'Southwold', 'Wednesday 3 February 2021', [
    scene('road', 'overcast', { place: 'The road to Suffolk', music: 'tense', amb: 'wind', season: 'winter', me: ['theo', 'start'] }, [
      drive('Drive east to the Suffolk coast', { car: 'rover', from: 0, to: 0.36, hazards: 6, lines: lines(`I took the fast roads east, impatient to have it over.
        Twenty-seven years ago Helena and I came this way in a second-hand Ford, with Natalie six months old in the back.
        Near Blythburgh the baby cried and Helena begged me to stop at the White Hart. I drove on rather than inconvenience strangers.`) }),
    ]),
    scene('pub', 'overcast', { place: 'The White Hart, Blythburgh', music: 'sorrow', amb: 'room', me: ['theo', 'start'], cast: { host: ['oldman', 'bar@0,1.6,3.14'] } }, [
      go('bar', 'Order lunch'),
      say(`host(Publican): Only microwaved pies today, sir. The beer's local, though.
        I was the only customer. The log fire I remembered had become two glowing electric bars.`),
      fx({ place: { me: 'a1' }, anim: { me: 'sitTable' } }),
      say(`I wished for a single memory of my daughter that was not spoiled by guilt.`),
    ]),
    scene('road', 'coast', { place: 'Through Reydon', music: 'tense', amb: 'wind', season: 'winter', me: ['theo', 'start'] }, [
      drive('Nurse the car over the broken coast road', { car: 'rover', from: 0.45, to: 0.68, hazards: 9, max: 20, lines: lines(`Gangs of Sojourners were clearing the verges under guard.
        St Felix School, said the board, was now the East Suffolk Craft Centre. Its lawns had gone to seed.`) }),
    ]),
    scene('coast', 'coast', { place: 'Southwold', music: 'sorrow', amb: 'sea', me: ['theo', 'start'],
      cast: { apron: ['woman3', [-40, 67, 3.14]], ...crowd(['robed', 'robed', 'robed', 'robed', 'robed', 'robed'], 'r'), hilda: ['hilda', 'r0@0.4,-3'], ...crowd(['bandsman', 'bandsman', 'bandsman', 'bandsman', 'bandsman'], 'b', 'hold'), ...crowd(['ssp', 'man', 'ssp', 'woman2', 'grenadier', 'oldman', 'ssp', 'man2'], 'c'), g1: ['grenadier', 'jetty'], g2: ['grenadier', 'shore@4,2'] } }, [
      explore('Find out where to go', [['$apron', 'Ask about the Swan', `apron(Woman in apron): Closed today, sir. Out of respect. It's the Quietus.
        theo: The town hasn't changed much.
        apron(Woman in apron): Oh, but it has. Everyone's leaving for Ipswich or Norwich.`]]),
      go('cliff', 'Walk along the cliff path'),
      fx({ music: 'elegy', cam: { at: [30, 14, 34], look: [35, 0, -15] } }),
      say(`Below, beside the pier, a jetty and two dark boats. A band in red coats. Old women in white, helped down in a slow line.`),
      fx({ cam: null }),
      say(`The names on the beach huts came back to me from childhood summers: Pete's Place, Ocean View, Spray Cottage, Happy Hut.`),
      go('watch', 'Go down to the beach', { lines: lines(`The band was playing hymns. Hardly anyone had come to watch, and most of those wore the look of the SSP.`) }),
      fx({ music: 'danger', sfx: 'gasp' }),
      move('hilda', 'surf', { speed: 3, direct: true }),
      say(`One of the women broke from the line and ran into the sea, crying out. I knew her. It was Hilda Palmer-Smith.`),
      go('shore', 'Run to the water', { speed: 3 }),
      fx({ props: { coat: ['raincoat', 'shore@1,-1'] }, anim: { hilda: 'wade' } }),
      surf('$hilda', 'Wade out to Hilda. Brace against the waves', { near: 1.8, push: [0, 1] }),
      say(`I caught at her hand.`),
      fx({ place: { g2: 'surf@1,0.5' }, anim: { g2: 'wade' } }),
      say(`g2(Guard): Let it be, sir. Let it be.`),
      fx({ sfx: 'thud', shake: 0.8, flash: 0.6, fade: 1 }), wait(1.5),
    ]),
    scene('coast', 'night', { place: 'Southwold beach, night', music: 'sorrow', amb: 'sea', me: ['theo', 'huts', 'lie'], cast: { landlady: ['oldwoman', [-50, 41, 1.6]], chloe: ['dog', [-49, 42, 1.6]] }, gait: 'limp', noRun: true }, [
      fx({ anim: { me: 'getup' } }), wait(2), fx({ anim: { me: 'idle' } }),
      say(`Seven o'clock. Stars, and the sound of the sea. They had dragged me up between the huts and thrown my coat over me.`),
      explore('Gather yourself', [['huts@0.3,0.5', 'Something in the sand', `A scrap of silver paper, a split deckchair, a child's broken spade. I reached for it as if it could save me.`]]),
      go('$landlady', 'Make your way back up to the town', { speed: 2.2 }),
      say(`landlady(Landlady): Looking for a room? I've one free. Just let me take Chloe for her little walk. This way.`),
    ]),
    scene('bnb', 'night', { place: 'A Southwold guest house', music: 'calm', amb: 'fire', me: ['theo', 'start'], cast: { landlady: ['oldwoman', 'host'], chloe: ['dog', 'dog'] } }, [
      say(`Chintz, china animals, the smell of lavender. A stranger's kindness.`),
      go('b0', 'Sit by the table'), fx({ place: { me: 'b0' }, anim: { me: 'sitTable' } }),
      say(`landlady(Landlady): Soup and an omelette, will that do? I mix two tins and add parsley.`),
      act('hold', 'Eat while it is hot', { n: 2, verb: 'Eat', keep: true, sec: 1 }),
      say(`It reminded me of a rainy week in Brighton when I was eleven, the last holiday I had with my parents.`),
      fx({ fade: 1 }), wait(1), fx({ look: 'overcast', fade: 0 }),
      debate('Breakfast', [
        ['landlady(Landlady)', 'More toast? You gave me quite a turn last night, but I was glad to see you.', [['It was good of you to take in a stranger.', 2, 'Oh, you were an answer to prayer. Not one guest in four months. One feels so useless.'], ['I am grateful for the bed.', 1, 'And I for the company.'], ['What do I owe you?', 0, 'There\'s no hurry about that.']]],
        ['landlady(Landlady)', 'The Warden has promised we\'ll all be looked after at the end. A little flat in Norwich, I expect.', [['Did you see the Quietus here yesterday?', 2, 'Quietus? You must be mistaken. We have nothing of that kind in Southwold.'], ['I am sure he has.', 1, 'theo: Was there a Quietus here yesterday?\nlandlady(Landlady): I think you\'re mistaken, sir.'], ['Do you believe everything he promises?', 0, 'theo: I saw the Quietus myself.\nlandlady(Landlady): There was no such thing. Good morning, sir.']]],
      ], { why: 'She asked you to leave.' }),
      say(`I never learned her name. I did not insult her kindness with a promise to return.`),
    ]),
  ]),

  chapter(10, 'The Cast Museum', 'Friday 5 February 2021', [
    scene('study', 'overcast', { place: 'St John Street', music: 'mystery', amb: 'room', me: ['theo', 'desk', 'sitTable'] }, [
      say(`n!firm: I had seen enough at Southwold. There was only one answer to give.`),
      act('hold', 'Write one word on a postcard', { n: 1, verb: 'Write', sfx: 'pen', sec: 1.6 }),
      doc('Postcard', 'YES', { big: true }),
    ]),
    scene('casts', 'overcast', { place: 'The Cast Gallery, Pusey Lane', music: 'mystery', amb: 'chapel', me: ['theo', 'start'], cast: { yule: ['oldman', 'custodian', 'slump'] } }, [
      say(`The custodian was asleep over an open Plato. It was Xan who first brought me here, as excited as a child in a toy shop.`),
      explore('Walk among the casts as a visitor would', [
        ['nike', 'The Winged Victory', `Who would steal plaster giants? The museum stays open out of habit.`],
        ['stele', 'An Attic grave relief', `A young mother, and a servant holding out her swaddled child. Grief carried across more than two thousand years.`],
        ['statue', 'The early Greeks', `n!wry: Xan loved these stern, unfeeling faces best. Even then I should have wondered why.`, O],
        ['stele2', 'A girl with her doves', `In the months after Natalie died I came here to hide. Xan preferred the stern early Greeks. I liked the softer later work.`, O],
      ]),
      go('diad', 'Find catalogue C-38'),
      act('timing', 'Slip the card beneath the head unseen', { n: 2, verb: 'Place', sfx: 'paper', period: 1100, anim: 'reach', at: 'diad', view: 2.2 }),
      say(`There is safety in being a spectator. But some things oblige a man to walk on stage.`),
      go('desk', 'Leave quietly'),
      fx({ anim: { yule: 'sit' } }),
      say(`yule(Digby Yule)!fear: Oh! I... Faron, isn't it?
        Digby Yule, once a classicist at Merton. His hand trembled on the table.
        yule(Digby Yule): I'm managing very well. Lodgings off the Iffley Road. I come in Mondays and Fridays. I'm no trouble to anyone.`),
      choose('You have empty rooms in St John Street.', [['Say nothing of them.', `I told myself he would not want charity. It was what I had told myself about Hilda.`], ['"Take care of yourself, Digby."', `yule(Digby Yule): Oh, I do. I'm no trouble.\nThe offer rose to my lips and stayed there.`]]),
    ]),
  ]),

  chapter(11, 'The Warden\'s Car', 'Tuesday 9 February 2021', [
    scene('sitting', 'overcast', { place: 'St John Street', music: 'tense', amb: 'room', me: ['theo', 'mid'] }, [
      say(`n!tense: For three years I had not used the private number. My hand remembered it perfectly.`),
      go('tv', 'Call the Warden\'s office'),
      say(`grenadier(Grenadier sergeant): The Warden will see you, sir. A car will call at nine-thirty.`),
      go('door', 'Go out to the car'),
    ]),
    scene('road', 'winter', { place: 'The road to London', music: 'tense', amb: 'wind', season: 'winter', me: ['theo', 'start'] }, [
      drive('Ride to London in the Warden\'s car', { car: 'limo', from: 0.48, to: 0.95, hazards: 4, lines: lines(`theo: Doesn't George drive any more?
        hedges: George is dead, sir. An accident on the A4. I'm Hedges.
        I turned over the members of the Council in my mind.
        Martin Woolvington, Industry, Xan's old army friend, who draws Napoleonic soldiers through every meeting.
        Harriet Marwood, Health and Science, a former headmistress. Felicia Rankin, Home Affairs, a lawyer I never liked.
        And Carl Inglebach, Justice and Security. They call him the brain of the Council.`) }),
    ]),
    scene('park', 'winter', { place: 'Westminster', music: 'tense', amb: 'city', me: ['theo', 'statue'], cast: { hedges: ['hedges', 'statue2'], s1: ['sojourner', 'gardener', 'harvest'], s2: ['sojourner', 'gardener@3,2', 'work'], d1: ['duck', 'ducks'], d2: ['duck', 'ducks@1.5,1'] } }, [
      say(`hedges: The Warden asked that you see the approach, sir. This way.`),
      explore('Look at Xan\'s London', [
        ['statue@0,1', 'The shuttered palace', `The palace shut and padlocked, the flagpole bare. Parliament meets once a year now, to approve what the Council decrees.`],
        ['$s1', 'Sojourners at work', `Sojourners in their drab overalls swept the paths. None of them looked up.`],
        ['walk3', 'Toward the river', `n!wry: The King is kept comfortable somewhere out of sight. Xan took care to appoint an Archbishop who would never crown him.`, O],
        ['walk1', 'The first snowdrops', `Two mandarin ducks on the lake and the first snowdrops. I noticed them and felt nothing.`],
      ]),
      say(`Freedom from fear, freedom from want, freedom from boredom. That was Xan's bargain, and the country took it.`),
      follow('hedges', ['walk1', 'walk2', [20, -11]], 'Walk on with Hedges toward Whitehall', { escort: true, speed: 2.4, lines: lines(`n!wry: The Warden had never taken a grander title. An uncrowned king in a lounge suit has no need of a crown.
        theo: Do you believe in God, Hedges?
        hedges: If He's up there and He's finished with us, sir, I doubt a procession will change His mind.
        hedges: Perhaps the experiment got out of hand. Perhaps He doesn't know how to put it right.`) }),
    ]),
  ]),

  chapter(12, 'The Council of England', 'Tuesday 9 February 2021', [
    scene('council', 'overcast', { place: 'The old Foreign Office', music: 'tense', amb: 'hall', me: ['theo', 'start'],
      cast: { xan: ['xan', 'xan', 'sitTable'], martin: ['martin', 'martin', 'sitTable'], felicia: ['felicia', 'felicia', 'sitTable'], harriet: ['harriet', 'harriet', 'sitTable'], carl: ['carl', 'carl', 'sitTable'], g1: ['grenadier', 'guard', 'arms'], g2: ['grenadier', 'guard2', 'arms'] } }, [
      say(`I had asked to see Xan alone. The whole Council was waiting on one side of the table, with a single chair on the other.`),
      go('stand', 'Take your place before the Council'),
      fx({ place: { me: 'accused' }, anim: { me: 'sit' } }),
      say(`On Xan's hand flashed the Coronation Ring, sapphire and diamonds under a ruby cross.
        xan!smile: Harriet's idea. People like their baubles. It's been three years, Theo. We thought you'd care to see old friends.
        felicia: Acquaintances. I never understood what Dr Faron was for.`),
      debate('Put the case to the Council', [
        ['xan', 'Well, Theo. You asked for this audience.', [['I was at the Quietus at Southwold. What I saw was murder.', 2, 'felicia: That particular Quietus was mishandled. I have called for a report.'], ['I have some concerns about public order.', 1, 'Then be specific.'], ['You are culling the old like cattle!', 0, 'harriet: Hysteria won\'t help your case.']]],
        ['felicia', 'Each participant signs a consent in triplicate. The safeguards are complete.', [['Then why are guards needed for volunteers?', 2, 'martin: Sensible precautions. People panic.'], ['Paper will bear anything.', 1, 'So will indignation.'], ['Your safeguards are a lie.', 0, 'xan: Gently, Theo.']]],
        ['xan', 'And the Penal Colony? We know what happens there. The question is how you know.', [['I was at the meeting that set it up, remember.', 2, 'felicia: And objected only on behalf of the islanders, who were resettled very comfortably.'], ['One hears rumours.', 1, 'One does. From whom?'], ['An escaped prisoner told his family.', 0, 'n: A silence. I had said far too much.\nxan: Did he, indeed.']]],
        ['harriet', 'You remember the nineties. People were afraid in their own streets. Now they are not.', [['Even the old penal settlements had a governor.', 2, 'felicia: They have shelter, water and seed. The rest is their choice.'], ['Safety can be bought too dearly.', 1, 'xan: The old justice system kept a great many lawyers in comfort.'], ['Then lock up everyone who frightens you.', 0, 'We find the present arrangement sufficient.']]],
        ['martin', 'The Sojourner quota is fixed by need. They are volunteers too.', [['In a dying country, is a little generosity so costly?', 2, 'xan: Generosity suits private people. Governments spend what belongs to others.'], ['At least let them stay past sixty.', 1, 'And support them on what?'], ['It is slavery and you know it.', 0, 'xan: Emotive words. You used to choose better.']]],
        ['harriet!earnest', 'I was born in 1971, Dr Faron. I remember what fear did to ordinary families. Have you forgotten?', [['!firm I have not forgotten. But fear is a poor foundation for justice.', 2, '!stern Justice is a luxury the frightened cannot afford.'], ['!weary We all remember.', 1, '!cold Then act as if you do.'], ['!contempt You use their fear to keep your seat.', 0, 'xan!amused: Careful, Theo. Harriet has dealt with ruder boys than you.']]],
        ['carl', 'Man without a future becomes an animal. Whatever holds that off for a generation is justified. What exactly do you ask?', [['End the Quietus. Govern the Colony. Treat Sojourners as human. One signature would do it.', 2, 'xan: You want the garden without the smell of manure.'], ['Only that the Council reconsider.', 1, 'harriet: You walked away from responsibility. Don\'t lecture those who stayed.'], ['That you remember you are mortal.', 0, 'I am reminded daily, Dr Faron.']]],
      ], { limit: 40, why: 'The Warden closed the meeting.' }),
      say(`harriet: Historians prefer the past. I suggest you stay in it.
        felicia!angry: He's never been much use in the present. Ask his wife. Ask about his child.
        Nobody looked at her. Xan rose, and one by one the others rose with him.`),
    ]),
  ]),

  chapter(13, 'A Walk in the Park', 'Tuesday 9 February 2021', [
    scene('park', 'overcast', { place: "St James's Park", music: 'mystery', amb: 'winter', frost: 0.1, me: ['theo', [62, -12, -1.57]], cast: { xan: ['xancoat', [60, -11, -1.57]], hedges: ['hedges', 'statue2', 'arms'], d1: ['duck', 'ducks'], d2: ['duck', 'ducks@2,1'] } }, [
      say(`xan: Hedges, take the car round to the Victoria Memorial. We'll walk.
        He wore the old tweed coat I remembered from twenty years ago.`),
      follow('xan', [[2, -10], [0, -7]], 'Walk with Xan beside the lake', { escort: true, speed: 1.6, lines: lines(`xan: You shouldn't have come. There's a limit to the protection I can give.
        theo: I didn't know I needed any.
        theo: Why do you do this job?
        xan: At first I thought I'd enjoy it. And I can't stand watching a thing done badly that I could do well.
        xan: Besides, I'm never bored.`) }),
      fx({ place: { me: 'bridge3', xan: 'bridge' }, face: { me: '$xan', xan: '$me' } }),
      debate('On the bridge', [
        ['xan', 'Who are these people, Theo?', [['There are no people. I talk to strangers in queues and on buses.', 2, 'You were never so sociable.'], ['Does it matter who they are?', 1, 'It matters to them.'], ['Friends. That is all I will say.', 0, 'Then you have friends. How novel.']]],
        ['xan', 'It would be a pity to have to close your adult education classes, if they became a nest of sedition.', [['You can\'t be serious.', 2, 'It\'s what Felicia would say.'], ['My students only want the nineteenth century.', 1, 'Wise students.'], ['Close them, then.', 0, 'Don\'t tempt me.']]],
        ['xan', 'Give up testing? We test the healthy and the law-abiding. Why breed from fools and criminals?', [['So there is no place for the penitent thief.', 2, 'He may repent all he likes. He needn\'t reproduce. But if he were the only fertile man alive, we\'d take what we could get.'], ['You are planning for virtue now?', 1, 'For survival.'], ['That is the language of every tyrant.', 0, 'Every tyrant who succeeded.']]],
      ], { why: 'Xan turned back toward Whitehall.' }),
      say(`From the bridge, Whitehall shimmered over the water like a mirage of empire.`),
      fx({ fade: 1 }), fx({ place: { me: [-58, -21, -2.2], xan: [-60, -22, -2.2] }, fade: 0 }),
      follow('xan', [[-70, -25], [-86, -49]], 'Walk on toward the Mall', { escort: true, speed: 1.5, lines: lines(`theo: Do you ever go back to Woolcombe?
        xan: That mausoleum? Not for five years.
        xan: My father was gay, of course. Didn't you realise? Nothing I ever did impressed you, Theo.
        xan: Scovell was with him in the car. I hushed it up, for his sake.`) }),
      fx({ face: { me: '$xan', xan: '$me' } }),
      say(`xan: If we were the last two men in England, we'd drink and shout a roll-call into the dark. Michelangelo, Leonardo, Shakespeare, Bach, Mozart, Beethoven.`),
      choose('Xan smiles, waiting.', [
        ['"On the bridge at Woolcombe?"', `xan: At midsummer. With a decent claret.`],
        ['"And end with Prospero, since we are English."', `xan: If we were still young enough to remember the lines.`],
      ]),
      say(`Hedges waited by the car like a gaoler.
        xan: Tell your friends to be sensible. Failing that, to be careful. I shall do whatever has to be done.`),
    ]),
  ]),
];
