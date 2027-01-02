import { lines } from '../../../core/lines.js';

export default lines(`
# exam
valsh (weary 2, distracted, mid-examination) {dismiss}: As I said. Mild concussion, bruised ribs. Nothing dramatic.
valsh (amused 1, dry aside) {>phil}: Though none of you could tell me how.

# count
stu (anxious 2, leaning in) {>valsh}: How many of us came in?
valsh (confused 1, thinking back) {think}: You three. No baby, I'd remember a baby. And one more fellow.
phil (urgent 2, stepping forward) {>valsh}: That's Doug! Was he all right?
valsh (amused 2, chuckling) {shrug}: Perfectly. Loopy as a balloon. All four of you were.

# felix
valsh (calm 1, back to his patient) {>felix}: Now, Felix. Follow my finger. And tell me when you hear the beep.

# reflex
valsh (amused 1, encouraging) {nod >felix}: Lovely reflexes. One more for luck.
felix (warm 2, grateful and slow) {nod >valsh}: Thank you, doctor. Thank you.

# leave
valsh (urgent 1, already walking off) {check_watch}: Gentlemen, I have surgery on four. Excuse me.

# chase
phil (urgent 2, hurrying after him) {beckon}: Doc! Two more minutes, that's all we need.

# bribe
valsh (smug 1, without breaking stride): Tuck it in the coat pocket. I just scrubbed in.

# charm
phil (smug 2, laying it on) {>valsh}: A donation. For the, uh, doctor's coffee fund.

# walk
valsh (amused 1, pocketing it) {beckon}: Walk with me.

# chart
valsh (neutral 1, reading briskly): Phil Wenneck. Admitted two forty-five a.m. Concussion, bruising. Routine.

# doctor
stu (proud 1, reaching for the chart) {adjust_glasses >valsh}: May I? I'm a doctor myself.
valsh (deadpan 2, not looking up): You mentioned that. Repeatedly. You're a dentist.

# blood
valsh (surprised 2, stopping short): Well, now. Your blood work's back. You were full of Sky High.
phil (confused 2, blank) {>valsh}: Full of what?
valsh (calm 1, clinical): A party mix. Big night, total blank the next morning. Someone slipped it to you.

# all
stu (confused 2, gesturing at everyone) {>valsh}: But none of us remember. Who gets to all four of us?
alan (awkward 1, gazing at the ceiling) {look_around}: Baffling.

# fine
valsh (calm 1, closing the chart) {dismiss}: It's worn off. You'll live. Good day.

# more
stu (pleading 2, blocking his way) {plead >valsh}: Please. Anything we said? Anywhere we'd been?
valsh (confused 1, recalling) {think}: You did go on about a wedding.

# grab
phil (annoyed 2, reaching for the pocket) {>valsh}: Doug's wedding. Tomorrow. Give me my hundred back.
stu (urgent 2, holding him back) {>phil}: Phil, let him finish.

# chapel
valsh (annoyed 1, precise): A wedding you'd just attended. At the Littlest Chapel. You called it epic.
valsh (cold 1, turning to go) {wave}: Best of luck. I really must run.

# where
phil (urgent 1, calling after him): Where is that?
valsh (sarcastic 2, over his shoulder) {dismiss}: Corner of Buy a Map and Buzz Off. I'm a surgeon, not a concierge.
`);
