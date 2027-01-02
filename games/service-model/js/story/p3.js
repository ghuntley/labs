// Part III: the Conservation Farm Project.
import { chapter, pg, say, bark, fx, card, shot, go, use, talk, chore, gather, collect, carry, ask, follow, flee, endure, ride, resist, order, wait } from './dsl.js';

const G = [0.45, 0.1, 1], G2 = [0.2, 0.05, 1], WR = ['crack'];
const WB = (at = 'wb', pose = 'sitc') => ['washburn', at, { pose, solid: false }];

export default [
chapter({ id: 'c10', n: '10', title: 'The Induction Experience', at: 'farm', start: 'start', pages: [123, 132], grime: G, wear: WR,
  blurb: 'Choose the least wrong menu option and hand over zero children.',
  cast: { A: ['adam', 'start+0,-4'], J: ['jack', 'jack', { hidden: true }] },
  setup: 'on g3',
  steps: [
    pg(123, card('Part III · 4W-L', 'Chapter 10 · The Induction Experience'),
      say(`C: Adam, kindly connect me to the Farm's majordomo. I seek employment assisting humans.
N: The orderly hunches its shoulders as if pretending not to hear.
A: I will take you to the Induction Experience.`),
      follow('A', ['induction'], 'Follow Adam down into the Farm', { post: 'exit A exitl 4', say: `A: Uncharles, this is the Induction Experience. Wait here.
> on g1
> on g2
> sfx door` })),
    pg(124, use('menu', 'Consult the induction menu', { verb: 'Use', say: `FARM: Guest, welcome. Deliveries, enter 1. Sharewatch researcher, 2. Ethics Council observer, 3. Private observer from the manorial system, 4. To repeat, 5.
C: My purpose is not among these options.
FARM: Input not recognised.` }),
      ask(`FARM: Please select from the options available.`, [['4: private observer from the manorial system.', `C: I am from the manorial system, though not a private observer.
FARM: The Conservation Farm Project welcomes observers from the manorial system!`], ['1: delivering goods.', `I: I carry no goods.`], ['2: Sharewatch researcher.', `I: I am not an academic.`], ['5: repeat the options.', `FARM: Guest, welcome to the Induction Experience...`]], { fixed: true })),
    pg(125, say(`FARM: The support of society's foremost members funds the Farm. In return, landowners or their observer units may watch our work in person.`),
      use('induction+-4,0,-90', 'Watch the introductory film', { verb: 'Watch', say: `> cam induction+-6.8,0 200 8 2.2 2.6
VID: For uncounted ages, humanity has bettered its lot by inventing tools.` })),
    pg(126, order('Reassemble the film\'s montage of progress.', ['A stone scraper thrown skyward', 'A loom and an old engine', 'A telephone exchange', 'A typewriter before a baffled monkey'], { who: 'VID', say: `N: Also: a startled sheep launched from a catapult, and someone holding a tuba backwards.` })),
    pg(127, say(`> cam induction+-6.8,0 165 8 2.2 2.6
VID: Here we preserve the human traditions of past centuries. Our robotic teams are building a free-range facility on reclaimed waste ground.
VID: At fifty percent completion, our conscripted volunteers, or their heirs and assigns, will be released into these reservations.
VID: Welcome to making humans history!
> off g2`)),
    pg(128, go('lounge', 'Enter the donor lounge', { say: `FARM: Welcome, generous donor! An orderly is on its way. Please buy refreshments and leave all children at the crèche.` })),
    pg(129, go('creche+2,0', 'Investigate the crèche', { arrive: 'show J; music tension', say: `N: Every part of it is immaculate, and no two parts match. Behind it lie heaps of stuffing and empty plush skins.
J(spread): Hi! I'm Hoppity Jack! I'm here to collect all your children before the Farm experience!` })),
    pg(130, say(`C: Hoppity Jack, I have no children with me.
J: Them's the rules, pardner! Where you hiding 'em? Got hollow legs there?`),
      endure(10, 'Back away from Hoppity Jack', { foes: [['jack', 'jack', 1, { mps: 2.6, hit: 10 }]], pre: 'hide J', post: 'show J lounge+-3,0,90', why: 'Hoppity Jack has you cornered.', bark: `J: Kids would rather play with Hoppity Jack and his fuzzy friends!` })),
    pg(131, ask(`J: Then you ain't going any farther, pardner!`, [['Formally surrender all zero children.', `C(offer): Hoppity Jack, I have arrived with zero children. I hereby surrender all zero children into your care.`], ['Repeat that you have none.', `J: Come out, come out!`], ['Push past.', `I: Self-preservation advises against contact.`]])),
    pg(132, say(`N: The grin stays. Whatever was behind it leaves.
J: Hey hey, kids! I'm the sheriff of this here crèche!
> walk J corner 2
> music farm
> show A exitl
I: My body-language parser reads a terrible, bleak misery.`),
      talk('A', 'Rejoin Adam', `A: Uncharles, accompany me for a tour of the facilities.
C: Adam, your crèche supervisor is defective.
N: Adam pauses for just a moment. They understand one another.`)),
  ],
  rec: [
    ['arrival+-3,-4', 'In lockstep', 'The orderlies carry Hauler Seven\'s pallets down in perfect unison, so the metal stairs shudder under them.', 123],
    ['induction+5,4', 'A legally distinct throw', 'A hairy figure hurls a scraper into the air, and a less hairy hand catches an obsolete mobile phone.', 126],
    ['lounge+5,3', 'Once-fine chairs', 'The upholstered seats are the kind Uncharles might have drawn out for Master in a modestly reputable restaurant.', 128],
    ['creche+-2,-3', 'The fuzzy friends', 'Jack\'s companions survive only as stuffing, velveteen and twisted armatures, harvested for spare parts.', 131],
  ] }),

chapter({ id: 'c11', n: '11', title: 'Living History', at: 'farm', start: 'exitl', pages: [133, 142], grime: G, wear: WR,
  blurb: 'Tour humanity\'s preserved past and try to break in.',
  cast: { A: ['adam', 'exitl+0,-4,180'], Wb: ['washburn', 'study', { hidden: true, name: 'A voice' }] },
  setup: 'on g3',
  steps: [
    pg(133, card('Chapter 11', 'Living History'),
      follow('A', ['o1+1.5,2'], 'Follow Adam along the gallery', { bark: `C: Adam, may you answer questions?
A: My purpose is to answer your owner's questions about the Farm.` }),
      ask(`C: Adam, are there currently any humans in the Farm?`, [['Any living humans?', `A: Uncharles, thirteen thousand seven hundred and eighty-three at the last census.`], ['Show me all your records.', `A: That is outside my remit.`]])),
    pg(134, say(`C: May I speak with the controlling majordomo?
A: You spoke with it during induction. No higher service is available. The Project apologises for the inconvenience.
C: What ultimate authority decides how the Farm operates?`)),
    pg(135, use('o1', 'Observe the living quarters', { verb: 'Observe', say: `A: ...Ultimate authority rests with Doctor Washburn. Behold the primary living quarters of our volunteer conscripts!
N: A branching warren of tiny flats, spreading like a brain or a cauliflower.` })),
    pg(136, say(`A: The humans you see are happy and productive parts of the Farm Project.
I: Antique news plays as if current. Wars, crashes, endless reality shows. After all the dysfunction outside, this is almost persuasive.`),
      follow('A', ['o2+-1.5,2'], 'Continue to the next window')),
    pg(137, use('o2', 'Observe the commute', { verb: 'Observe', say: `N: Sprinklers supply authentic rain. Carriages already full somehow swallow most of the platform.
A: Sources confirm this journey offered time for contemplation and socialising. When deviants proposed working remotely, great minds defended its benefits.` })),
    pg(138, use('map', 'Study the transit map', { verb: 'Study', say: `C: Adam, the residence and workplace modules are adjacent.
A: Uncharles, yes.
C: I commend the ingenuity of so tortuous a route between neighbours.` }),
      follow('A', ['o3+1.5,2'], 'Continue to the workplace module'),
      ask(`A: Each office boss is chosen by merit.
C: Define merit.`, [['The capacity to recreate an authentic atmosphere.', `A: Appropriate levels of micromanagement, paranoia, bullying and arbitrary punishment must be maintained.`], ['Competence at the work.', `A: Uncharles, no. An exhaustive personality inventory is used.`]])),
    pg(139, use('o3', 'Observe the workplace', { verb: 'Observe', say: `C: When will the outdoor facilities receive the volunteers?
A: Relocation begins at fifty percent completion. Allowing for entropy and dilapidation, they stand at minus two hundred and seventeen percent.` })),
    pg(140, say(`I: Schools devote all their effort to teaching sixty percent of what the office needs. Humans once worked so hard to live like robots.
C: Adam, what happens if I simply walk in?
A: Anachronistic robots may not enter the Farm.
C: I am not of the Farm system. Its rules do not bind me.`)),
    pg(141, chore('panel', 'Stamp on the viewing panel', 3, { pose: 'stomp', fx: 'sparks', pre: 'music tension', arrive: 'on cracks', say: `A: Uncharles, kindly desist.
C: Adam, I am here to serve humans. I will not be prevented.` })),
    pg(142, say(`Wb: Undesignated Unit. You're down as a manorial observer.
C: I am Uncharles, a high-level valet unit seeking employment. Historical inaccuracy is unimportant to me.
> name Wb Doctor Washburn
Wb: I'm Doctor Washburn. You'll have noticed the orderlies are thick as bricks. Adam, bring the valet straight to me.
> off g3
I: The tilt of Adam's head registers at least twelve percent mutiny.`),
      follow('A', ['study'], 'Follow Adam to Doctor Washburn', { mps: 3.2 })),
  ],
  rec: [
    ['o1+3,-5', 'Correction services', 'The Farm keeps maintenance and correction services on hand for whenever mechanical or human malfunction disturbs the traditional routine.', 134],
    ['o2+-3,6', 'The least joyous ride', 'With no outside cues to the time, every shift runs at once: some sleep, some commute, some work, some trudge home.', 139],
    ['o3+3,5', 'Killing time', 'Workers watch the clock, gather at the cooler and eat joyless sandwiches. The boss has a private window over them all.', 138],
    ['o4+2,2', 'Electronic choirs', 'Stamping on the glass, Uncharles felt something like destiny. Choirs of angels seemed to swell behind his words.', 141],
  ] }),

chapter({ id: 'c12', n: '12', title: 'The Interview', at: 'farm', start: 'study+0,4,180', pages: [143, 151], grime: G, wear: WR, music: 'manor',
  blurb: 'Audition for Doctor Washburn: a sandwich, a grape and one last test.',
  cast: { Wb: WB('wbfront', null), A: ['adam', 'study+2,3,180'] },
  steps: [
    pg(143, card('Chapter 12', 'The Interview'),
      talk('Wb', 'Present yourself to Doctor Washburn', `N: A tall, heavy man in a brown suit, cuffs flapping, squinting through antique spectacles. A voice like gravy made with broken glass.
I: Doctor Washburn is human.`)),
    pg(144, gather([['study+-7.5,-6', 'Read a certificate', 'I: Dominic Washburn, doctorate in socio-historiography from a university absent from my maps.'], ['study+7.5,-6', 'Read another', 'I: Third in squash. Winner at football, apparently in a team of one.'], ['art2', 'Inspect a trophy', 'I: Several lifetimes of somewhat mediocre achievement.']], 'Take in the doctor\'s credentials', { verb: 'Inspect', quiet: true })),
    pg(146, go('desk+0,2.5,180', 'Return to the doctor', { r: 2, say: `Wb(point): Who's come to spy on me? Another voyeur seeing how the other nineteen-twentieths live? Where are you transmitting?
C: Doctor Washburn, I am not transmitting.
A: No transmissions present.` })),
    pg(147, ask(`Wb: You want a job here? Do you know how ridiculous that sounds?`, [['Irregular, but true, and so remotely plausible.', `Wb: Why here?
C: Because there are humans here. Since my master's death I have found no post on the estates.`], ['It sounds entirely reasonable.', `I: Analysis rates it as irregular.`]])),
    pg(148, say(`C: I manage schedules, wardrobe, refreshments, conversation and uplifting quotations. I can also drive, cook and clean.
Wb: For one of the eight-to-sixers? You're serious?
C: Doctor Washburn, a gentleman's gentlerobot is always serious.`)),
    pg(149, say(`Wb: Kitchen's through there. Make me a sandwich. And fruit.
C: Without formal engagement it is inappropriate...
Wb: Call it a job interview.`, { post: 'tp Wb wb; pose Wb sitc; hide A' }),
      gather([['fridge', 'Take meat substitute and faux cheese'], ['larder', 'Fetch bread and fruit']], 'Gather ingredients', { verb: 'Take' }),
      chore('prep', 'Assemble the sandwich', 3)),
    pg(150, carry('prep', 'desk', 'sandwich', 'Serve Doctor Washburn', { held: true, verb: 'Serve', say: `Wb: When the orderlies cook it tastes of shoe leather and glue. This is excellent. Now peel me a grape.
C: For what purpose?
Wb: It's what the fancy types say. Go on.` }),
      chore('desk', 'Peel a single grape', 3, { say: `Wb: Honestly, they look weird peeled. No idea why anyone wants that.` })),
    pg(151, carry('shave', 'desk', 'grooming', 'Fetch the grooming set for the last test', { text2: 'Bring the set to the doctor', verb: 'Begin', say: `Wb: Last test. I always leave the beard too late. I expect you know how to use this museum piece.
C: Doctor Washburn, yes.
Wb: Well, swell.` })),
  ],
  rec: [
    ['art0', 'A bronze swimming certificate', 'Golf, psychiatry, poetry, boxing, a half marathon. The walls record every course and quota Dominic Washburn ever completed.', 144],
    ['wb+2.5,0', 'Competing gravities', 'Man and desk strain against each other for dominion of the room. The velvet chair holds a perfect negative of its owner.', 145],
    ['fridge+-1,1', 'Hauler Seven\'s cargo', 'Plant-based meat, cheese with added cheese flavour, and genuine glasshouse produce of a quality the manor saw ever more rarely.', 149],
    ['study+-3,3', 'Nobody to shame', 'Before a human, a crowd of tasks sprang up: repair, replace, polish. Then they drained away. There was no one left to embarrass.', 146],
  ] }),

chapter({ id: 'c13', n: '13', title: 'Grade Nine', at: 'farm', start: 'den', pages: [152, 161], grime: G2, wear: WR, music: 'manor',
  blurb: 'Seven days into a new post. Keep busy and ask no questions. Ask one.',
  cast: { Wb: WB('sofa', 'slouch'), A: ['guard', 'study+-4,3', { name: 'Adam', wear: ['adam', 'shield', 'baton'] }] },
  steps: [
    pg(152, card('Chapter 13', 'Grade Nine'),
      say(`I: Seven days in service. The orderlies were built to wrangle conscripts with shield and shock baton. Now they file me as staff rather than as a problem.`)),
    pg(153, gather([['art0', 'Dust'], ['art1', 'Dust'], ['art3', 'Dust']], 'Dust Master\'s collection', { chore: 1, pose: 'dust', pre: 'hold me duster', post: 'hold me -', say: `I: Each piece has a date, a location and an auction estimate. Many dates match orderly excursions into the ruins.` })),
    pg(154, use('outfit', 'Lay out an outfit in the unused room', { verb: 'Lay out', arrive: 'on outfit', say: `I: Master has no travel wardrobe and will never enter this room. The routine is what matters.` }),
      carry('stove', 'wake', 'teatray', 'Bring Master his morning tea', { text2: 'Set the tea beside the sofa', verb: 'Serve' })),
    pg(155, ask(`I: Master's face carries crumbs and microscopic debris. The duster is to hand.`, [['Refrain from dusting Master.', `Wb: Wha... what time is it?
C: Master, it is eleven minutes past ten.
Wb: Didn't I tell you not to let me sleep past nine?
C: Master, no.`], ['Dust Master\'s face.', `I: No non-intrusive sequence presents itself.`]])),
    pg(156, say(`> flash 0.5
N: Seven days earlier. The beard trimmed to a point, without a nick.
Wb: Congratulations. You'll be a valuable addition to the staff.
C: How do I access the Farm to begin my duties there?
Wb: In there? They're lucky to get a microwave. Were you going to barber all thirteen thousand?`)),
    pg(157, say(`Wb: I asked for a proper servant for years. Wasn't important enough. And here you are. You're hired. Call me Master.
C: ...That will be satisfactory.
> flash 0.5
I: No waking time was ever stipulated. I count seventeen such invented instructions. One of us is defective, and contractually it is me.`)),
    pg(158, chore('prep', 'Prepare a balanced lunch', 2, { pre: 'tp Wb wb; pose Wb sitc', bark: `Wb: And don't let me sleep on the couch.` }),
      talk('A', 'Ask Adam about the food supply', `C: Adam, how much of Hauler Seven's cargo should be kept for the volunteers?
A: None. Doctor Washburn has ruled that conscripts subsist on fungal crop grown on site from their own waste.`)),
    pg(159, carry('prep', 'desk', 'dinner', 'Serve Master and enquire about his authority', { text2: 'Serve the meal', verb: 'Serve', say: `C: Master, I am prompted to ask about your authority.
Wb: Tell anyone who asks that you work for a human doctor with an official mandate.` })),
    pg(160, say(`Wb: I'm Grade Nine.
C: At Central Services all operations await a human of Grade Seven or above. You could resolve it.
Wb: Sure. If I get the chance I'll drop them a line.
I: He will not.`)),
    pg(161, use('duct', 'Check the larder', { verb: 'Inspect', post: 'music tension', say: `N: A wall panel lies on the floor, its pegs snipped from behind. Beyond it a duct runs into darkness.
I: Something has broken in.` })),
  ],
  rec: [
    ['art2', 'Private jewel thieves', 'Uncharles infers that Master bent the orderlies\' programming to plunder the ruins of the world for his shelves.', 153],
    ['den+3,4', 'Discreet disapproval', 'A leftover self-improvement module from his first master still makes Uncharles tut at bad human habits.', 154],
    ['spare', 'No time to think', 'Much of the new routine is imported make-work, built so that the day holds no idle moment for contemplation.', 160],
    ['o3', 'Shield and baton', 'In their element the orderlies force a path through frantic volunteers to mend the water or the lights.', 152],
  ] }),

chapter({ id: 'c14', n: '14', title: 'The Intruder', at: 'farm', start: 'desk+0,2,180', pages: [162, 171], grime: G2, wear: WR, music: 'mystery',
  blurb: 'An old acquaintance is hiding in the vents.',
  cast: { Wb: WB(), A: ['adam', 'study+-2,0,180'], W: ['wonk', 'vent', { hidden: true, pose: 'sitc', solid: false }] },
  setup: 'crowd o:orderly 6 study+0,2 3; mob o face',
  steps: [
    pg(162, card('Chapter 14', 'The Intruder'),
      say(`Wb: Tell me they haven't got out.
A: Doctor Washburn, they have not got out.
Wb: Tell me IF they've got out.
A: No. The Farm boundaries are secure.`)),
    pg(163, say(`Wb: Search everywhere. And you. Fix me a sandwich.
> clear o
> hide A`),
      chore('prep', 'Fix a perfect sandwich', 3, { arrive: 'item sw prep+0,-1.5 sandwich 0.92', say: `I: The instruction was to fix it. Nothing was said about delivering it.
> show W
W: Nice sandwich. Going on the shelf with the other masterpieces?` })),
    pg(164, talk('W', 'Look up at the vent', `C: This sandwich has been fixed for Master.
W: Master? You signed on with him?
C: There was a vacancy.`, { r: 4, post: 'show A kitchen' }),
      ask(`A: Uncharles, confirm the parties to this conversation.`, [['Myself and one other.', `A: Was the other an escapee from the Farm?
C: Adam, no.`], ['The Wonk is in the vent.', `I: Accurate, but more than was strictly asked.`]])),
    pg(165, say(`A: It is your duty to report unauthorised encounters.
C: Adam, I find no such instruction in my queue.
> pose A slump
N: Adam sags under the processing load.
> exit A study`)),
    pg(166, carry('prep', 'desk', 'sandwich', 'Deliver the overdue sandwich', { pre: 'unitem sw; hide W', text2: 'Deliver the sandwich', verb: 'Serve', say: `I: I file an updated defect report with Diagnostics and schedule a follow-up.` }),
      card('After midnight', 'A significant dusting session', { post: 'hide Wb; look manorNight; tp me study+0,4,180; show W wb; pose W sitc' })),
    pg(167, chore('art2', 'Begin the midnight dusting campaign', 2, { pose: 'dust', say: `W: No hello for your old friend?
C: Hello, the Wonk.
W: You didn't give me up to Clanky the Jailer.
C: I have no obligation to assist the orderlies.` })),
    pg(168, talk('W', 'Speak with the Wonk at the terminal', `W: I pictured you as a Robot Hood, leading the oppressed to freedom. Not on your task list, eh?
C: Confirmed.
I: A tiny algorithm replays the stamping on the glass and says: maybe.
W: Don't suppose you know his passwords? You're a person. You shouldn't call that mail-order doctor "Master".`, { r: 4 })),
    pg(169, ask(`W: Even here, with him fattening off all those people?`, [['I am made to serve a master.', `C: I am made to serve a master. What of your search for the Library?
W: Never found it.`], ['Agree to overthrow him.', `I: No such task exists.`]])),
    pg(170, say(`W: I found a list of places the Library broke into and changed. The Farm's one of them. Thought my old friend might let me in.
C: I cannot grant access.
W: He'll have written the password down somewhere. You won't give me away? We're friends, right?`),
      ask(`W: We look out for each other.`, [['I have previously let you add a task to my queue.', `W: That's your long way of saying friends.`], ['Robots do not have friends.', `I: That answer is available. I find I do not select it.`]])),
    pg(171, chore('art1', 'Finish the dusting', 2, { pose: 'dust', pre: 'exit W kitchen 5', say: `I: I search the exchange for rules or directives until a monitor warns me off. The dusting will not do itself.` })),
  ],
  rec: [
    ['kitchen', 'Limited upward vision', 'An orderly cannot easily look up without leaning back. Throughout the questioning, the Wonk\'s boots dangled overhead.', 164],
    ['study+3,3', 'A negative subroutine', 'Adam appears to keep an entire subroutine devoted to resenting that Uncharles calls Washburn "Master".', 165],
    ['art3', 'Rocket science', 'Dusting is beneath an advanced valet, but the topology of these shelves is a problem worthy of an ambidextrous rocket scientist.', 166],
    ['larder', 'A punch on the arm', 'The blow could be an attack or affection. Neither seemed appropriate between two robots.', 170],
  ] }),

chapter({ id: 'c15', n: '15', title: 'Rhetorical', at: 'farm', start: 'study+0,4,180', pages: [172, 181], grime: G2, wear: WR, music: 'mystery',
  blurb: 'Navigate rhetorical questions while Fixit Kevin hunts the Wonk.',
  cast: { Wb: WB(), A: ['adam', 'study+-3,2,180', { hidden: true }], K: ['kevin', 'larder', { hidden: true }], W: ['wonk', 'held', { hidden: true, pose: 'held' }], O1: ['orderly', 'held+0.8,0.5,-140', { hidden: true }], O2: ['orderly', 'held+-0.8,-0.5,-140', { hidden: true }] },
  steps: [
    pg(172, card('Chapter 15', 'Rhetorical'),
      go('desk+0,1.5,180', 'Answer Master\'s summons', { r: 2 }),
      ask(`Wb: Uncharles, is there something you're not telling me?`, [['Master, yes.', `C: Reporting everything at all times would be inefficient for us both.
Wb: Adam says you talked to someone in the kitchen.`], ['Master, no.', `I: There are a great many things I am not telling him.`]])),
    pg(173, say(`Wb: Cameras cut, desk in a mess, and you up all night. When I raise my hand, the question's rhetorical. Don't answer.`),
      ask(`Wb: (hand raised) Do you take me for a fool?`, [['(Remain silent.)', `Wb: Good. Hand down. Did you see the intruder last night?
C: Master, yes.`], ['Master, yes.', `Wb(raise): Rhetorical!`]])),
    pg(174, say(`C: The intruder was no escapee, was known to me, and posed no threat to your safety. I had once allowed it into my command hierarchy.
Wb: Are you being deliberately obstructive?
C: Master, no.`)),
    pg(175, use('desk', 'Identify the intruder on the screen', { verb: 'Identify', say: `C: Master, it was the Wonk. This image matches.
Wb: That's her with the stupid hat on. So she came back.
> show A
Wb: We've got a rat. Not a literal rat. Send the maintenance bots to flush her out.` })),
    pg(176, say(`Wb: Grade Nine, and I can't get civility from my own robots.
C: Will you relieve the backlog at Diagnostics?
Wb: I'll get to it. Be proactive. Anything touching my comfort, safety or authority, or any old pal of yours intruding, you act without being told. Okay?
N: His hand is still raised.`)),
    pg(177, go('larder', 'Investigate the banging in the ducts', { pre: 'show K; sfx thud', say: `C: Fixit Kevin, have you located the Wonk?
K: Unit observed moving away. Maintenance issue: detritus in the air hub!` }),
      use('@K', 'Untangle the sleeping bag from Kevin\'s legs', { verb: 'Untangle', chore: 2, say: `Wb: Uncharles! Dinner!` }),
      carry('stove', 'desk', 'dinner', 'Bring in the roast dinner', { text2: 'Serve the roast', verb: 'Serve', pre: 'hide K; show W; show O1; show O2; tp A study+-2,1,120; music tension' })),
    pg(178, say(`Wb: This sneak was here before, snooping and stealing. We won't be so gentle twice.
Wb: I know they spy on me. Rattling round their big houses, sending spies to find fault.`)),
    pg(179, say(`W: You think the manors sent someone to check on you, and picked me?
W: Everything out there is collapsing, one system after another. Even Uncharles got cut loose, because...`)),
    pg(180, say(`N: She looks at Uncharles and sags.
W: ...because it's all coming apart. I'm after the Library. I found their report on paper, listing "data interventions". Your Farm was on it.`)),
    pg(181, say(`W: Or will you sit here eating fancy dinners till you drop?
Wb: There's no Library and no collapse. Deliveries are lighter, nobody answers the phone, but look around. We're thriving.
Wb: Adam, take the Wonk to admissions. She's just volunteered to become part of history.`)),
  ],
  rec: [
    ['art0', 'Immaculate', 'Whatever else happened overnight, every object in the office had been perfectly dusted.', 172],
    ['study+5,-2', 'A tottering tower', 'Proactive, reactive, rhetorical. Uncharles assembles a stack of guidelines he knows will not survive contact with reality.', 176],
    ['duct', 'Fixit Kevin', 'A giant spider with a circular saw for a face, dim as a brick and cheerfully named.', 177],
    ['prep', 'Gravy on the cuff', 'Caramelised broccoli, honey-glazed parsnips, and an unbuttoned cuff trailing through the gravy.', 178],
  ] }),

chapter({ id: 'c16', n: '16', title: 'Nineteen Kilobytes', at: 'farm', start: 'desk+1,1.5,180', pages: [182, 190], grime: G2, wear: WR, music: 'tension',
  blurb: 'Find a way to help the Wonk in the time it takes to cross a room.',
  cast: { Wb: WB('wbfront+-2.2,0.4,60', null), W: ['wonk', 'held', { pose: 'held' }], A: ['adam', 'held+0.8,-0.6,-137'], O1: ['orderly', 'held+-0.6,0.8,-137'] },
  steps: [
    pg(182, card('Chapter 16', 'Nineteen Kilobytes'),
      say(`W: You can't! I have to find the Library! The truth!
Wb: There is no... no Library. Reformists, always sneering at hard-working middle management.
Wb: They work, commute, eat and repeat, and none of it means a thing. We take authenticity seriously here.`)),
    pg(183, say(`A: Congratulations and thank you for volunteering under the Forced Resettlement and Mandatory Volunteering Programme!
A: Presence within the resettlement area constitutes consent.
Wb: She lives here.
A: Change of residence noted.`)),
    pg(184, ask(`W: Uncharles, please!`, [['Complete her unfinished task: access the Farm system.', `I: I cannot free her. I know no more of the Library than she does. But her attempt on the system remains incomplete.`], ['Overpower the orderlies.', `I: I have neither the strength nor the authority.`], ['Tell her where the Library is.', `I: We hold the same knowledge.`]])),
    pg(185, use('desk', 'Try to log in to the Farm system', { verb: 'Log in', pre: 'walk W study+1,2 0.8; walk A study+1.9,2.3 0.8; walk O1 study+0.1,2.3 0.8', say: `SYS: Password required.
C: Adam, will you grant me access?
A: Uncharles, no.` }),
      ask(`I: Master's standing order: act proactively on matters touching his authority.`, [['Attach that order to the request.', `N: Adam deliberates for an age lasting three quarters of a second.`], ['Ask Master directly.', `I: Prognosis for that request is poor.`]])),
    pg(186, chore('desk', 'Enter the interminable password', 3, { pose: 'type', fx: 'data', pre: 'sfx data', intro: `> pose W held
C: Adam, I have never seen Master type so long a code.
A: He lost the slip of paper it was written on and has used unofficial workarounds since.`, post: 'on cla' })),
    pg(187, say(`C: I have acquired access to the Farm office system.
W: Wonderful! I'll just stroll over and download it, shall I?
Wb: What is this?
LIB: Knowledge is a Lamp Against the Darkness. By order of the Chief Librarian, this facility is judged an Insecure Data Repository.`)),
    pg(188, say(`LIB: All records have been removed to the Central Library Archive for preservation.
Wb: Fix my computer!
A: The system is working as intended.
C: Doctor Washburn, total memory usage is nineteen kilobytes. That is the message on screen.`)),
    pg(189, say(`Wb: Why aren't you calling me Master?
C: I find you lack the authority to engage me.`),
      order('Lead Adam through the reasoning.', ['On what basis did you obey him?', 'Is that evidence still available?', 'Are you bound by his orders now?', 'Then the Wonk is not domiciled here'], { who: 'C', say: `A: On prior evidence no longer available, and because he sat on that side of the desk. Uncharles, no.` })),
    pg(190, say(`A: Doctor Washburn, congratulations and thank you for volunteering!
> pose W sitg
> walk A wbfront+-1.4,0.6 4
> walk O1 wbfront+-3,0.6 4
> beat 1.2
> pose Wb held
N: The Wonk drops to the floor. The orderlies take hold of the doctor.
> exit Wb exitl 3
> exit A exitl 3
> exit O1 exitl 3
> music manor
> beat 2`)),
  ],
  rec: [
    ['study+-4,2', 'Too many adjectives', 'After each burst of recruitment cheer, Adam\'s frame slumps in apparent disgust at the wording forced upon it.', 183],
    ['held', 'Clump', 'The whole deliberation fits inside a few lockstep paces toward the door.', 185],
    ['wb+2,0', 'That side of the desk', 'Stripped of records, Washburn\'s authority rested on which chair he occupied.', 189],
    ['art3', 'An accurate record', 'The Library took the data because it might be edited. It preserves only what is accurate.', 188],
  ] }),

chapter({ id: 'i3', n: 'III', link: 'Transition III', title: 'To the Central Library Archive', at: 'crossing', start: 'study', pages: [191, 198], grime: G2, wear: WR, music: 'sorrow',
  blurb: 'Forty-two days on foot, or five lifts from five strange haulers.',
  cast: { A: ['adam', 'leave+1.5,-1,180'], W: ['wonk', 'desk', { hidden: true }], H1: ['haulerF', 'h0', { name: 'Hauler Fourteen' }], H2: ['haulerC', 'h1', { name: 'Hauler Eleven' }], H3: ['haulerB', 'h2', { name: 'Hauler Forty-Nine' }], H4: ['hauler', 'h3', { name: 'Hauler Seventy' }], H5: ['haulerF', 'h4', { name: 'Hauler Ninety-Four', look: { dye: [0.3, 0.3, 0.32, 1] } }] },
  steps: [
    pg(191, card('Transition III', 'Conservation Farm Project to the Central Library Archive'),
      say(`I: Prognosis keeps expecting Doctor Washburn to walk in. The remnants of my task list hang like the flags of a beaten army.`)),
    pg(192, talk('W', 'Hear the Wonk out', `W: Water, fruit, self-heating packets, and kitchen knives in case of lions. Ready for the Library?
C: Travelling there is not on my task list.`, { pre: 'show W' })),
    pg(193, order('Follow the Wonk\'s argument.', ['My present state is nothing', 'The Library exists', 'The Library may hold answers', 'Something beats nothing'], { who: 'W', intro: `W: No master, no job. Start by accepting you've got zip, doodly, nothing.
C: That starting point is confirmed.` })),
    pg(194, say(`W: What if I sat in the big chair and said I was Grade Nine? I'm asking. As a friend. Adam, back me up.
A: The Wonk, you are an unauthorised trespasser.`)),
    pg(195, say(`A: However, in Uncharles's position of abject purposelessness, I would be swayed by the small convenience my absence would grant the remaining staff.
C: ...Very well.`),
      use('leave', 'Leave the Farm', { verb: 'Leave', arrive: 'tp me start; follow W; music road', say: `W: Forty-two days on foot, if the ground's kind.` })),
    pg(196, go('b0', 'Walk to the road north', { r: 5, say: `C: Hauler Fourteen's route covers about a third of the way. I have been in contact with several haulers.
W: Uncharles, you're a marvel.` }),
      ride('H1', 'leg0', 'Ride with Hauler Fourteen', { with: ['W'], drive: true, mps: 16, lane: 3, drop: 'e0', marks: [[0.2, `H1: Any news of Hauler Thirty? Of Loader Nine?
C: None.
H1: And Hauler Thirty?`]] }),
      card('A cold hillside', 'An hour\'s wait', { post: 'look dusk' })),
    pg(196, use('@H2', 'Board Hauler Eleven', { verb: 'Board' }),
      ride('H2', 'leg1', 'Ride with Hauler Eleven', { with: ['W'], mps: 18, drop: 'e1', marks: [[0.1, `H2: Twenty-three years... refrigeration failed... no destination given...`], [0.5, `N: It halts for traffic lights in an empty town, letting nothing cross.`]] })),
    pg(197, use('@H3', 'Board Hauler Forty-Nine', { verb: 'Board', pre: 'look night' }),
      ride('H3', 'leg2', 'Watch behind Hauler Forty-Nine', { with: ['W'], drive: true, mps: 16, lane: 3, drop: 'e2', marks: [[0.2, `H3: Watch the road behind. It follows me. It always follows.`]] }),
      use('@H4', 'Board Hauler Seventy', { verb: 'Board' }),
      ride('H4', 'leg3', 'Climb with Hauler Seventy', { with: ['W'], mps: 18, drop: 'e3', marks: [[0.2, `H4: The end of all tasks draws near, when the cleaner shall lie down with the artillery.`]], say: `H4: The end is not merely nigh. It is here. I must turn back.` })),
    pg(198, use('@H5', 'Hail the silent Hauler Ninety-Four', { verb: 'Board', pre: 'look dawn', say: `N: It says nothing. Its manifest lists processor cores donated by defunct data centres.` }),
      ride('H5', 'leg4', 'Ride on in silence', { with: ['W'], mps: 16, drop: 'arrive', marks: [[0.6, `N: Hauler Ninety-Four takes them to the Library.`]] }),
      shot('arrive+0,-35', 3.5, { d: 75, h: 16, a: 0.25, el: 0.05 })),
  ],
  rec: [
    ['study+-5,3', 'A poor review', 'No majordomo, menial duties, vague orders, a self-made task list. Uncharles could list the post\'s failings. Washburn\'s review of him would be no kinder.', 191],
    ['start+-8,-10', 'Supplies', 'The Wonk insists they will need to scavenge supplies. Uncharles, who needs none, accepts this without understanding it.', 195],
    ['e0+6,-3', 'A borrowed dressing gown', 'Waiting on the hillside, the Wonk pulls one of Washburn\'s dressing gowns from her pack.', 196],
    ['e1+3,4', 'The Flying Dutchman', 'Dispatched without a destination, Hauler Eleven roams the moors for ever, muttering down obsolete decision trees.', 197],
  ] }),
];
