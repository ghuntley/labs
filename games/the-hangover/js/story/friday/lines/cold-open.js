import { lines } from '../../../core/lines.js';

export default lines(`
# start
tracy (anxious 2, muttering to herself) {check_watch}: Five hours. Pick up, Doug. Pick up.

# doug
doug (warm 1, cheerful recorded greeting) {~phone}: Hi, it's Doug! Leave your name and I'll ring you right back.
tracy (anxious 2, tight) {sigh}: Doug, it's me. Again. Call me.

# stu
stu (proud 1, polished recorded greeting) {~phone}: Doctor Stuart Price, Bright Smile Dental. After the tone, please...

# phil
phil (smug 2, lazy recorded greeting) {~phone}: It's Phil. Leave a message. Or don't. I'm probably busy.

# florist
woman (warm 1, holding up an arrangement) {voice=f1 as="Florist" @florist}: Peonies for the arch, sweetheart?

# caterer
man (earnest 1, consulting a clipboard) {voice=m2 as="Caterer" @caterer}: Two hundred chairs. Is the groom still a yes?

# linda
linda (warm 1, approaching gently) {>tracy}: Any luck, darling?
tracy (exasperated 2, waving the phone) {>linda}: Straight to voicemail. All of them.
linda (amused 2, soothing) {dismiss}: It's Vegas, honey. No clocks, no windows. He's probably on a hot streak.
linda (proud 1, worldly) {point}: And nobody leaves the table on a hot streak.

# reply
tracy (annoyed 2, sharp): You do on your wedding day!

# reply2
tracy (anxious 2, wavering): Mom, what if they're in trouble?

# calm
linda (tender 1, patting her arm) {>tracy}: Breathe. He'll turn up.

# call
tracy (anxious 3, grabbing the phone): Hello?
phil (weary 2, clearing his throat): Tracy. Hey. It's Phil.
tracy (panicked 3, rising): Phil, where on earth are you all? I'm losing my mind.
phil (weary 2, slow): Okay. So. We messed up.
tracy (confused 2): Messed up how?
phil (desperate 2, stumbling): The bachelor party. The whole night. It got away from us, and... we lost Doug.
tracy (surprised 3): You what?
phil (desperate 2): We can't find him anywhere.
tracy (furious 2, disbelieving): The wedding is in five hours, Phil.
phil (deadpan 2, flat): Yeah. That's not looking good.
`);
