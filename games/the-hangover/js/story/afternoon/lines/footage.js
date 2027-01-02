import { lines } from '../../../core/lines.js';

export default lines(`
# door
leonard (cold 2, checking watch) {check_watch}: You're behind schedule.
phil (weary 2, spent) {>leonard}: We pushed it a mile.
leonard (calm 1, ushering) {beckon}: Come see what the Champ found.
alan (anxious 2, glancing back) {point}: That cat needs therapy.

# tape
champ (calm 2, with remote) {show}: Security tape. Three thirty a.m.

# strut
phil (drunk 3, swaggering) {~radio}: Witness the champion strut!

# doug
stu (surprised 3, overjoyed) {point}: It's Doug!
phil (excited 2, relieved) {laugh}: Alive and strutting!
alan (proud 2, to the Champ) {>champ}: We're like brothers. Closer.
champ (annoyed 2, impatient) {>alan}: Watch the tape.

# cannon
alan (drunk 3, hollering) {~radio}: Behold! The human cannonball!
alan (excited 3, thrilled) {point}: I'm on TV!
doug (drunk 2, laughing) {~radio}: Alan, that's a fountain!
stu (drunk 2, giggling) {~radio}: You'll drain it, man!

# shame
phil (disgusted 1, slow turn) {>alan}: Really?
alan (sheepish 2, shrinking): Nailed the entry. I'll wait outside?
champ (cold 2, not looking) {point}: Touch nothing.
stu (awkward 2, distancing) {>champ}: We hardly know him.

# cruiser
champ (amused 2, curious) {>phil}: And the squad car?

# brag
=a phil (smug 2, leaning in) {shrug >champ}: Liberated from two dozy cops.
=b stu (anxious 2, prim) {>champ}: A valet misunderstanding.
=r champ (amused 3, booming) {laugh}: Respect. Up top!

# praise
phil (awed 2, laying it on) {>champ}: Such a regal, elegant beast.

# serenade
phil (drunk 3, crooning badly) {~radio}: Dance with me, stripy queen!
stu (drunk 3, cackling) {~radio}: She's leading, Phil!
phil (drunk 3, yelping) {~radio}: Too much dip!

# sick
champ (disgusted 2, head shake) {shake_head >phil}: Who tangos with a tiger?
phil (sheepish 2, owning it) {rub_head}: A deeply unwell man.

# end
champ (calm 1, clicking off): Tape's done.
stu (warm 2, grateful) {>champ}: Huge help. Doug was fine at three thirty.
phil (sheepish 2, sincere) {>champ}: Sorry we borrowed your tiger.
champ (amused 2, waving off) {dismiss}: Eh. Happens to the best of us.

# out
phil (smug 2, walking) {>stu}: Called it. He understood.
stu (amused 1, conceding) {nod}: Under all that? A marshmallow.
alan (deadpan 2, rubbing jaw) {rub_head}: A mean marshmallow.
`);
