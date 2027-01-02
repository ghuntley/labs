import { lines } from '../../../core/lines.js';

export default lines(`
# tour
foltz (deadpan 2, bored guide) {point}: Recruits, behold the Bench of Bad Choices.
man (amused 2, snickering) {laugh voice=m4 as="Recruit" @recruit}: Say cheese!
alan (proud 1, posing) {thumbs_up}: My left side, please.

# dial
phil (whispering 2, urgent) {whisper >stu}: Hold still. I'm buying us a day.

# call
phil (excited 2, fake breezy): Tracy! It's Phil!
tracy (surprised 1, lounging) {~phone}: Phil? Where'd you all get to?
phil (smug 2, laying it on): Hotel spa. Cucumbers everywhere.

# spa
=q1 tracy (confused 1, mild) {~phone}: Why isn't Doug calling?
=a phil (joking 2, improvising): Pact. We each call someone else's girl.
=b phil (awkward 2, fumbling): He's buried in hot rocks.
=br tracy (suspicious 1, puzzled) {~phone}: Buried?
=q2 tracy (calm 1, easy) {~phone}: So what's up?
=c phil (excited 2, overselling): Free extra night! Butler and all. Home by morning.
=d phil (anxious 2, too honest): Minor legal snag. Over towels.
=q3 tracy (anxious 2, doubtful) {~phone}: Phil, the wedding's tomorrow.
=e phil (warm 2, reassuring): Up at dawn. Hours to spare.
=f alan (earnest 2, leaning in): The spa has handcuffs!
=fr tracy (confused 2, baffled) {~phone}: What kind of spa?
=er tracy (calm 1, relenting) {~phone}: Okay. If you're sure.

# summon
garden (annoyed 2, barking) {beckon}: You three. Room three. Now.
phil (urgent 2, rushing): Masseuse is here. Bye!

# tangle
stu (anxious 2, directing): Your other left!
alan (determined 2, straining): I'll climb over.
phil (annoyed 2, yanked): Quit yanking!

# news
franklin (smug 2, strolling in) {>phil}: Good news. Found your convertible.
phil (excited 2, relieved) {>stu}: See? Looking up.
franklin (sarcastic 2, savoring): Five a.m. Parked mid-boulevard.
garden (deadpan 2, reading) {show}: Note said, no meter. Here's four bucks.

# note
stu (sheepish 2, wincing) {adjust_glasses}: My handwriting.

# bad
franklin (cold 2, heavy): Bad news. Judge is out till Monday.
stu (desperate 2, pleading) {plead >franklin}: We have a wedding tomorrow!
garden (annoyed 2, flat) {>stu}: You swiped a cruiser.
alan (earnest 2, correcting) {>garden}: Recovered. A plaque would suffice.
franklin (angry 2, mocking): Same clowns every weekend. Woo hoo, Vegas!
garden (sarcastic 2, echoing): Woo hoo.
franklin (furious 2, slamming down) {slam_table}: Not in my house!

# deal
=a phil (earnest 2, humble, sly) {>franklin}: That cruiser was yours, I take it?
=b stu (anxious 2, officious) {adjust_glasses}: I demand my rights. All of them.
=br garden (deadpan 2, unmoved): Adorable.
=c franklin (suspicious 2, guarded): Maybe.
=d phil (calm 2, confiding): I'm a teacher. Misplace a student, it haunts you.
=e alan (confused 2, chiming in) {>phil}: Where's he going with this?
=f phil (smug 2, closing) {>franklin}: Let's keep your missing car out of the gossip. Quietly.
=g phil (awkward 2, overreaching): Twenty bucks and a handshake?
=gr franklin (annoyed 2, flat): Try again.

# heart
franklin (amused 2, slow grin) {>phil}: Any weak tickers among you?
stu (confused 2, hesitant): No?

# demo
franklin (excited 2, showman) {beckon}: Recruits! Live stun gun demo!
stu (panicked 2, backing up): Live what?
garden (deadpan 2, stepping in) {>stu}: Option one. Up close.

# zapped
stu (pained 3, from the floor): Why?!
franklin (amused 2, booming) {point >phil}: Option two, distance. Handsome, you're up.
franklin (annoyed 1, waving off) {dismiss >alan}: Sit, lumberjack.

# plead
phil (pleading 2, hands out) {plead >garden}: Let's be adults here.
franklin (excited 3, egging on) {fist_pump}: Light him up!

# down
franklin (giddy 3, howling) {laugh}: Textbook form!

# alan
franklin (amused 2, reloading) {beckon >alan}: Lumberjack. Your turn.
alan (determined 2, squaring up) {nod}: Challenge accepted.

# still
garden (surprised 2, impressed): Still standing?
alan (confused 1, tingling): My beard's fizzy.
franklin (calm 2, to the class): Big ones need seconds.

# end
franklin (excited 2, herding out) {beckon}: Who wants fingerprints?
`);
