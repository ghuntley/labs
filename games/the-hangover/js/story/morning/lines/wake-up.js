import { lines } from '../../../core/lines.js';

export default lines(`
# wake
stu (pained 2, muffled into the carpet, barely awake) {groan}: Ungh. Why is the floor so bright?
stu (confused 2, patting around blindly) {rub_eyes}: Glasses. Where are my glasses?

# glasses
stu (weary 1, relieved exhale) {adjust_glasses}: There. Now I can see.
stu (surprised 3, a strangled squeak) {gasp}: Nope. I preferred the blur.

# chicken
stu (confused 2, flat disbelief): Good morning, chicken.

# chair
stu (anxious 2, tallying under his breath) {think}: One armchair, well done. On my card.

# statue
stu (confused 2, circling it): Since when do we have an emperor?

# pins
stu (disgusted 1, sniffing): Bowling. With champagne. I'm a dentist.

# mirror
stu (confused 2, peering closer, slow) {cam=close}: Hold on. Why is there a gap?
stu (panicked 3, voice climbing an octave) {gasp cam=tight}: My incisor! Somebody took my incisor!

# alanwake
alan (weary 2, gravelly, peeling off the sofa) {groan}: Morning, Stuart. Dibs on the bathroom.

# tiger
alan (deadpan 1, drowsy and unbothered): Hm. Dumb tiger.
alan (scared 3, delayed realisation, full volume) {double_take}: Tiger!

# trip
phil (pained 3, winded and furious) {groan}: Oof! Get off me, you oaf!
alan (panicked 3, breathless, pointing back) {point >phil}: Don't go in there! The bathroom has a tiger!
phil (exasperated 2, rubbing his temples) {rub_head >alan}: Fine. I'll check on your imaginary cat.

# check
alan (pleading 2, frantic whisper from a safe distance) {^off}: Phil, don't open that door.

# roar
phil (surprised 3, slamming the door, rattled) {gasp}: Not imaginary! Very real! Very orange!
alan (triumphant 2, vindicated) {point >phil}: Told you!
stu (confused 2, refusing it) {shake_head}: Tigers don't check into hotels.
phil (pained 2, hunched over) {rub_head}: This one did. God, my head.

# showtooth
stu (desperate 2, baring his teeth) {>phil}: Phil. Look at my mouth.
phil (amused 3, bursting into laughter) {laugh >stu}: Oh, buddy. You look like a goalie!
stu (anxious 3, spiralling) {>phil}: What do I tell Melissa? The desk has my card!

# plan
phil (weary 2, taking charge) {dismiss}: Breathe. Grab Doug and we flee Nevada before housekeeping.

# bed2
alan (confused 1, calling out): Doug? Under the duvet? Nope.

# bar
phil (amused 1, calling half-heartedly): Doug? If you're back there, pour me one.

# frame
alan (confused 2, slow and puzzled) {look_around}: Guys? Doug's gone. So is his mattress.

# gone
phil (calm 1, shrugging it off) {shrug}: He went for breakfast. I'll call him.

# phone
alan (warm 2, answering cheerfully): Hello, you've reached Alan.
phil (deadpan 2, staring right at him) {>alan}: Alan. It's Phil.
alan (warm 2, delighted) {wave >phil}: Phil! Hi!
alan (confused 2, dawning slowly) {look_wrist}: Wait. This is Doug's phone.
phil (sarcastic 2, bone dry) {facepalm}: Incredible detective work.

# sound
stu (confused 2, freezing) {look_around}: Does anyone else hear a baby?

# baby
alan (tender 2, melting instantly) {cam=medium}: Well, hello, little man.
stu (panicked 2, hushed horror) {>alan}: Whose baby? You said you looked everywhere!
alan (earnest 1, matter of fact) {shrug}: I searched the rooms. This is a closet.

# take
phil (exasperated 2, heading for the door) {dismiss}: Not our baby. Let's find Doug.
stu (determined 2, standing firm) {point >phil}: We are not leaving him with a tiger.
alan (earnest 2, already buckling the carrier) {nod}: I'm with Stu. He even came with a harness.
phil (weary 2, giving in) {sigh}: Fine. Bring the baby.

# spiral
stu (anxious 2, pacing) {>phil}: Why is last night a total blank?
phil (smug 2, breezy) {shrug >stu}: Means it was legendary. Lighten up.

# rant
stu (sarcastic 2, building steam) {>phil}: Lighten up? Could it be the missing tooth?
stu (furious 2, faster and louder) {point}: Or the tiger? In the suite we demolished?
stu (shouting 3, cracking at the peak) {cam=close}: No, wait! It's the baby! We acquired a baby!

# hush
alan (earnest 2, gently scolding) {shush >stu}: Indoor voice, Stuart. Little ears.
stu (exasperated 2, through gritted teeth) {>alan}: Of course. Forgive me.
`);
