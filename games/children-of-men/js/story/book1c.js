// Book One: Omega. Chapters 14 to 19.
import { say, over, card, doc, go, explore, gather, debate, choose, act, drive, stealth, follow, fx, wait, move, scene, chapter, lines } from './dsl.js';

const O = { opt: true };
export const LEAFLET = `We will not look away any longer. If humankind must end, let us end as free people and not as savages. We ask this of the Warden of England:

1. Hold a general election.
2. Give the Sojourners the rights of citizens: their own homes, their families, and leave to remain.
3. Put an end to the Quietus.
4. Stop transporting prisoners to the Isle of Man, and protect those already there.
5. Stop the compulsory fertility tests and examinations.

THE FIVE FISHES`;

export default [
  chapter(14, 'The Pitt Rivers', 'Wednesday 17 February 2021', [
    scene('museum', 'overcast', { place: 'The University Museum', music: 'mystery', amb: 'hall', me: ['theo', 'start'], cast: { keeper: ['woman', 'shop@1.9,0,3.14'], julian: ['julianw', 'start', 'idle', { hidden: true }] } }, [
      say(`I crossed an empty St Giles and cut down the lane beside the Lamb and Flag. The museum of glass and iron was as cold as a tomb.`),
      explore('Pass the time until noon', [
        ['shop', 'The museum stall', `keeper(Stallholder): Postcards are fifty pence. Dinosaurs, butterflies, the founders. Nobody buys them now.`],
        ['dino', 'The iguanodon', `The great beast with the hooked thumb. At primary school Mrs Ladbrook told us it died out because it had too much body and too little brain.`],
        ['notice', 'An old notice', `"Children are welcome in the Museum but are asked not to run or shout." No one had thought to take it down.`, O],
      ]),
      go('case', 'Go through into the Pitt Rivers'),
      say(`In the case lay a necklace of twenty-three whale teeth, a king's gift to a missionary in 1874, handed on by a great-grandson killed in the last war but one. My own grandfather died over Dresden. Such thin threads tie us to the dead.`),
      fx({ show: ['julian'], place: { julian: 'arch' } }), move('julian', 'case2', { speed: 2 }),
      say(`julian: Sorry. I got a puncture on the way. Did you see him?`),
      follow('julian', [[1.5, -6.5], 'totem2'], 'Walk with Julian toward the totem pole', { escort: true, speed: 1.1, lines: lines(`theo: He won't stop the Quietus. He'll only see that it's run more smoothly.
        theo: The testing may lapse. I missed two appointments myself and nobody checked.`) }),
      fx({ face: { me: '$julian', julian: '$me' } }),
      debate('Under the totem pole', [
        ['julian', 'Then we\'ll have to do what we can ourselves.', [['Five amateurs against the State? You will be caught.', 2, 'Perhaps. We have to try.'], ['Do nothing for a while.', 1, 'We have done nothing for long enough.'], ['Then you deserve what happens.', 0, 'You don\'t believe that.']]],
        ['julian', 'Suppose a few of us went to the island willingly. A small group arriving in good will might change it.', [['They would kill you within a week.', 2, 'Or they might not.'], ['Is it martyrdom you want, or a kingdom of your own?', 1, 'Neither. I want to help.'], ['What a childish fantasy.', 0, 'Is it childish to care?']]],
        ['julian', 'Why does it matter so much to you what happens to us?', [['In seventy years the last candle goes out. No one will remember any sacrifice.', 2, 'If we are to die, then let us die as human beings.'], ['I dislike waste.', 1, 'Is that all it is?'], ['It doesn\'t matter to me at all.', 0, 'Then why did you go to London?']]],
        ['julian', 'Rolf is my husband. I can\'t leave him. And that isn\'t why I do this.', [['Then why?', 2, 'Because I believe it is what God asks of me.'], ['Because Rolf demands it.', 1, 'No. Because God does.'], ['God has abandoned this planet, if He ever existed.', 0, 'I don\'t think so.']]],
      ], { why: 'Julian walked away before you had finished.' }),
      say(`theo: You'll only make fools of yourselves.
        julian: The world is changed by people who are willing to look foolish. Goodbye, Dr Faron. Thank you for trying.`),
      move('julian', 'arch', { speed: 1.8, async: true }), wait(2.5),
      say(`She never asked me to keep silent. It had not occurred to her that she needed to.`),
    ]),
  ]),

  chapter(15, 'The Five Fishes', 'Early March 2021', [
    scene('street', 'night', { place: 'Oxford, before dawn', music: 'tense', amb: 'night', me: ['gascoigne', 'd5@0,-1,3.14'], props: { bike: ['bicycle', 'd5@1.5,0'] } }, [
      card('The Five Fishes', 'That night, while Oxford slept, someone carried the leaflets from door to door.'),
      say(`gascoigne: One through each door. Keep clear of the patrols. Rolf says if I'm caught, I never heard of any of them.`),
      stealth('Deliver leaflets without being seen', { guards: [{ path: 'p1', model: 'ssp', hold: 'flashlight' }, { path: [[0, -70], [0, -20], [1, 10]], model: 'ssp', speedMax: 1.3, hold: 'flashlight' }],
        items: [['d6', 'Post a leaflet'], ['d4', 'Post a leaflet'], ['d3', 'Post a leaflet'], ['d2', 'Post a leaflet'], ['d1', 'Post a leaflet'], ['home', 'Post a leaflet at Dr Faron\'s door', `gascoigne: That's the cousin's house. Julian was particular about this one.`]],
        need: 5, at: 'd5', why: 'The patrol caught you with a pocketful of leaflets.' }),
      say(`gascoigne: Done. Now home before it's light.`),
    ]),
    scene('sitting', 'dawn', { place: 'St John Street', music: 'mystery', amb: 'room', show: ['leaflet'], me: ['theo', 'mid'] }, [
      go('mat', 'See what is on the doormat'),
      fx({ hide: ['leaflet'], sfx: 'paper' }),
      doc('To the People of Britain', LEAFLET, { fish: true, voice: 'julian' }),
      say(`Cheap paper, an amateur press, and above it all a carefully drawn little fish. I was sure the words were Julian's.`),
      choose('What do you make of it?', [['"Reasonable, humane, and useless."', `They had no organisation, no money, no plan. At best they would make a few people uneasy over breakfast.`], ['"Some of this I might have achieved myself."', `But I knew better. I had been powerless in that room, and so were they.`], ['"Brave fools."', `By what right did they lay the burden of heroism on people who only wanted peace?`]]),
      act('timing', 'Tear the leaflet into quarters', { n: 3, verb: 'Tear', sfx: 'paper', period: 800, anim: 'hands', at: 'mid', burst: ['paper', '$me'] }),
      fx({ burst: ['paper', '$me'], sfx: 'flush' }),
      say(`I flushed the pieces away. For one moment I wished that I shared their folly.`),
    ]),
  ]),

  chapter(16, 'Mathilda\'s Kittens', 'Saturday 6 March 2021', [
    scene('helena', 'day', { place: "Helena and Rupert's house", music: 'calm', amb: 'room', season: 'spring', me: ['theo', 'start'], cast: { helena: ['helena', 'mid2'], rupert: ['rupert', 'garden'] } }, [
      say(`helena!smile: Theo. Come in. She's longing to see you.
        It was a year to the day since my wife had left me. I doubt she had noticed.`),
      explore('Admire the new household', [
        ['cat', 'Mathilda and her kittens', `Two white scraps against her side. Mathilda regarded me with blue indifference and began, loudly, to purr.
          helena: The vet took the other two. We're allowed to keep one. You know the regulations.`],
        ['art', "Rupert's drawings", `A dozen book-jacket designs in white frames. They were better than I wished them to be.`],
        ['garden', 'The garden', `A new fence, and rose bushes with their roots still in sacking, waiting to go in. Security, comfort, pleasure.`, O],
      ]),
      fx({ place: { me: 'chair', helena: 'sofa', rupert: 'sofa2' }, anim: { me: 'sit', helena: 'sit', rupert: 'sit' } }),
      say(`Sandwiches, scones and fruitcake on a starched cloth. I had married the Master's daughter for the prestige of it, and mistaken that for love.`),
      say(`rupert: Look what came through our door. Did you get one?`),
      debate('Tea-table politics', [
        ['rupert', 'The Five Fishes. Who do you suppose they are?', [['Malcontents with a printing press, I imagine.', 2, 'helena: Well, I think it\'s irresponsible.'], ['I couldn\'t guess.', 1, 'No. No, of course not.'], ['Friends of friends, perhaps.', 0, 'helena: Theo! What a thing to say.']]],
        ['helena', 'How would anyone even distribute such a thing?', [['Alone, I expect. On a bicycle. A few doors here and there.', 2, 'It\'s still a dreadful risk.'], ['Through the post?', 1, 'rupert: Hardly the parish magazine.'], ['Does it matter? Give it here.', 0, 'You needn\'t snap.']]],
        ['rupert', 'One does hear things about the Sojourner camps. Perhaps they have a point about fair treatment.', [['Perhaps. Though closing the Colony would frighten people.', 2, 'helena: Frighten? It would be madness. All those criminals let loose.'], ['The Council won\'t listen anyway.', 1, 'helena: I should hope not.'], ['Every word of it is true.', 0, 'helena: You\'ve been talking to strange people, Theo.']]],
      ], { why: 'The visit ended in frosty silence.' }),
      say(`helena: Tear it up, darling. It only worries people.`),
      fx({ anim: { me: 'idle' }, place: { me: 'door' } }),
      go('garden', 'Step out for a moment'),
      say(`Embroidered towels, new soap, a bowl of potpourri. I despised all of it with great precision.`),
      go('mid', 'Return to your hosts'),
      say(`Coming back I saw them reach across and take each other's hands, then draw apart at the sound of my step. Their tact was harder to bear than any unkindness.`),
    ]),
  ]),

  chapter(17, 'The Interrogation', 'Monday 15 March 2021', [
    scene('sitting', 'overcast', { place: 'St John Street, 11 a.m.', music: 'tense', amb: 'room', me: ['theo', 'mid'], cast: { rawlings: ['rawlings', 'door', 'idle', { hidden: true }], cathcart: ['cathcart', 'door', 'idle', { hidden: true }] } }, [
      fx({ sfx: 'bell' }), go('door', 'Answer the door'),
      fx({ show: ['rawlings', 'cathcart'], place: { me: 'guest2', rawlings: 'mat', cathcart: 'door@0.6,0' }, sfx: 'door' }),
      say(`rawlings: Chief Inspector Rawlings, State Security Police. Sergeant Cathcart. A few words, if convenient.
        The sergeant was an Omega, elegant and blank. Rawlings was built like a family solicitor.`),
      fx({ moves: [['rawlings', 'chair', 1.6], ['cathcart', 'chair2', 1.6]], async: true }),
      go('desk', 'Show them in'),
      fx({ place: { me: 'desk', rawlings: 'chair', cathcart: 'chair2' }, anim: { me: 'sit', rawlings: 'sit', cathcart: 'sit' } }),
      say(`theo: Coffee?
        rawlings: No, thank you, sir.`),
      say(`rawlings!warm: Handsome room, sir. Georgian caddy spoons, are they? And first editions, I shouldn't wonder.`),
      debate('Keep your composure', [
        ['rawlings', 'My niece attends your classes. Marion Hopcroft. Victorian Life and Times.', [['A small class, and shrinking. I may remember her.', 2, 'People lose interest, she says. No staying power.'], ['I have a great many students.', 1, 'Of course.'], ['Is she reporting on me?', 0, 'cathcart: Should she be?']]],
        ['rawlings', 'I fancy the Tudors myself. Elizabeth the First. My grandfather was a preacher. When I had toothache as a boy he told me to think of eternal torment.', [['A harsh upbringing. Is that why you chose police work?', 1, 'Perhaps we all inherit something.'], ['Pain concentrates the mind, I suppose you mean.', 2, 'cathcart: We find that it does.'], ['Come to the point, Chief Inspector.', 0, 'All in good time, sir.']]],
        ['rawlings', 'The last two Quietus ceremonies were sabotaged. Sojourners rioted at the quay. And now this leaflet. Do you recognise it?', [['One came through my door. I threw it away.', 2, 'Without reporting it.'], ['I may have seen something similar.', 1, 'May have?'], ['Never in my life.', 0, 'cathcart: Odd. Every other house in the street received one.']]],
        ['rawlings', 'Has anyone you know received one?', [['Not that I am aware of.', 2, 'n: It was my one direct lie, and it came easily.'], ['I don\'t discuss such things with friends.', 1, 'Very discreet.'], ['My former wife mentioned it.', 0, 'cathcart: We\'ll make a note of that.']]],
        ['cathcart', 'A fish. A Christian sign. Five of them. Perhaps each takes a fish for a name: Bream, Cod, Dogfish.', [['You are more ingenious than they are, I expect.', 2, 'rawlings: Flattering, sir.'], ['Or it is simply a fish.', 1, 'Nothing is simply anything.'], ['Why not try Gudgeon?', 0, 'n: Cathcart wrote something down.']]],
        ['rawlings', 'A conspiracy, however small, concerns the Council.', [['If I learn of a real conspiracy I shall tell my cousin the Warden. Not you.', 2, 'n: For the first time Rawlings looked uncertain.\nQuite so, sir. Quite so.'], ['!wry We were fifty-eight million once. Now we are thirty-six million dying people. Who conspires now?', 1, 'The ones who haven\'t accepted it.'], ['Perhaps the conspiracy is inside the Council.', 0, 'cathcart: That is a serious suggestion.']]],
      ], { limit: 35, why: 'Sergeant Cathcart invited you to continue the conversation elsewhere.' }),
      fx({ anim: { rawlings: 'idle', cathcart: 'idle' } }),
      say(`rawlings: We won't keep you, Dr Faron. You know where we are.`),
      fx({ hide: ['rawlings', 'cathcart'], sfx: 'door' }),
      say(`The petty officials of tyranny, savouring their ration of borrowed fear. I was pleased with how little they had frightened me.`),
    ]),
  ]),

  chapter(18, 'One Direct Lie', 'Monday 15 March 2021, night', [
    scene('study', 'night', { place: 'St John Street', music: 'sorrow', amb: 'rainIn', me: ['theo', 'desk', 'sitThink'] }, [
      say(`Writing up the interview unsettled me more than living it. I had told only one direct lie.`),
      act('hold', 'Lock the diary in the desk', { n: 1, verb: 'Lock', sfx: 'lock' }),
      say(`A diary written with an eye on who might read it. Even here I had begun to censor myself.`),
      say(`n!anxious: One small lie, to spare Helena a visit. Surely no one is arrested for that. There is still law in England.`),
    ]),
    scene('drawing', 'night', { place: 'The drawing room', music: 'sorrow', amb: 'rainIn', me: ['theo', 'start'] }, [
      explore('Pace the empty house', [
        ['window', 'Look down at the wet street', `Fine rain slanted through the lamplight. Across the road every curtain was drawn tight.`],
        ['fire2', 'Think it through', `"How do you know?" Xan had asked. Only one family could have told me about the island. If they reasoned that far, they would reach Miriam.`],
        ['sofa@0,1', 'The empty sofa', `helena!bitter: We live in this house like lodgers in the same hotel. We never really talk.
        theo!cold: Talk about what? Here I am. I'm listening.
        n!sad: Tonight I would have been glad even of her impatience.`],
        ['fire', 'Recall the interview', `n!guilty: All morning I had thought only of my own cleverness. It was never me they wanted. Next time they will be less polite.`],
        ['shelf', 'Consider warning them', `I had no address for any of them, no surname, no place of work. To search would only lead the SSP behind me.`, O],
      ]),
      go('window2', 'Return to the window'),
      act('balance', 'Master your anxiety', { sec: 6, verb: 'Breathe', anim: 'nervous', at: 'window2', why: 'The walls seemed to close in.' }),
      say(`There was nothing to be done but wait.`),
    ]),
  ]),

  chapter(19, 'The Covered Market', 'Friday 26 March 2021', [
    scene('market', 'day', { place: 'The Covered Market', music: 'calm', amb: 'crowd', me: ['theo', 'start'],
      cast: { julian: ['julianw', 'm1'], k0: ['oldman', 'k0'], k1: ['man', 'k1'], k3: ['woman3', 'k3'], k4: ['don', 'k4'], s1: ['woman', 'mid', 'idle', { loop: [[-1, 12], [-1, -12]] }], s2: ['oldwoman', 'mid2', 'idle', { loop: [[1, -11], [1, 11]] }], s3: ['man2', [0, -6], 'idle', { loop: [[0.5, -8], [-0.5, 8]] }], ssp: ['ssp', 'k6', 'arms'] } }, [
      gather('Buy this week\'s cheese', [['m0', 'Roquefort, Danish blue, Camembert', `k0(Cheesemonger): The usual three, Dr Faron?`]]),
      say(`And there, a few yards off at the fruit stall, was Julian, filling a canvas bag with oranges and apples.`),
      explore('Steady yourself', [['m3', 'The flower stall', `I had an absurd impulse to heap her arms with daffodils and tulips. I had not felt anything so foolish since boyhood.`, O], ['m1@0,-1', 'Watch her for a moment', `She chose quickly, buying for more than two.`]]),
      follow('julian', [[1.5, 12], [0.5, 13.8]], 'Follow Julian out toward the High', { min: 0, max: 14, speed: 1.3, lines: lines(`n!anxious: I had to warn her. I told myself that was the only reason I followed.`) }),
    ]),
    scene('high', 'day', { place: 'The High Street', music: 'mystery', amb: 'city', season: 'spring', me: ['theo', 'market'], cast: { julian: ['julianw', 'market2'] } }, [
      say(`theo: Good morning. May I carry that?
        julian: Thank you, but the van's quite near.
        theo: I need to talk to you. Only for a minute.
        julian: Not here. It's safer back inside.`),
    ]),
    scene('market', 'day', { place: 'The Covered Market', music: 'tense', amb: 'crowd', me: ['theo', 'start'], cast: { julian: ['julianw', 'start@1,1.5'], k4: ['oldman', 'k4'], s1: ['woman', 'mid', 'idle', { loop: [[-1, 12], [-1, -12]] }], ssp: ['ssp', [0, -12], 'idle'] } }, [
      follow('julian', [[-1.5, 4], 'm4'], 'Walk beside her to the pie stall', { escort: true, speed: 1.4 }),
      fx({ face: { me: '$julian' } }),
      debate('Warn her', [
        ['julian', 'Look at the window, not at me. What is it?', [['The SSP came to my house. They are hunting a group of five.', 2, 'We told everyone there are five of us. It\'s on the leaflet.'], ['You are in danger.', 1, 'We have always been in danger.'], ['Have you lost your minds, blowing up ramps?', 0, 'Keep your voice down.']]],
        ['julian', 'Is that all you came to say?', [['Stop now. If the others will not, then you get out.', 2, 'n: She turned, and I saw how tired she looked.'], ['Let me help you leave Oxford.', 1, 'And go where?'], ['Rolf will get you all killed.', 0, 'That isn\'t your concern.']]],
      ], { why: 'She hurried away into the crowd.' }),
      say(`julian!sad: Please go. It's better if we don't meet again.
        theo: I don't know where you live. But you know where I am. If you ever need help, send for me and I will come.`),
      go('end', 'Walk away without looking back'),
    ]),
    scene('study', 'dusk', { place: 'St John Street', music: 'sorrow', amb: 'room', me: ['theo', 'desk', 'sitTable'] }, [
      doc('The Diary of Theodore Faron', `I am fifty and I have never known love. I can write that and feel only the mild regret of a man with no ear for music.

So I shall go abroad. The ferries still run, and a cousin of the Warden has no trouble getting a permit. I will look again at the cities and churches of Europe while there is anyone left to keep them standing.`),
      act('hold', 'Tear out the page', { n: 1, verb: 'Tear', sfx: 'paper', sec: 1.4 }),
      say(`If she ever did send for me, she would find the house empty.`),
      card('', 'End of Book One'),
    ]),
  ]),
];
