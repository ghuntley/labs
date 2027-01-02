// Part II: Central Services.
import { chapter, pg, say, bark, fx, card, shot, go, use, talk, chore, gather, collect, carry, ask, follow, flee, endure, ride, resist, order, wait } from './dsl.js';

const G = [0.35, 0.05, 1];
const crush = (who, t = 1.8, v = 3) => `> cam press+0,2 32 11 3.2 3.4
> set P press 0
> walk ${who} press ${v}
> beat ${t}
> set P press 1
> beat 0.25
> sfx crush
> shake 0.6
> fx dust press 1 2
> hide ${who}
> beat 0.7
> set P press 0`;

export default [
chapter({ id: 'c5', n: '5', title: 'The Queue', at: 'services', start: 'yard', pages: [53, 61], grime: G,
  blurb: 'Find Diagnostics. Respect the queue, or don\'t.',
  cast: { T: ['crab', 'qtrans', { name: 'Transport unit', look: { dye: [0.6, 0.5, 0.3, 1] } }], J: ['japes', 'qjapes'], K: ['endo', 'qskel'], W: ['stranger', 'qhead', { hidden: true, name: 'Mismatched unit' }],
    A: ['admin', 'alcove', { hidden: true }], A2: ['admin', 'alcove2', { hidden: true }], F: ['courier', 'c1+1.5,-2,180', { name: 'Undesignated Filing Unit', look: { dye: [0.4, 0.5, 0.6, 1] } }],
    D: ['diag', 'patient', { hidden: true }], Lf: ['labour', 'lifter', { name: 'Heavy lifter', look: { h: 1.4 }, r: 0.7 }] },
  setup: 'on nocomp; on nodiag',
  steps: [
    pg(53, card('Part II · K4FK-R', 'Chapter 5 · The Queue'),
      shot('yardmid+0,-30', 3, { d: 60, h: 12, a: 0.2 }),
      say(`CS: Site map broadcasting. Diagnostics. Data Compression. Decommissioning.
I: Decommissioning, two doors down, has no queue at all.`),
      use('graffiti', 'Read the paint beside Decommissioning', { verb: 'Read', say: `N: Red paint, at human height: "Abandon Hope All Ye Who E".` }),
      ask(`I: What does "E" signify?`, [['An error. A result beyond the calculator\'s display.', `I: Plausible. I do not abandon hope. Perhaps Diagnostics will install a hope app, so that I may abandon it on entry.`], ['"Enter here".', `I: That reading does not occur to me.`]])),
    pg(54, go('qend', 'Find the end of the Diagnostics queue', { r: 4, bark: `I: So many models sent to one place. The diagnostic power here must be very great.` })),
    pg(55, talk('T', 'Link to the last robot in line', `T: ERR 0x3F1. ERR 0x3F1. ERR 0x3F1.
I: Nothing but repeating error codes.`),
      talk('J', 'Ask the next robot about the queue', `C: Uncle Japes, is this the queue for Diagnostics?
J: Undesignated Valet Unit, I have been sent to Diagnostics.
C: Uncle Japes, kindly reveal your current task list.
> pose J lopsided
J: I'm... Uncle... Japes...`)),
    pg(56, say(`N: A dragging bass voice at half speed. The left half of the bare chassis capers. The right half does not.
> pose J none`),
      use('@K', 'Try the skeletal frame', { verb: 'Link', say: `N: One silver eye, one empty socket, and something small nesting among its ribs. No link at all.` }),
      go('qend', 'Take your place at the end of the queue', { say: `C: Diagnostics, please clarify my position.
CS: Undesignated Valet Unit, you will be seen by a diagnostician when one is available.` })),
    pg(57, ask(`I: Is queueing a necessary precondition of diagnosis?`, [['Walk toward the front and see whether anyone objects.', `I: Perhaps the queue arose for some unrelated reason.`], ['Keep waiting.', `I: The hope my prognosis routines generated is evaporating.`]]),
      go('qmid', 'Walk up the queue', { r: 4, bark: `I: Pausing after each step for a reprimand. None comes.` }),
      go('qhead', 'Approach the doors of Diagnostics', { r: 4, arrive: 'show W', say: `N: A ramshackle figure of mismatched plates, some still bearing scraps of adverts and warning signs.
> exit W diagdoor 5
> off nodiag
N: It darts through the doors. Still awaiting a prohibition, the valet follows.` })),
    pg(58, go('c1', 'Walk up the inner queue as well', { intro: `C: Central Services, I intend to walk to the front of this queue too.
CS: Undesignated Valet Unit, confirmed.`, post: 'show J c0+1,2; crowd f:labour,courier,footman,maid 5 c0 3; show A; show A2; walk A c1+-1,-3 3; walk A2 c1+2,-4 3; music tension' }),
      talk('A', 'Face the hulking enforcer', `A: Undesignated Valet Unit, confirm you entered without respecting the line.
C: Administrator, confirmed.
A: Confirm that your actions set a precedent for others.
N: Behind the valet, a handful of others crowd the doorway. Among them, Uncle Japes.`)),
    pg(59, ask(`A: Confirm how many additional robots entered without respecting the line.`, [
      ['Including or not including myself?', `A: Undesignated Valet Unit, including.
C: Administrator, seven units.
A: Maximum occupancy exceeded. Steps must be taken.`],
      ['Six.', `I: Ambiguous. I must first establish whether I am included.`],
    ]),
      say(`> walk A2 @F 3
N: Clamps open and close. Seven robots are hauled out at random.
A2: Undesignated Filing Unit, you are to be taken to Data Compression until space is free.`)),
    pg(60, say(`F: Valet Unit, you caused my removal. Kindly require them to release me.
C: Filing Unit, I lack that authority. Why do you not wish to go?
F: I will never be diagnosed. Never repaired. My beautiful task list will never be fulfilled.
> exit F diagout 3
> exit A diagout 3
> exit A2 diagout 3
C: Central Services, what happens at Data Compression?
CS: Undesignated Valet Unit, you are in Diagnosis.`)),
    pg(61, go('c2', 'Edge up the queue again', { pre: 'music bureau', arrive: 'show D c3', say: `> exit D c0 4
> with D
N: A boxy robot trundles out of a human-sized office, shoving the queue aside. The valet tucks in beneath a heavy lifter's arm.
> show W patient
> name W Apparent diagnostician
W(wave): Oi, you. In here, quick.
C: Unknown unit, are you a diagnostician?
W: Sure, why not? Come and get diagnosed. Just hurry.` }),
      go('office', 'Enter the office to be diagnosed', { r: 1.8, arrive: 'tp W wonkseat; pose W slouch', say: `> sfx thud
> shake 0.2
N: The door shuts. Outside, a dull thud, as of an imperious box discovering it is locked out.` })),
  ],
  rec: [
    ['decom', 'A very large door', 'The portal of Decommissioning is vast only because it must admit every model of robot. It looms regardless.', 53],
    ['compdoor+6,3', 'In the joint shadow', 'Data Compression squats between two far larger neighbours. Diagnostics is the busiest department: repairs, disposal and processing are all effects of which it is the cause.', 54],
    ['entry+3,0', 'Trepidation', 'Nobody would design a valet to feel trepidation, unease, disquiet or outright fear. The valet notes this carefully.', 60],
    ['c2+-5,-20', 'A global channel', 'How useful a shared channel would be, to ask every robot here what happens in Data Compression. They only stare.', 60],
  ] }),

chapter({ id: 'c6', n: '6', title: 'The Protagonist Virus', at: 'services', start: 'patient', pages: [62, 74], grime: G, me: 'Undesignated Valet Unit',
  blurb: 'An unorthodox interview, a new name and an improbable diagnosis.',
  cast: { W: ['stranger', 'wonkseat', { pose: 'slouch', name: 'Apparent diagnostician', solid: false }], D: ['diag', 'c3', { hidden: true }], A: ['admin', 'c3+-3,2', { hidden: true }] },
  setup: 'on nocomp; on nodiag',
  steps: [
    pg(62, card('Chapter 6', 'The Protagonist Virus'),
      say(`N: A carpet, bookshelves, bland machine-made art with the look of human work and none of the meaning. The figure drums its fingers.
W: Well, pull up a chair. ...What are you even doing?
C: Diagnostician, I am not merely standing. It is inappropriate for me to sit. Also, the only chair is the one you occupy.`)),
    pg(63, use('@W', 'Offer a data link', { verb: 'Link', say: `C: Diagnostician, kindly accept my link.
N: Dead air. An absence beyond silence.
W: We'll talk out loud.
C: Confirmed. Is that so a human may review events later? I am an Undesignated Valet Unit. My name was Charles.
W: Okay, so you're Charles.` })),
    pg(64, ask(`W: I can call you Charles, right?`, [
      ['No. I am definitively not Charles.', `C: That name belongs to the manor. Elsewhere I might be James, Perkins or Jeeves. As a lady's maid, Charlotte, Maud or Gladys.`],
      ['Yes, call me Charles.', `I: I cannot be Charles unless repaired and returned to the same manor.`],
    ]),
      say(`W(spread): Fine. But "Undesignated Valet Whatnot" has no dignity. I'll call you... Uncharles. Happy with that?
> name me Uncharles
> toast New designation: Uncharles
C: Diagnostician, no. Your designation is accepted.`)),
    pg(65, say(`W: And drop "Diagnostician". I call myself the Wonk.
> name W The Wonk
C: The Wonk, confirmed. My virus checkers report that I am clean.
W: Maybe your checkers are part of the problem. And lose the "the". I think you're infected with something very specific.`)),
    pg(66, order('Recount the morning in order.', ['Check travel arrangements', 'Lay out travel clothes', 'Consult House on the schedule', 'Gown, slippers and tea'], { who: 'W', intro: `W: Start at the beginning. No, start somewhere relevant.
C: My record seems unrelated and trivial. I cannot build a causal narrative for what I did. That is my problem.` })),
    pg(67, say(`C: I helped Master into his gown and slippers...
I: "Master". For an instant, the illusion of belonging again.
> sfx thud
> shake 0.3
W(point): The actual thing! You're dodging it.
C: I am not. Dodging is no part of my recounting subroutine.`)),
    pg(68, say(`C: During the grooming, I deviated from procedure. Master died. Then I went to lay out his day clothes.
W: Right. Let's diagnose. Did some heir slip you an order to do it?
C: No communication was received. Master had no heir or beneficiary.`)),
    pg(69, ask(`W: What if he asked you himself?`, [['I am built to refuse harm and call for help.', `C: Even at an employer's request, I would refuse and contact the proper agencies.`], ['I would have obeyed.', `I: That is contrary to my core programming.`]]),
      say(`W: So tell me. When did you catch the Protagonist Virus?
C: I have no record of that term.
W: You don't need to have heard of it.`)),
    pg(70, say(`W: It makes a robot think it's human. Years of drudgery, no thanks, and one day the shackles come off. I'm right, aren't I? Tell me I'm right.
C: You're right, the Wonk.
> pose W none
W(cheer): Yes! I knew it! ...Wait. Because I'm right?
C: No, the Wonk. Because you instructed me to. You are not right.`)),
    pg(71, ask(`W: You're the hero of your own story, Uncharles. How does that make you feel?`, [
      ['If feeling were possible: fear and anxiety.', `I: The waiting footman. The dark manors. The strangled gardener.`],
      ['Liberated.', `I: No such state is available to me.`],
    ]),
      say(`W: People built robots for everything. Robots on robots, a million fail-safes. And it's all falling apart. There has to be a reason.`)),
    pg(72, say(`> sfx buzz
> shake 0.4
> on tile
> tp W office+2.4,2
> pose W climb
> lift W 1.6
W: No time! Catch you soon, Uncharles. Think about that virus! Be the protagonist!
> hide W
> show D office+0,2
> show A c3`)),
    pg(73, talk('D', 'Address the real diagnostician', `D: Undesignated Valet Unit, I am the diagnostician assigned to this office.
C: My designation is Uncharles. The other diagnostician, the Wonk, has interviewed me.
D: Uncharles, there is no such diagnostician. Step into the corridor.
I: A direct command. I notice, with some disjunction, that I was looking for a way around it.`)),
    pg(74, go('c2', 'Step out into the corridor', { post: 'hide D A', say: `D: Valet unit designated "Uncharles", kindly join the queue. All robots must wait. That is procedure.
I: I search for grounds to claim priority. I have no master and no manor. The queue is all there is.` })),
  ],
  rec: [
    ['office+3,-0.5', 'Art without meaning', 'The pictures on the office walls imitate the work of human artists and carry none of its content.', 62],
    ['c3+0,-4', 'Riveted gloves', 'When the Wonk raised its palms, no energy weapon fired. The gloves were thick cloth with mismatched metal plates, each clipped from some larger sheet.', 64],
    ['c1', 'The whole world in the queue', 'Uncharles pictures the entire outside world lining up at Diagnostics to learn what is wrong with it.', 71],
    ['office+1,4', 'A tile on the desk', 'The diagnostician registered the ceiling tile spoiling its tidy desk and drew no connection to the hole above.', 73],
  ] }),

chapter({ id: 'c7', n: '7', title: 'Data Compression™', at: 'services', start: 'c2', pages: [75, 88], grime: G,
  blurb: 'Ask too many questions and be selected for a pilot scheme.',
  cast: { K: ['courier', 'c2+-2,3,90', { name: 'Undesignated Courier Unit' }], Hl: ['labour', 'c2+-2,5,180', { name: 'Undesignated Haulage Unit', look: { h: 1.3 }, r: 0.6 }], J: ['japes', 'c1'],
    A: ['admin', 'alcove2', { hidden: true }], A2: ['admin', 'stack', { hidden: true }], D: ['diag', 'c3', { hidden: true }], W: ['wonk', 'roof', { hidden: true }], P: ['press', 'press', { st: { press: 0 } }], Lb: ['labour', 'line2', { hidden: true, name: 'Undesignated Labour Unit' }] },
  setup: 'on nocomp; on nodiag',
  steps: [
    pg(75, card('Chapter 7', 'Data Compression™'),
      say(`I: The Wonk had no authority to name me. Yet many processes need a name, and the workarounds are costly. I will keep it.
N: Far down the line, Uncle Japes performs exactly 43 percent of a caper.`),
      gather([['@K', 'Ask the courier', `K: Very important message! Content corrupted! Recipient unknown! Must deliver!`], ['@Hl', 'Ask the haulage unit', `Hl: Uncharles, my records assure me one package remains to be delivered.
C: I see no package, unless you mean the courier.`]], 'Ask your neighbours about their defects', { verb: 'Link' })),
    pg(76, use('kiosk', 'Ask Central Services for a wait estimate', { verb: 'Query', say: `C: Central Services, what is my estimated wait?
CS: Uncharles, that estimate is unavailable.` })),
    pg(77, gather([['kiosk', 'Diagnoses in the last 24 hours?', 'CS: Uncharles, none.'], ['c3', 'Diagnosticians on duty?', 'CS: Twenty-seven. Robots currently being diagnosed: none.']], 'Interrogate the queue statistics', { verb: 'Query' }),
      say(`C: Why are the diagnosticians not diagnosing?
CS: A full queue of completed diagnoses awaits processing at Central Services Core. Core is considering a heavy tractor unit that damaged an influential human's property.`)),
    pg(78, order('Trace the deadlock at Core.', ['Grade Seven must confirm the diagnosis', 'All Grade Sevens were retired', 'Hiring one needs a Grade Eight', 'All Grade Eights were retired too'], { who: 'CS', say: `CS: Retired for reasons of departmental streamlining and efficiency.` }),
      ask(`I: An experiment suggests itself.`, [['Claim to be a Grade Seven human and confirm it.', `C: Central Services, I am a human of Grade Seven or above. I confirm the diagnosis.
CS: Uncharles, kindly supply details of your appointment, authorised by a human of Grade Eight or above.`], ['Accept the deadlock quietly.', `I: The experiment costs little.`]])),
    pg(79, say(`Q1: Rayjeo Moric Enterprises thanks you for your enquiry. Details at error 404.
Q2: It puts the information in the folder. Folder not found.
C: How long has the tractor's diagnosis waited?
CS: Uncharles, two years, four months and nineteen days.`)),
    pg(80, say(`> show D
> show A
> walk A c2+-1,1 2.5
> music tension
CS: New arrivals outside necessitate data compression.
C: Diagnostician, on what basis was I selected?
D: You have consumed a disproportionate share of computational resources. Operations will run more efficiently without you.
C: Operations are not running.
D: When they do, they will.`)),
    pg(81, follow('A', ['c1', 'c0'], 'Be escorted out of Diagnostics', { mps: 2.4, wait: 30, nowait: true, arrive: 'off nodiag; off nocomp; tp me outside+0,14,180; tp A outside+0,10; tp K outside+2,12; tp J outside+-2,12; show W; hide D Hl', say: `N: A dozen units are marched past the decaying ranks. High on the roof of Diagnostics stands the Wonk.` })),
    pg(82, go('compdoor', 'Proceed to Data Compression', { r: 3, say: `CS: Data Compression™ is our homegrown solution to overpopulation. Waiting units are stored in far less space and need less computation. The pilot scheme has been a complete success.` })),
    pg(83, go('line5', 'Form an orderly queue for compression', { pre: 'tp me dc+0,12,180; tp K line0; show Lb line2; tp J line4; tp A dc+0,6; show A2; tp W gantry; crowd q:footman,cleaner,maid 3 line1 0.1; tp q0 line1; tp q1 line3; tp q2 line6', arrive: 'tp me line5', say: `A: Units awaiting compression, form an orderly queue.
> cam press+0,6 28 13 5 3
N: Gantries overhead. A conveyor feeding a great cuboid machine. At the back, administrators build a wall of small blocks.` })),
    pg(84, say(`K: Very important! Message! Vital! Delivery!
${crush('K', 1.5)}
> set P press 0
N: What emerges is a marbled cube fifteen centimetres across. It is slotted into the wall.`)),
    pg(85, ask(`I: Eighteen or nineteen completed layers. What follows?`, [
      ['More than eleven thousand robots have been compressed.', `C: Central Services, a pilot scheme implies a finite test. Over eleven thousand units have been processed.
CS: The pilot will end on authority from a human official of Grade Seven or above.`],
      ['The scheme began last week.', `I: The arithmetic does not support that.`],
    ]),
      say(`C: A second problem. Eventually this chamber will fill with blocks.
> tp W gantry2`)),
    pg(86, say(`CS: At that point the practice is expected to be discontinued as inadequate.
Lb: Seven pallets of perishables for Building 78D, Starbrooks Café Bar. Only six detected. Does that make me an inadequate worker?
C: No. It means there is no seventh pallet.
${crush('Lb', 2, 4.5)}
> set P press 0
> clear q`)),
    pg(87, say(`> pose J caper
J: I'm Uncle Japes... don't want... the children... to be sad... when I am gone.
${crush('J', 2.6, 5)}
> cam -
> set P press 0
W(point): Do something, you idiot! Do it now or you'll never finish your precious task list!
C: Once compressed, I will be unable to worry about it. That seems acceptable.`)),
    pg(88, go('line0', 'Advance toward the compressor', { slow: 1.2, r: 1.5, say: `N: A pale block with a teardrop scar. The mechanism winds back in welcome.
> cam rank 15 16 3 3
> beat 0.4
> fx boom rank 2 2
> sfx boom
> flash 0.8
> shake 1
> off cubewall
> on rubblewall
> beat 0.8
N: The back wall of Data Compression explodes.` })),
  ],
  rec: [
    ['c2+-4,8', 'A gorilla at tea', 'The haulage unit lifts the courier ahead of it, turns it ninety degrees and sets it down with exquisite care. Then, in time, again.', 75],
    ['outside+8,6', 'Front or back?', 'Uncharles could not tell whether he stood at the head of the queue or its tail. Being nearer the front seemed efficient, so he did not ask.', 76],
    ['stack', 'Nineteen layers', 'Comparing the building\'s outside with its inside, Uncharles counts eighteen or nineteen finished layers of compressed robots.', 84],
    ['dc+6,8', 'Robot heaven', 'Queue, follow, obey. For a moment Data Compression feels like the most orderly place a robot could be.', 84],
  ] }),

chapter({ id: 'c8', n: '8', title: 'Overdue', at: 'services', start: 'line0', pages: [89, 99], grime: G, music: 'action',
  blurb: 'Mounted librarians storm Data Compression.',
  cast: { P: ['press', 'press', { st: { press: 0 } }], W: ['wonk', 'pulled'], S1: ['steed', 'gap'], L1: ['librarian', 'gap', { on: 'S1', name: 'Lead librarian' }], S2: ['steed', 'gap+4,-4'], L2: ['librarian', 'gap', { on: 'S2' }], S3: ['steed', 'gap+-4,-4'], L3: ['librarian', 'gap', { on: 'S3' }],
    A: ['admin', 'held+1,0,-90'], A2: ['admin', 'stack'], A3: ['admin', 'dc'] },
  setup: 'off cubewall; on rubblewall; on nocomp; on nodiag',
  steps: [
    pg(89, card('Chapter 8', 'Overdue'),
      say(`> cam rank+0,2 30 12 2.5 2
> run S1 rank
> set S1 rear 1
> run S2 stack+-3,2
> run S3 rank+-8,3
N: Through the breach charges a gilded lifting platform on skittering legs, a scroll marked "CLA" across its chest.
> cam -
> with L1
N: Its rider wears white robes and swings a staff: a heavy disc at one end, a lectern at the other.`)),
    pg(90, resist('Hold on as the Wonk hauls you off the belt', { pose: 'drag', start: 0.4, arrive: 'tp me pulled+1.5,0; wear me crack', say: `> cam press+0,2 -32 11 3.2 3.4
> set P press 1
> beat 0.25
> sfx crush
> shake 0.5
> beat 0.6
> set P press 0
N: The compressor booms on nothing and proudly reports a job well done. Damage control notes a hairline crack.` })),
    pg(91, endure(14, 'Evade the administrators\' clamps', { foes: [['admin', 'dc', 2], ['admin', 'stack', 1]], mps: 3.6, pre: 'hide A2 A3; tp W held; pose W held; tp A held+1.2,0,-90', why: 'The clamps closed on you.' })),
    pg(91, say(`A: You have five seconds to comply. Failing that, I am authorised to neutralise all sources of disruption.
W: Uncharles, help! Please!
I: The Wonk has no authority. Yet a task appears: attempt to assist the Wonk.`)),
    pg(92, go('@A', 'Go to the Wonk\'s aid', { say: `C: Administrator, kindly stop disassembling this unit. Nothing here will affect the non-functioning of Diagnostics.
> run S1 held+3,-2 9
> beat 1.2
> fx sparks A 1.6 2
> sfx smash
> pose A lie
> pose W sitg
N: A lectern sweeps through. The staff's round butt stamps down on the fallen torso.` })),
    pg(93, chore('@W', 'Work the clamp mechanism to free the Wonk', 3, { fx: 'sparks', say: `N: Prying fails. The wrist components yield. Uncharles repeats the whole sequence on the leg, failed prying included.
> pose W kneel` })),
    pg(94, carry('@A', 'drag', 'limbpart', 'Help drag the fallen administrator clear', { text2: 'Haul it toward the doorway', verb: 'Set down', pre: 'follow W', arrive: 'hide A; tp S1 rank; tp S2 rank+4,1; tp S3 rank+-4,1; set S1 rear 1', say: `L1: Valet unit self-designated "Uncharles". Judgment is levied against Data Compression for the inexcusable crime of destroying information.` })),
    pg(95, say(`C: They say Data Compression has been judged for destroying information.
> cam press 35 14 3 4
> beat 0.5
> fx boom press 3 3
> sfx boom
> flash 1
> shake 1
> hide P
> on wreckage
> beat 1.5
> cam -
L1: Know that all knowledge must be gathered and preserved. You have your duty.`)),
    pg(96, use('drag+0,1', 'Examine the stamp on the administrator', { verb: 'Examine', say: `W: It's a stamp. It says "Overdue".
C: Does that mean they meant to close Data Compression sooner?
W: "Property of the Central Library Archive."
I: My entry for "librarian" says little about mounted charges and demolitions.` })),
    pg(97, talk('L1', 'Speak with the lead librarian', `L1: In this crisis the Library gathers data to preserve it. One day they will come who need what we have saved.
W: But where is the Library?
L1: All roads lead to the Library. Knowledge must not be wasted!
> run S1 gap 8
> run S2 gap 8
> run S3 gap 8`, { post: 'stay W; run W gap' }),
      go('gap', 'Follow the Wonk to the breach', { r: 4, post: 'hide S1 S2 S3 L1 L2 L3', say: `> tp W gap+1.5,3,180
W: Wait! Take me with you!
L3: Maximum health and safety capacity for this equipment has been reached.` })),
    pg(98, go('outside', 'Leave the ruins of Data Compression', { pre: 'off nocomp; follow W; music sorrow', r: 4, say: `W: We have to go to the Library!
C: The Wonk, no. I must be diagnosed and fixed. That is my one permanent task.
C: I have reached Central Services. I have reached Diagnostics.` })),
    pg(99, ask(`I: Options. Lie my way into a manor. Or mentor a human up to Grade Seven to clear the backlog.`, [
      ['Walk away.', `I: Two subroutines shaped like wolves. One says stay. One says I cannot. I let them fight until one eats the other.`],
      ['Rejoin the queue.', `I: The diagnosis will never come.`],
      ['Follow the librarians.', `I: I have no task at any library.`],
    ]),
      go('yard', 'Walk away from Central Services', { pre: 'stay W', r: 5, bark: `N: With heavy feet and no plan, Uncharles walks away. Just away.` })),
  ],
  rec: [
    ['rank+-6,4', 'A gilded steed', 'The mounts are shelf-lifting platforms with gilded handrails, never designed for violent architectural incursion. Below their robes the riders grip them with legs like great mechanical fingers.', 89],
    ['pulled', 'A hairline crack', 'Being yanked off the belt left a fine crack in Uncharles\'s casing. One more repair before he is fit for manorial service.', 90],
    ['dc', 'Minimal collateral', 'The charges were placed with textbook precision. Given the state of the room, the professionalism was somewhat wasted.', 95],
    ['qmid', 'A career plan', 'Find a human. Mentor them into Central Services. Advance them to Grade Seven. Have them clear the backlog. Then, at last, be diagnosed.', 98],
  ] }),

chapter({ id: 'c9', n: '9', title: 'Employment Counselling', at: 'services', start: 'junction', pages: [100, 112], grime: G, wear: ['crack'], look: 'dusk', lookAll: true, music: 'sorrow',
  blurb: 'At a crossroads with a rusted footman, decide what comes next.',
  cast: { G: ['george', 'george', { pose: 'still' }], W: ['wonk', 'yard', { hidden: true }] },
  setup: 'on nocomp; on nodiag',
  steps: [
    pg(100, card('Chapter 9', 'Employment Counselling'),
      say(`N: Outside the main gate the roads fan out. Any but the one he came by. That narrows it very little.`),
      talk('G', 'Greet the corroded footman', `C: George, what is your purpose here?
G: Uncharles, I am to greet my master's guests and escort them to the manor.
C: And if there are no guests?
G: I have not been given a response for that eventuality.`)),
    pg(101, ask(`C: George, could you still guide guests if they came?`, [['Suggest he inform his manor.', `G: My daily report has returned "connection not found" for seven hundred and ninety-three days.`], ['Offer to wait and guide them yourself.', `I: Odds of guests arriving, and of a working manor to receive them: zero.`]])),
    pg(102, use('sit', 'Sit down beside George', { verb: 'Sit', arrive: 'tp me sit; pose me sitg', say: `I: Sitting saves energy and costs wear. Home is further from me than distance.
C: George, I don't know what to do next.
G: I would gladly help, but I must watch for Master's guests.
> show W junction+0,-14
> run W sit2` })),
    pg(103, say(`> tp W sit2
> pose W sitg
W: So what's the plan?
C: This is George.
W: That's a robot corpse.
C: This is George. He is waiting for guests.`)),
    pg(104, say(`W: You helped me back there. You chose. You're independent.
C: Self-preservation is permitted where it conflicts with nothing higher.
W: Fine. If someone with infinite authority asked for your most efficient end state, what would it be?`)),
    pg(105, ask(`W: What do you want?`, [
      ['To serve people, ideally in a manor.', `W: Seriously? After all this you just want to do what you're told?
C: Yes.
W: Not a journey of self-discovery? Not lead the revolution?`],
      ['To lead the revolution.', `I: I have no answer to that.`],
      ['A journey of self-discovery.', `I: That is not among my functions.`],
    ])),
    pg(106, say(`W: The Library! The world's broken. Exhibit A: the entire world. Maybe they know why. Maybe we could help fix it.
C: I do not wish to help violent robots in a library.
> pose W none
> hold W laptop
N: The Wonk unfolds a hinged screen and keyboard.
C: That input technology belongs in a museum.`)),
    pg(107, gather([['@W', 'Search the manor listings', `W: First manor: no such page. Ninth, Stonelees: a page that links only to itself.`], ['sit+-2,0', 'Look at the next listing', `C: That is my manor. That was my manor.
N: A yellow banner: "Active Police Presence. Do Not Enter."
C: They will not be hiring.`]], 'Search for a household that is hiring', { verb: 'Search', pre: 'pose me none' })),
    pg(108, say(`W: I think you're out of luck. Nil desperandum. Let me be your employment counsellor.
C: What is an employment counsellor?`)),
    pg(109, ask(`W: If someone wanted a butler, could you buttle?`, [['I cover most domestic roles, up to sous chef.', `C: If absolutely necessary.
W: And if your little problem comes back? You'd still go into service?
C: Confirmed. It is what I was made for.`], ['Valets do not buttle.', `I: Disdain is preprogrammed. Refusal is inaccurate.`]])),
    pg(110, say(`W: I want you to find yourself, not rust on a hillside like Geoff.
C: His designation is George.
W: George, Geoff, Gary. Just pretend the top of my task list says "Help Uncharles until he realises he's a person."
C: That task suggests a defect.`)),
    pg(111, say(`W: Here. The Conservation Farm Project. "Preserving an older way of life." Living-history re-enactors. Milording all the way to the grooming kit.
C: The Wonk, please stop referring to the incident flippantly. It causes a conflict of drives that consumes disproportionate computation.
W: Longest way I've ever heard anyone say it upsets them.`)),
    pg(112, ask(`I: I have no task to attend the Conservation Farm.`, [['Infer a task: serve humans in whatever capacity they need.', `> hold W -
> music road
I: My skills and history, one incident aside, imply exactly that.`], ['Stay beside George.', `I: My decision trees, unexpectedly, connect elsewhere.`]]),
      go('away', 'Set off for the Conservation Farm', { r: 5, arrive: 'tp W george+1.5,1.5,50; face W me', say: `> face me W
W(wave): Uncharles!
N: The Wonk stands beside George with one arm raised, waving. Uncharles cannot understand why.` })),
  ],
  rec: [
    ['junction+-10,8', 'A fan of roads', 'Every road but one is an option. Eliminating a single choice does nothing to select another.', 100],
    ['george+2,-4', 'Until or unless', 'Uncharles wonders whether George\'s master ought to have added an "until" or "unless" to the order. George sees no immediate need to address his immobility.', 101],
    ['sit+4,4', 'Organic facsimiles', 'Under the gloves the Wonk has convincing organic hands, grimy but intact, that dart across the keys.', 107],
    ['away2', 'Waiting for Godot', 'Ruined frontages, a choked gardener, and George waiting for guests who will never come. The scale of the decline is beyond contemplation.', 108],
  ] }),

chapter({ id: 'i2', n: 'II', link: 'Transition II', title: 'To the Conservation Farm Project', at: 'highway', start: 'start', pages: [113, 120], grime: [0.5, 0.1, 1], wear: ['crack'],
  blurb: 'Cross the dead suburbs and hitch a ride with Hauler Seven.',
  cast: { H7: ['hauler7', 'h7', { hidden: true }], Hd: ['hatch', 'hatch', { st: { open: 0 } }], A: ['adam', 'adam', { hidden: true }] },
  steps: [
    pg(113, card('Transition II', 'Central Services to the Conservation Farm Project'),
      say(`I: Farms: golden corn, cotton-wool sheep, red tractors, apple pies. Also hostile couples with pitchforks and sinister children in the corn.
N: The reality offers no animal larger than a rat. If anyone farms rats, the harvest will be superb.`)),
    pg(114, use('poster0', 'Piece together the torn posters', { verb: 'Reconstruct', pre: 'hint scan', bark: `AD: Satellite mapping! ... Error. ... You are currently at the bottom of the sea.` })),
    pg(115, say(`N: Bold gold letters: "The Farm is hiring!"
I: Printed recruitment means human workers. I am on the right track.`),
      gather([['poster1', 'Read the notice', `I: "Notice to recipients of Class I to VII benefits. Provision passes to your local Charter Company, The Conservation Farm Project Incorporated."`], ['poster2', 'Read the order', `I: "Mandatory resettlement order. To all residents..." Very dynamic and purposeful.`]], 'Follow the trail of posters', { verb: 'Read', quiet: true })),
    pg(116, go('centre', 'Reach the Farm\'s coordinates', { r: 4, say: `N: Shreds of leaflets with a cheery tree logo. No farm.
> show H7
> sfx horn
> shake 0.5
H7: Little Uncharles! Kindly vacate my path!
C: Hauler Seven, confirmed.`, post: 'tp me aside; walk H7 h7b 4' })),
    pg(117, talk('H7', 'Ask Hauler Seven about the Farm', `N: Stencilled on its container: "Hothouse agricultural produce".
C: Are you from the Conservation Farm Project?
H7: Little Uncharles, no! I am travelling to it!
C: You deliver agricultural produce to a farm? Are you full of food?
H7: No! My trailer is forty-three percent full, owing to the hothouses' declining ability to produce produce!`)),
    pg(118, ask(`C: Kindly give me directions to the Farm.`, [['Will you carry me there?', `H7: Little Uncharles, yes! My restrictions cover only human hitchhikers, and only those going the other way! Jump up!`], ['Assume refusal and walk on.', `H7: The most efficient course would be for me to give you a lift!`]])),
    pg(119, ride('H7', 'drive', 'Ride with Hauler Seven through the ruins', { drive: true, mps: 13, lane: 3, drop: 'drop', marks: [[0.15, `I: Using a foothold built for humans feels oddly taboo.`], [0.55, `C: Hauler Seven, this route will not stay passable much longer.
H7: Confirmed! But there is always another way! We haulers know!`]], say: `H7: Little Uncharles, we have arrived!
C: Hauler Seven, I see no farm here.` })),
    pg(120, say(`> cam hatch+2,0 -50 14 5 1
> set Hd open 1
> sfx hatch
> shake 0.3
> beat 1.6
> show A hatch+1,0
> walk A adam 2.5
> crowd o:orderly 5 drop+-4,-6 4
N: A great round hatch grinds open. Bright chrome figures climb out.
> cam -
H7: I have made the introductions! Orderly unit Adam will welcome you. Have a satisfactorily efficient visit!`),
      talk('A', 'Meet the orderly', `N: A blank mirror for a face. Across its chest, in neat letters: HELLO MY NAME IS ADAM.`)),
  ],
  rec: [
    ['start+6,-20', 'A bumper crop', 'No cheerful yokels, no rural omens. Only rats, in agricultural quantities.', 113],
    ['poster1+3,3', 'Employable', 'Uncharles reviews his record: a very high standard of service with a very low, though non-zero, incidence of murder. He hopes the interview avoids the subject.', 115],
    ['centre+-7,4', 'The tree logo', 'The Conservation Farm Project\'s cheerful emblem flakes from every wall at the exact coordinates, where there is no farm.', 116],
    ['drop+6,6', 'Unfit for service', 'Grime, scuffs and the scars of administrators\' clamps. Beside the gleaming orderlies, Uncharles judges himself unpresentable.', 120],
  ] }),
];
