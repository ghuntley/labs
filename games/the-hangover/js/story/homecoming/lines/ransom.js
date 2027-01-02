import { lines } from '../../../core/lines.js';

export default lines(`
# truth
phil (weary 2, decided): Time to call Tracy.
stu (exasperated 2, relieved): At last, wisdom from Phil!
phil (determined 1, driving): Total honesty. The whole story.

# omit
=a stu (anxious 2, quickly): Maybe trim my wedding subplot.
=b alan (earnest 1, helpful): Including the notarized pact?
=r phil (annoyed 1, firm): Focus on Doug.

# dad
alan (sad 2, eyeing shreds): Dad's going to weep.
phil (calm 2, breezy): Just seats. I know an upholstery guy.

# crash
stu (panicked 3, pointing): Look out!

# dazed
stu (scared 2, coughing): Everyone alive?
alan (surprised 2, pointing) {point}: Bathrobe guy!

# out
thug1 (menacing 2, yanking) {beckon}: Out. Now.
stu (scared 3, recognizing): Eddie's fountain guys!
stu (pained 2, wincing): Ow! Whiplash!

# purse
chow (furious 2, imperious) {point as="Stranger"}: My handbag. Immediately.
alan (annoyed 1, correcting) {>chow}: Satchel.
chow (cold 2, crisp) {as="Stranger"}: Handbag. And you robbed the wrong man.
phil (pleading 2, hands up) {plead >chow}: Robbed? Last night's a blank. Help us out.

# story
thug2 (calm 1, explaining): Craps. You got hot. Boss rode along.
thug2 (cold 1, flat): Won eighty grand.
phil (awed 2, impressed): Eighty? Impressive.

# flash
chow (giddy 3, euphoric) {fist_pump as="Stranger"}: Roll on, golden boys!
alan (drunk 3, ecstatic) {horns}: The dice love me!

# swap
thug2 (cold 1, continuing): Then you walked off with his bag.
phil (confused 2, doubtful) {shake_head}: Very unlike us.
chow (disgusted 2, shaking bag) {show as="Stranger"}: And left me this trash.
alan (annoyed 2, indignant) {point}: Gummy worms aren't trash!

# hit
alan (pained 2, floored): Again?
phil (awkward 2, excusing) {>chow}: Ignore the beard. He's twelve inside.

# charm
phil (calm 2, smoothing) {>chow}: Identical bags. Honest mistake.
chow (furious 2, shrill) {as="Stranger" >phil}: You locked me in a trunk!
phil (surprised 3, pointing inward): I did?
thug2 (deadpan 2, flat): Your lucky charm, you said. A souvenir.
stu (giddy 2, stifling giggles) {laugh}: Lucky charm!

# hostage
chow (menacing 3, icy) {as="Stranger"}: Eighty grand, or kiss your friend goodbye.
phil (surprised 3, frozen) {gasp}: You've got Doug?
alan (desperate 3, shouting) {yell}: Doug! We're here!
thug1 (menacing 2, blocking) {>alan}: Heel, beard.

# fix
=a phil (pleading 2, fast) {>alan}: The bag's at the villa. Right, Alan?
=ar alan (confused 2, unsure) {shrug}: No idea. Sure.
=b stu (desperate 2, fumbling) {check_pockets >chow}: Do you take checks?
=br chow (cold 2, bored) {as="Stranger"}: Cash only, amateur.

# bored
chow (weary 2, yawning) {as="Stranger"}: Tedious. We're off.
stu (furious 2, outraged) {yell}: Forgive us for boring you!

# block
stu (determined 3, planted): Stop! You'll have to flatten me!
phil (urgent 3, alarmed): Stu, don't!

# dawn
chow (smug 2, from window) {as="Stranger"}: Big Rock, in the desert. Dawn. Cash.
chow (giddy 2, sing-song) {wave as="Stranger"}: Toodles!
stu (angry 3, after them) {yell}: Take his hood off, you animals!

# search
stu (exasperated 2, tossing): I already searched. It's gone.

# couch
phil (annoyed 2, digging) {groan}: One cufflink.

# piano
alan (confused 1, peering): Only piano in the piano.

# bar
stu (weary 2, slamming): Olives. Endless olives.

# money
phil (desperate 2, turning) {>stu}: Stu, your savings?
stu (sad 2, reluctant): Ten grand. Wedding fund.
phil (joking 2, shrugging) {shrug}: You're wed. And Melissa's the worst.
alan (earnest 1, chiming): Didn't she kiss a magician?
stu (exasperated 3, snapping): Cruise bartender!

# pizza
phil (disgusted 2, staring) {>alan}: Is that floor pizza?
alan (calm 1, chewing) {eat}: Waste not.

# plan
stu (desperate 2, sinking) {facepalm}: We're doomed.
alan (excited 2, holding a book) {show}: No bag. But feast your eyes.
`);
