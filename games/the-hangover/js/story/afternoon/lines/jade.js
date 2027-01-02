import { lines } from '../../../core/lines.js';

export default lines(`
# hall
alan (earnest 2, rambling) {think}: Just like that film. Three bachelors, one baby, one mustache.
phil (annoyed 2, through his teeth) {dismiss >alan}: Zip it, Alan.
stu (anxious 2, squinting) {look_around}: Which door?
alan (calm 1, matter of fact): Eight twenty-five.

# wrong
phil (confused 1, reading a number): Not this one.

# phone
jade (anxious 3, frantic on the phone) {^off}: I already called the sitter!

# door
jade (surprised 2, huge relief): He's here! Gotta go.
jade (tender 2, taking the baby) {>alan}: Sweet pea! Mommy was frantic.
jade (warm 2, turning to Stu) {>stu}: Hello, husband.

# kiss
stu (awkward 3, stiff as a board): Mm. Hi.
jade (amused 2, looking them over) {laugh}: Did a bus hit you guys?
phil (sheepish 2, easing in) {shrug >jade}: We hoped you could fill us in.
jade (confused 2, breezy) {shrug}: I went for coffee and you all vanished.
jade (amused 2, to Stu) {>stu}: So quiet today.
stu (awkward 3, squeaking) {shake_head}: This is my usual volume.
jade (giddy 2, delighted): Adorable. Come in. Tyler needs his bottle.

# tyler
alan (sad 2, wounded) {>phil}: Tyler?
phil (warm 1, consoling) {nod >alan}: He had a Carlos face.

# ask
jade (suspicious 1, arms folded) {>phil}: Why's everyone acting weird?
phil (awkward 2, clearing throat) {>jade}: It's Jade, correct?
jade (amused 2, swatting air) {laugh}: Phil, stop!

# doug
=a phil (calm 2, smooth) {>jade}: Remember our buddy Doug?
=b alan (earnest 2, blurting) {show >jade}: Seen a groom? Smells like soap.
=r jade (excited 2, beaming) {gasp}: Our best man! Obviously.
phil (anxious 1, lower): He's missing.
jade (amused 3, laughing it off) {laugh}: Ha! That rascal.

# fuss
jade (tender 2, soothing): Hungry boy. I'll feed him in the nursery.

# ring
phil (amused 2, nudging) {>stu}: She's lovely, Stu. Bravo.
stu (panicked 3, strangled) {point >phil}: She has Grandma's ring!
phil (surprised 2, double take) {double_take}: The proposal ring?
stu (desperate 3, spiralling) {rub_head}: Three generations, zero scratches!
alan (confused 2, sincere) {think}: Did Grandma elope here too?

# poster
stu (confused 1, reading) {adjust_glasses}: Midnight Revue. She works nights.

# back
jade (warm 2, returning) {sigh}: All fed and happy.
phil (awkward 2, fishing) {>jade}: When'd you last see Doug?
jade (calm 1, recalling) {think}: The wedding. Around one. Then I rushed back to work.
jade (warm 1, casual): After close I brought Tyler over. You were out cold. No Doug.
jade (tender 2, to Stu) {>stu}: So I tucked my hubby in.
alan (proud 2, approving) {nod >stu}: Grrr.

# job
alan (earnest 2, hand up) {>jade}: Night shift. Nurse? Croupier?
jade (amused 2, obvious) {shrug}: Dancer, silly. At the Midnight Revue.
jade (giddy 2, gushing) {>stu}: But that's done. My husband's a doctor!
stu (sheepish 2, small) {adjust_glasses}: Dentist.

# nap
jade (tender 1, hushed): He's napping. Door's shut.

# arrest
franklin (shouting 3, bursting in) {point}: Police! Freeze!
stu (panicked 3, yelping): Sweet mercy!
phil (urgent 2, hands up) {plead}: Okay! Cooperating!
`);
