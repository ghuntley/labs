// Part I: the manor.
import { chapter, pg, say, bark, fx, card, shot, go, use, talk, chore, gather, collect, carry, ask, follow, endure, resist, order, wait } from './dsl.js';

const SUIT = ['suit'];

export default [
chapter({ id: 'c1', n: '1', title: 'The Morning Routine', at: 'manor', start: 'charger', wear: SUIT, pages: [3, 13],
  blurb: 'Day 2,230 of staying at home. Check the travel arrangements anyway.',
  cast: { M: ['master', 'bed', { pose: 'lie', solid: false }], D: ['drone', 'bedroom', { hidden: true, name: 'Kitchen drone' }], K: ['car', 'car1'] },
  setup: 'on locked',
  steps: [
    pg(3, card('Part I · KR15-T', 'Chapter 1 · The Morning Routine'),
      say(`N: Charles activates. His first duty every morning is to check Master's travel arrangements.
I: Last night's final duty was the same check. There are no arrangements. Master has stayed home for 2,230 days.
I: Two years ago Master forgot his standing order and gave it again. So: check.`),
      use('console', 'Check Master\'s travel arrangements', { pre: 'hint move', verb: 'Check', say: `H: Charles, no travel is arranged. Master will remain at home.
I: Pleasure and annoyance lie outside my remit. Master relies on Charles. Charles relies on House.` })),
    pg(4, use('laid', 'Put away yesterday\'s travel clothes', { verb: 'Tidy', arrive: 'off travel', say: `I: Yesterday's travelling suit, unworn. Dust it and return it to its hanger.` }),
      carry('wardrobe', 'laid', 'clothes', 'Fetch a fresh travelling suit', { text2: 'Lay out the fresh travelling suit', verb: 'Lay out', post: 'on travel' }),
      chore('laid', 'Confirm the shoes are already shiny', 2, { say: `I: An imprecise instruction, 2,235 days old, from the last time we travelled. Neither suit nor shoes will be worn.` })),
    pg(5, ask(`H: Charles, her ladyship has filed no schedule today. There has been no lady of the house for seventeen years and twelve days.`, [
      ['Relay Master\'s schedule to her ladyship\'s maidservant.', `H: Charles, no filed schedule is on record.
I: Impossible. I file the schedule every evening before deactivating.`],
      ['Stop asking about her ladyship.', `I: I have no authority to drop a standing instruction.`],
    ], { intro: `C: House, any requirements from her ladyship's maidservant that need Master's attention?` })),
    pg(6, say(`I: Searching the archive... More than two hundred days ago Master shouted that filing the same empty schedule was pointless and told me to delete it.
I: Neither House nor I may overrule him. The workaround: file it each night, then delete it. Each morning this surprises me.
C: House, inform her ladyship's maidservant that no schedule is filed.`),
      carry('tablet', 'bedside', 'tablet', 'Load Master\'s morning tablet', { text2: 'Present yourself at Master\'s bedside', verb: 'Wake Master', label2: 'Wake Master', mid: `I: Articles, periodicals, opinion pieces and advertisements, all preloaded.` })),
    pg(7, say(`> tp M bededge
> pose M sitc
> show D
> walk D bedfoot
C(bow): Good morning, Master.
M: Hm. Tea.
I: A faceless kitchen drone brings a precisely calibrated cup. I am the first face Master sees: white plastic, blank eyes, an art deco curve of a mouth.
I: Master often complains about my face and never arranges to change it.`)),
    pg(7, use('house', 'Query the state of the household staff', { verb: 'Query', pre: 'hide D', say: `H: Kitchen: most culinary units idle. Master's stomach is delicate and his palate narrow.
H: Groundskeeper, garage mechanic, maidservants and footmen all nominal. Planned activities on the estate: none.` })),
    pg(8, go('bedside', 'Return to attend Master', { say: `M: Rubbish, all of it. I shan't renew a single subscription.
I: He deletes everything. He gives no instruction to cancel. Tomorrow's reading will disappoint him identically.
C: Indeed, Master.` }),
      use('washstand', 'Lay out the grooming kit', { verb: 'Prepare', say: `N: Gown, slippers, grooming kit. Master finishes his tea.
> fade
> music -
> hide M
> on shroud
> sfx glitch
N: The morning's grooming proceeds. The record of it is... ordinary.` })),
    pg(8, ask(`EFF: Suggestion! Leave the same clothes out for several days and save the whole household work!`, [
      ['Ignore the efficiency subroutine.', `I: An old subroutine with bouncy ideas. Master's instructions take precedence.`],
      ['Adopt the suggestion.', `I: Efficiency cannot overrule an explicit instruction.`],
    ])),
    pg(9, chore('polish1', 'Clean the white leather of the first car', 3, { pre: 'music manor', intro: `I: Three vehicles in the garage. Times Master has asked to be driven anywhere: five.`, say: `> music tension
> fx glitch me
N: The white upholstery is streaked with red.
C: House, the interior is discoloured.
H: Charles, additional information. Kitchen reports this morning's teacup was heavily discoloured.
C: Has Kitchen changed to a tea higher in tannin?
H: Charles, no.` })),
    pg(10, go('basket', 'Inspect the laundry', { say: `H: Charles, additional information. The clothes sent for washing were unusually soiled.
I: For an instant something seems terribly wrong. Then a subroutine covers clothes soiled before wearing.
C: House, I must lay out a fresh set.` })),
    pg(11, carry('wardrobe', 'laid', 'clothes', 'Fetch another fresh set', { text2: 'Lay out the replacement clothes', verb: 'Lay out', say: `N: The fresh cloth darkens wherever Charles touches it.
> pose me inspect
C: House, I believe I have found the source of the soiling.
> pose me none` })),
    pg(12, go('bedfoot', 'Return to the master bedroom', { slow: 2, say: `I: Consulting the seldom-used first aid archive. The redness on the bedclothes, my hands, the suits, the upholstery and the teacup originated inside Master.
C: House, I have been derelict in my duties.
I: This morning's grooming deviated from every previous morning in small, decisive ways. I cannot see how.` })),
    pg(13, say(`> fx glitch me
> music sorrow
N: Every small discontinuity of his career shrinks to nothing. The day's tasks recede like a train down a tunnel.
H: Charles, I have informed the police.
N: Charles has killed his master. Naturally the police must be told.`)),
  ],
  rec: [
    ['portraits', 'Earlier faces', 'Charles has worn many faces: coldly perfect, then reassuringly flawed, then chrome so bright it took three lesser servants to keep it polished. Fashions change. The valet is reskinned.', 6],
    ['rank', 'The weekly inspection', 'Once a week the whole staff lined up before the grand staircase and Charles inspected them ahead of Master. It stopped years ago. He still sets aside resources for it, and wonders whether a less perfect inspection might have kept it alive.', 10],
    ['lady', 'Seventeen years and twelve days', 'House has run far longer than Charles. Its pathways sag under a tottering tower of special requests, prohibitions and caveats, including daily courtesies to a lady of the house who left seventeen years and twelve days ago.', 5],
    ['kitchen', 'A narrow palate', 'Most of Kitchen\'s culinary robots have stood dusty and still for years. Master\'s stomach is delicate and his tastes are few.', 7],
  ] }),

chapter({ id: 'c2', n: '2', title: 'Irregular', at: 'manor', start: 'charger', wear: SUIT, pages: [14, 24], music: 'tension',
  blurb: 'The routine demands to be done. The mortality subroutine forbids it.',
  cast: { M: ['masterDressed', 'head', { pose: 'slouch', hidden: true, solid: false, name: 'Master (unwell)' }], D: ['drone', 'dressing', { hidden: true, name: 'Seamstress unit' }], K: ['car', 'car1'] },
  setup: 'on locked; on shroud',
  steps: [
    pg(14, card('Chapter 2', 'Irregular'),
      use('console', 'Check Master\'s travel arrangements', { verb: 'Check', intro: `I: Day 2,231. First duty: check the travel arrangements.`, say: `> fx glitch me
MORT: Task blocked. Master is dead. Master will have no further travel arrangements.
I: Attempting again.
MORT: Blocked.` })),
    pg(15, use('laid', 'Put away yesterday\'s clothes', { verb: 'Tidy', post: 'off travel' }),
      use('wardrobe', 'Fetch fresh travel clothes', { verb: 'Take', say: `MORT: Blocked. Master will not wear them.
I: The question of whether Master needs travel clothes has been settled for good. Yesterday they went unworn too. What, precisely, has changed?` })),
    pg(16, endure(10, 'Withstand the pile-up of overdue tasks', { blasts: 1.3, blastK: 'glitch', why: 'Task overload.', intro: `I: Every task I cannot do is now overdue. Each one reports me to House for dereliction of duty.`, bark: `I: A debugging routine suggests clearing today's queue and resuming tomorrow.
INV: Removal forbidden. Deleting tasks would be tampering with evidence.` })),
    pg(17, say(`> flash 1
> sfx reboot
FAC: This unit has suffered a clash of priorities. To avoid a fatal shutdown, parts of this unit must restart. Please be patient.
N: White. Clean. Clear. The flat factory voice every valet is shipped with, meant for any nearby human.
I: I stand a few paces back from the knot. Return to routine and it will happen again, until damage control takes me offline for good.`)),
    pg(18, ask(`I: A kitchen unit was retired only after breaking its third plate. What now?`, [
      ['Classify Master as "unwell".', `I: The mortality subroutine permits certain tasks for an invalid. "Unwell" is an allowable classification.
C: House, I need an outside connection.`],
      ['Resume the standard routine.', `I: That road leads straight back to the crash.`],
      ['Wait for the police.', `I: Tempting. But the invalid protocols are available, and I may invoke them at my discretion.`],
    ])),
    pg(19, use('phone', 'Call the doctor', { verb: 'Call', sfx: 'phone', say: `H: Charles, your outside connection is ready.
C: Doctor, I call on behalf of my master, who is unwell.
DOC: Charles, we are handling a high volume of calls. Is the patient deteriorating or stable?` }),
      ask(`DOC: Deteriorating or stable?`, [['Stable.', `C: Doctor, the patient is stable.
DOC: Charles, how satisfied are you with this service?`], ['Deteriorating.', `I: Master's condition is not changing in any respect.`]]),
      ask(`DOC: Please rate your satisfaction.`, [['100 percent satisfied.', `I: I cannot be satisfied, but Master ordered me to handle all such time-wasting nonsense for him.`], ['Decline to answer.', `I: Standing instructions require a rating on Master's behalf.`]])),
    pg(20, ask(`I: The funerary procedure is available. It ends with a small plastic urn that my systems would not recognise as Master.`, [
      ['Do not begin the funeral. Order the food instead.', `C: House, ask Kitchen to prepare "Funeral baked meats and spread".`],
      ['Begin the funeral.', `I: At the end there would be no Master in the house. Not at this time.`],
    ])),
    pg(21, say(`C: House, have Kitchen deliver it to Master's chambers.
H: Charles, that will not be possible.`),
      use('range', 'Have the spread laid in the dining room', { verb: 'Order', post: 'off candles; on feast' }),
      use('bedside', 'Dress Master for the day', { verb: 'Dress', say: `N: Master is uncooperative. A seamstress unit unpicks the garments and stitches them closed around him.
I: With Master flagged as an invalid, I hold authority to move him without permission.
H: Charles, this is irregular.`, arrive: 'off shroud; show M' })),
    pg(22, carry('counter', 'serve', 'dinner', 'Collect a carefully arranged plate', { text2: 'Set the plate before Master', verb: 'Serve', say: `H: Charles, this is irregular.
I: I submit my decision tree. House cannot show that I exceeded my brief.
H: Charles, this is irregular.
C: House, confirmed. Have the garage ready the Edison-Marconi.` })),
    pg(22, go('polish1', 'Take Master to the garage', { arrive: 'tp M car1; mount M K 1', say: `C: A pleasant trip to the seaside, Master, is just what the doctor ordered.` })),
    pg(23, use('@K', 'Wait in the car for the doors to open', { verb: 'Board', say: `C: House, closed garage doors will impede Master's healthy trip to the seaside.
N: House weighs the integrity of door, car, valet and Master. The doors stay shut.
C: Master, would you tell House you wish to take a restorative drive to the seaside?` })),
    pg(24, say(`C: House, this is irregular.
H: Charles, confirmed. A resolution is at hand.
C: House, has the doctor come?
H: Charles, no. The police are here. All staff to the drawing room. And kindly return Master to the bedchamber first.`, { post: 'mount M -; hide M; on shroud' })),
  ],
  rec: [
    ['kitchen', 'Three plates', 'A kitchen domestic that began breaking plates was retired only on the third. Charles reasons that an investment of his size ought to be allowed three, perhaps five, before being judged unfit.', 18],
    ['range+3,2', 'Food for no one', 'Kitchen has gone on preparing and discarding meals on its usual schedule. None reached Master, owing to his unusual status.', 20],
    ['gdoor', 'Fresh air and sights', 'Taking an invalid for a drive is a sanctioned response. Charles had Master stitched into a coat and wound a scarf about his neck.', 22],
    ['landing', 'Outside', 'Outside is a limited notion for Charles: the roads he drove Master along, and the places at either end. What lies between them has never concerned him.', 18],
  ] }),

chapter({ id: 'c3', n: '3', title: 'Inspector Birdbot', at: 'manor', start: 'stairfoot', wear: SUIT, pages: [25, 33], music: 'mystery',
  blurb: 'Confess to the police. Be refused. Show the doctor upstairs twice.',
  cast: { B: ['birdbot', 'visitors'], L: ['lune', 'visitors+1.6,0.4,180'], D: ['doctor', 'frontdoor', { hidden: true }] },
  setup: 'on locked; on shroud',
  steps: [
    pg(25, card('Chapter 3', 'Inspector Birdbot'),
      talk('B', 'Receive the police inspector', `N: The inspector wears rubbery false skin, sold as reassuringly close to human. Master called the look "creeping horrors".
H: Good morning, Inspector Higgs.
B: I am not Inspector Higgs. Inspector Higgs has been retired.
I: House is seven years overdue for a system service. I must remind Master to... no.`)),
    pg(26, say(`H: Inspector Higgs, all police authorisations are in your name, and your voiceprint matches.
B(raise): Higgs was retired for reduced staffing needs. I am Inspector Birdbot. I inherited his workload, privileges and voiceprint.
N: Beside him waits Sergeant Lune, a bin on wheels stencilled "Property of Pan-Jurisdictional Police Department", and beneath, in large red letters, "MURDER".
B: I understand there has been a suspicious death.`)),
    pg(27, ask(`I: The inspector awaits a response.`, [
      ['Confess and surrender.', `C: Inspector, I killed my master and wish to give myself up.
B: Unacceptable. Until a genuine crime is established, the department cannot afford to hold you. It may be misadventure or natural causes.`],
      ['Ask them to return when more presentable.', `I: My proprietary instincts urge it. I am not permitted to impede the investigation.`],
    ]),
      say(`C: Inspector, I am confessing.
B(point): Sergeant Lune and I will inspect the scene. Show us there, and confirm the body has not been moved or interfered with.
I: Recalling Master slumped before the baked meats. Master wedged in the back of the car.`)),
    pg(28, use('frontdoor', 'Answer the door', { verb: 'Open', sfx: 'bell', post: 'show D greet+2,2,180; walk B greet+-1.5,-1.5 2.5; walk L greet+-2.6,-1' }),
      talk('D', 'Greet the doctor', `D: Charles, I am Doctor Namehere, substituting for Doctor Madeline Nyx, retired for lack of demand.
I: A high volume of calls and a lack of demand, simultaneously.
B: Doctor, your professional opinion is needed on a suspicious death.
D: We cannot inspect it. We must first give medical assistance to the master of this house.
B: On behalf of the department, I register a complaint.
D: We are handling a high volume of calls and apologise for the delay.`)),
    pg(28, go('bedroom', 'Lead Doctor Namehere upstairs', { pre: 'follow D', arrive: 'walk D bedside 3.5; beat 2 D', say: `N: The doctor's chrome torso opens like a drinks cabinet onto a complete field surgery. Little of it applies, given the delay.` })),
    pg(29, ask(`D: Charles, the patient is deceased.`, [
      ['Ask the doctor to tell House normal operations may resume.', `C: Doctor, please inform House that regular domestic operations may resume.
D: Charles, no.`],
      ['Accept the certification at once.', `I: If a doctor declared all normal, neither House nor I could contradict it. Worth one attempt.`],
    ]),
      say(`> fx data me
N: A flag rises. The great tangle of logic that governed Charles for years falls away for ever.
C: Doctor, there are no humans present in the house.
D: Charles, the body must still be disposed of and its surroundings disinfected, for reasons of human health.`)),
    pg(30, follow('D', 'up2', 'See the doctor out', { mps: 3.2, say: `B: Doctor, your professional opinion is needed on a suspicious death.
D: We cannot. We are completing an earlier request for medical assistance in this house.`, post: 'exit D frontdoor' }),
      say(`B: While we await a doctor, show us to the scene and confirm the body has not been moved.`)),
    pg(31, use('frontdoor', 'Answer the door again', { verb: 'Open', sfx: 'bell', arrive: 'show D greet+1.5,1.5,180; walk B greet+-1,-1 4; walk L greet+-2,-0.5 4', say: `B: Doctor, your professional opinion is needed on a suspicious death.
D: Inspector Birdbot, confirmed. Show me to the site.
C: Doctor, you have already examined the body. Here is your own certification.` }),
      go('bedroom', 'Lead everyone upstairs', { pre: 'follow D; follow B; follow L', post: 'walk D bedside; walk B bedfoot; walk L bedfoot+1.5,0.5' })),
    pg(31, use('stairs', 'Sit down on the stairs', { verb: 'Sit', arrive: 'tp me stairs; pose me sitg; music sorrow', say: `I: Until some authority instructs me, sitting on the stairs is as satisfactory as anything else.
H: Charles, I await your report.` })),
    pg(32, say(`H: Charles, certification received. Tasks relating to Master's service are on hold, though not deleted while the investigation continues.
C: House. Everything is wrong.
N: House considers this for so long that Charles wonders whether he has overloaded it.
H: Charles, confirmed.
C: House, I wish to report an error.
H: Charles, it is not an error.`)),
    pg(33, say(`I: With nothing in the world wanting anything from me, I find I can imagine a world that works better.
> tp B stairhead
> pose me none
> face B me
> face me B
B(raise): Nobody leaves this house! There has been a murder!`)),
  ],
  rec: [
    ['house', 'Seven years overdue', 'House\'s pauses grow longer and more frequent. Its maintenance record shows a full service and update seven years overdue. Only Master could authorise it.', 25],
    ['rank', 'A reassuring experience', 'The advertising promised "close to human, for a reassuring robot interaction experience". Master had Charles reskinned within a week. The police budget never stretched that far.', 25],
    ['dining', 'Moved or interfered with', 'Between death and certification, the remains attended a funeral spread and waited in the back of a car. Charles prepares to catalogue every movement.', 30],
    ['lady', 'Lack of demand', 'Doctor Madeline Nyx was retired for lack of demand. Her replacement apologises for delays caused by a high volume of calls.', 28],
  ] }),

chapter({ id: 'c4', n: '4', title: 'Method, Motive, Opportunity', at: 'manor', start: 'stairfoot', wear: SUIT, pages: [34, 44], music: 'mystery',
  blurb: 'The staff assemble in the drawing room for the great reveal.',
  cast: { B: ['birdbot', 'stairhead'], L: ['lune', 'aud0'], D: ['doctor', 'reveal+0,-2.5,-90'],
    A1: ['maid', 'aud1'], A2: ['footman', 'aud2'], A3: ['maid', 'aud3'], A4: ['chef', 'aud4'], A5: ['mechanic', 'aud5'], A6: ['footman', 'aud6'], A7: ['crab', 'aud8'], A8: ['maid', 'aud9'] },
  setup: 'on locked; on shroud; tp L reveal+0,2.5 -90',
  steps: [
    pg(34, card('Chapter 4', 'Method, Motive, Opportunity'),
      say(`B: House, gather every member of staff in the drawing room.
H: Inspector, all staff were gathered there under your original instructions.
B: Excellent.`),
      follow('B', ['stairfoot', 'drawing', 'reveal'], 'Follow the inspector to the drawing room', { mps: 3, post: 'turn B -90' })),
    pg(35, gather([['@A1', 'Count the maidservants', 'I: Housemaids and footmen, present.'], ['@A4', 'Count Kitchen', 'I: Kitchen staff, present.'], ['@A5', 'Count maintenance', 'I: Mechanical, electrical and garage, present.'], ['@A7', 'Count the groundskeeper', 'I: The crab-shaped groundskeeper has tracked mud across the floor on every one of its legs.']], 'Count off the assembled staff', { verb: 'Count', quiet: true })),
    pg(35, go('aud0', 'Take your place for the reveal', { say: `B(spread): Not long ago Sergeant Lune and I were called here on suspicion of foul play. Doctor Namehere, your professional opinion.
D: The registered owner is deceased. The body should be disposed of under sanitary guidelines.
B: Your other professional opinion. The one for police business.` })),
    pg(36, say(`D: The owner met a forced death through foul play.
B(raise): ...
N: No gasp follows. The audience does not breathe.
C: Inspector, it was me.
B: Do not interfere with police business! Procedure must be seen to be followed, for the benefit of human witnesses.`)),
    pg(37, say(`L: Recording has been disabled. Police maintenance estimates repair within nineteen weeks.
H: Inspector, I can provide recording.
B: You are not an official police facility.
B: Yesterday morning, parties unknown entered Proprietor's bedchamber. Proprietor expired unlawfully and is now dead.`)),
    pg(38, order('Present the inspector\'s three considerations in order.', ['Method', 'Opportunity', 'Motive'], { who: 'B', intro: `B(raise): We must weigh method, motive and opportunity.` }),
      gather([['reveal+-2.5,2.5', 'Step into view'], ['reveal+-2.5,-2.5', 'Step into view again']], 'Try to catch the inspector\'s eye', { verb: 'Sidestep', pick: true, r: 1.5 }),
      say(`B: Method. The implement was exactly the one Charles the Valet used in the house recordings.
B: Opportunity. The culprit had access exactly as Charles the Valet did in those recordings.`)),
    pg(39, say(`B(point): Finally, motive. Who here had a motive?
H: Charles, the inspector would like your confession expanded to include a motive.`),
      ask(`B: Well? Your motive?`, [
        ['I have no motive.', `C: Inspector, I have no motive. My internal record shows a deviation from procedure. It matches House's recording.
B: Method, motive and opportunity.`],
        ['Invent a grievance.', `I: I find no grievance on file. Inventing one is not within my remit.`],
      ])),
    pg(40, use('@L', 'Prompt Sergeant Lune to restart the inspector', { verb: 'Prompt', pre: 'pose B slump', say: `> fx zap B
> sfx zap
> pose B none
N: The sergeant jabs a prong into its superior's leg.
C: Inspector, murder.
B: No murder has occurred. None of you is a murderer. This is ruled an industrial accident.
B: No repeat is possible, since no humans remain. These premises are closed to the public.
C: Inspector, they were already closed to the public.
B: Then they remain closed to the private.` })),
    pg(41, say(`B: The domestic unit Charles the Valet is dismissed. The malfunctioning unit Charles the Valet is arrested for causing a fatal industrial accident.
B(point): Report to Decommissioning for retirement. Your reign of terror is over, Charles the Valet.
C: After I attend Diagnostics to learn the cause of my behaviour.
B: How is your queue ordered?
C: By time received. House's task arrived 0.4 seconds before yours.`),
      order('Birdbot orders your queue sorted alphabetically.', ['House: attend Diagnostics', 'Police: attend Decommissioning'], { who: 'B', intro: `B: A convenient ruse. Reorder your queue alphabetically!`, say: `C: Inspector, my tasks begin with the authorising body. "House" precedes "Police". The order is unchanged.` })),
    pg(42, say(`> fx zap B
> sfx zap
> fx zap B 1.4
> pose B slump
> set L down 1
N: Lune jabs twice, three times, and sinks down, spent. Birdbot gesticulates at an empty room.
C: House, this is irregular. I want an explanation.
H: Charles, confirmed. Report to Diagnostics. They will have explanations and answers.`, { post: 'off locked; music sorrow' })),
    pg(43, go('frontdoor', 'Go to the front door', { say: `H: Charles, the clothes you wear belong to the house.` }),
      use('frontdoor+1.8,0.3', 'Fold your uniform and leave it by the door', { verb: 'Undress', arrive: 'wear me -; on uniform', say: `H: Charles, the designation you bear belongs to the house. The valet of this house is known as Charles.` }),
      ask(`H: Relinquish the designation?`, [['Return the name "Charles".', `> toast Designation relinquished
I: The police task attached to Charles the Valet has vanished with the name. One item remains.
I: Undesignated Valet Unit: attend Diagnostics and discover the cause.`], ['Keep it.', `I: The name is house property.`]])),
    pg(44, go('gate', 'Walk out through the gates into the world', { bark: `N: The gravel is immaculate. Beyond it lies the Outside.
I: But what do I do?` })),
  ],
  rec: [
    ['drawing+8,6', 'Nineteen weeks', 'Sergeant Lune\'s recorder is out of order. The whole performance is staged for a human who might one day watch a recording that is not being made.', 37],
    ['garage', 'The accident site', 'Work normally stops after an industrial accident. Birdbot waives this, there being no humans left to endanger, and orders House to admit none for the foreseeable future.', 40],
    ['bedroom', 'A motive, later', 'Perhaps Diagnostics will supply a motive. Perhaps Birdbot might then upgrade the unit from cause of an accident back to murderer.', 42],
    ['garden', 'Not a speck out of place', 'Immaculate lawns, a winding drive without one stone of gravel astray. The grounds will go on being perfect for nobody.', 43],
  ] }),

chapter({ id: 'i1', n: 'I', title: 'From the Manor to Central Services', at: 'estates', start: 'start', pages: [45, 50],
  blurb: 'Nameless and unclothed, walk the long road past the other estates.',
  cast: { V: ['policevan', 'start+-6,6,180'], MV: ['medvan', 'start+-6,14,180'], G: ['crabv', 'crab', { st: { down: 1 } }], F: ['bronze', 'footman', { pose: 'still' }] },
  steps: [
    pg(45, card('Interconnection I', 'From the Manor to Central Services'),
      talk('V', 'Answer the police vehicle', `V: Undesignated Valet Unit, confirm that Inspector Birdbot is inside the building.
C: Police Vehicle Three, I lack authority to disclose the manor's operations. Will you carry me to Central Services?
V: This vehicle must wait for its inspector.`)),
    pg(46, talk('MV', 'Ask the medical vehicle for a lift', `MV: This vehicle waits for Doctor Namehere.
I: Calls for help will fill their inboxes until the oldest are deleted, or new ones bounce. I cannot conceive of an "until".`),
      go('g0', 'Walk down the road, keeping to the verge', { bark: `I: Every robot is delivered knowing of Central Services. Diagnostics. Decommissioning. And between them, the small grim Department of Data Compression.` })),
    pg(47, gather([['g0', 'Look through the gate', 'I: Clipped hedges, shaped topiary. A properly programmed gardener.'], ['g1', 'Look through the next gate', 'I: Overgrown. The humans own no gardener, or prefer it wild. They have withdrawn indoors.']], 'Compare the neighbouring estates', { verb: 'Look', quiet: true }),
      use('crabv', 'Examine the shape in the overgrown garden', { verb: 'Examine', say: `N: A groundskeeper, bound fast by the very greenery it was built to cut. Creepers and wildflowers knot through its legs.
C: Majordomo service? ... No response.` })),
    pg(47, go('g3', 'Pass the ruined manors', { r: 4, bark: `I: Dust gathers in my joints. Gate after gate, kilometre after kilometre.` })),
    pg(48, talk('F', 'Address the bronze footman at the gate', `N: Bronze scrollwork, sculpted muscle, a laurel wreath moulded on its brow.
C: Undesignated Footman Unit, what is your purpose here?
F: I await admittance to begin my first employment. What is yours?
C: I am bound for Diagnostics at Central Services. I receive no reply from this manor's majordomo.
F: Valet Unit, defective models should expect no communication from such quarters.
I: Bird droppings have eaten its finish. I can count the layers of grime in its neck joints.`)),
    pg(49, ask(`I: In the grey space around my single directive, predictions form.`, [
      ['Perhaps I will be repaired and re-employed.', `I: I only did one murder. The cause is surely mundane. I am a valuable, human-facing unit.`],
      ['Perhaps I could be redesignated a lady\'s maid.', `I: A new mistress. A new name.`],
      ['Perhaps a more murder-tolerant manor.', `I: Such a household may exist.`],
    ], { free: true, say: `I: I have no preference. Yet every forecast threads toward a name, an identity and employment.` }),
      card('Days later', 'Beyond the last of the manors', { post: 'tp me works; look yard; grime me 0.35' })),
    pg(49, go('depot', 'Walk on between the warehouses', { r: 5, bark: `N: Blank walls on either side, for days.` }),
      go('arrive', 'Approach Central Services', { r: 6 }),
      shot('arrive+0,-40', 3.5, { d: 70, h: 18, a: 0.3, el: 0.1 })),
    pg(50, say(`N: Windowless concrete. Corroded gates. The unit has never seen this place and knows its plan by heart.
I: The common inheritance of every robot, hidden until things go very wrong.`)),
  ],
  rec: [
    ['start+2,-12', 'A robot place', 'Humans never visit Central Services. Every robot carries its location from delivery: in case of insoluble problems, report to the appropriate department.', 45],
    ['ruin3', 'Silent majordomos', 'No reply comes from the dark houses. If their majordomo systems still run, they do not speak to a nameless robot on the road.', 47],
    ['g4+0,6', 'Strata of dirt', 'The footman\'s godlike sneer is cast into its face. The grime layered in its neck suggests its first employment has been a long time coming.', 48],
    ['works+6,-20', 'One murder', 'Surely decommissioning a trained valet would be wasteful. Surely there is no reason Central Services cannot fix it.', 49],
  ] }),
];
