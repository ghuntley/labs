// Book One: Omega. Chapters 1 to 7.
import { say, over, card, doc, go, explore, gather, debate, choose, act, drive, stealth, follow, aim, fx, wait, move, scene, chapter, lines } from './dsl.js';

const O = { opt: true };

export default [
  chapter(1, 'The Last Human', 'Friday 1 January 2021', [
    scene('study', 'winter', { place: 'St John Street, Oxford', music: 'sorrow', amb: 'room', me: ['theo', 'start'] }, [
      card('Book One', 'Omega\nJanuary – March 2021'),
      say(`Early this morning, three minutes after midnight, the last human being to be born on earth was killed in a pub brawl outside Buenos Aires.
        He was twenty-five years, two months and twelve days old.`),
      explore('Begin the day', [
        ['radio', 'Listen to the State Radio Service', `radio: Joseph Ricardo, born at two minutes past three on the nineteenth of October 1995, died shortly after midnight. The Warden of England has expressed his regret.
          It was the last item on the nine o'clock news, read almost casually. Today is my fiftieth birthday. As a boy I resented that one present had to serve for Christmas and birthday both.`],
        ['coffee', 'Make coffee', `The small rituals survive everything: the kettle, the ground beans, the one good cup.`],
        ['window', 'Look out over Oxford', `The campanile of St Barnabas, and beyond it the bare line of Wytham Wood. The University is arguing whether the crumbling Sheldonian is worth refacing. Perhaps one day creatures from elsewhere will walk into St Peter's and puzzle over the cross.`],
        ['matches', 'The hoarded matches', `Tins of hoarded matches. If I reach old age I shall open one and make a small bonfire of this diary.`, O],
        ['shelf', 'The bookshelves', `Governments are storing testimony for whoever comes after. In forty years the great libraries will be sealed. My own books on the Victorians will outlast their readers.`, O],
        ['fire', 'The tiled hearth', `Science was our god for two centuries. Then, in the year we call Omega, it failed us as simply as a light switch that no longer works.`, O],
      ]),
      go('deskstand', 'Sit down at the desk'),
      fx({ place: { me: 'desk' }, anim: { me: 'sitTable' } }),
      say(`I have bought a loose-leaf notebook. If there is nothing to record, I shall record the nothingness.`),
      act('timing', 'Write the first entry', { n: 4, verb: 'Write', sfx: 'pen', misses: 6 }),
      doc('The Diary of Theodore Faron', `Friday 1 January 2021

Theodore Faron, Doctor of Philosophy, Fellow of Merton College, historian of the Victorian age, divorced, childless, living alone. Notable, if at all, for being cousin to Xan Lyppiatt, the dictator and Warden of England.

In 1995 the human race lost the power to reproduce. We searched for the last child born as if it were a prize. Now even that contest is over.`),
      say(`The nations pooled their science and spied on one another all the same: the European Centre outside Paris, the Americans, our own watchers at Weybridge and Cheltenham, and Japan, observed most closely of all.
        In 1991 Europe counted eight million births. By July 1994 even the stored samples had lost their potency. By 2008, when even the youngest men proved infertile, we knew it was the end, and a great despair settled on my generation.`),
      choose('What has kept you going since Omega?', [
        ['Books and music.', `Our consolations are the old ones: books, music, food, wine, the turning of the seasons.`],
        ['The natural world.', `I remember the pleasure of it: blossom in Belbroughton Road, a horse chestnut in flower, a field of beans in June, the first snowdrop.`],
        ['Nothing in particular.', `The French have a name for it: ennui universale. It came over us like an insidious disease.`],
      ]),
    ]),
    scene('close', 'overcast', { show: ['swings'], place: 'An Oxford suburb, remembered', music: 'sorrow', amb: 'wind', me: ['theo', 'walk'], cast: { w1: ['oldwoman', 'green'], m1: ['oldman', 'home', 'idle', { loop: [[-4.5, 40], [-4.5, 0]] }] } }, [
      say(`We could not bear the reminders.`),
      explore('Walk through the emptied suburb', [
        ['play', 'The old playground', `The playgrounds were dismantled. For twelve years the swings hung looped up out of reach. Now the tarmac is grassed over and the schools teach only adults.`],
        ['home', 'A shuttered house', `The toys were burned, all except the dolls, which for some women have become substitutes for children.`],
        ['$w1', 'Speak to the passer-by', `w1(Woman): They took the children's books out of the libraries. Quite right. Who wants to be reminded?
          theo: Some of us remember anyway.
          w1(Woman): Then keep it to yourself, dear.`],
        ['green', 'The common', `Golf is the national game now. I tried it once and shifted only divots. I prefer to run on Port Meadow and in Wytham Wood. On Tuesdays I go for a massage at what was Lady Margaret Hall.`, O],
      ]),
    ]),
    scene('quad', 'summer', { place: 'Tom Quad, last June', music: 'mystery', amb: 'birds', mem: 0.3, me: ['theo', 'start'],
      cast: { o0: ['omegaf', 'o0', 'arms'], o1: ['omegam', 'o1', 'proud'], o2: ['omegaf', 'o2', 'idle2'], o3: ['omegam', 'o3', 'arms'], o4: ['omegam', 'o4', 'idle'], o5: ['omegaf', 'o5', 'look'], o6: ['omegam', 'o6', 'idle2'], o7: ['omegaf', 'o7', 'arms'], d1: ['man2', 'watch2', 'look'] } }, [
      say(`Last June I came through Wolsey's great four-centred arch and saw them.`),
      go('watch', 'Cross the quad'),
      say(`The Omegas. Born in 1995, the last generation: beautiful, arrogant and cruel. The women wear their hair long and loose, their foreheads bound with braid or ribbon.
        Some of them roam the countryside at night as the Painted Faces. The State Security Police have their own immunities, and for other criminals there is the Penal Colony on the Isle of Man.`),
      explore('Observe the Omegas', [
        ['watch@2,0', 'Watch from a distance', `Four men and four women posed on the stone as if for a frieze. They looked through me. To them I am already a ghost.`],
        ['$d1', 'Ask the onlooker', `d1(Passer-by): Don't stare at them. They have no pity in them, that generation.`],
        ['gate', "Wolsey's gate", `Cardinal Wolsey built for centuries of scholars. He got five hundred years.`, O],
      ], { need: 1 }),
    ]),
    scene('hall', 'night', { place: 'College feast', music: 'calm', amb: 'murmur', mem: 0.3, me: ['theo', 's0', 'sitTable'], cast: { don: ['don', 's1', 'sitTable'], f1: ['man2', 's2', 'sitTable'], f2: ['oldman', 's3', 'sitTable'], f3: ['woman2', 's4', 'sitTable'], f4: ['man', 'h2', 'sitTable'] } }, [
      say(`At a college feast I sat beside Daniel Hurstfield, statistician of palaeontology, in the year I was wine secretary and charged with a rational plan for drinking up the cellar.`),
      debate('Dinner conversation', [
        ['don', 'What are you giving us with the grouse, Faron? Very nice. I hope your plan for drinking up the cellar is suitably pessimistic.', [
          ['Some colleagues think I am too pessimistic.', 2, 'Oh, one cannot possibly be too pessimistic.'], ['We shall finish it in good time.', 1, 'I am relieved to hear it.'], ['I find the whole business morbid.', 0, 'Morbid? It is merely arithmetic.']]],
        ['don', 'Of the four billion life forms that have existed on this planet, how many do you suppose are extinct?', [
          ['Nearly all of them.', 2, 'Three billion, nine hundred and sixty million. We are in excellent company.'], ['About half.', 1, 'Far more. Very nearly all.'], ['I really could not say.', 0, 'Then say nothing and pass the grouse.']]],
        ['don', 'And what killed the dinosaurs? An asteroid, perhaps. We may be no more significant.', [
          ['Except that we know it is happening.', 2, 'Yes. That is the one novelty. Knowing.'], ['The dinosaurs left bones. We shall leave libraries.', 1, 'For whom to read?'], ['Must we discuss this over dinner?', 0, 'Where else is left?']]],
      ], { why: 'Hurstfield turned to his other neighbour.' }),
    ]),
  ]),

  chapter(2, 'Cousin Xan', 'Tuesday 5 January 2021', [
    scene('home', 'summer', { place: 'Kingston upon Thames, 1983', music: 'memory', amb: 'room', mem: 0.35, me: ['boy', 'start'], cast: { mother: ['mother', 'case', 'table'] } }, [
      card('Summers at Woolcombe', 'From the age of twelve, Theo spent his summers with his cousin Xan.'),
      say(`My mother and Xan's were sisters. His married a baronet, Sir George Lyppiatt. Mine married a middle-grade civil servant and lived in a semi near Richmond Park.`),
      gather('Help Mother pack', [
        ['mid', 'Fold the good jacket', `mother: Not like that. Fold it along the seams. What will Serena think?`, { prop: 'blankets', ps: 0.6 }],
        ['counter', 'Fetch the sandwiches', `mother: For the train. And don't eat them before Reading.`, { prop: 'basket', on: [-1.4, -2.9, 0.3], py: 0.86, ps: 0.8 }],
        ['prints', 'Take a book', `I packed more books than clothes. At Woolcombe there was a whole library, but I wanted something of my own.`, { prop: 'bookstack', on: [0.75, 0.25, 0.5], py: 0.76 }],
      ]),
      say(`mother: Behave yourself. And remember how lucky you are.`),
    ]),
    scene('woolcombe', 'summer', { place: 'Woolcombe, Dorset', music: 'memory', amb: 'birds', mem: 0.3, me: ['boy', 'lawn'], cast: { xan: ['xanboy', 'lawn2'], george: ['george', 'shoot3', 'arms'] } }, [
      say(`xan: You're here. Good.
        Xan was four months older than me. He disliked being touched, and he never explained himself.`),
      follow('xan', ['lawn2', [-10, 8], 'shoot2'], 'Follow Xan across the park', { escort: true, speed: 2.2, lines: lines(`xan: I've pinned target cards to the oaks. We're allowed the pistols, with blanks.
        xan: Father's Purdeys are out of bounds.`) }),
      say(`Sir George, spade-faced and straw-haired, watched from a distance and said nothing.
        xan: Go on. See how many you can hit.`),
      aim('Hit the target cards', { at: 'shoot', targets: ['t0', 't1', 't2', 't3'], ammo: 10, r: 0.45, prop: 'target', why: 'Xan took the pistol back, amused.' }),
      say(`xan: You're better at this than I am.
        It surprised us both. I had not expected to enjoy the weight of the metal in my hand.
        xan: Come on. Cook's left us a picnic.`),
      go('picnic', 'Go down to the picnic by the river', { lines: lines(`xan: At Sherborne I'm top of the form one term and in trouble the next. It confuses them.`) }),
      fx({ anim: { me: 'sitGround' }, place: { xan: 'picnic2' } }), fx({ anim: { xan: 'sitGround' } }),
      say(`A thermos of soup, bread, cheese, pâté and fruit cake, packed by the lugubrious cook. We ate without speaking for a long time.`),
      choose('Xan is watching the river.', [
        ['"Why did you invite me?"', `xan: I didn't. It was arranged.
        That was my attraction for him. He owed me nothing, not even friendship.`],
        ['"What will you do when this is yours?"', `xan: Does it matter? Pass the fruit cake.`],
        ['Say nothing.', `With Xan, silence was a kind of intimacy.`],
      ]),
    ]),
    scene('dining', 'golden', { place: 'Woolcombe, dinner', music: 'memory', amb: 'room', mem: 0.3, me: ['boy', 'a0', 'sitTable'], cast: { xan: ['xanboy', 'b0', 'sitTable'], george: ['george', 'head', 'sitTable'], serena: ['serena', 'a1', 'sitTable'] } }, [
      say(`We seldom saw his parents. When we did, I watched my aunt strip the skin from a peach and kept quiet.`),
      debate('Survive dinner at Woolcombe', [
        ['george', 'So, boy. What have you two been up to all day?', [['Shooting at targets in the park, sir.', 2, 'And can you hit anything? Good.'], ['Nothing much.', 1, 'Nothing much. Splendid.'], ['Complaining about the cook.', 0, 'xan: He means the fruit cake was excellent.']]],
        ['serena', 'The boys might like to see Maiden Castle.', [['I should like that very much.', 2, 'george: Not a lot to see there. Jack Manning could take them out after his lobsters.'], ['Whatever Xan prefers.', 1, 'Xan never prefers anything.'], ['It is only a hill, surely.', 0, 'george: Only a hill!']]],
      ], { why: 'You were sent up to bed early.' }),
      say(`One disastrous Christmas our grandparents joined us. I overheard the family verdict: Theo is intelligent, but Xan is brilliant.
        Both our mothers were nursed to their end at Woolcombe. It is a nursing home now for nominees of the Council.`),
    ]),
    scene('library', 'golden', { place: 'The library at Woolcombe', music: 'memory', amb: 'fire', mem: 0.3, me: ['boy', 'start'], cast: { xan: ['xanboy', 'table2', 'read'] } }, [
      explore('Explore the library', [
        ['shelf', 'Leather-bound books', `Rows of calf and morocco that no one read. I read them.`],
        ['fire', 'The coat of arms', `A stone chimney piece carved with the Lyppiatt arms. I felt the old envy and despised myself for it.`],
        ['table', 'The county history', `In the Civil War five young Cavaliers held the Woolcombe bridge until every one had fallen: Ormerod, Freemantle, Cole, Bydder, Fairfax.`],
        ['busts', 'Marble busts', `Marble busts between the pilasters, looking down on the leather armchairs.`, O],
      ]),
      say(`theo: The fight was on the sixth of August. That's next Wednesday. We ought to celebrate.
        xan: How? Throw flowers in the water? Why not drink to them. Make a ceremony of it.`),
    ]),
    scene('woolcombe', 'sunset', { place: 'The bridge at Woolcombe', music: 'memory', amb: 'river', mem: 0.3, sun: [7, 250], me: ['boy', 'bank'], cast: { xan: ['xanboy', 'bridge2'] }, props: { b: ['bottle', [-1.55, -1.86, 57.6, 0]] } }, [
      go('bridge', 'Join Xan on the bridge'),
      fx({ face: { me: '$xan' } }),
      say(`We went down at sunset with a bottle of his father's claret, the two pistols and an armful of garden flowers.`),
      act('hold', 'Pour the claret', { n: 2, verb: 'Pour', sfx: 'pour', anim: 'pour', at: 'bridge', grip: ['bottle', 1.5, 0.1], view: 0.9 }),
      fx({ burst: ['petals', 'bridge'] }),
      say(`xan: To Ormerod, Freemantle, Cole, Bydder and Fairfax.
        theo: To the five cavaliers.`),
      act('effort', 'Fling the flowers into the river', { verb: 'Throw', gain: 0.2, decay: 0.1, anim: 'windUp', stroke: 'throw', at: [-0.6, 57.5, -1.57], burst: ['petals', '$me'] }),
      fx({ burst: ['petals', 'bridge@2,0'], hold: { xan: 'revolver' }, anim: { xan: 'aimUp' }, sfx: 'shot' }), wait(0.5), fx({ sfx: 'shot' }),
      say(`Xan balanced on the parapet and fired both pistols into the sky while I shouted the names into the dusk.`),
      say(`Later came Oxford: my First, put down to luck, and Xan's upper second from Balliol. For two years I sat beside him as an observer at the Council of England. Now I watch his quarterly reports on television like everyone else.`),
    ]),
  ]),

  chapter(3, 'Nothing Is Compulsory', 'Monday 18 January 2021', [
    scene('bedroom', 'golden', { place: 'The top room at Woolcombe', music: 'memory', amb: 'room', mem: 0.35, me: ['boy', 'start'], cast: { xan: ['xanboy', 'door', 'idle', { hidden: true }] } }, [
      say(`My first evening at Woolcombe. I was given the little room under the roof.`),
      explore('Look around your room', [
        ['mid', 'The four-poster bed', `Carved posts and a silk patchwork quilt. I had never slept in a bed with a roof.`],
        ['shelf', 'The bookcase', `Henty, Fenimore Cooper, Rider Haggard, Conan Doyle, Sapper, John Buchan. A boy's library, chosen by someone long dead.`],
        ['window', 'The window', `The terrace, the long lawn, the oaks, the glint of the river and the hump-backed bridge.`],
        ['chest', 'Bow-fronted chest and spotted mirror', `In the fly-blown glass I looked smaller than I did at home.`, O],
        ['rocker@0,0.8', 'The rocking chair', `A bentwood rocker with an embroidered cushion.`, O],
        ['desk@0.8,0', 'Battle prints', `Dying generals, rearing horses. The Victorians liked their deaths heroic.`, O],
      ]),
      fx({ show: ['xan'], sfx: 'door' }),
      move('xan', 'mid2'),
      say(`xan: Got everything you want?
        xan: We could cycle somewhere tomorrow. The Bart has bought you a bicycle. You don't have to come.
        xan!smile: Cycling isn't compulsory. Nothing is compulsory at Woolcombe, except unhappiness.`),
      choose('How do you answer?', [['"Isn\'t it strange, living here?"', `xan: Inconvenient, sometimes boring. My family have been here three hundred years. It's quite a small house.`], ['"I\'d like to come cycling."', `xan: All right. After breakfast. Late.`], ['Say nothing.', `He glanced at my oversized suitcase and made no comment.`]]),
      say(`I wished I had brought my old canvas grip. I have not been back to Woolcombe since my mother died eight years ago.`),
    ]),
    scene('woolcombe', 'day', { place: 'Woolcombe, the last visits', music: 'sorrow', amb: 'wind', mem: 0.3, season: 'autumn', me: ['theo', 'terrace'], cast: { serena: ['serena', 'tea', 'sit'], mother: ['mother', 'tea2', 'sit'], helena: ['helena', 'terrace2'] } }, [
      say(`Once, Miss Molly Maskell from the vicarage showed visitors round for a pound. In the end Woolcombe nursed the privileged, and Helena and I paid our duty visits.`),
      explore('Overhear the household', [
        ['$helena', 'Speak to Helena', `helena: Half an hour, Theo. Then we really must go.`],
        ['tea@0,1.6', 'The two sisters', `The two sisters sat wrapped against the chill, a lifetime of envy and resentment forgotten at last.`],
        ['drive', 'The drive', `Sometimes I imagine the house abandoned: ivy over the walls, weeds across the tennis court, and that small back bedroom unchanged until the pictures fall.`, O],
      ]),
    ]),
  ]),

  chapter(4, 'The Man of the Family', 'Thursday 21 January 2021', [
    scene('home', 'overcast', { place: 'Kingston, childhood', music: 'memory', amb: 'room', mem: 0.35, me: ['boy', 'start'], cast: { mother: ['mother', 'chair', 'sitTable'] } }, [
      say(`If I am a historian of the Victorians, it began at this kitchen table.`),
      go('$mother', 'Go to your mother'),
      say(`She coloured Victorian prints from the Girls' Own Paper and the Illustrated London News: a paintbox, two jam jars, an angled lamp, newspaper spread over the table.`),
      act('balance', 'Help paint the sky without smudging', { sec: 6, verb: 'Steady', why: 'The paint ran.', anim: 'table', at: 'mid' }),
      explore('Look at the finished prints', [
        ['prints', 'Framed prints', `Soldiers leaving for the Crimea. A village church at Christmas. The Great Exhibition. Boating parties on the Isis. Mr Greenstreet, the vicar's warden, helped frame them, and she sold them to antique shops.`],
        ['case', 'The school atlas', `I bought prints with my pocket money. The best I stole, slipping them home inside my school atlas.`],
      ]),
    ]),
    scene('close', 'day', { place: 'Hunting for prints', music: 'memory', amb: 'birds', mem: 0.35, season: 'summer', me: ['boy', 'start'] }, [
      say(`I ranged for miles around Kingston, hunting through the boxes outside second-hand shops.`),
      gather('Find prints for Mother', [
        ['walk', 'Rummage in the box', `An Easter morning outside a village church. Paid for at the till.`, { prop: 'crate' }],
        ['gate', 'Rummage in the box', `College barges on the Isis. This one went into the atlas unpaid for.`, { prop: 'crate' }],
        ['green', 'Rummage in the box', `A railway terminus, 1855, full of steam and red coats.`, { prop: 'crate' }],
        ['sale', 'Rummage in the box', `Nothing but damp music hall songs.`, { prop: 'crate', opt: true }],
      ], { limit: 90, why: 'It grew too dark to look further.' }),
    ]),
    scene('sickroom', 'dusk', { place: 'Kingston, 1983', music: 'sorrow', amb: 'room', mem: 0.35, me: ['boy', 'start'], cast: { father: ['father', 'bed', 'lie', { dy: 0.62 }], mother: ['mother', 'mid'] } }, [
      say(`My father was dying of cancer. Nobody ever said the word to me.`),
      go('side', 'Go to your father'),
      say(`mother: Your father's a little tired this morning.
        mother: We try to keep things from the boy.`),
      say(`Keeping things from the boy meant telling me nothing, so that every footstep on the stairs sounded like a disaster that would somehow be my fault.`),
    ]),
    scene('crematorium', 'rain', { place: 'The crematorium', music: 'sorrow', amb: 'rain', mem: 0.35, me: ['boy', 's0', 'sit'], cast: { mother: ['mother', 's1', 'sit'], serena: ['serena', 's2', 'sit'], g1: ['oldman', 's3', 'sit'], priest: ['priest', 'priest'] } }, [
      say(`Drizzle on the mock cloister, pine pews, wreaths. Aunt Serena came too smartly dressed. Afterwards the sisters agreed that I should spend the summer at Woolcombe.`),
      fx({ place: { me: 'back', mother: 'mid2' }, anim: { me: 'idle', mother: 'sad' } }),
      say(`g1(Neighbour): You'll have to be the man of the family now, Theo.
        mother!sad: Why do I always have such rotten luck?
        I wished then, and wish now, that I could name even three qualities of my father's.`),
      say(`For months he stood silent at the foot of my bed in dreams. I learned early that I wanted no one to look to me for anything.`),
    ]),
  ]),

  chapter(5, 'Natalie', 'Friday 22 January 2021', [
    scene('close', 'overcast', { place: 'Lathbury Road, 1994', music: 'sorrow', amb: 'wind', mem: 0.5, season: 'autumn', me: ['theo_y', 'gate'], noRun: true }, [
      say(`Today would have been my daughter's birthday.`),
      go('home', 'Walk up to the house'),
      say(`An Edwardian semi with a south-facing nursery and room for two cars. In 1994, reversing out of this drive, I ran over my daughter. Natalie was fifteen months old.
        Helena was wholly absorbed in her, and I was jealous. Given time I might have grown out of it. I was not given time.`),
      explore('Remember', [['home2', 'The neighbour', `I sat frozen in the car while our neighbour George Hawkins beat on the window and shouted at me to get out.`], ['gate', 'The narrow gate', `Whatever was established at the inquest, I have wiped from my memory.`]], { need: 2 }),
    ]),
    scene('drawing', 'overcast', { place: 'St John Street', music: 'sorrow', amb: 'fire', me: ['theo', 'start'] }, [
      say(`In October 1994 we moved to this tall, narrow house in St John Street. Five storeys of Georgian restraint.`),
      explore("Walk through Helena's abandoned rooms", [
        ['fire', 'The first fireplace', `Two fireplaces that do not match, in an L-shaped drawing room.`],
        ['fire2', 'Staffordshire figures', `My collections: Staffordshire pottery, Victorian genre paintings, William Morris papers. Not one family photograph.`],
        ['back', 'The garden window', `A walled garden with a single silver birch.`],
        ['shelf', 'Three walls of books', `Mrs Kavanagh comes three times a week to dust them. I employ no Sojourners.`, O],
        ['table', 'The decanter', `Last March Helena left me for Rupert Clavering, thirteen years younger, who designs book jackets. I found I minded the disruption more than the loss.`],
      ]),
      go('window', 'Stand at the tall window'),
      say(`This house was a refuge I built against feeling. It has served its purpose.`),
    ]),
  ]),

  chapter(6, 'Evensong', 'Wednesday 27 January 2021', [
    scene('street', 'winter', { place: 'St John Street', music: 'calm', amb: 'city', me: ['theo', 'home'], cast: { owner: ['woman', 'pram3', 'hold'], vandal: ['woman2', 'museum', 'idle', { hidden: true }], p1: ['oldman', 'mid', 'idle', { loop: 'p1' }], p2: ['woman3', 'west', 'idle', { loop: 'p2' }] }, props: { pram: ['pram', 'pram'] } }, [
      say(`Wednesday, three o'clock: Evensong at Magdalen. Twice a week I attend the compulsory classes in survival skills, at the John Radcliffe and on household maintenance. The rest of my time goes on teaching the middle-aged.`),
      go('corner', 'Walk down to Beaumont Street', { lines: lines(`The streets empty a little more each year. Even the living walk quietly.`) }),
      go('pram2', 'See what has stopped outside the Ashmolean'),
      say(`Under the folded mackintosh cover lay a porcelain doll with mittened hands and glassy azure eyes. The finer sort cost over two thousand pounds.
        owner!smile: Good afternoon. Isn't she good today?`),
      fx({ show: ['vandal'] }), move('vandal', 'pram@0.8,0', { speed: 3 }),
      fx({ sfx: 'smash', shake: 0.4, burst: ['glass', 'pram'], props: { shards: ['shards', 'pram@0.5,0.6'] }, anim: { owner: 'sad' } }),
      say(`A second woman, in well-cut tweeds, stopped to admire. Then, suddenly, she seized the doll and smashed it on the pavement.`),
      move('vandal', 'steps', { speed: 4.5, async: true }),
      say(`owner!sad: No! No!
        Two blue eyes rolled on the pavement, joined by a spring.`),
      choose('The woman is sobbing over the fragments.', [['Stoop to help.', `I half bent toward the scattered pieces. She snatched them away from me as if I too were a thief.`, 'comfort'], ['Walk on.', `I could have told her she might buy another. It was a consolation I had the grace to withhold.`]]),
    ]),
    scene('chapel', 'overcast', { place: 'Magdalen College Chapel', music: 'choir', amb: 'chapel', me: ['theo', 'start'],
      cast: { julian: ['julian', 'b1', 'sit'], chaplain: ['chaplain', 'priest'], deer: ['deer', 'deer'], c1: ['oldman', 'a1', 'sit'], c2: ['oldwoman', 'a2', 'sit'], c3: ['man2', 'b2', 'sit'], c4: ['woman3', 'b3', 'sit'], c5: ['woman2', 'a3', 'sit'] } }, [
      say(`Fewer than thirty in the congregation. For ten years now the anthem has been a recording. I remembered an earlier service here.`),
      go('front', 'Walk up toward the altar'),
      say(`A deer from the meadow had wandered in and stood quite peaceably beside the altar.`),
      say(`The chaplain rushed at it, hurling prayer books.`),
      act('effort', 'Head the deer off toward the door', { verb: 'Usher', gain: 0.12, anim: 'shoo', at: [0.4, -8.6, 0.55], view: -1.3 }),
      move('deer', ['mid', 'door'], { speed: 5, direct: true }), fx({ hide: ['deer'], sfx: 'door' }),
      say(`chaplain!sad: Why can't they wait? Bloody animals. They'll have it all soon enough.`),
      fx({ place: { me: 'a1@0,0' , c1: 'a0' }, anim: { me: 'sit', c1: 'sit' } }),
      say(`Recorded Byrd: "Teach me, O Lord." Across the aisle sat a young woman I half recognised.`),
    ]),
    scene('seminar', 'overcast', { place: "Queen's College, eighteen months earlier", music: 'calm', amb: 'room', mem: 0.4, me: ['theo', 'head', 'sit'], cast: { julian: ['julian', 'a1', 'sit'], s1: ['woman3', 'b0', 'sit'], s2: ['man', 'b2', 'sit'], s3: ['oldwoman', 'a3', 'sit'], s4: ['oldman', 'b3', 'sit'] } }, [
      say(`I had taken over Colin Seabrook's class on Women in the Victorian Novel for one Thursday evening. Fourteen were enrolled. Fifteen came.`),
      debate('Lead the seminar', [
        ['julian', 'Why pity Isabel Archer? She was given everything and wasted it. She could have married Lord Warburton and done some good.', [['Then what should she have done with her freedom?', 2, 'Something useful. She had no talent and no training, and she chose a hypocrite.'], ['She did not love Warburton.', 1, 'That excuses her that much, I suppose.'], ['Henry James might disagree with you.', 0, 'Then Henry James was wrong.']]],
        ['s1', 'But surely you cannot prefer Henrietta Stackpole. She is so vulgar!', [['Let Miss Julian answer that.', 2, 'julian: At least Henrietta earns her living. I have far more time for her.'], ['Vulgarity can be a kind of honesty.', 1, 'julian: Or simply honesty.'], ['We are short of time. Read Cranford for next week.', 0, 'julian: You haven\'t answered her.']]],
      ], { why: 'The seminar dissolved into chatter.' }),
    ]),
    scene('quad', 'dusk', { place: 'Magdalen cloisters', music: 'mystery', amb: 'wind', season: 'winter', me: ['theo', 'cloister3'], cast: { julian: ['julian', 'cloister2'] } }, [
      say(`At the end of the row old Martindale had sat with tears running down his face. Feel, I told myself. Even if it is pain, only let yourself feel.`),
      go('cloister', 'Walk round the cloister'),
      say(`julian: Dr Faron. Please, I have to talk to you.
        Dark hair, a pale Pre-Raphaelite face, bright yellow socks. She cradled her left hand, misshapen from birth, in her right.`),
      debate('Hear her out', [
        ['julian', 'You took a class I came to. I would have come again, but they moved me to the evening shift. My name is Julian.', [['Named after Julian of Norwich?', 2, 'No. My father said Julie Ann and the registrar misheard.'], ['An unusual name.', 1, 'A registrar\'s mistake.'], ['Do people call you Julie?', 0, 'What people? I have no family. My parents were killed in the riots in 2002.']]],
        ['julian', 'I belong to a group of five. My husband Rolf leads it. Luke, who is a priest, and I thought you might speak to the Warden for us.', [['I have had no influence there for three years.', 2, 'You may have more than you think. We have very little.'], ['Why send you?', 1, 'They thought I might persuade you.'], ['This is absurd. Go to the police.', 0, 'You know why we can\'t.']]],
        ['julian', 'Luke and I have read some of your books. Please, just meet us.', [['It is unwise to judge a man by his books.', 2, 'It was the only way we had.'], ['What exactly do you want changed?', 1, 'Come on Sunday and Rolf will tell you.'], ['You are taking a foolish risk.', 0, 'We know it\'s a risk.']]],
      ], { why: 'She slipped away into the dusk.' }),
      say(`julian: Sunday at ten, in St Margaret's Church at Binsey.
        I agreed, knowing it was a mistake. Because of her hand she was spared the State's examinations of women. That, I thought, was all I knew of her.`),
    ]),
  ]),

  chapter(7, 'Jasper Palmer-Smith', 'Saturday 30 January 2021', [
    scene('sitting', 'dawn', { place: 'St John Street, 7 a.m.', music: 'tense', amb: 'room', me: ['theo', 'mid'] }, [
      fx({ sfx: 'phone' }), say(`The telephone, at seven in the morning.`),
      go('phone', 'Answer the telephone'), fx({ anim: { me: 'phone' } }),
      say(`jasper: Faron? Jasper Palmer-Smith. I need to see you. Today, if you can.
        My old tutor. I was, he let it be known, his favourite pupil.`),
    ]),
    scene('jasperhouse', 'overcast', { show: ['open'], place: "Jasper's house in the country", music: 'mystery', amb: 'wind', me: ['theo', 'start'], props: { car: ['rover_s', 'car', { solid: [1, 2.3] }] } }, [
      say(`Jasper left North Oxford for this place in the years when everyone feared a breakdown of order: a garden for food, a stream, a woodpile, and a scholar's illusion of self-sufficiency.`),
      explore("Look over Jasper's defences", [['store', 'The brick wood store', `The woodpile has become a brick bunker with a remote-controlled metal door.`], ['garden', 'Vegetable beds', `Rows dug for a long siege. Fewer of them tended this year.`], ['garage', 'The high wall', `A high wall round the garden and a padlock on the cellar. Precaution had become obsession.`, O]]),
      go('door', 'Go up to the door'), fx({ sfx: 'knock' }),
    ]),
    scene('jasper', 'overcast', { place: "Jasper's sitting room", music: 'sorrow', amb: 'room', me: ['theo', 'start'], cast: { jasper: ['jasper', 'chair', 'sit'], hilda: ['hilda', 'chair3', 'sit'] } }, [
      go('mid', 'Go through to the sitting room'),
      say(`Jasper seemed ten years older. Smeared windows, crumbs on the carpet, an electric fire in the grate. Hilda, once a formidable mathematician, barely nodded.`),
      fx({ place: { me: 'chair2' }, anim: { me: 'sit' } }),
      debate("Jasper's proposal", [
        ['jasper', 'That last broadcast of the Warden\'s. Populations to be concentrated, no guarantee of power or fuel in the country. I am thinking of moving back to Oxford.', [['A great many people will be.', 2, 'I am not a great many people.'], ['I thought you approved of the quiet life.', 1, 'I approved of it while it was served.'], ['You always said Omega was painless.', 0, 'In the abstract, Faron. In the abstract.']]],
        ['jasper', 'There is room at the top of your house for a separate flat. I would pay for the conversion.', [['I don\'t think it would suit you. The stairs would be hard on Hilda.', 2, 'No. I suppose you would say that.'], ['Let me think it over.', 1, 'Which means no.'], ['Is this a bill for thirty years of dinners?', 0, 'You put it more crudely than I would.']]],
        ['jasper', 'You have heard of the Quietus, I suppose. The State pays the relatives a pension. Hilda mentioned it the other day.', [['Hilda? I find that hard to believe. Look after her, Jasper.', 2, 'I do what I can.'], ['I only know what the papers print.', 1, 'Which is what they choose to print.'], ['That is no concern of mine.', 0, 'Nothing ever is, is it?']]],
      ], { why: 'Jasper rang for no one and showed you out himself.' }),
      say(`theo: You could apply for a couple of Sojourners to help.
        jasper!angry: Strangers under my roof? I don't trust those people.
        Driving home I understood that the bill for thirty years of patronage had been presented, and that I had declined to pay.`),
    ]),
    scene('high', 'dusk', { place: 'Outside the Examination Schools', music: 'mystery', amb: 'crowd', me: ['theo', 'mid'], cast: Object.fromEntries([0, 1, 2, 3, 4, 5, 6, 7].map(i => ['q' + i, [['woman', 'oldman', 'woman2', 'man', 'oldwoman', 'man2', 'woman3', 'don'][i], 'q' + i, i % 2 ? 'idle2' : 'idle']])) }, [
      go('q7@-1.5,0', 'See why the crowd has gathered'),
      say(`A queue for Sweet Rosie McClure, evangelist late of Alabama. Her gospel is that God is love and love justifies everything. She has replaced the cross with a golden sun in glory.`),
      explore('Listen to the queue', [['$q6', 'A woman in the queue', `q6(Woman): A choir of a hundred, all in white, and a brass band! And Rosie changes her dress three times.`], ['$q3', 'A man reading a leaflet', `q3(Man): Rosie says hell's just a fourth-rate hotel. Heaven's got mansions for every taste.`], ['$q1', 'An elderly man', `q1(Man): I remember Roaring Roger and Soapy Sam, after Omega. Repentance by credit card. They did very nicely out of it.`, O]], { need: 2 }),
    ]),
  ]),
];
