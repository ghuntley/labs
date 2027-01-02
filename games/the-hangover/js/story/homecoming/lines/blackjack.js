import { lines } from '../../../core/lines.js';

export default lines(`
# walk
alan (determined 2, striding) {shades_on}: Mathematics has arrived.
stu (anxious 2, muttering) {>alan}: Guard my savings with your life.
jade (excited 2, bright) {>stu}: Relax. Lucky earrings.

# lesson
alan (calm 2, professorial) {think}: Small cards, plus one. Big cards, minus one. High count, bet big.
stu (confused 1, doubtful): That works?
alan (proud 2, serene) {nod}: Ask Uncle Gary.

# wrong
alan (calm 1, patient): Again. With feeling.

# buyin
dealer (calm 1, announcing): Ten thousand, coming in.
alan (excited 3, clapping) {clap}: Let the cards sing!

# win1
alan (triumphant 3, crowing) {fist_pump}: Weep, casino!

# win2
jade (giddy 3, cheering) {cheer}: Unstoppable!

# win3
alan (smug 2, hushing) {dismiss}: Hush. Genius at work.

# lose1
alan (furious 2, slapping felt) {slam_table}: Sabotage!

# split
man (deadpan 2, bystander) {voice=m2 as="Gambler" @gambler}: Stranger, that's a lunatic move.
alan (triumphant 2, smug) {thumbs_up}: And yet.

# streak
stu (awed 2, whispering) {whisper >jade}: He keeps winning.

# watch
stu (anxious 2, low) {>jade}: Pit boss. Watching him.
pitboss (suspicious 2, into cuff) {whisper}: Eyes on the beard.

# heat
jade (whispering 2, urgent): Cool it, sweetie. They're staring.

# signal
stu (whispering 3, urgent) {>jade}: Jade. Now.
jade (determined 2, ready) {nod}: Showtime.

# tumble
jade (surprised 3, theatrical): Eek! My ankle!

# fuss
pitboss (anxious 2, rushing) {>jade}: Ma'am, you okay?
jade (sheepish 2, overacting): Silly me! Gambling makes me wobbly.

# act
=a jade (pained 3, soap opera) {>pitboss}: Avenge me!
=ar pitboss (anxious 2, flustered) {beckon}: Ice! Fetch ice!
=b jade (awkward 2, slipping): I'm fine. I mean, ouch.
=br pitboss (suspicious 1, squinting): Which ankle?
=c stu (urgent 2, barging in) {>pitboss}: Back up! My wife! I'm a doctor!
=d stu (awkward 2, poking) {>jade}: Tender here? Here?
=dr jade (pained 2, on cue): Ow! Everywhere-ish.

# leave
stu (calm 2, brisk) {nod}: She's cured. Let's roll.
stu (sheepish 2, tipping) {>pitboss}: Too much shrimp. For your trouble.

# count
stu (awed 3, finishing): Eighty-two thousand four hundred!
phil (triumphant 3, laughing) {laugh}: Alan, you beautiful genius!
alan (warm 2, touched): Takes one to know one.

# next
phil (excited 2, scheming): Next week we bankrupt this town!
stu (annoyed 2, refocusing): Or rescue Doug?
alan (sheepish 1, recalling): Next week's mime camp anyway.

# back
phil (triumphant 3, pounding wheel) {fist_pump}: Luck's turned! We're so back!

# song
alan (singing 3, joyful chant) {song=chant}: Cash in the sack, Doug coming back!
alan (singing 3, bouncing) {song=chant}: Three amigos, never off track!
phil (triumphant 2, cheering): Go, Alan!
alan (singing 3, wobbly and grand) {song=chant}: Best pals in the west, forever and a day!
alan (singing 2, self-correcting) {song=chant}: Four pals! Doug counts! Hooray!
`);
