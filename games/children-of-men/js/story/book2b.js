// Book Two: Alpha. Chapters 27 to 33.
import { say, card, go, explore, gather, debate, choose, act, drive, stealth, follow, hide, aim, fx, wait, move, scene, chapter, lines } from './dsl.js';

const O = { opt: true };
const car = (m, at, o = {}) => ({ car: [m + '_s', at, { solid: [0.9, 2, 1.4], ...o }] });
const PI = Math.PI;
const range = n => Array.from({ length: n }, (_, i) => i);
const map = (n, f, p = 'o') => Object.fromEntries(range(n).map(i => [p + i, f(i)]));
const ring = (n, cx, cz, rx, rz, anim, o = () => ({})) => map(n, i => { const a = i / n * 2 * PI; return [i % 2 ? 'omega2' : 'omega', [cx + Math.cos(a) * rx, cz + Math.sin(a) * rz, Math.atan2(-Math.cos(a), -Math.sin(a))], Array.isArray(anim) ? anim[i % anim.length] : anim, { hold: i % 2 ? 'club' : 'torch', ...o(i, a) }]; });
const ids = (n, p = 'o') => range(n).map(i => p + i);
const DANCE = ['dance2', 'dance3', 'cheer2'];
const SHED = { bed: ['bedding', 'bed', { y: 0.02 }], rest: ['bolster', 'bed', { y: 0.02 }], cover: ['coverlet', 'bed'], pit: ['firepit', 'fire'] };
const SHEDSUN = [22, 25]; // low enough to reach in under the roof
const BEDSIDE = [-1.05, -5.75, 0.1];

export default [
  chapter(27, 'The Painted Faces', 'October 2021', [
    scene('road', 'night', { place: 'Five minutes to three', music: 'mystery', amb: 'night', me: ['theo', 'start'] }, [
      drive('Drive on through the small hours', { car: 'renault', from: 0.3, to: 0.52, hazards: 7, max: 19, lines: lines(`n!wistful: Five to three. Half a moon among the clouds, and the car smelling of petrol, peppermint and Jasper's long-dead dog.
        n!tender: In the mirror Julian slept with her head on Miriam's shoulder.
        n!hopeful: For the first time I allowed myself to hope.`) }),
      fx({ sfx: 'brake', shake: 0.7 }),
      say(`rolf!panic: What the hell was that?`),
    ]),
    scene('ambush', 'night', { place: 'A road in Herefordshire', music: 'danger', amb: 'night', me: ['theo', [-1.6, 0.4, -1.57]], noBody: true,
      cast: { ...ring(10, 0, 0, 3.2, 4.2, 'idle', () => ({ hidden: true })), rolf: ['rolfw', [-2, -2.2, 0], 'nervous', { hidden: true }], julian: ['julianc', [-2.2, -1.2, 0], 'idle', { hidden: true }], miriam: ['miriam', [1.8, 1, 0], 'nervous', { hidden: true }], luke: ['luke', [1.8, -1, 0], 'idle', { hidden: true }] },
      props: { ...car('renault', 'car'), b1: ['fallentree', 'block1@0,-4'], b2: ['fallentree', 'block2@-1.5,-4,3.14'] } }, [
      fx({ cam: { at: [-1.8, -4], look: [-1, -18], h: 1.7, lh: 1 } }),
      say(`n!tense: A tree lay across the road. There had been no gale. Someone had put it there.`),
      fx({ show: ids(10), sfx: 'gasp', cam: { at: 'car@5,6', look: 'car', h: 1.8, lh: 1.2 } }),
      say(`n!fear: They came without a sound. At every window, a painted face lit by fire.
        rolf!panic: Back! Reverse! Reverse!`),
      fx({ drop: ['car'], props: { car: ['renault_s', 'car'] }, glide: ['car', [0, 7], 1.4], sfx: 'engine' }), wait(1.4), fx({ sfx: 'crash', shake: 1 }),
      fx({ orbit: map(10, i => [0, 7, 3.4, 4.4, 0.55, i / 10 * 2 * PI]), anim: map(10, i => DANCE[i % 3]), music: 'ritual', cam: { at: [-3.5, -2.5], look: [0, 8], h: 3.4, lh: 1 } }),
      say(`n!tense: A second trunk had closed the road behind us. Then the dance began, a dozen of them drumming on the roof.`),
      debate('Make a plan before they break in', [
        ['rolf!panic', 'What do we do? Tell me what we do!', [['!urgent Get Julian over that wall and into the trees. We will cover for you.', 2, '!panic Cover? Cover how?'], ['!firm Keep your voice down and let me think.', 1, '!panic Think faster!'], ['!weary There is nothing we can do.', 0, '!furious Don\'t you dare say that!']]],
        ['rolf!panic', 'How are you going to hold off a dozen of them?', [['!firm By joining in their dance.', 2, '!surprise Dance with them? You\'re out of your mind!'], ['!anxious By trying to reason with them.', 1, '!contempt They don\'t talk to people. They burn them.'], ['!tense I have a gun.', 0, 'n!tense: And one bullet. I bit the words back.\n!furious With what?']]],
        ['rolf!anxious', 'We could show them Julian. Make a bargain. Tell them I\'m the father.', [['!firm We did not run from Xan to hand her to these people.', 2, 'julian!defiant: No.'], ['!anxious Julian, what do you say?', 1, 'julian!defiant: No. Never.'], ['!anxious It might keep us alive.', 0, 'julian!defiant: No!\nmiriam!contempt: Shame on you both.']]],
        ['luke!anxious', 'If we stay still, perhaps they will tire of it and leave.', [['!urgent They always burn the car. We can be outside it or inside.', 2, '!solemn Then I will dance with you.'], ['!weary I wish that were true.', 1, 'rolf!panic: They\'ll have to drag me out.'], ['!irritated Spare us your prayers, Luke.', 0, 'miriam!angry: Leave him alone!']]],
      ], { limit: 25, why: 'The car rocked onto two wheels before you had a plan.' }),
      fx({ orbit: map(10, () => null), place: map(10, i => { const a = i / 10 * 2 * PI; return [Math.cos(a) * 2.6, 7 + Math.sin(a) * 3.6, Math.atan2(-Math.cos(a), -Math.sin(a))]; }), anim: map(10, () => 'swing'), sfx: 'smash', shake: 0.6, burst: ['glass', [0, 7]] }),
      fx({ cam: { at: [1.2, 6.6], look: '$o0', h: 1.3, lh: 1.6 } }),
      say(`o0!playful(Painted Face): Come out, come out, come out, whoever you are.
        theo!whisper: Remember. The dance. Then the wall.`),
      fx({ fade: 1 }), wait(0.6),
      fx({ drop: ['car'], props: car('renault', [0.8, 9, PI]), show: ['me', 'rolf', 'julian', 'miriam', 'luke'], place: { me: [-1.5, 3, PI], rolf: [-3, 1, 1.2], julian: [-3.2, 2.4, 1.5], miriam: [0.5, 3.5, PI], luke: [-0.5, 1, 0.4], ...map(10, i => { const a = i / 10 * 2 * PI; return [-1 + Math.cos(a) * 3.8, 2.5 + Math.sin(a) * 3.8, 0]; }) },
        orbit: map(10, i => [-1, 2.5, 3.8, 3.8, 0.4, i / 10 * 2 * PI]), anim: map(10, i => DANCE[i % 3]), cam: { at: [4, -5], look: [-1, 2.5], h: 3, lh: 1.2 }, fade: 0 }),
      say(`n!tense: They closed round us and began again, slower now, like a dirge. I lifted my arms and joined them.`),
      act('timing', 'Keep time with the dance', { n: 7, verb: 'Dance', sfx: 'drum', anim: 'dance2', period: 800, misses: 4, why: 'You faltered, and every painted face turned toward you.', lines: lines(`n!tense: I waited for the blow. It did not come.
        n!urgent: Now, Rolf. Go now.`) }),
      fx({ sfx: 'whoop', moves: [['rolf', [-9, -2], 4.5], ['julian', [-6.2, -1.6], 3.5]], direct: true }),
      fx({ orbit: { o1: null }, place: { o1: [-5.4, -1.4, -1.57] }, anim: { o1: 'reach' } }),
      say(`n!panic: Rolf leapt the wall and hauled her after him. One of them caught the hem of her cloak.`),
      fx({ moves: [['luke', [-5, -0.6], 5]], direct: true }),
      say(`luke!panic: No! Take me! Take me instead!`),
      fx({ moves: [['julian', [-16, 0], 4], ['rolf', [-17, 1], 4]], direct: true, async: true, music: 'none', sfx: 'thud', fade: 1 }), wait(1.6),
      say(`n!grief: They had their victim. They closed over him in silence.`),
      fx({ orbit: map(10, () => null), hide: ['luke', 'julian', 'rolf'], place: { me: [-4, 3, -1.57], miriam: [-3, 4, 1.57], ...map(10, i => { const a = i / 10 * 2 * PI; return [3 + Math.cos(a) * 1.6, -6 + Math.sin(a) * 1.6, Math.atan2(-Math.cos(a), -Math.sin(a))]; }) }, anim: { ...map(10, () => 'idle'), miriam: 'sad' }, cam: null, fade: 0 }),
      say(`miriam!grief: We can't leave him! We can't!
        theo!urgent: We have to. Julian needs you.`),
      fx({ follow: ['miriam'], music: 'sorrow' }),
      go('over', 'Drag Miriam over the wall', { speed: 3 }),
      go([-15, -1], 'Run for the trees', { speed: 3 }),
      fx({ stay: ['miriam'], place: { miriam: [-14, 0.5, 1.57], rolf: [-16, 1.5, 1.57], julian: [-15.5, -2.5, 1.57], me: [-14.5, -1, 1.57], ...map(10, i => { const a = i / 10 * 2 * PI; return [16 + Math.cos(a) * 4, -10 + Math.sin(a) * 4, 0]; }) }, anim: { miriam: 'idle', ...map(10, i => DANCE[i % 3]) }, show: ['rolf', 'julian'],
        drop: ['car'], props: { car: ['renault_s', 'burn'], van: ['van_s', [12, -15, 2]] }, orbit: map(10, i => [16, -10, 4, 4, 0.5, i / 10 * 2 * PI]), cam: { at: [9, -3], look: 'burn', h: 3.2, lh: 1.5 } }),
      fx({ fire: ['burn', 'burn', 3], sfx: 'boom', flash: 0.5, shake: 0.5 }), wait(1.5),
      say(`n!grief: They pushed the Renault into the field and set it alight. With it went our food, our water, our blankets, and most of our hope.`),
      fx({ cam: null }),
      say(`julian!pleading: Please bring Luke back. He might still be alive.
        rolf!irritated: Leave him. We'll fetch him later.
        miriam!firm: He isn't alive. But dead or alive, he stays with us.
        theo!firm: Stay with Julian. Rolf and I will go.`),
      fx({ show: ['luke'], place: { luke: [3, -6, 0.5] }, anim: { luke: 'lieSide' }, eyes: { luke: true }, follow: ['rolf'] }),
      go([-6, -2], 'Go back for Luke'),
      go('$luke', 'Cross the road to where Luke lies'),
      say(`theo!weary: You're stronger. Take his shoulders.`),
      act('effort', 'Lift Luke between you', { verb: 'Lift', gain: 0.12, anim: 'kneel' }),
      fx({ hide: ['luke'], gait: 'carry' }),
      go('over', 'Carry him back over the wall', { speed: 1.6 }),
      fx({ gait: 'walk' }),
    ]),
    scene('ambush', 'dark', { place: 'The fallen beech', music: 'sorrow', amb: 'night', me: ['theo', [-20, 7, -1.8]],
      cast: { luke: ['luke', [-22.5, 5, 0.3], 'lie', { eyes: true }], julian: ['julianc', [-22.6, 3.6, 0], 'kneelUp'], miriam: ['miriam', [-21.2, 3.4, -1], 'idle', { hold: 'flashlight' }], rolf: ['rolfw', [-20.5, 5, -1.57]] } }, [
      say(`miriam!tender: Don't look at him. There's no need.
        julian!solemn: I must. Give me the torch.`),
      fx({ hold: { miriam: null, julian: 'flashlight' } }),
      say(`julian!grief: He died to save me.
        miriam!tender: He died to save all of us.`),
      fx({ hold: { julian: null, rolf: 'flashlight' }, face: { rolf: '$miriam' } }),
      say(`rolf!cold: Whose child is it?
        rolf!furious: Whose child is she carrying?`),
      fx({ face: { rolf: '$me' } }),
      say(`rolf!furious: Stay out of this, Faron! It's nothing to do with you!
        julian!firm: Why don't you ask me?`),
      fx({ face: { rolf: '$julian' } }),
      say(`julian!solemn: Luke's. The child is Luke's.
        rolf!whisper: Are you sure?
        julian!solemn: Yes. I'm sure.`),
      fx({ hold: { rolf: null, miriam: 'flashlight' } }),
      move('rolf', [-14, 12], { speed: 3, then: 'lean' }),
      say(`n!sad: He stumbled off and threw himself against a beech, clinging to the trunk.
        miriam!weary: Dear God. What a moment to ask. And what a moment to be told.`),
      go('$miriam', 'Speak quietly with Miriam'),
      debate('What Miriam knew', [
        ['miriam!weary', 'Go on. Ask.', [['!curious Did you know Luke was the father?', 2, '!calm I guessed. And I said nothing. A baby is a baby.\ntheo!earnest: This one is different.\n!wry Not to a midwife.'], ['!anxious Should someone go to him?', 1, '!weary He\'ll have to bear this alone.'], ['!irritated You should have told him months ago.', 0, '!stern I never asked who fathered the babies I delivered.']]],
        ['miriam!wry', 'I suppose you want to know whether she loved him. Men always do.', [['!earnest Please, Miriam. Talk to me.', 2, '!tender I think she pitied him. It\'s you she\'s beginning to love. You knew that, or you wouldn\'t be here.'], ['!curious How was Luke never tested?', 1, '!sad He had epilepsy as a child. Like Julian, he was one of the rejects.'], ['!cold It is no concern of mine.', 0, '!wry Then why are you whispering?']]],
        ['miriam!curious', 'And what else is troubling you?', [['!awe How can she be so calm?', 2, '!warm Women have given birth in wars and famines. She has you, and a midwife she trusts.\ntheo!wry: And her God. Do you believe in Him?\n!amused Not yet. If He gets us through this, I might open negotiations.'], ['!anxious Will Rolf be all right?', 1, '!sad How can I know?'], ['!bitter This was madness from the start.', 0, '!stern I\'ll need your help when the time comes. I don\'t need your nerves.']]],
      ], { why: 'Miriam turned away to keep watch on Rolf.' }),
      move('miriam', [-17, 9], { async: true }),
      fx({ anim: { julian: 'idle' } }), move('julian', [-21, 7.6]), fx({ face: { me: '$julian', julian: '$me' } }),
      say(`theo!bitter: Did you love either of them? Do you love your husband?
        julian!curious: Did you love your wife?`),
      choose('It is a serious question.', [
        ['"I persuaded myself that I did."', `theo!wistful: I gave her virtues she never had, and despised her for lacking them. Given time, I might have learned to love her.`],
        ['"I never knew what love was supposed to feel like."', `theo!sad: I willed the proper feelings into being. It was a portrait of a marriage, in four sentences.`],
      ]),
      say(`julian!sad: Then that answers your question too.
        theo!curious: And Luke?
        julian!guilty: I didn't love him. I liked being loved. It was commonplace, and it was selfish.
        theo!bitter: And tawdry.
        julian!defiant: No. Nothing about Luke was tawdry. You never took me for a saint.
        theo!sad: No. But I thought you were good.
        julian!sad: Now you know that I'm not.`),
      move('rolf', [-19.5, 5.5], { speed: 1.4 }),
      say(`rolf!flat: We'll bury him when it's light. Get his coat off. We need it more than he does.`),
      fx({ fade: 1 }), wait(1),
      say(`n!weary: We huddled in the fork of the fallen beech and waited for the dawn.`),
    ]),
  ]),

  chapter(28, 'Consecrated Ground', 'October 2021', [
    scene('ambush', 'mist', { place: 'The edge of the copse', music: 'elegy', amb: 'winter', me: ['theo', [-21, 6, -2.5]],
      cast: { rolf: ['rolfw', [-30, -10], 'idle'], luke: ['luke', [-22.5, 5, 0.3], 'lie', { eyes: true }], julian: ['julianc', [-22, 3, 0], 'bow'], miriam: ['miriam', [-20.5, 4, -2]] } }, [
      move('rolf', [-24, 1], { speed: 2.2 }),
      say(`rolf!cold: This wood's barely eighty yards across. There's a ditch at the far end. That'll do for him.`),
      say(`n!sad: He would not touch the body. Miriam and I carried it, and Julian walked beside us with Luke's coat and stole over her arm.`),
      fx({ hide: ['luke'], gait: 'carry', follow: ['miriam', 'julian'] }),
      follow('rolf', 'walk', 'Carry Luke to the edge of the copse', { escort: true, speed: 1.9, lines: lines(`n!wistful: Beyond the trees the mist was lifting off the stubble fields. It promised to be another gentle autumn day.
        n!sad: Straw bales lay scattered over the far slopes like pale bolsters.`) }),
      fx({ gait: 'walk', stay: ['miriam', 'julian'], place: { me: [-56.8, -40.5, -1.9], miriam: 'copse2', julian: 'copse3', rolf: [-61.5, -39, 2], luke: 'grave' }, show: ['luke'], anim: { rolf: 'arms', julian: 'bow' } }),
      say(`miriam!tender: Leaves first. Then earth over them.`),
      gather('Gather armfuls of leaves', [[[-52, -36], 'Gather leaves', null], [[-54, -45], 'Gather leaves', null], [[-62, -34], 'Gather leaves', null]]),
      go('copse', 'Bring them to the grave'),
      say(`n!solemn: Julian rolled up the cream stole and laid it in beside him.`),
      act('effort', 'Cover him with leaves and earth', { verb: 'Cover', gain: 0.1, decay: 0.12, anim: 'kneel', at: [-57.6, -40, -2], sfx: 'earth', burst: ['earth', 'grave'] }),
      fx({ hide: ['luke'], props: { mound: ['mound', 'grave'] }, place: { me: [-57.4, -40, -2], julian: [-58, -39.2, -2.5], miriam: [-57.8, -42, -1.2], rolf: [-60.6, -42.6, 0.8] } }),
      say(`julian!pleading: He ought to lie in consecrated ground.
        miriam!tender: Wherever a good man lies, that ground is consecrated.
        julian!pleading: His prayer book is in his coat. Please, Theo. Read the service for him.`),
      fx({ hold: { me: 'book' }, anim: { me: 'read' }, cam: { at: [-62.5, -38.5], look: [-58.6, -41], h: 1.8, lh: 1, cut: true } }),
      say(`theo!solemn: Lord, thou hast been our refuge, from one generation to another.
        theo!solemn: Thou turnest man to destruction. Again thou sayest, Come again, ye children of men.
        theo!solemn: For a thousand years in thy sight are but as yesterday, seeing that is past as a watch in the night.`),
      act('hold', 'Speak the committal', { n: 1, verb: 'Read', sec: 2, anim: 'read' }),
      say(`theo!solemn: Earth to earth, ashes to ashes, dust to dust.`),
      fx({ anim: { julian: 'kneelReach', miriam: 'kneelReach' }, burst: ['earth', 'grave'] }), wait(2),
      fx({ anim: { julian: 'idle', miriam: 'idle' }, hold: { me: null }, cam: null }),
      say(`n!solemn: Across the grave Rolf stood rigid and white. I found that I respected him for staying on his feet.
        rolf!cold: Tonight we find another car. Now I'm going to sleep.`),
      move('rolf', [-45, -28], { speed: 2, async: true }),
      fx({ follow: ['miriam', 'julian'], music: 'calm' }),
      gather('Pick blackberries from the hedge', [[[-48, -26.5], 'Pick blackberries', `n!relieved: The first one burst on my tongue like a reprieve.`, { over: true }], [[-46, -28.5], 'Pick blackberries'], [[-44, -26.5], 'Pick blackberries', `miriam!warm: Eat slowly, Julian. Well. Not too slowly.`, { over: true }]]),
      say(`n!weary: With purple hands and mouths we went back to the fallen tree, and slept as if the earth were a feather bed.`),
    ]),
  ]),

  chapter(29, 'Rolf\'s Gone', 'October 2021', [
    scene('ambush', 'golden', { place: 'The copse, early evening', music: 'tense', amb: 'forest', me: ['theo', [-22, 6, 0.5], 'lie'], cast: { julian: ['julianc', [-21, 7.2, -2.4]], miriam: ['miriam', [-22.5, 3.5, 0.4], 'lieSide', { eyes: true }] } }, [
      say(`julian!tense: Rolf's gone.`),
      fx({ anim: { me: 'getup' } }), wait(1.6), fx({ anim: { me: 'idle' }, face: { me: '$julian' } }),
      debate('Face what Rolf has done', [
        ['julian!firm', 'He\'s gone, Theo. I\'m certain.', [['!anxious Perhaps he only needed to be alone.', 2, '!sad He has done his thinking. Now he has gone.'], ['!urgent How long has he been away?', 1, '!anxious I don\'t know. Hours, perhaps.'], ['!irritated Why did nobody keep watch?', 0, '!weary We were all asleep. You too.']]],
        ['julian!sad', 'You know where he is going.', [['!earnest He is hurt and angry, but surely he won\'t betray you.', 2, '!guilty Why shouldn\'t he? I betrayed him.'], ['!bitter I should have expected this.', 1, '!sad So should I.'], ['!cold Then this is your doing.', 0, '!sad Yes. I know.']]],
      ], { why: 'Julian walked off alone into the trees.' }),
      fx({ anim: { miriam: 'idle' }, eyes: { miriam: false }, place: { miriam: [-21.5, 5, 0.5] } }),
      say(`miriam!weary: So he's gone. We couldn't have stopped him.
        theo!firm: I could have. I have a gun.`),
      fx({ hold: { me: 'revolver' } }),
      say(`miriam!calm: Don't fret, Julian. It may be useful.
        miriam!stern: And how long would you have held him, Theo? Taking turns to guard him day and night?`),
      fx({ hold: { me: null } }),
      say(`miriam!tense: He'll want to tell the Warden himself. That gives us five hours, if we're lucky.
        n!tense: Five hours. Then the helicopters, the doctors, the cameras. There would be no shepherds at this cradle.`),
      go([-12, 0], 'Look out toward the road'),
      say(`n!firm: We were perhaps fifteen miles from Leominster. Wales was closed to us now. South-east, then, toward the Forest of Dean.`),
      fx({ place: { miriam: [-14, 1.5, 1.2], julian: [-14, -1, 1.8] }, face: { me: '$julian' } }),
      say(`theo!firm: After dark I'll walk to the nearest village and take a car.
        miriam!warm: It's worth trying. Take no more risks than you must.
        julian!pleading: Theo, please leave the gun behind.`),
      choose('You are thirsty, exhausted and afraid.', [
        ['"I shall take whatever I need."', `theo!angry: How long can you last without water? Or have you changed your mind? Do you want to give yourself up too?`],
        ['"Trust me to do what has to be done."', `theo!irritated: We can't live on blackberries. We need food, water, a car. Let me get them.`],
      ]),
      say(`n!guilty: Her eyes filled. I wanted to hold her. Instead I stood apart and felt the weight of the gun in my pocket.`),
      fx({ look: 'dusk' }),
      say(`n!tense: There was an hour of daylight left to waste.`),
      explore('Prepare to leave', [
        ['over', 'Memorise the gap in the wall', `n!firm: I fixed the broken stones in my mind. I would have to find them again in the dark.`],
        ['$miriam', 'Leave the torch with Miriam', `miriam!warm: Go carefully. We'll be listening for you.`],
        ['$julian', 'Say goodbye to Julian', `julian!tender: Come back to us, Theo.
          theo!tender: I will.`],
      ]),
      act('balance', 'Wait out the last of the light', { sec: 5, verb: 'Wait', anim: 'sitGround', why: 'Impatience got the better of you.' }),
      fx({ look: 'night' }),
      go([0, -20], 'Set out along the road'),
    ]),
  ]),

  chapter(30, 'The House at Kington', 'October 2021', [
    scene('ambush', 'night', { place: 'The road west', music: 'tense', amb: 'night', me: ['theo', [0, -30, 0]], cast: { miriam: ['miriam', [-11, -32, 1.2]], julian: ['julianc', [-11.5, -30.8, 1.2]] } }, [
      say(`n!anxious: I set out at nightfall. Looking back at the two of them, I had to fight the thought that I might never see them again.`),
      hide([2, 52], 'Follow the road. Crouch by the wall when headlights approach', { kind: 'car', covers: [[-5.6, -20], [-5.6, -6], [-5.6, 8], [-5.6, 22], [-5.6, 36], [-5.6, 48]], first: 5, every: 8, warn: 3.5, r: 2.6, why: 'Headlights caught you in the middle of the road.' }),
      explore('Find your way', [['cross', 'Read the signpost', `n!tense: A crossroads. I thought for a moment and took the left fork.`]]),
    ]),
    scene('close', 'night', { place: 'A close outside Kington', music: 'tense', amb: 'night', me: ['theo', [4.5, 30, PI]], cast: { cox: ['oldman', 'door2', 'idle', { hidden: true }] } }, [
      say(`n!tense: The big detached houses would be well guarded. I needed easier prey, and I knew it.`),
      stealth('Slip up the close unseen', { at: [3, -26], guards: [{ path: [[-4, 5], [-4, -18], [-12, -20]], model: 'man', hold: 'flashlight', speedMax: 1.1 }, { path: [[10, -8], [14, 12]], model: 'ssp', hold: 'flashlight', speedMax: 1.2 }], why: 'A neighbour raised the alarm.' }),
      explore('Choose a house', [
        ['sale', 'The boarded-up house', `n!tense: For sale, and long empty. The roses had run wild.`],
        ['drive2', 'The drive', `n!hopeful: Tyre marks and a spot of oil. There was a car here.`],
        ['window', 'Look through the gap in the curtains', `n!curious: Two grey heads before an enormous television, watching an old Australian soap opera full of young faces.
          n!wistful: On the wall, a photograph of a girl. Beneath it a high chair, and a teddy bear in a spotted tie.`],
      ]),
      go('door', 'Ring the bell'), fx({ sfx: 'bell' }), wait(1.2), fx({ show: ['cox'], sfx: 'door' }),
      say(`cox!stern(Mr Cox): What do you want at this hour?`),
      debate('Get inside', [
        ['cox!stern(Mr Cox)', 'Well? Speak up.', [['!warm I am from the local council. We are surveying people\'s hobbies.', 2, '!weary At this time of night? Oh, very well.'], ['!anxious My car has broken down. May I use your telephone?', 1, '!anxious I suppose so. Just for a minute.'], ['!menace Open this door at once.', 0, '!fear Who are you? I\'m calling the police!']]],
      ], { why: 'The door slammed in your face.' }),
    ]),
    scene('cox', 'night', { place: "The Coxes' house", music: 'tense', amb: 'room', show: ['kettle', 'flask', 'pans', 'linen', 'case'], me: ['theo', 'start'], hold: 'revolver',
      cast: { cox: ['oldman', [1.3, 3.2, 0.6], 'nervous', { name: 'Mr Cox' }], daisy: ['oldwoman', [0.5, 3.6, 1.2], 'nervous', { name: 'Mrs Cox' }] } }, [
      fx({ anim: { me: 'aim' } }),
      say(`theo!urgent: Keep quiet and do as I say. Nobody is going to be hurt. I need your car.`),
      fx({ anim: { me: 'idle' } }),
      say(`cox!fear: It's a Citizen. Ten years old, but I look after it.
        cox!pleading: Please don't hurt me. I'm all she has. Her heart's bad. Without me it'll be the Quietus for her.
        theo!furious: There will be no Quietus!`),
      fx({ fade: 1 }), wait(0.8),
      say(`n!guilty: I made them sit together and bound their wrists with strips torn from a sheet.`),
      fx({ place: { cox: 'sofa', daisy: 'sofa2', me: 'lounge' }, anim: { cox: 'sit', daisy: 'sit' }, hold: { me: null }, fade: 0 }),
      say(`cox!pleading: Don't separate us. Please.
        theo!weary: I won't. The gun isn't even loaded.`),
      say(`theo!firm: Where are the keys?
        cox!whisper: In the bureau. Top drawer on the right.`),
      gather('Find the keys and a case', [['bureau', 'Take the car keys', null], [[1.5, -2], 'Take the suitcase', `n!wry: Cardboard, with reinforced corners.`, { tag: 'case' }]]),
      go('lounge', 'Return to them'),
      say(`theo!anxious: Is anyone coming in the morning?
        cox!weary: Mrs Collins, our help. Half past seven. She has a key.
        theo!curious: No family?
        cox!grief: We had a daughter. She died.
        daisy!whisper: Water. Please.`),
      go('counter', 'Fetch water'), fx({ sfx: 'pour' }),
      say(`n!relieved: Only then did I remember my own thirst. I drank until I could drink no more.`),
      go('lounge', 'Bring them water'),
      act('hold', 'Hold the cup to her lips', { n: 2, verb: 'Give', sec: 1.2, anim: 'offer', at: 'sofa2@0,0.85,3.14', grip: 'mug' }),
      say(`cox!anxious: She needs the lavatory.`),
      choose('Every minute counts.', [['Help her there.', `n!guilty: There was one humiliation I could not inflict. I cut her loose and walked her slowly to the door.
        daisy!whisper: Thank you.`]]),
      say(`theo!guilty: I'm sorry for this. Try to sleep.`),
      gather('Gather supplies before time runs out', [
        ['fridge', 'Empty the refrigerator', `n!irritated: A pint of milk, four eggs, butter, cheese and half a packet of biscuits.`, { over: true }],
        ['larder', 'Sugar, coffee and matches', null],
        ['counter', 'Fill the flask and the kettle', `n!tense: Coffee made with hot tap water. It would have to do.`, { tag: 'flask', over: true }],
        ['chest', 'Two saucepans with lids', null, { tag: 'pans' }],
        ['linen', 'Sheets, blankets and towels', null, { tag: 'linen' }],
        ['coats', 'Two new raincoats', `n!guilty: The only new things in the house. Taking them felt meanest of all.`, { over: true }],
      ], { limit: 90, why: 'A car slowed outside the house.' }),
      go('door', 'Leave'),
    ]),
    scene('road', 'night', { place: 'Back toward the copse', music: 'mystery', amb: 'night', me: ['theo', 'start'] }, [
      drive('Drive the stolen Citizen back', { car: 'citizen', from: 0.55, to: 0.8, hazards: 5, max: 20, lines: lines(`n!tense: Less than half a tank, and no maps. I had forgotten to turn up the television.
        n!firm: Xan would come for us himself. Of that I was sure.
        n!hopeful: I caught myself dreaming of a woodman's cottage deep in a forest. The very idyll I had mocked at Swinbrook.`) }),
    ]),
  ]),

  chapter(31, 'Wychwood', 'October 2021', [
    scene('ambush', 'night', { place: 'The broken wall', music: 'tense', amb: 'night', me: ['theo', [-4.5, -2, -1.57]], props: car('citizen', [-1.5, 2, PI]), cast: { miriam: ['miriam', [-18, 2, 1.4]], julian: ['julianc', [-18.5, 3.2, 1.4], 'belly'] } }, [
      say(`n!anxious: I found the broken wall at last. No one came out to meet me.`),
      go([-15, 1], 'Look for them in the trees'),
      say(`miriam!relieved: Thank God. We were getting worried.
        theo!weary: A Citizen, and very little else. Here. Hot coffee.`),
      say(`miriam!urgent: Things have changed, Theo. The baby is on its way.
        theo!surprise: How long?
        miriam!calm: With a first, who can say? A few hours, or a day. We need shelter soon.`),
      say(`n!awe: And then the name came to me as clearly as if someone had spoken it. Wychwood.
        theo!firm: Get in. We're turning back toward Oxford. I know a place in Wychwood Forest.`),
    ]),
    scene('road', 'night', { place: 'East by starlight', music: 'tense', amb: 'night', me: ['theo', 'start'] }, [
      drive('Find the way east on the back lanes', { car: 'citizen', from: 0, to: 0.25, hazards: 10, max: 18, lines: lines(`n!tense: For ten miles neither woman spoke. At every bend I expected torches.
        n!irritated: Four times the road gave out and I had to reverse.
        n!weary: With no map I steered by the Plough and the Pole Star.`) }),
      fx({ sfx: 'crash', shake: 0.6 }),
      say(`n!irritated: Soon after two the back wheels slid into a ditch.`),
    ]),
    scene('ambush', 'night', { place: 'A ditch beside the lane', music: 'tense', amb: 'night', me: ['theo', [-5.0, -0.4, 32.0, 0.5]], props: { car: ['citizen_s', [-3.4, -0.25, 33.9, 0.5], { rx: -0.1 }] }, cast: { miriam: ['miriam', [-4.1, -0.15, 31.5, 0.5]], julian: ['julianc', [-1.6, 0, 36.6, -2.6], 'idle', { hold: 'flashlight' }] } }, [
      say(`miriam!urgent: Together now. Push!`),
      fx({ anim: { miriam: 'push' } }),
      act('effort', 'Heave the car out of the ditch', { verb: 'Push', gain: 0.08, decay: 0.2, anim: 'push', sfx: 'engine', at: [-5.0, -0.4, 32.0, 0.5], view: 1.6 }),
      fx({ glide: ['car', [-1.8, 38], 1.5] }), wait(1.5),
      fx({ anim: { miriam: 'idle' } }),
      say(`miriam!weary: Half an hour lost. Still, we're out.`),
    ]),
    scene('road', 'dawn', { place: 'The Chipping Norton road', music: 'hope', amb: 'wind', me: ['theo', 'start'] }, [
      drive('Make for Wychwood before the fuel runs out', { car: 'citizen', from: 0.6, to: 0.92, hazards: 5, fuel: true, lines: lines(`miriam!urgent: The pains have started again, and they're strong now.
        theo!relieved: Chipping Norton. I know where we are.
        miriam!warm: Eggs beaten up in milk. Two biscuits each for us, four for Julian.
        julian!weary: We ought to share equally.
        miriam!tender: You were unlucky with that house, Theo. But you got us a car.`) }),
    ]),
    scene('wychwood', 'dawn', { place: 'Wychwood Forest', music: 'hope', amb: 'forest', me: ['theo', 'start'], props: car('citizen', 'car'),
      cast: { miriam: ['miriam', [-51, 43, -0.6]], julian: ['julianc', [-52.5, 43.5, -0.6], 'belly'], deer: ['deer', [-60, 36]], fawn: ['deer', [-61, 37], 'idle', { scale: 0.6 }], coot: ['duck', [-64, 60]], swan: ['goose', [-68, 62], 'idle', { scale: 1.4 }] } }, [
      fx({ moves: [['deer', [-50, 25], 7], ['fawn', [-51, 26], 7]], direct: true, async: true }),
      say(`n!awe: A doe and her fawn burst across the track. Then the tunnel of branches opened, and there lay the lake.`),
      fx({ hide: ['deer', 'fawn'], moves: [['julian', 'shore', 1.3], ['miriam', 'shore2', 1.3]], async: true }),
      go('shore3', 'Join them at the water'),
      say(`julian!warm: The water's clearer here. Come and wash.`),
      act('hold', 'Splash the cold water over your face', { n: 2, verb: 'Wash', anim: 'kneelReach', sfx: 'splash', burst: ['splash', 'shore@0,1.5'] }),
      say(`n!relieved: We laughed aloud at the shock of it.`),
      go('push', 'Go back to the car'),
      say(`theo!anxious: Shall we get rid of it now?
        miriam!firm: Let it go.`),
      say(`n!curious: It was nearly nine. On an impulse I switched on the news.`),
      fx({ sfx: 'click', music: 'none', place: { miriam: [-50.5, 44, -1.8], julian: [-50, 45.5, -1.8] }, anim: { julian: 'idle' } }),
      say(`radio!solemn: This is a warning. Three dissidents, a man and two women, are travelling in a stolen blue Citizen, registration M O A six nine four.
        radio!solemn: The man, believed to be Theodore Faron of Oxford, broke into a house near Kington. Mrs Daisy Cox was found dead this morning. He is wanted for murder. Do not approach.`),
      fx({ sfx: 'click', music: 'sorrow' }),
      say(`miriam!tense: So Rolf reached the Warden. But they can't know the birth is close, or they'd never broadcast this.
        theo!grief: I killed her.
        miriam!urgent: You did not kill her! She was old, with a weak heart. You didn't mean it.`),
      debate('Bear the guilt', [
        ['miriam!firm', 'Look at me, Theo.', [['!guilty The worst of it is that part of me enjoyed it. The power of it.', 2, '!irritated You did what had to be done.'], ['!weary I never mean any of the harm I do.', 1, '!stern Then stop talking and help me unload.'], ['!cold It changes nothing.', 0, '!sad You don\'t believe that.']]],
        ['julian!tender', 'Theo. Give me your hand.', [['!furious How many more lives will this child cost? What if she is the only one?', 2, '!tender Do you think I haven\'t thought of that? I can\'t think of her without joy.'], ['!bitter Have neither of you any imagination?', 1, '!sad More than you know.'], ['!angry Leave me alone.', 0, 'miriam!angry: Pull yourself together!']]],
        ['miriam!stern', 'We needed a car and you got one. Now listen to me.', [['!guilty I can\'t carry this.', 2, '!stern Feel guilty later. Why should you be spared guilt? It\'s part of being human. Hadn\'t you noticed?'], ['!weary You are right. I know you are right.', 1, '!wry I usually am.'], ['!bitter Easy for you to say.', 0, '!bitter Easy? I buried my brother in the rain.']]],
      ], { why: 'You walked off into the trees and could not be called back.' }),
      say(`theo!weary: Well. That settles what to do with the car.`),
      fx({ drop: ['car'], props: { car: ['citizen_s', 'car'] }, place: { miriam: 'car@0.55,-2.5', julian: [-49, 44, -1.2] }, anim: { miriam: 'push' } }),
      act('effort', 'Push the Citizen into the lake', { verb: 'Push', gain: 0.1, anim: 'push', at: 'car@-0.55,-2.5', view: 1.8 }),
      fx({ glide: ['car', 'lake', 3, -1], anim: { miriam: 'idle' }, cam: { at: [-47, 40], look: 'lake', h: 2.5, lh: 2 } }), wait(0.8),
      fx({ sfx: 'splashbig', burst: ['splash', [-57, 50.5], 3] }), wait(0.4), fx({ sfx: 'birds' }), wait(2),
      say(`n!awe: Every bird in the forest rose shrieking.`),
      fx({ cam: null, drop: ['car'], place: { miriam: 'push2@0.8,-1.2' } }),
      act('effort', 'Throw your diary after it', { verb: 'Throw', gain: 0.34, decay: 0.1, anim: 'windUp', at: 'push', view: -1.7 }),
      fx({ anim: { me: 'throw' }, sfx: 'splash', burst: ['splash', [-57, 50.5]] }), wait(1.2), fx({ anim: { me: 'idle' } }),
      say(`theo!bitter: Neither of you has spoken Luke's name since we buried him.
        miriam!firm: We think of him as much as we dare.
        julian!tender: There will be time to grieve for Luke and Gascoigne. Theo, there will be time.
        miriam!wry: And the cutlery has gone down with the car. Never mind. We've nothing left to eat.`),
      say(`n!pleading: Let the shed still be there. It was the first prayer I had made in forty years.`),
      fx({ follow: ['miriam', 'julian'], music: 'tense' }),
      hide([-14, 9], 'Make for the shed. Hide under the trees when the helicopter passes', { kind: 'heli', covers: ['hide', [-31, 34], [-24, 22], [-19, 15]], first: 4, every: 7, warn: 4, r: 3.5, why: 'The helicopter crew spotted you on the open track.', lines: lines(`miriam!whisper: Into the bushes. Keep still.`) }),
      say(`julian!whisper: Perhaps they aren't looking for us.
        miriam!wry: I doubt they're out for a joyride.`),
      say(`n!tense: Rolf had never needed to reach London. One telephone call would have done it. I had been a fool.`),
      fx({ stay: ['miriam', 'julian'], music: 'hope' }),
      fx({ moves: [['julian', [-12, 11], 1.4], ['miriam', [-5, 8], 2.5]], async: true }),
      say(`julian!awe: Theo, look. Isn't it beautiful?`),
      explore('Look where she is looking', [[[-11, 12.5], 'The hawthorn', `n!awe: Traveller's joy hung like a veil over the red berries. I only knew that it was beautiful. She felt it.`]]),
      say(`miriam!joy: Theo! The wood-shed is still here!`),
      go('clearing', 'Go up to the shed'),
    ]),
  ]),

  chapter(32, 'The Birth', 'October 2021', [
    scene('wychwood', 'autumn', { place: 'The wood-shed', sun: SHEDSUN, music: 'calm', amb: 'forest', me: ['theo', 'clearing'], cast: { miriam: ['miriam', [-1.5, 7, PI]], julian: ['julianc', [-4, 7, PI], 'belly'] } }, [
      say(`n!relieved: Thirty feet of blackened timber, open on one side, with the silver birch I remembered now leaning over the roof.`),
      fx({ follow: ['miriam', 'julian'] }),
      go('inside', 'Go inside'),
      say(`miriam!warm: It's shelter, and there's dry wood enough for a fire.
        theo!anxious: They'll be watching for smoke.
        miriam!firm: Then we'll wait until the baby's here.`),
      fx({ stay: ['miriam', 'julian'], props: { bed: SHED.bed }, place: { julian: 'bed', miriam: 'bed2' }, model: { julian: 'julians' }, anim: { julian: 'lieSide', miriam: 'kneelUp' } }),
      say(`miriam!warm: Take a little walk, Theo. I'll call you when I need you.`),
      go('log', 'Sit outside and listen'),
      fx({ place: { me: [5.75, 6.55, 0.4] }, anim: { me: 'sitGround' }, cam: { at: [8.4, 9.6], look: [5.8, 6.6], h: 1.3, lh: 0.6 } }),
      say(`n!calm: I closed my eyes and listened to the small, busy life of the wood. Nothing human stirred.
        n!solemn: For the first time I understood why she had chosen this place over the hospital and its cameras.`),
      act('balance', 'Listen to the forest', { sec: 6, verb: 'Listen', anim: 'sitGround', keep: true, why: 'Your thoughts ran away with you.' }),
      say(`n!tender: I could not cross the gulf of her faith, but I could reach across it. I wanted only what was good for her. I would have given my life for hers.`),
      fx({ cam: null, sfx: 'cry' }),
      go('bed3', 'Go back to Julian'),
      say(`theo!anxious: What can I do? Shall I stay?
        julian!warm: Of course you must stay. But build the fire first, so it's ready.`),
      gather('Collect stones and kindling', [['g0', 'Flat stones', null, { prop: 'stones' }], ['g2', 'Dry twigs', null, { prop: 'stones', ps: 0.7 }], ['logs', 'Split logs', null]]),
      go('fire2', 'Lay the fire'),
      act('timing', 'Build a hearth that draws the smoke away', { n: 4, verb: 'Lay', anim: 'kneel', at: 'fire2', sfx: 'tick' }),
      fx({ props: { pit: SHED.pit, kettle: ['kettle', 'fire@0.9,0.3'] } }),
      say(`n!amused: I was as pleased with it as a schoolboy, and when Julian laughed I laughed with her.`),
      go('bed3', 'Kneel beside Julian'),
      fx({ music: 'hope', place: { me: BEDSIDE }, anim: { me: 'kneelUp', julian: 'recline' }, cam: { at: [1.2, -2.7], look: [-1.1, -4.9], h: 1.7, lh: 0.55, cut: true } }),
      say(`miriam!calm: Hold her hand. She's doing splendidly.
        theo!anxious: Darling, tell me what to do.
        julian!pain: Just keep holding my hand.`),
      act('balance', 'Breathe with her through the pains', { sec: 8, verb: 'Breathe', anim: 'kneelUp', keep: true, why: 'She lost the rhythm. Begin again, gently.', lines: lines(`miriam!tender: Rest now. Go with the next one. Don't fight it.`) }),
      say(`miriam!firm: Kneel behind her now and take her weight.`),
      fx({ place: { me: 'bed@0,-0.62' }, anim: { me: 'kneelHold' } }),
      act('hold', 'Support her as she pushes', { n: 3, verb: 'Hold', sec: 1.6, anim: 'kneelHold', keep: true, lines: lines(`miriam!urgent: That's it, Julian. That's it. Nearly there.`) }),
      say(`miriam!joy: I can see the head! Stop pushing now. Gently.`),
      fx({ sfx: 'baby', model: { julian: 'julianm' }, hold: { julian: 'baby' }, props: { cover: SHED.cover }, music: 'birth' }), wait(1.5),
      say(`miriam!awe: Look. You have a son.`),
      say(`n!awe: A son. The old shed rang with Miriam's laughter, and I had to turn away. The joy was more than I could hold.`),
      fx({ cam: null, anim: { me: 'idle' }, place: { me: 'inside' }, props: { rest: SHED.rest } }),
      say(`miriam!warm: Light that fire now, Theo, and heat some water.`),
      go('fire2', 'Light the fire'),
      say(`n!wry: My hands shook so that the first match went out.`),
      act('timing', 'Strike another match', { n: 1, verb: 'Strike', sfx: 'match', anim: 'kneel', at: 'fire2' }),
      fx({ fire: ['pit', 'fire', 1], sfx: 'fire' }), wait(1.2),
      fx({ sfx: 'clank', drop: ['kettle'], props: { kettle: ['kettle', 'fire@1.1,0.5', { rz: 1.5, y: 0.12 }] }, burst: ['splash', 'fire@1.1,0.5'] }),
      say(`miriam!anxious: What was that? The kettle?
        theo!guilty: I'm sorry. I've spilt it. All of it.`),
      fx({ anim: { miriam: 'idle' } }), move('miriam', 'fire3'),
      say(`miriam!calm: We'd have needed more anyway. I'll go to the house we passed.
        theo!anxious: Across open ground? Let me go.
        miriam!tender: She wants you here. She needs you more than me now.`),
      say(`miriam!amused: I could face your cousin quite happily if he'd promise me a hot bath and four courses before he shot me.`),
      fx({ drop: ['kettle'], anim: { me: 'embrace', miriam: 'embrace' }, place: { me: 'fire2', miriam: 'fire2@0.06,0.36,3.14' }, cam: { at: [3.6, 4.6], look: [1.5, 3.8], h: 1.6, lh: 1.3 } }),
      say(`theo!tender: Thank you. Thank you.`),
      fx({ anim: { me: 'idle' }, cam: null }), move('miriam', [20, -20], { speed: 4, async: true }), wait(3), fx({ hide: ['miriam'] }),
    ]),
  ]),

  chapter(33, 'The Christening', 'October 2021', [
    scene('wychwood', 'autumn', { place: 'The wood-shed', sun: SHEDSUN, music: 'calm', amb: 'fire', me: ['theo', BEDSIDE, 'kneelUp'], props: SHED, fires: [['pit', 'fire', 0.6]], cast: { julian: ['julianm', 'bed', 'recline', { hold: 'baby' }] } }, [
      fx({ cam: { at: [0.9, -2.9], look: [-1.1, -5.1], h: 1.6, lh: 0.6, cut: true } }),
      say(`n!tender: The child waved his starfish hands and slept. He smelled, improbably, of new hay.`),
      say(`julian!anxious: How long has Miriam been gone?
        theo!calm: A little over an hour.
        julian!pleading: Something has happened to her. Please find her. We'll be all right.
        n!tender: We. That one small word nearly undid me.`),
      fx({ anim: { me: 'idle' }, music: 'tense', cam: null }),
      go([20, -20], 'Run to find Miriam', { speed: 3.5 }),
      go('bridge', 'Cross the stream to the farmhouse', { speed: 3.5, lines: lines(`n!anxious: A fall, a rotten floor, a jammed door. I invented every accident I could.`) }),
      say(`n!tense: Mossy tiles, tall old chimneys, and not a sound but the stream.`),
      go('door', 'Go to the door'),
    ]),
    scene('farmhouse', 'autumn', { place: 'The farmhouse kitchen', music: 'none', amb: 'drone', inside: 'dim', show: ['basket'], me: ['theo', 'start'], cast: { miriam: ['miriam', 'chair', 'slump', { hidden: true, eyes: true }] } }, [
      say(`n!tense: The door stood open. Inside it was dim and cold.`),
      act('hold', 'Try the light switch', { n: 1, verb: 'Switch', sfx: 'click', sec: 0.6, anim: 'reach' }),
      fx({ show: ['miriam'], sfx: 'sting', music: 'sorrow' }),
      say(`n!grief: Miriam sat in a wicker chair beside the hearth. They had killed her quietly, so that no shot would carry.`),
      go('sink', 'Steady yourself at the sink'), fx({ sfx: 'pour' }),
      say(`n!furious: I let the cold water run over my head until I could stand.`),
      gather('Do what must be done', [
        ['side', 'Close her eyes', `n!grief: I could not leave her in that room.`],
        ['table', 'Take the basket she filled', `n!sad: Three tins, a tin opener, a bottle of water.`, { tag: 'basket' }],
      ]),
      fx({ hide: ['miriam'], gait: 'carry' }),
      go('door', 'Carry her out into the light'),
    ]),
    scene('wychwood', 'autumn', { place: 'Under the rowan', music: 'elegy', amb: 'river', me: ['theo', 'rowan'], cast: { miriam: ['miriam', 'rowan2', 'lie', { eyes: true }] }, props: SHED }, [
      fx({ anim: { me: 'kneelUp' } }),
      say(`n!grief: I laid her under a rowan tree. She had kept faith with her brother, and she had done what she came to do.`),
      choose('Stand over her a moment.', [['Swear that she will be avenged.', `n!cold: Julian would speak of forgiveness. That was not my creed. I swore that Miriam would be paid for.`]]),
      fx({ anim: { me: 'idle' }, music: 'tense' }),
      go('bridge', 'Run back to Julian', { speed: 3.5 }),
      go([8, -6], 'Hurry through the forest', { speed: 3.5, lines: lines(`n!tense: They were watching. Xan would be with them. And Xan still believed the child unborn.`) }),
      fx({ cast: { julian: ['julianm', 'bed', 'recline', { hold: 'baby' }] }, props: { cover: SHED.cover, basket: ['basket', 'bed3@0.3,0.6'] }, music: 'sorrow' }),
      go('bed2', 'Kneel by Julian'),
      fx({ place: { me: BEDSIDE }, anim: { me: 'kneelUp' }, cam: { at: [0.9, -2.9], look: [-1.1, -5.1], h: 1.6, lh: 0.6, cut: true } }),
      say(`julian!grief: Miriam is dead, isn't she? She died fetching this for me.
        theo!stern: Then drink it, and be grateful.`),
      say(`n!grief: She wept for Miriam as she had not yet wept for Luke.
        theo!tender: Think of the baby. Think what Miriam would want.`),
      act('timing', 'Open the tin with the rusty opener', { n: 3, verb: 'Turn', sfx: 'tick', anim: 'kneelUp', keep: true }),
      say(`n!wry: Peaches in syrup, baked beans, and one tin without a label. I fed her beans from my fingers.
        julian!tender: Now you.
        theo!weary: I'm not hungry.
        julian!warm: Of course you are.`),
      act('hold', 'Let her feed you in turn', { n: 2, verb: 'Eat', anim: 'kneelUp', keep: true }),
      say(`julian!sad: How did she die?
        theo!tender: Quickly, I think. She is beyond their reach now. They all are.
        julian!bitter: That's too easy a comfort.
        julian!anxious: They won't part us, will they?
        theo!solemn: Nothing will part us. Neither life nor death, nor principalities, nor powers.
        julian!tender: Oh, my dear. You can't promise that. But I love to hear you say it.`),
      fx({ music: 'none' }), wait(1.5),
      say(`julian!whisper: Theo. I think they've come.`),
      fx({ cam: null, anim: { me: 'idle' }, place: { me: 'inside' } }),
      say(`theo!whisper: Stay very still.`),
      act('hold', 'Load the one bullet', { n: 1, verb: 'Load', sfx: 'click', sec: 1.2, anim: 'hands' }),
      fx({ cast: { xan: ['xanwood', [-1, 20, PI]] }, music: 'duel' }),
      move('xan', 'xan', { async: true }),
      go('duel', 'Go out to meet him'),
      fx({ place: { me: 'duel', xan: 'xan2' }, cam: { at: [1.5, -2.2], look: [0.1, 9], h: 1.75, lh: 1.3, cut: true } }),
      say(`n!tense: Xan came alone, dressed like a woodman. On his hand shone the wedding ring of England.
        xan!awe: So it's true.
        theo!cold: It's true.
        xan!urgent: Where is she? Is she well?
        theo!cold: She's asleep.`),
      say(`xan!relieved: I've brought doctors, midwives, an ambulance. Tell her she has nothing to fear from me.`),
      debate('Face Xan', [
        ['xan!earnest', 'She trusts you. You can make this easy for her.', [['!cold She has everything to fear. Where is Rolf?', 2, '!flat Dead.\ntheo!cold: And Gascoigne?\n!flat Dead.'], ['!bitter After what you did to Miriam?', 1, '!cold I regret the necessity.'], ['!furious Murderer!', 0, '!cold Keep your voice down. You\'ll wake her.']]],
        ['xan!calm', 'I don\'t want to kill you, Theo. I need you.', [['!cold So everyone who knows the truth is dead.', 2, '!cold Except you.'], ['!curious Need me for what?', 1, '!smug To help me with what must be done.'], ['!defiant Then get it over with.', 0, '!wry You always were impatient.']]],
        ['xan!proud', 'This birth changes everything. Mankind may have a future after all. We\'ll test every man in the country this time.', [['!stern And Julian?', 2, '!amused I expect I shall marry her. In any case she\'ll be looked after.'], ['!cold The father is dead.', 1, '!smug So Rolf told us. Where there was one, there may be others.'], ['!contempt You talk about people as if they were yours to own.', 0, '!stern I talk about the survival of mankind.']]],
        ['xan!urgent', 'Come back to the Council. Be my right hand. Think of the power in our grasp! Anything you want.', [['!defiant No.', 2, 'n!tense: The word hung between us.'], ['!cold I want nothing from you.', 1, '!wry Everyone wants something.'], ['!weary Let me think.', 0, '!menace There is no time to think.']]],
      ], { limit: 30, why: 'Xan walked past you toward the shed.' }),
      say(`xan!wistful: Do you remember the bridge at Woolcombe?`),
      fx({ look: 'sunset', sfx: 'memory' }), wait(1.2), fx({ look: 'autumn' }),
      say(`theo!wistful: I remember everything that happened at Woolcombe.
        xan!earnest: I don't want to kill you.
        theo!firm: You'll have to, Xan.`),
      fx({ hold: { me: 'revolver', xan: 'revolver' }, anim: { me: 'aim' } }),
      say(`xan!amused: Put that away. It isn't loaded. You told the old couple so yourself.
        xan!contempt: Don't tell me you fancy yourself in love with her.`),
      fx({ anim: { xan: 'aim' }, cam: null, music: 'none' }),
      act('balance', 'Hold your ground', { sec: 4, verb: 'Steady', anim: 'aim', at: 'duel', view: 2.6, keep: true, why: 'Your nerve failed.' }),
      fx({ sfx: 'baby' }), wait(0.7),
      say(`xan!joy: Ah!`, { quick: true }),
      fx({ sfx: 'shot', anim: { xan: 'shoot' }, burst: ['muzzle', '$xan'], shake: 0.4 }),
      aim('Fire', { at: 'duel', targets: ['$xan'], ammo: 1, r: 0.6, limit: 6, sway: 0.6, why: 'The moment passed.', keep: true }),
      fx({ anim: { xan: 'fall' }, slow: 1, sfx: 'shot' }), wait(2.5),
      fx({ anim: { me: 'idle' }, eyes: { xan: true }, hold: { me: null, xan: null }, cam: { at: [5.5, 4.5], look: [-0.3, 5.5], h: 3.2, lh: 0.5 } }),
      say(`n!solemn: After the two shots, utter silence. Not one bird called.`),
      fx({ cam: null }), go('$xan', 'Go to him'),
      fx({ cam: { at: [2.6, 7.2], look: [-0.5, 9.6], h: 2.4, lh: 0.4 } }),
      say(`n!sad: He lay on his back with his arms flung out, as he used to lie beside the Windrush.`),
      act('hold', 'Take the ring from his hand', { n: 1, verb: 'Take', anim: 'kneelReach', sec: 1.4, at: [0.35, 9.5, -1.57] }),
      fx({ cam: null, burst: ['glint', '$me'], cast: { carl: ['carl', 'c1'], martin: ['martin', 'c2'], felicia: ['felicia', 'c3'], harriet: ['harriet', 'c0'], ...map(6, i => ['grenadier', [-9 + i * 3.2, 23 + (i % 2), PI]], 'g') }, music: 'elegy' }),
      fx({ moves: [['carl', [-1.5, 13], 1.6], ['martin', [0.5, 13.2], 1.6], ['felicia', [2.2, 12.8], 1.6], ['harriet', [-3.2, 12.6], 1.6], ...range(6).map(i => ['g' + i, [-8 + i * 3, 17 + (i % 2)], 1.6])], place: { me: [0, 6.5, 0] } }),
      fx({ anim: { me: 'raise' }, burst: ['glint', '$me'] }),
      say(`theo!solemn: The Warden of England is dead, and the child is born. Listen.`),
      fx({ sfx: 'baby', anim: { me: 'idle' } }), wait(1.5),
      say(`theo!stern: Wait. I must ask his mother.`),
      go('bed2', 'Go in to Julian'),
      say(`julian!relieved: I heard two shots. I didn't know which of you would come.
        theo!calm: The Council is here. Will you see them?
        julian!anxious: For a little while. What happens now, Theo?
        theo!tender: Somewhere quiet, where you'll be cared for. I shall never leave you.`),
      go('shed', 'Return to the Council'),
      fx({ place: { carl: [-1, 4, PI], martin: [1, 4, PI], felicia: [2.5, 4.5, PI], harriet: [-2.5, 4.5, PI], g0: [0.4, 9.7, -1.5], g1: [-1.5, 9.7, 1.5] }, face: { me: '$martin' } }),
      say(`theo!stern: Only the Council. Not the Grenadiers.
        martin!anxious: There's an ambulance down the lane, and a helicopter beyond the village.
        theo!firm: Send for stretcher-bearers. And have the Warden moved. She mustn't see him.`),
      fx({ anim: { g0: 'kneelReach', g1: 'kneelReach' } }),
      say(`theo!angry: Show some respect. An hour ago you wouldn't have dared to touch him.`),
      fx({ fade: 1 }), wait(0.8),
      fx({ hide: ['xan', ...ids(6, 'g')], place: { me: [1.8, -2.8, -2.2], harriet: 'bed2', felicia: [-2, -3.7, PI], martin: [-2.6, -5.4, 1.57], carl: [0.8, -4.4, -1.57] }, anim: { harriet: 'kneelReach', felicia: 'kneelUp' }, music: 'birth', fade: 0, cam: { at: [0.4, -1.2], look: [-1.2, -4.6], h: 2.3, lh: 0.6 } }),
      say(`n!warm: The two women knelt, laughing and crying together. Harriet offered a finger and the child seized it.
        harriet!joy: Oh! Oh, feel how strong he is!
        julian!wistful: Miriam told me newborns grip like that. It doesn't last long.`),
      say(`carl!solemn: So it begins again.`),
      say(`n!solemn: It begins again, I thought. With jealousy, and treachery, and violence. With this ring on my finger.`),
      choose('The ring is heavy on your hand.', [
        ['Draw it off, then put it back.', `n!cold: There were wrongs to be righted, though not all at once. Was this what Xan had felt, every day of his life? I slid the ring back on. There would be time to decide.`],
        ['Keep it on, for now.', `n!cold: For the present it protected them. I would decide later how long I needed it. Perhaps Xan had once told himself the same.`],
      ]),
      say(`theo!firm: Leave us now.`),
      fx({ fade: 1 }), wait(0.8),
      fx({ hide: ['carl', 'martin', 'felicia', 'harriet'], place: { me: BEDSIDE }, anim: { me: 'kneelUp' }, look: 'golden', music: 'hope', fade: 0, cam: { at: [0.9, -2.9], look: [-1.1, -5.1], h: 1.6, lh: 0.6, cut: true } }),
      say(`julian!stern: That ring was never made for your finger.
        theo!cold: It's useful for now. I'll take it off in time.`),
      say(`julian!tender: Christen him for me, Theo. Now, while we're alone. It's what Luke would have wanted.
        theo!tender: What shall I call him?
        julian!warm: Name him for his father, and for you.`),
      act('hold', 'Make the sign of the cross on his forehead', { n: 1, verb: 'Bless', sec: 2.4, anim: 'kneelReach', keep: true }),
      fx({ cam: { at: [0.5, -3.6], look: [-1.1, -5.1], h: 1.35, lh: 0.65 } }),
      say(`theo!tender: Luke. Theodore.`),
      say(`n!tender: There was little water left, and I hardly needed it. With my own tears I traced the cross on the child's forehead.`),
      fx({ fade: 1, slowfade: true }), wait(3),
      card('The Children of Men', 'Adapted from the novel by P. D. James'),
    ]),
  ]),
];
