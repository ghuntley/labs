import { lines } from '../../../core/lines.js';

export default lines(`
# creep
stu (whispering 2, halting) {>phil}: Wait. What if the tiger's loose?
phil (exasperated 2, hushed) {facepalm}: Right. The tiger.
phil (whispering 2, baffled): Where'd it even come from?
stu (angry 2, too loud) {>alan}: If only we could remember!
phil (whispering 3, sharp) {shush >stu}: Volume!
alan (earnest 1, informative) {whisper}: Forgetting is a side effect.
stu (exasperated 2, defeated): You're immune to insults.
alan (warm 1, gracious) {nod}: Thanks.

# music
stu (whispering 2, listening): Who left music on?
phil (whispering 2, hand out) {shush}: Easy does it.

# guard
bodyguard (menacing 2, looming) {>phil}: Who're you?
phil (surprised 3, jumping): Whoa! Who're you?

# hush
champ (calm 2, finger raised) {shush}: Hush.
phil (awed 3, starstruck) {gasp}: The Champ?
champ (warm 2, savoring) {beckon}: Best part's coming. Sing with me.

# song
champ (singing 3, soulful power ballad) {song=ballad}: Thunder rolling down the boulevard.
alan (singing 2, earnest backing) {song=ballad}: Oh, oh, boulevard.
champ (singing 3, building) {song=ballad}: One more round and I'm hitting hard.
phil (singing 2, reluctant) {song=ballad}: Oh, oh, hitting hard.
champ (excited 2, urging) {beckon}: From the gut, fellas!
stu (singing 2, nervous, cracking) {song=ballad}: Here it comes, here it comes!
champ (singing 3, full belt) {song=ballad}: Bring the thunder home!

# ko
stu (panicked 3, shrieking): Alan!
phil (surprised 3, outraged) {>champ}: What was that for?
leonard (cold 2, flat) {>phil}: Explain the tiger in your bathroom.

# fan
phil (pleading 2, rambling) {plead >champ}: Huge fan. Reno, round twelve? Art.
champ (cold 2, curt): Start talking.

# explain
=a phil (earnest 2, plain) {>champ}: Our drinks got spiked. Total blank.
=b stu (weary 3, hollow) {shrug}: Just flatten us. I'm done caring.
=br phil (confused 2, alarmed) {>stu}: Nobody's getting flattened.
=c leonard (suspicious 2, pressing): Why take a tiger?
=d phil (sheepish 2, shrugging) {shrug}: We do dumb stuff when we're loopy.
=e leonard (annoyed 2, aside) {>champ}: Not buying it.

# jacket
stu (confused 2, probing) {adjust_glasses >leonard}: How'd you track us down?
leonard (calm 1, tossing it) {show}: Jacket in the tiger pen. Key card inside.
phil (surprised 2, grabbing) {gasp}: Doug's! He's the one we're missing!

# omar
champ (calm 1, unbothered): Never saw him. I was asleep.
leonard (deadpan 2, grim): Hope he didn't end up like Reggie.
champ (sad 1, hand on heart) {nod}: Poor Reggie.
stu (scared 2, gulping): Who's Reggie?
leonard (cold 1, dismissive) {dismiss}: Former employee.

# ask
phil (pleading 2, careful) {>champ}: Could we search your place?
champ (amused 2, chuckling) {laugh}: You'll be there anyway. Delivering my cat.
leonard (deadpan 2, flat): He sheds on the town car.

# kit
leonard (cold 1, handing over) {show >phil}: Vet kit. Knockout drops. Hide them in a steak.

# clock
champ (menacing 2, leaving) {check_watch}: Forty minutes. Don't make me visit twice.

# after
stu (awed 2, dazed): The actual Champ.
phil (sarcastic 2, flat): Astute, Stu.
stu (awed 1, admiring): Hasn't lost a step.

# check
phil (anxious 2, kneeling) {>alan}: Alan? You with us?
alan (confused 2, groggy): Did we win?
`);
