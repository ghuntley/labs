import { lines } from '../../../core/lines.js';

export default lines(`
# valet
alan (anxious 2, tugging at Phil) {>phil}: Doug wouldn't want us borrowing the convertible.
phil (calm 1, handing over the ticket) {dismiss}: Relax. We'll treat her like a queen.
alan (anxious 2, insistent) {>phil}: My dad adores that car. He trusted Doug with it.
phil (exasperated 2, turning on him) {>alan}: Alan, Doug could be lying in a hospital bed. The car can wait.

# crane
man (shouting 2, calling up to the crane) {voice=m1 as="Foreman" @foreman}: Easy! Lift it off the hand!

# spot
stu (confused 2, squinting into the sun) {point}: Guys. Isn't that Doug's mattress?
phil (surprised 2, lowering his sunglasses) {shades_off}: You've got to be kidding me.

# ask
phil (amused 1, strolling up, playing innocent) {>foreman}: Morning, chief. What's the story?
man (annoyed 2, gruff) {voice=m1 as="Foreman" @foreman >phil}: Some genius launched his bed out a window.

# laugh
phil (amused 2, fake hearty laugh) {laugh}: Ha! Vegas chews some folks right up.

# deny
phil (awkward 2, too defensive) {shrug}: Wow. Couldn't have been us. We were asleep.

# salute
man (amused 1, nodding along) {voice=m1 as="Foreman" @foreman}: Tell me about it.

# how
stu (desperate 2, low and miserable) {facepalm}: How did we even manage that?
phil (calm 2, patting his shoulder) {>stu}: We'll be fine, Stu.

# arrive
valet (warm 2, brisk and polite) {give >phil}: Your car, officers.

# cool
stu (panicked 2, barely breathing): Oh no.
phil (whispering 2, through a frozen smile) {whisper}: Everybody stay cool. Nobody say a word.

# tip
phil (whispering 1, aside) {>stu}: Got a five for the valet?
stu (cold 2, instant): No.
phil (smug 2, charming the valet) {point >valet}: Catch you next round, pal.
valet (amused 1, dry): Of course, officer.

# buckle
alan (tender 1, clicking the buckle): Snug as a bug, Carlos. Safety first.

# jam
stu (panicked 2, hyperventilating): This is a felony. Several felonies.
phil (joking 2, drumming the wheel) {>stu}: Try enjoying something for once.
stu (sarcastic 3, listing it off) {>phil}: We're in a stolen squad car, in gridlock, with a borrowed baby. Show me the fun bit.
alan (earnest 2, leaning in from the back): I like the squad car bit.
phil (triumphant 1, vindicated) {point}: Thank you, Alan.

# siren
phil (smug 2, reaching for the switch): Watch this.
stu (pleading 3, grabbing his arm): Phil, no. Phil, don't you dare.

# pa
phil (smug 2, booming through the loudhailer) {~radio}: Attention, motorists. Make a hole. Official business.
stu (sarcastic 2, sinking in his seat): Great. Draw more attention.

# drive
phil (joking 2, over the loudhailer) {~radio}: Blue sedan! Pull over and think about your life choices!
alan (giddy 3, cheering from the back) {fist_pump}: Carlos loves it! Do another one!
stu (panicked 3, clinging to the handle): Pull over! I want out!
phil (joking 2, over the loudhailer) {~radio}: Sir in the flamingo hat! Outstanding hat!
stu (shouting 3, horrified): We're on the pavement! Cars don't go on the pavement!
phil (triumphant 3, whooping) {laugh}: I missed my calling!
`);
