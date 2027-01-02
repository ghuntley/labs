import { lines } from '../../../core/lines.js';

export default lines(`
# explain
stu (excited 2, racing): Doug's mattress. On the statue.
phil (confused 1, driving): Yeah, launched from our room.
stu (triumphant 2, pouncing): Hotel windows don't open!
phil (awed 3, dawning) {gasp}: So he dropped it. As a signal!

# who
phil (confused 2, glancing): What tipped you off?
stu (proud 1, nodding back): Doug. Other Doug.
otherdoug (amused 1, shrugging): I'll take it.
alan (confused 2, lost): And our Doug is where?

# roof
stu (urgent 2, plain): The roof! We stashed him up there for laughs.
phil (amused 3, recalling) {laugh}: Like summer camp! The floating dock!
stu (anxious 2, sober): Funnier when we remembered.
otherdoug (deadpan 2, judging): You people need helmets.

# hunt
phil (shouting 3, bursting out) {yell}: Doug!
alan (shouting 2, hands cupped) {yell}: Marco!

# vent
phil (anxious 1, checking): Nothing. Keep looking.

# bottle
stu (urgent 2, lifting) {show}: Friday's bottle. We're close.

# found
alan (excited 3, hollering) {wave}: Found him! Over here!

# alive
phil (excited 3, overwhelmed) {laugh}: You're alive! We looked everywhere!
doug (confused 3, croaking) {rub_eyes}: What's happening?

# tact
=a phil (joking 2, tactless) {>doug}: Great color, though. Jealous.
=b phil (smug 2, tapping watch) {check_watch >doug}: Hustle, groom. You're holding us up.
=r doug (furious 3, rasping) {>phil}: It's my wedding day, you jerk!

# burn
doug (pained 3, recoiling): Ow! My everything!
alan (tender 2, reaching) {>doug}: Nobody blames you, Doug.
doug (furious 2, hoarse) {dismiss}: Hands off. Mouths shut. Home.

# flights
stu (weary 2, hanging up) {>phil}: Every flight west is full.
phil (anxious 2, grasping): Burbank?
stu (deadpan 1, flat): Full.
doug (desperate 3, cracking) {rub_head}: My wedding's this afternoon!

# drive
phil (determined 2, resolved) {>alan}: Where's the car, Alan?
alan (calm 1, with ticket) {show}: Incoming.
phil (determined 3, rallying) {fist_pump}: We drive. We make it.

# spot
jade (warm 2, softly): Hey, Stu.
phil (annoyed 2, warning) {point >stu}: Sixty seconds. Then we go.
doug (confused 2, squinting) {>alan}: Where's his tooth?

# bye
stu (warm 2, shy): You were amazing last night.
jade (tender 2, gently) {>stu}: Skip the speech. We got carried away.
jade (warm 1, offering) {show}: Here. Your ring.
stu (sheepish 2, taking it) {rub_head}: Grandma's heirloom. What possessed me?

# tooth
jade (amused 2, teasing): You also extracted your own tooth.
stu (surprised 3, aghast) {gasp}: Myself? Why?!
jade (amused 2, giggling) {laugh}: Alan doubted your dental skills.
jade (proud 2, sweet): You proved him wrong.
stu (sarcastic 2, showing gap) {show}: Victory tastes drafty.

# top
alan (determined 2, wrestling): Roof down. Safety protocol.
phil (exasperated 3, shoving): Leave it! Get in!

# date
=a stu (awkward 2, hopeful) {>jade}: Dinner next weekend? My treat.
=b stu (awkward 3, fumbling) {adjust_glasses >jade}: Do you consume dinner? Near me?
=r jade (surprised 2, pleased): A real date?
=c stu (tender 2, smiling): One I'll actually remember.
=d jade (tender 2, smiling) {nod}: Count me in.

# go
phil (shouting 2, honking): Stu! Move!
jade (tender 1, waving) {wave}: Bye, Doctor.
`);
