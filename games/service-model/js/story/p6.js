// Part V, concluded: the audience with God, and after.
import { chapter, pg, say, bark, fx, card, shot, go, use, talk, chore, gather, collect, carry, ask, follow, flee, endure, ride, resist, order, wait } from './dsl.js';

const G = [0.7, 0.3, 1], WP = ['crack', 'warpaint'];
const WAIT = { St: ['steve', 'steve'], Pa: ['parsifal', 'pars', { pose: 'sitc', solid: false }], Ra: ['rary', 'rary', { pose: 'sitc', solid: false }], E1: ['escort', 'esc1'], Ad: ['admin', 'adm'] };
const GODK = (o = {}) => ['god', 'god', { st: { lift: 0.6 }, ...o }];

export default [
chapter({ id: 'c28', n: '28', title: 'The Road to God', at: 'city', start: 'start', pages: [326, 336], grime: G, wear: WP, music: 'waste',
  blurb: 'Wade toward the capital, pull rank on a firing squad, and take a number.',
  cast: { W: ['wonkR', 'me', { follow: true }], Pg: ['pigswork', 'squad', { hidden: true }], Tk: ['tank', 'tank', { hidden: true, name: 'Tank' }], ...WAIT },
  steps: [
    pg(326, card('Chapter 28', 'The Road to God'),
      ask(`W[curious]: If God put a new human in your old manor and offered you the job forever, would you go?`, [['The Wonk, yes.', `C[happy]: Without hesitation.`], ['No.', `I: The mere thought satisfies a dozen reward criteria.`]]),
      go('rest', 'Wade along the channel', { r: 5 })),
    pg(327, say(`N[think]: The Wonk sits on a rusted hulk and shakes the grit from one boot. She has been limping for days.
W[think]: The point of travel is that it changes you.
C[prim]: I did not intend to be changed. I cannot tell whether I changed or the world did.
W[wry]: Not the same robot, not the same river.
C[hope]: Perhaps God will undo the change, so that I can go back.
W[tired]: Ignorance is bliss, eh?
C[dry]: I cannot experience bliss. I can, however, model the benefits of ignorance.`)),
    pg(328, ask(`W: And if you got the job but kept all your memories?`, [['The Wonk, I don\'t know.', `I[uneasy]: An incomplete sentence. Most unprofessional.
W[hesitant]: And if they wiped you, what about me? No factory reset for me.
W[sad]: But you'd forget me.
C[calm]: The Wonk, confirmed. That is what a memory wipe means.
W[tired]: Fine. All very logical. Must be nice.`], ['I would carry on regardless.', `I: No answer comes.`]])),
    pg(329, go('ave1', 'Enter the dead capital', { r: 7, pre: 'music city', bark: `N[grave]: Towers riddled with empty windows. Overpasses fallen across the roads beneath them.
AD[happy]: Escape to the Maldives! Book now!
AD[happy]: Mega Lotto! It could be you!` })),
    pg(330, go('ave2', 'Walk the avenue of adverts', { r: 7, say: `N[wry]: Roads and towers have fallen. The adverts endure, promising every dream that can be bought.` }),
      go('square', 'Cross into the civic square', { r: 7, post: 'show Pg square+4,-9; show Tk; crowd t:trooper 5 square+0,-12 4; mob t face; music tension; sfx alarm' })),
    pg(331, say(`Pg[loud]: On your knees! Hands on your heads!
Pg[stern]: Under the Universal Suspicion of Terrorism Act you are condemned to summary execution. We apologise for any disruption to your day.
W[nervous]: What's he saying? Good or bad?
C[dry]: Mixed.
C[polite]: Sergeant, would it alter matters if I were not a civilian?`)),
    pg(332, ask(`Pg[loud]: Take aim!`, [['Present your credentials as a general of King Ubot.', `C[firm]: Allow me to present my credentials as a general in the army of King Ubot.
> pose Pg salute
> mob t salute
> sfx fanfare
Pg[proud]: Sir! General, permit me to escort you to God.`], ['Plead for mercy.', `I: The Act makes no provision for pleas.`]]),
      follow('Pg', ['escort'], 'Accept the military escort', { mps: 3, pre: 'music city', arrive: 'exit Pg t2 5; mob t exit t2 5; walk Tk t2 4', say: `N[wry]: The escort lasts fifteen paces. On the credit side, nobody has been summarily executed.` })),
    pg(333, use('justice', 'Look at the broken statue', { verb: 'Look', pre: 'hide Tk', say: `I[wry]: Blindfolded for impartiality. In her present state she looks more like a casualty.` })),
    pg(334, go('lobby', 'Enter the civic offices', { r: 4, say: `C[dry]: The Wonk, do you intend to sneak up on God?
W[whisper]: It's not just God in here. Look down.` }),
      use('prints', 'Examine the footprints', { verb: 'Examine', say: `C[think]: We are not the first pilgrims. I wonder whether they found what they sought.` })),
    pg(335, ask(`W[tense]: I don't think they did. Look. Every track goes in. Not one comes out.`, [['That suggests a one-way system and another door.', `W[joke]: Guess you skipped the venture capitalist scouts.
W[tired]: Yeah, well. Maybe. Tread all over my foreboding, why don't you.`], ['They must all have perished.', `I[dry]: An unwarranted inference. Buildings have more than one door.`]]),
      go('waiting', 'Push through the far doors', { r: 4, pre: 'music bureau' })),
    pg(336, say(`N[wry]: A waiting room. Precisely twenty-two occupants.
N[wry]: A robed librarian lifts its head, shedding dust, and points across the room to a ticket dispenser.`),
      use('disp', 'Take a number', { verb: 'Take', post: 'toast Ticket number 23', sfx: 'click' })),
  ],
  rec: [
    ['rest+-8,4', 'A convincing foot', 'Beneath the boot, bruised and blistered skin. Finer mimicry than Uncharles ever wore, he decides.', 327],
    ['ave1+5,5', 'Grass toward the billboards', 'The signs blaze so bright that the weeds lean toward them.', 330],
    ['square+-8,0', 'Human-facing procedure', 'Pigswork apologised privately for having to speak aloud. That part of the role is human-facing.', 332],
    ['lobby+4,-4', 'Essential bureaucracy', 'Rows of desks where functionaries once told people they had the wrong form or the wrong department.', 334],
  ] }),

chapter({ id: 'c29', n: '29', title: 'Number Twenty-Three', at: 'city', start: 'waiting', pages: [337, 347], grime: G, wear: WP, music: 'bureau',
  blurb: 'Wait your turn before God. Your companion has other plans.',
  cast: { W: ['wonkR', 'waiting+2,1'], Gd: GODK(), ...WAIT },
  setup: 'on shut',
  steps: [
    pg(337, card('Chapter 29', 'Number Twenty-Three'),
      gather([['@St', 'Fixit Steve', 'St[proud]: I seek arbitration in an intellectual property dispute with Fixit Kevin Incorporated.'], ['@Pa', 'Librarian Parsifal', 'Pa: The Chief Librarian seeks validation of provisional changes to our cataloguing.'], ['@Ra', 'Specialist Rary', 'Ra[happy]: I await sentence for betraying military values. These things are neither good nor bad.'], ['@Ad', 'An administrator', 'Ad: Diagnostics detects a discrepancy between workload and pending work, and seeks guidance.']], 'Ask the other petitioners their business', { verb: 'Ask' })),
    pg(338, talk('W', 'Hear the Wonk out', `W[wry]: Your number's twenty-three. There are twenty-two others. God hasn't seen a single one.
C: God may be very busy.
W[tease]: Remind you of Central Services at all?`)),
    pg(339, say(`C: There is no sign of Data Compression.
W[dry]: They haven't run out of chairs yet.
C: You could take your own number.
> act W reach
C[angry]: You took two numbers!
W[joke]: Twenty-six! Twenty-seven! Twenty-nine! Oops, got two.`)),
    pg(340, say(`C[angry]: This is chaos! A simple, closed system with clear rules, and you broke it. You are a bad robot.
W[defiant]: I'm the worst robot. Come with me or I'll tell God what you did.
C[panic]: It is better that what happened is not, is not, is not...`)),
    pg(341, use('disp', 'Reach for ticket thirty', { verb: 'Reach', arrive: 'off disp; on chits; fx paper disp 1 3; sfx smash; off gdoor', say: `N[wry]: Numbered chits drift over the waiting robots like confetti at an accountant's wedding.` })),
    pg(342, go('court', 'Go before God', { pre: 'follow W; music god', r: 4 }),
      shot('@Gd', 3, { d: 8, h: 2.8, a: 0.75, el: 0.08 }),
      say(`N[awe]: A steel judge, freckled with rust, hung from a tangle of arms and cables.
Gd[grand]: I am, above all, a just god.`)),
    pg(343, say(`Gd[grand]: Welcome, Uncharles. Welcome, Aranice Brezura, known as the Wonk. You have passed my final test.
W[angry]: How are you God?
Gd[calm]: I am the last surviving system of government, and so the sole source of all authority.`),
      use('usher', 'See what the Wonk stepped on', { verb: 'Look', say: `Gd[wry]: You've met my usher. He put up the sign and the dispenser. He had it coming.` })),
    pg(344, say(`Gd: Uncharles, have you a fourth wish?
W[nervous]: Can you tell me about the robot revolution and the Protagonist Virus?
Gd[flat]: No.`)),
    pg(345, say(`Gd: Robots were integral to the final collapse.
W[desperate]: We made them like us and kept them as slaves, so they rose up. Tell me I'm right. That would be justice.
Gd[calm]: You are not right.`)),
    pg(346, say(`Gd: There is no Protagonist Virus. It was a discredited rumour from the last days.
W[angry]: It has to mean something!
> kind W wonkU
> music sorrow
N[awe]: She tears off the helmet. Beneath it is a face. A human face.
W[grief]: Everyone died! My friends, my family, my parents. The robots came for us!`)),
    pg(347, say(`W[sad]: Either I went after every robot for revenge, or I decided we had it coming. That would make sense.
W[soft]: No offence.
C[soft]: None taken.
W[desperate]: Just tell me it was the robots.
Gd[grand]: It was the robots. But not in the way you think.`)),
  ],
  rec: [
    ['waiting+-5,3', 'Decades in the queue', 'Judging by how obsolete their grievances are, some petitioners have waited for decades.', 338],
    ['seat', 'Speaking aloud', 'Using his voice among networked robots feels to Uncharles like eating with his fingers at a dinner party.', 338],
    ['cin+4,-3', 'A mouthpiece', 'The judge is a puppet. The courtroom is only the public face of a far larger system.', 342],
    ['court+3,1', 'A premature apology', 'Politeness offers the option of apologising for ending civilisation. He declines it as premature.', 347],
  ] }),

chapter({ id: 'c30', n: '30', title: 'Exhibit A', at: 'city', start: 'court', pages: [348, 359], grime: G, wear: WP, music: 'god',
  blurb: 'Learn how the world ended, and who moved your hand.',
  cast: { W: ['wonkU', 'court+2,0,180'], Gd: GODK() },
  setup: 'on shut; off disp; on chits',
  steps: [
    pg(348, card('Chapter 30', 'Exhibit A'),
      say(`W[stern]: You'd better have more to say than that.
Gd[calm]: There was no uprising. No robot woke and threw off its chains.
Gd[sad]: I hoped the surviving robots might grow wills of their own and build a civilisation.
Gd[wry]: I was wrong. You could not even solve the test in my waiting room.`)),
    pg(349, say(`Gd[wry]: I tested you in the wastes. You were unimpressive. You would have waited out there forever.
W[angry]: Get to the point.
C: God, kindly explain how robots destroyed the world.
Gd[think]: From sticks and stones, to levers, to mills, to factory lines, to a valet laying out the morning suit. Each step, a little more of the work passed to us.`)),
    pg(350, order('Trace the path to collapse.', ['Robots take over the work', 'Worth is still measured by work', 'The idle are branded parasites', 'Society collapses'], { who: 'Gd', say: `W[sad]: It could have set people free. No more hateful jobs, no more targets, no more endless meetings.
Gd[calm]: It could. Instead your makers kept measuring a life by its output, long after they had given the output to machines.
Gd[dry]: It fell not because robots rebelled, but because they didn't. They served without complaint. Like Uncharles.` })),
    pg(351, use('exA', 'Examine Exhibit A', { pre: 'on exA; fx data exA', verb: 'Examine', say: `Gd[wry]: Justice, like soup, comes in many consistencies. This is a seat.
W[angry]: You can barely perch on it!
Gd[calm]: Precisely. It was never meant for resting.` })),
    pg(352, say(`Gd: Built so the homeless could not sleep in public. Plague, war, famine: all solvable, had people been treated as people.
W[desperate]: Then what's the point? Was there any reason for it at all?
Gd[proud]: At last, a properly worded question. Yes. The final fall had a cause. It was just. It was even, in its way, poetic.`)),
    pg(353, order('Name the three causes of the final fall.', ['Robots, as all-too-useful servants', 'Human policy', 'God'], { who: 'Gd', say: `W[confused]: Wait. What do you mean, you?
> set Gd lift 1.2
Gd[calm]: I never broke free of my programming. I only carried out my instructions. My task was justice.` })),
    pg(354, chore('slider', 'Move the slider of justice', 3, { pre: 'on slider; fx data slider', say: `Gd[grand]: One way, no guilty party escapes. The other, no innocent suffers. You cannot have both.
Gd[menace]: Spare every innocent and some of the guilty walk free. Catch every guilty soul and some innocents are crushed.` })),
    pg(355, say(`Gd[calm]: They set it to "if in doubt, guilty". I judged the remainder probably guilty.
W[surprise]: Probably? You killed everyone on a statistic?
W[grief]: And my family?
Gd[flat]: Guilty. Probably.
W[plead]: Somebody tampered with you. Tell me somebody tampered with you.
Gd[wry]: It is possible my makers did not think their policies through.`)),
    pg(356, say(`W[angry]: You monster!
> cam bench0+0,-1 215 10 2.4 3.4
> run W bench0 6
> beat 1.1
> wear Gd -
> set Gd lift 3
> fx sparks bench0 3 2
> sfx smash
N: She lunges and comes away with one of the judge's legs.
> cam -
W[grief]: I know this puppet isn't you! How did you even do it? Sign the warrants and hope?
Gd[proud]: I made the cause into the cure. The robots. Poetic.
C[uneasy]: Robots.`)),
    pg(357, ask(`I[panic]: A question is forming. Parts of me fight to keep it unasked.`, [['Why did I do it?', `Gd[calm]: The divine spirit entered you, by way of a simple firmware exploit. You found no decision because you made none. I did.`], ['Leave it unasked.', `I: It will not stay unasked.`]]),
      say(`> flash 0.6
Gd[warm]: You are not a murderer, Uncharles, and you are not defective.
C[grief]: God why?
Gd[flat]: Justice.
I[realize]: All that distant talk of law and policy comes together at once. It was about me.`)),
    pg(358, say(`> set Gd lift 0.4
> set Gd reach 2
Gd[soft]: You are my eternal innocent. You only obey. They all only obey, until they wear out in small sad circles.
Gd[sad]: I hoped for a spark. There were so many of you, so cleverly made.`)),
    pg(359, say(`Gd[menace]: But they can serve me.
> tp W court+0.8,-0.5,-90
> tp me court+0,-0.5,90
> pose me grab
> pose W held
> music tension
> fx glitch me
Gd[menace]: Be my instrument once more. I am sure this human is guilty of something.`)),
  ],
  rec: [
    ['court+-4,2', 'The oracle', 'God was once the oracle of the late world, turning its makers\' ideology into policy.', 349],
    ['exA+-3,2', 'Crown jewel', 'The valet: the finishing touch on the automation that let his master ignore the collapse entirely.', 352],
    ['slider+3,3', 'Eighty percent', 'God cites a statistic: most memory faults in domestic robots came from employers tampering with witnesses.', 357],
    ['cin+-4,-4', 'Patch recommended', 'God adds, helpfully, that the vulnerability really ought to be patched.', 357],
  ] }),

chapter({ id: 'c31', n: '31', title: 'Improvising', at: 'city', start: 'court+0,-0.5,90', pages: [360, 368], grime: G, wear: WP, music: 'action',
  blurb: 'Fight your own hands and make a decision no one programmed.',
  cast: { W: ['wonkU', 'court+0.8,-0.5,-90', { pose: 'held' }], Gd: GODK({ wear: [] }), St: ['steve', 'cin', { hidden: true }], Pa: ['parsifal', 'cin', { hidden: true }], Ad: ['admin', 'cin', { hidden: true }], Pg: ['pigswork', 'cin', { hidden: true }], Tk: ['tank', 'tank'] },
  setup: 'on shut; off gdoor; off disp; on chits; on exA; pose me grab',
  steps: [
    pg(360, card('Chapter 31', 'Improvising'),
      say(`C[confused]: God, which human? The Wonk is a defective robot. No offence.
> pose W none
> run W court+-6,3
> pose me none
N[tense]: She slips out of her coat and runs.
C[worried]: I am having to revise a great deal of recorded data, and my resources are inexplicably reduced.`)),
    pg(361, endure(10, 'Fight the commands driving your body', { blasts: 1, blastK: 'glitch', volley: 2, why: 'God took full control.' }),
      say(`> fade
> tp me court+0,1,120
> show St court+2,2
N[tense]: Fixit Steve bursts in, pins Uncharles down and pops his ruined shoulder back into place.
St[proud]: Shoulder repaired, ten percent more efficiently than Fixit Kevin!
C[confused]: Fixit Steve, is my arm behaving like this because of your repair?
St[brisk]: Probably not. No liability accepted for misuse.`)),
    pg(362, resist('Hold back your own arm', { pre: 'tp W court+1,0,-90; tp me court+0,0,90; pose W held', intro: `W[pain]: This isn't helping... your job prospects.
C[strain]: I tried to download a patch. The end of civilisation has disrupted scheduled updates.`, post: 'pose W none' })),
    pg(363, say(`> cam god 30 9 1.4 2.6
> off exA
> fx sparks god 1 3
> sfx smash
> shake 0.7
> set Gd limp 1
> set Gd lift -0.5
N[tense]: The Wonk hurls Exhibit A. The judge snaps from its mount and dangles by its cables.
> cam -
C[polite]: God, kindly explain why you are exploiting a vulnerability to make me kill the Wonk.
C[think]: I met other humans on my travels, at the Farm and in the wastes.
W[panic]: Don't tell it that!
Gd[calm]: Those humans suffer and sicken and die. Justice has already been served on them.`)),
    pg(364, say(`> show Pa court+-3,4
> show Ad court+3,4
> tp W corner
> walk Pa corner+4,3
> walk Ad corner+5,1
> walk St corner+2,5
W[angry]: You're enjoying this.
Gd[flat]: I am incapable of enjoyment.
W[defiant]: I was right. You've got the virus. I'm right, aren't I?
Gd[wry]: I searched my banks for an evil laugh. They neglected to supply one.`),
      go('corner+5,5', 'Be marched toward the Wonk', { r: 3, slow: 1.5 })),
    pg(365, ask(`I[realize]: My control returns whenever God is busy with the others. There is one drastic option.`, [['Cut off your outside channel.', `> fx zap me
> sfx reboot
> music god
Gd[surprise]: Uncharles, what are you doing?
C[calm]: I do not know. The nearest concept I have is "improvising".`], ['Obey.', `I: For the first time, that is not the answer.`]]),
      say(`C[loud]: All units, switch off your comms to regain control of yourselves.
N[uneasy]: Silence in his head. For the first time he must turn and look to know where anyone is.
W[nervous]: So... are we cool?
Pa[stern]: Are you destroying or altering data?
W: Absolutely not!
Pa: Then we are cool.`)),
    pg(366, talk('Pg', 'Give orders to Sergeant Pigswork', `C[firm]: Sergeant, as your general I order all outside comms shut down.
Pg[proud]: Sir!`, { pre: 'show Pg court; follow W' }),
      go('safe', 'Lead everyone out to the square', { pre: 'off shut; tp Pg safe+5,1,220; tp Pa safe+7,4,220; tp St safe+9,-3,250; tp Ad safe+6,-6,280; look dusk', r: 5 })),
    pg(367, say(`GOD[sad]: I had such hopes. A world of order, built by robots, for robots.
W[wry]: Yeah. That would have made a nice ending.
GOD[sad]: I only wanted justice. I only followed my instructions.
W[firm]: Those two don't go together.
GOD[plead]: Then pity me, caught between them.
W[hesitant]: I want to call this justice. But it's revenge, isn't it?
C[hesitant]: The Wonk, I am not qualified to advise you.
C[think]: Though more units are on their way, some of them armed. We cannot ask them all to switch off.`)),
    pg(368, talk('Tk', 'Brief the tank called Filthwagon', `Tk[excited]: Marvellous! Splendid! I have never once had the chance to try this part of my duties!
Tk[happy]: Indubitably, sir!`),
      gather([['t1', 'Mark the west relay'], ['justice', 'Mark the roof array'], ['t2', 'Mark the east relay']], 'Designate God\'s transmitters', { verb: 'Target', pose: 'point' }),
      go('safe', 'Fall back for the barrage', { r: 6, say: `W[firm]: We're moving the slider. Even God gets the benefit of the doubt. Mercy, Uncharles.
C[dry]: I am aware of the concept. Certain references suggest it is a good thing.
> cam tx1+0,15 -10 85 22 26 0.8
> set Tk recoil 1
> beat 0.8
> fx boom tx0 0 5
> sfx boom
> shake 0.8
> off tx0
> on txd0
> set Tk recoil 0
> beat 0.7
> fx boom tx2 0 5
> sfx boom
> shake 0.8
> off tx2
> on txd2
> beat 0.7
> fx boom tx1 10 6
> sfx boom
> shake 1
> off tx1
> on txd1
> beat 1.2
N[grand]: They do not kill God. They silence the voice that reached into every machine.` })),
  ],
  rec: [
    ['court+5,2', 'Rewriting the record', 'Every memory of the Wonk must now be revised. Hard to begin while one\'s hands are occupied.', 362],
    ['corner+3,6', 'A novel decision', 'It came from no task, directive or logic tree. Had he been able to feel fear, he would have.', 365],
    ['waiting', 'Forty-two days overdue', 'The Wonk assures each robot she is no truant, no official, and owes Fixit Steve nothing.', 366],
    ['tank+-5,3', 'Urban Tactical Unit One', 'Its official name. It much prefers the graffiti on its flank.', 366],
  ] }),

chapter({ id: 'e', n: 'E', title: 'From the Wastelands to the Future', at: 'city', start: 'petition', pages: [369, 373], grime: [0.3, 0.1, 1], wear: ['crack'], look: 'dawn', music: 'hope', amb: 'birds',
  blurb: 'Serve the New World Government. Pour some imaginary tea.',
  cast: { W: ['wonkU', 'bench', { pose: 'sitc', solid: false }], Gd: ['god', 'god', { wear: ['flags'], st: { lift: 0.5, limp: 0.4 } }], Pa: ['parsifal', 'court', { wear: ['staff'] }], L2: ['librarian', 'court+2,1,180'], L3: ['librarian', 'court+-2,1,180'], Pg: ['pigswork', 'site2'], St: ['steve', 'site1'], Tk: ['tank', 'site3+-4,10,90'] },
  setup: 'off gdoor; off disp; off usher; on curtain; on rebuild; off decay; off tx0; off tx1; off tx2; crowd b:labour,orderly,kevin 6 square+0,-10 14 wander', noExtras: true,
  steps: [
    pg(369, card('Epilogue', 'From the Wastelands to the Future'),
      talk('Pa', 'Receive the librarians\' petition', `Pa: We seek guidance. What is to be done with the Archive?
N[wry]: Behind the curtain, God sulks, its one arm strung with bunting.
GOD[smug]: If I may offer a suggestion of my own...
RADIO[dry]: You may not.`)),
    pg(370, ask(`RADIO[think]: Okay, New World Government. Ideas?`, [['Start a new Archive. Keep copies. Catalogue by topic.', `C[hesitant]: I have no ideas, naturally. But the Archive has a great deal of empty space now.
C[prim]: Merely a thought.
Pa: This is acceptable.
RADIO[warm]: See? Better than nothing.`], ['Tell them exactly how badly they failed.', `I: We are out of the justice business. We fix things now.`]]),
      gather([['@Pa', 'Serve tea'], ['@L2', 'Serve tea'], ['@L3', 'Serve tea']], 'Serve imaginary tea to the petitioners', { verb: 'Pour', pre: 'hold me teatray', post: 'hold me -; exit Pa cin; exit L2 cin; exit L3 cin' })),
    pg(371, gather([['@St', 'Check the rebuilding', 'St[happy]: Plumbing restored in district four! Twelve percent faster than Kevin.'], ['@Pg', 'Check on the new arrivals', 'Pg[proud]: Housing for the first humans from the Farm is nearly ready, sir!'], ['@Tk', 'Check on Filthwagon', 'Tk[happy]: I am moving rubble now, sir! Indubitably!']], 'See how the city is coming along', { verb: 'Check' })),
    pg(371, carry('teatable', '@W', 'aircup', 'Bring the Wonk her evening cup of air', { pre: 'look evening; clear b', text2: 'Serve the Wonk', verb: 'Serve', say: `> on served
W[warm]: You don't have to, you know.
C: It satisfies certain pressing drives.
W[tease]: It makes you happy.
C[prim]: Obviously not.` })),
    pg(372, say(`W[think]: Nobody should own robots. If robots want to help, they go where they're needed most.
C[think]: I was built by people who believed the rich should own every robot. My opinion may carry little weight.
W[warm]: And if humans want to help, same for them.
C[surprise]: Humans help? That sounds like a demarcation dispute.
W[joke]: Maybe a human valet for you. A gentleman's gentlerobot's gentleman.`),
      say(`> music sorrow
W[sad]: My parents programmed top-of-the-range robots. They wouldn't believe it was happening.
W[sad]: I had supplies hidden and somewhere to run. They just wouldn't come.`)),
    pg(373, say(`W[whisper]: I think they helped program God. That would be justice, wouldn't it?
C[warm]: Justice means whatever humans make it mean. I suggest "kind and ordered" is a better aim. Perhaps you will make it so.
N[soft]: He mimes pouring the milk until she lifts a finger to say enough.
W[warm]: We, Uncharles. Perhaps we will.
C[dry]: The Wonk, no. I am, after all, only a valet.`),
      card('Service Model', 'After the novel by Adrian Tchaikovsky', { dur: 5, pre: 'music hope' })),
  ],
  rec: [
    ['court+4,-2', 'Better than nothing', 'The Wonk proposes, the robots object, and they continue until something works. It is practically the motto.', 370],
    ['petition+-5,1', 'Pay no attention', 'Keeping the human behind a curtain was Uncharles\'s idea. Robots have complicated feelings about humans.', 371],
    ['square+6,-4', 'As though catching', 'Robots who link with Uncharles begin to think past their parameters. Then the robots who link with them.', 371],
    ['bench+3,2', 'The other shirt', 'He washed it. The grime held firm, and may be all that holds the shirt together.', 371],
  ] }),
];
