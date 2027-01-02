import { lines } from '../../../core/lines.js';

export default lines(`
# fume
stu (furious 2, ranting) {yell}: I'm telling everyone about that cruiser!
phil (weary 2, shrugging) {shrug >stu}: We're free. Drop it.
stu (angry 3, indignant) {point}: They zapped us for laughs! I need a soda.

# worry
phil (warm 1, noticing) {>alan}: You okay, Alan?
alan (sad 2, sincere) {>phil}: What if Doug's hurt? I can't lose anyone else.
alan (sad 2, faraway): Grandpa's passing wrecked me.
phil (tender 1, gently): How'd he go?
alan (sad 1, solemn) {nod}: Second World War.
phil (awed 1, respectful): Combat?
alan (calm 1, plain): Tobogganing. Same era.

# comfort
=a phil (warm 2, steady) {>alan}: We'll comb the car. We'll find him.
=b phil (joking 1, lightening) {shrug}: Doug survived clown camp. He's tough.
=r alan (anxious 1, small): Then why no call?

# bet
stu (annoyed 2, returning) {show}: Bet the car's totaled.
phil (annoyed 2, hushed) {shush >stu}: Read the room.
stu (sheepish 1, softer) {>alan}: Sorry, Alan.

# arrive
phil (anxious 2, eyes covered) {rub_eyes}: Can't look. How bad?
alan (surprised 2, delighted) {gasp}: Spotless!
phil (warm 2, exhaling) {sigh}: Told you. All good.

# cigar
stu (confused 1, holding up) {show}: A fancy cigar. Who smokes?

# shoes
phil (confused 2, dangling) {show}: Tiny loafers. Size six.
alan (earnest 1, certain): Doug wears canoes.

# pizza
alan (confused 1, sniffing) {sniff}: A fossilized stingray?
stu (disgusted 3, recoiling): Soggy pizza! It's oozing!
phil (disgusted 2, swerving): Out the window with it!

# thump
stu (scared 2, freezing): Hear that thumping?
alan (surprised 3, pointing) {point}: The trunk! It's Doug!
phil (panicked 3, swerving): No, no, no, no!

# open
stu (urgent 3, frantic) {point}: Pop it open!

# burst
chow (furious 3, exploding out) {yell as="Stranger"}: Vengeance!

# plead
=a alan (pleading 3, backing off) {plead >chow}: Same team! Trunks are the worst!
=b alan (pleading 3, offering) {plead >chow}: Nice robe! Need slippers?
=r chow (furious 3, swinging) {as="Stranger"}: Silence, peasant!

# after
phil (pained 2, rising) {groan}: Who was that lunatic?
stu (pained 3, clutching side): My spleen relocated.
alan (sad 1, dusting off): So rude. In a robe.

# confess
alan (sheepish 2, solemn) {>phil}: Confession. I spiked the herbal stuff.
stu (surprised 3, stunned) {gasp >alan}: You what?
alan (anxious 2, hurried) {shake_head}: It was meant to be a fun booster! From a guy by the liquor store.

# why
=a phil (confused 2, incredulous) {>alan}: Why, Alan?
=b stu (sarcastic 2, seething) {>alan}: And he seemed reputable?
=r alan (earnest 2, pleading) {plead}: I wanted a perfect night. He had honest eyebrows.

# erupt
stu (furious 3, exploding) {yell >alan}: That was Sky High! I'm down a tooth and up a wife!
alan (annoyed 2, offended) {>stu}: Jade's delightful.
stu (furious 3, lunging): You turnip!
alan (annoyed 1, prim): Language.

# reframe
phil (calm 2, intervening) {>stu}: Breathe. Honestly, this is good.
phil (warm 2, spinning) {shrug}: Better Alan than some creep.
stu (sarcastic 3, one clap): Hooray. Doug's in a ditch somewhere.
alan (calm 1, musing) {think}: Unlikely, statistically.
phil (determined 2, in charge) {beckon}: Enough. Back to the villa.

# help
alan (pleading 1, hand out) {>stu}: Hand up, Stuart?
stu (cold 2, walking off): Nope.
alan (pained 2, bumped): Oof!
stu (anxious 2, guilty) {gasp >alan}: Gosh! Sorry! You hurt?
`);
