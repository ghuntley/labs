import { lines } from '../../../core/lines.js';

export default lines(`
# hair
doug (anxious 2, fussing) {>stu}: Hair check?
stu (warm 1, kind) {nod}: Flawless.
doug (anxious 1, hopeful): Phil-level?
stu (amused 1, dry): Peak Phil.

# aisle
phil (tender 2, murmuring) {>doug}: She's stunning.

# altar
doug (sheepish 2, whispering): Sorry I'm tardy.
tracy (suspicious 2, whispering): Where did you vanish to? And why so red?
doug (awkward 2, tiny shrug): Vegas. Long tale.

# vows
minister (warm 1, kindly): Dearly beloved, love is patient. Today, very patient.

# vow
=a doug (tender 3, heartfelt) {>tracy}: I promise you'll never have to wonder where I am again.
=b doug (earnest 2, rambling) {>tracy}: I did a lot of thinking yesterday. On a roof. About you.
=r doug (pleading 2, quiet): Forgive me?
=y tracy (tender 2, melting) {nod}: This once.

# kiss
minister (warm 2, joyful): Go on. Kiss your bride.

# family
kid (excited 3, running) {wave voice=kid1 as="Phil's son" @son}: Daddy!
phil (warm 3, beaming) {>son}: Hey, champ!
stephanie (sarcastic 2, teasing) {>phil}: Sorry, do I know you? I'm a married woman.
phil (amused 2, grinning): Cute. Come here.
phil (warm 2, to son) {>son}: How was soccer?
kid (proud 3, bouncing) {fist_pump voice=kid1 as="Phil's son" @son}: Two goals! One for us!

# corner
melissa (cold 2, intercepting) {>stu}: Dodging me, Stuart?
melissa (disgusted 3, recoiling) {gasp}: Your tooth! Revolting.
stu (awkward 2, deflecting) {>alan}: Meet Alan. Bride's brother.
alan (warm 2, bowing) {>melissa}: Charmed.

# m1
melissa (angry 2, clipped): Napa has no record of you.

# n1
=a stu (determined 2, steadying): Correct. I went to Vegas.
=b stu (sheepish 1, wobbling): About Napa, funny story...
=br alan (whispering 2, coaching) {whisper}: Spine, Stuart.
=r melissa (furious 2, shrill): Vegas? You?

# n2
=a stu (determined 2, firmer): For my best friend. Like groomsmen do.
=r melissa (cold 2, scornful): You don't do that.
=c stu (triumphant 2, gaining) {point}: Yet I did! Puzzle that out!

# n3
=a stu (angry 2, spilling out): I'm through taking orders from you!
=r melissa (furious 3, shrill): Relationships don't work like that!
=c stu (triumphant 3, unleashed): Perfect. This one's cancelled!

# n4
melissa (cold 2, icy): As of when?

# n5
=a stu (triumphant 3, jabbing) {point}: As of you and that cruise waiter! Kaboom!
=r alan (whispering 2, correcting) {whisper}: Bartender.
=c stu (proud 2, smoothly) {nod}: Bartender! Thank you, Alan.

# free
stu (calm 2, lighter): You're mean, Melissa. All the way down.
stu (excited 2, turning) {>alan}: Alan? Shall we boogie?
alan (excited 3, eager) {horns}: We shall.

# parting
alan (warm 2, polite) {>melissa}: A delight meeting you.
melissa (furious 2, icy): Scram.
alan (earnest 2, confiding): I'm studying mixology.
melissa (disgusted 3, snapping): Buzz off.
alan (calm 1, gracious) {nod}: Perhaps later.

# dance
phil (excited 3, cheering) {cheer}: Go, Stu!

# study
doug (anxious 1, entering) {>sid}: You rang, Sid?
sid (warm 2, rising) {beckon}: There's the groom. How was Vegas?

# sidtalk
=a doug (sheepish 2, dry): Memorable.
=b doug (awkward 2, oversharing): Tigers. Plural. Kidding.
=r sid (amused 2, chuckling) {laugh}: Good man. Waxed the tires?
=c doug (awkward 3, tight): So much wax.

# cake
sid (annoyed 1, grumbling): Fourteen hundred for cake. Criminal.
doug (anxious 2, blurting): Sid. The convertible...

# gift
sid (annoyed 2, exasperated): Tracy blabbed, didn't she?
doug (confused 2, lost): Blabbed what?
sid (proud 2, beaming) {show}: She's yours. From Linda and me.
doug (surprised 3, giddy relief) {laugh}: You're kidding! Thanks, Dad. I mean Sid!

# patio
phil (warm 2, relaxed): Lovely wedding. Give it eight months.
doug (amused 2, laughing) {laugh}: Jerk.
stu (sad 1, wistful) {sigh}: Shame none of us remember the party.

# camera
alan (excited 2, revealing) {show}: Look what was under the seat.
phil (surprised 2, reaching): Hey, my camera!
alan (awed 2, grave): The photos are worse than feared.

# pact
doug (determined 2, firm): One look. Together. Then we wipe it.
stu (anxious 2, hand up): Or wipe it now?
phil (determined 2, eager): And never learn about my concussion? No.
alan (calm 1, nodding): It's in there.

# agree
doug (determined 2, hand out): Agreed?
phil (determined 1, in): Agreed.

# look
stu (surprised 3, horrified): Oh, heavens!
alan (giddy 3, delighted) {laugh}: Legendary!
`);
