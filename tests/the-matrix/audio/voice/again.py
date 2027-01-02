"""Reworded direction for lines whose first reading fell flat. One per row: line | rewording | another rewording."""

_ROWS = """
oracle/force.1 | gently teasing, with a patient smile | light and knowing, mildly entertained
dojo/strong.1 | wincing and annoyed, catching his breath | grudging respect through sore ribs
white-rabbit/club2.1 | playful and flirty, speaking softly up close | sly and teasing, with a smile
cypher/code.1 | fascinated, drawn closer | curious wonder, trailing off
bullet-time/how.1 | astonished and amazed | stunned admiration, hardly believing it
white-rabbit/knock.2 | cheerful and carefree, calling loudly | upbeat, happy-go-lucky greeting
rooftops/wreck.7 | curt, bored authority | a cold, impatient command
the-one/love.2 | quietly brave, holding back tears | soft and steady, with deep resolve
plan/look_towers.1 | cool, clinical pride in perfect order | detached and exact, faintly pleased
fire-escape/swarm.4 | quiet, unshakable faith | low and gentle, full of belief
fire-escape/hall.2 | pushing on, out of breath but focused | gritty resolve while running
metacortex/call.3 | hushed amazement | in awe, hardly daring to say the name
lobby/freeze.1 | loud, hard command | barking an order with authority
cypher/deal.2 | brusque and icy, ending the conversation | curt and dismissive
walls/found.2 | shouting an alarm, loud and clear | loud, urgent warning
plan/rank.3 | steady and decisive | calm, unshakable command
unplugged/love.3 | horrified and repulsed, low and cold | stunned contempt
red-dress/dodge.1 | incredulous, half laughing | amused disbelief, as if that is absurd
white-rabbit/ask2.1 | unsure and uneasy | vulnerable, quietly worried
trace/breach.2 | harsh, practised police command | loud and aggressive
white-rabbit/invite.2 | friendly and inviting, grinning | easygoing and welcoming, full of charm
interrogation/lives2.2 | indifferent and icy | flat, bored contempt
jump/edge.2 | nervous, psyching himself up | jittery, trying to sound brave
lobby/wave.2 | shouting orders with force | loud, commanding battlefield shout
neb/deck.1 | composed and welcoming | calm, assured host
subway/arrive.1 | quick and focused, slightly out of breath | brisk and urgent
walls/base.4 | calling out sharply | loud, impatient shout
helicopter/exit.2 | fond and weary | warm gratitude, exhausted
neb/switch.1 | unimpressed and aloof | cool scepticism, looking him over
dojo/rules.3 | daring him, supremely confident | a firm, assured challenge
walls/meet.3 | icy indignation, each word precise | stiff, offended and cold
white-rabbit/wake.3 | slowly puzzling it out | bewildered, reading something strange
metacortex/yes.1 | dull and resigned | flat, going through the motions
ambush/bricked.3 | alarmed objection, quick and worried | tense warning
walls/base.2 | urgent command, straining | loud and pressing
metacortex/spotted.1 | shouting in alarm | loud, sudden shout
chase/trust.1 | deeply reassuring, full of faith | tender and certain, with quiet conviction
metacortex/boss.4 | haughty and pointed | cold, superior lecture
white-rabbit/ask2.2 | unhurried, quietly patient | composed and knowing
sentinel/what.1 | a puzzled whisper | whispering, confused
cypher/code.5 | lecherous and self-satisfied | gloating with a sleazy grin
subway/empty.1 | quietly gloating, savoring his advantage | soft, cruel satisfaction
white-rabbit/name.5 | knowing, with a hint of a smile | lightly teasing
neb/work.1 | weary and blunt | tired, plainspoken
flight/call.1 | serenely confident | unshakably calm and sure
construct/deny.2 | steady and kind, but immovable | tranquil firmness
construct/one.4 | heavy with years of longing | worn down, deeply personal
jump/hall.4 | insinuating, planting doubt | sly and needling
oracle/vase.3 | dryly amused | deadpan, with a smirk
white-rabbit/name.6 | sheepish, laughing at himself | awkward and good-humored
cypher/order.3 | lost, genuinely puzzled | blank confusion
plan/believe_a.1 | sincere and unwavering | heartfelt resolve, calm and sure
white-rabbit/rabbit.1 | sweet and coaxing | soft, inviting and affectionate
unplugged/deal.5 | terrified and trembling | horrified, voice shaking
oracle/look.4 | serious now, gentle and direct | calm, kind and frank
interrogation/lives.3 | harder and more threatening | cold accusation with an edge
neb/ask.2 | soothing and reassuring | gentle, patient comfort
back-in/opt_trinity.1 | quietly caring, just between them | soft and protective
sentinel/squid.3 | bleak and grim | hard, grave finality
jump/bet.1 | hushed, nervous excitement | anxious but hopeful
red-pill/fate2.1 | hesitant and unsure | uncertain, second-guessing himself
white-rabbit/feel.1 | tentative and uneasy | nervous confession, halting
red-pill/ops.2 | hurried and focused | quick, under pressure
plan/rank.1 | icy, restrained anger | fierce but tightly controlled
red-dress/what.1 | wary and uneasy | guarded and nervous
rooftops/wreck.3 | utterly toneless | robotic and flat
chase/trust.2 | steadfast and reassuring | slow, immovable resolve
oracle/welcome.3 | serene and gracious | peaceful and gentle
sentinel/warn.2 | tense, concentrating | worried and focused
the-one/emp.2 | shouting with everything he has | loud, desperate command
trace/street2.2 | indignant, raising his voice | offended and loud
construct/void.5 | patient teacher, clear and composed | measured and instructive
red-pill/alice.1 | kindly amused, smiling | warm, gentle humor
white-rabbit/name.7 | wry and understated | dry humor
construct/sun.2 | weary irony | tired and wry
adams-street/stay.1 | earnestly imploring | soft, heartfelt appeal
unplugged/zap.3 | anguished roar | furious, grief-stricken cry
back-in/opt_cypher.1 | flippant, hiding nerves | forced casualness with a smirk
cypher/wheat.1 | bright and enthusiastic | eager and chatty
oracle/verdict.4 | deflated and quiet | hollow disappointment
oracle/fate.5 | sorrowful and gentle | grave, quiet sadness
oracle/verdict.9 | relieved and rueful | light, sheepish relief
oracle/vase.7 | mischievous delight | playfully savoring a puzzle
ambush/bricked.2 | cool, commanding calm | steady authority
walls/go.1 | anguished cry | desperate shout
red-pill/greet.1 | delighted relief | warm, joyful welcome
trace/street2.1 | cocky and dismissive | arrogant amusement
dojo/morning.1 | beaming with cheer | bright, energetic greeting
walls/found.1 | soft, cold satisfaction | quiet, sinister realization
subway/ask.4 | tender and earnest | sincere and affectionate
metacortex/boss.3 | pompous self-importance | condescending corporate lecture
fire-escape/alley.2 | quiet, smug recognition | murmuring, satisfied
dojo/air.3 | sharp command | curt and demanding
fire-escape/drop.2 | sore and weary | aching exhaustion
bullet-time/how_b.1 | shaken and bewildered | dazed honesty
ambush/plans.6 | rapid and focused | quick, efficient urgency
construct/go.1 | ashamed admission | quiet, guilty sadness
fire-escape/flat.3 | hurried, flustered apology | rushed and apologetic
ambush/sweep.3 | tense whisper | whispering urgently
cypher/rich.1 | delighted with himself | vain and pleased
adams-street/meet2.1 | bleak and resigned | uneasy, hollow question
chase/lost.3 | controlled urgency, in command | firm and focused
neb/found.3 | absolute conviction | low, unshakable certainty
helicopter/exit.3 | overjoyed and warm | beaming with happiness
white-rabbit/refuse2.1 | awkward deflection | wry and uncomfortable
red-dress/prog.2 | utterly serene | tranquil and unhurried
plan/rank.2 | [building authority] You need me, and I outrank you. [cold and cutting] Argue, and the only place you're going is hell. | commanding, with rising force
neb/ready.1 | low and searching | intense, testing him
helicopter/exit.5 | keen and efficient | brisk confidence
plan/agents.2 | clinical analysis, pausing in thought | detached reasoning
rooftops/wreck.6 | cold and deliberate | flat, ominous statement
flight/call.2 | level and assured | calm, knowing confidence
back-in/opt_blind.1 | amused old-timer, unbothered | knowing chuckle in the voice
helicopter/trace.4 | flat, merciless order | cold command
neb/found.2 | guarded hope | quiet worry
construct/panic.6 | grounding and firm | calm, commanding reassurance
ambush/stand.2 | loud police command | forceful shout
ambush/trap.2 | sudden, sharp command | explosive urgency
helicopter/approach.3 | shouting with focus | loud and determined
cypher/trade.5 | savoring the name with relish | slow, gloating pleasure
oracle/welcome.1 | gracious and welcoming | warm hospitality
construct/tv.4 | dark and ominous | low, chilling gravity
white-rabbit/deal.2 | quiet warning | low, guarded caution
red-dress/some.2 | grave and sorrowful | blunt, heavy truth
adams-street/car.5 | bored, threatening order | impatient menace
jump/hall.1 | sarcastic, stung underneath | mocking, with hurt pride
back-in/drive.4 | nostalgic and wistful | fond, distant memory
plan/problem.1 | brisk and impersonal | clipped report
oracle/kitchen.1 | homey and cheerful, busy | warm, folksy welcome
ambush/sweep.1 | firm order | stern command
plan/ship.2 | exhausted, holding in pain | drained and grieving
interrogation/lives.4 | cold verdict | icy finality
jump/die.2 | grave and solemn | somber weight
red-pill/pills.1 | solemn warning | weighty and commanding
neb/cypher.1 | joking with a bitter edge | sardonic humor
fire-escape/swarm.2 | grim and braced | low, steely dread
flight/street.1 | astonished disbelief | amazed and excited
unplugged/home.3 | gritting through pain | strained toughness
red-pill/rig.1 | amazed whisper | whispering in wonder
construct/desert.1 | grand, somber pronouncement | grave and imposing
flight/call.5 | rising determination | steady, growing resolve
bullet-time/how_a.1 | dazed and puzzled | genuinely lost
cypher/grub.3 | flat disgust | deadpan distaste
rooftops/chaser.1 | eerily calm | unhurried certainty
cypher/terms.2 | greedy daydreaming | indulgent and vain
unplugged/proof.2 | theatrical and mocking | smug showmanship
plan/oracle.2 | quiet dread | fearful, barely voiced
white-rabbit/how2.1 | wary and direct | uneasy challenge
walls/search.1 | flat puzzlement | mechanical confusion
red-dress/why.2 | calm, vivid recollection | measured storytelling
red-pill/mirror.1 | woozy and confused | dazed disbelief
unplugged/home.4 | fearful and hesitant | dreading the answer
ambush/saw_odd.1 | struggling to recall | halting and puzzled
trace/heard.2 | feigned confusion | suspiciously casual
dojo/load.3 | skeptical disbelief | dubious and confused
red-dress/red.1 | knowing tease | dryly amused
interrogation/offer.5 | tempting and manipulative | sly, enticing offer
subway/empty.2 | defiant, catching his breath | exhausted defiance
red-dress/dodge.2 | gently amused | a smile in the voice
white-rabbit/name.3 | modest, faintly smiling | light and understated
red-pill/what2.1 | evasive and nervous | guarded deflection
plan/agents.3 | flat continuation | toneless and even
cypher/scare.2 | mildly apologetic | easygoing apology
plan/farewell.1 | mourning, voice thick with sorrow | grieving softly, fighting tears
rooftops/stair.2 | fierce self-command | driving herself forward
subway/wake.1 | jolting awake in alarm | startled, panicked cry
trace/after.1 | tired and bitter | weary exhale of frustration
walls/cough.2 | frantic, guilty apology | panicked pleading
bullet-time/how2.2 | dry humor through a wince | pained and rueful
the-one/wake.3 | gentle reassurance | soft, loving and relieved
walls/take.2 | horrified cry | anguished protest
helicopter/rope.3 | straining hard, determined to hold on | gritted effort and reassurance
rooftops/stair.1 | forcing herself up through pain | hurt but defiant
plan/plug.3 | shocked outrage | incredulous and furious
oracle/kitchen.3 | tickled and delighted | warm, chuckling amusement
metacortex/window.2 | terrified disbelief | frantic refusal
the-one/love.5 | heartbroken confession of love | tender grief, meaning every word
helicopter/roar.1 | thunderous fury | a deep, powerful roar
walls/go.5 | anguished urgency | desperate command
ambush/trap.1 | mounting dread | horrified realization
unplugged/gloat.2 | slow, sadistic relish | venomous and intimate
plan/codes.1 | grave warning, urgency rising | dire and pressing
chase/dead.1 | trapped and frantic | panicked plea for help
unplugged/deal.1 | urgently bargaining | desperate, grasping for an argument
ambush/cut.1 | frantic warning | shouting in alarm
plan/hate.3 | revolted and unsettled | loathing mixed with dread
unplugged/apoc.1 | casual, chilling cruelty | unhurried sadism
subway/name.2 | defiant fury | a fierce, liberating shout
helicopter/trace.5 | quiet, vengeful promise | low, simmering threat
lobby/ride.1 | urgent shout | loud warning
plan/stop.3 | pained resignation | anguished but resolved
rooftops/booth.1 | urgent hope while running | breathless and desperate
unplugged/tr.3 | worried and insistent | anxious urgency
subway/tracks.1 | sinister hiss up close | cruel, gloating whisper
metacortex/rise.2 | sudden dread | alarmed gasp
oracle/sign.3 | intimate wisdom, deeply sure | knowing and heartfelt
fire-escape/drop.1 | shouting urgent directions | loud, rapid command
the-one/love.6 | fierce, desperate declaration of love | pleading with everything she has
construct/one.5 | profound, quiet faith | solemn and deeply moved
chase/alarm.1 | startled alarm | sudden panic
walls/go.6 | anguished protest | pleading desperately
dojo/rules.2 | [measured certainty] Those laws are just code. A few will <emphasis>bend</emphasis>. [harder] A few will <emphasis>break</emphasis>. | firm, deliberate conviction
chase/dead.3 | frantic frustration | desperate outburst
subway/beat.4 | rapid, alarmed report | frantic worry
the-one/love.3 | intimate and loving | soft, heartfelt confession
walls/grab.1 | terrified shout | panicked alarm
trace/exit2.6 | sharp, urgent order | one commanding word
helicopter/hit.1 | alarmed, fighting for control | frantic shout
subway/tracks.2 | gloating menace, voice raised | triumphant cruelty
ambush/bricked.1 | spiraling into panic | rising hysteria
construct/panic.4 | frantic denial | overwhelmed and desperate
white-rabbit/answer.1 | gentle, intimate farewell | soft and meaningful
fire-escape/breach.2 | fervent, hushed plea | anxious prayer
unplugged/sold.4 | [bitter mockery] Free? [hard and cold] I just follow orders. I'll take the Matrix. | scornful and bitter
subway/threat.2 | venomous contempt | spitting the name with hatred
metacortex/window.3 | unflappable and final | cool, decisive calm
adams-street/real.1 | horrified shock | panicked revulsion
fire-escape/left.2 | frantic correction | flustered urgency
metacortex/panic.1 | overwhelmed desperation | frantic and incredulous
cypher/wheat.3 | gleeful vindication | excited triumph
helicopter/careful.1 | alarmed warning | urgent shout
ambush/stand.1 | reckless bravado over fear | defiant yell
pod/welcome.1 | warm, gentle welcome | deeply kind greeting
plan/guns.2 | cool and matter-of-fact | flat, steely resolve
chase/scope.6 | frightened protest | sharp, desperate objection
unplugged/tired.2 | bitter contempt | seething resentment
helicopter/trace.1 | furious snarl | burst of rage
fire-escape/alley.3 | strained urgency | frantic warning
lobby/destroy.1 | seething, controlled fury | murderous rage
plan/plug.4 | sorrowful and resigned | gentle but immovable grief
interrogation/defy.2 | cocky defiance | angry and insolent
chase/market.1 | sinking dread | sudden fear
plan/inject.1 | defiant through agony | strained resistance
flight/call.8 | calm finality | serene and assured
plan/going.3 | fierce, frightened anger | sharp, protective fury
plan/hate.5 | lethal, quiet threat | cold ultimatum
neb/deck.2 | proud, resolute explanation | firm purpose
helicopter/wont.1 | grim realization | fearful, under his breath
the-one/flat.2 | stunned devastation | hollow disbelief
ambush/plans.4 | bursting with relief | joyful triumph
helicopter/rope.1 | desperate cry | anguished shout
fire-escape/flat.4 | sudden frantic warning | sharp alarm
cypher/bliss.1 | indulgent bliss | smug contentment
white-rabbit/ask.1 | earnest and searching | hushed, momentous question
plan/first.2 | clinical contempt | cold, dismissive verdict
helicopter/getup.1 | willing him on desperately | frantic encouragement
jump/free.2 | quiet, absolute conviction | calm, profound instruction
construct/fields.4 | quiet, personal sorrow | subdued confession
plan/vitals.1 | awed and fearful | tense admiration
plan/oracle.1 | dawning realization | slow, awed understanding
interrogation/lives.2 | patronizing mock approval | disdainful recital
neb/when.1 | frantic, near breaking | desperate confusion
construct/panic.3 | wild panic | terrified outburst
pod/welcome.2 | solemn revelation | deep, resonant gravity
helicopter/path2.2 | fatherly wisdom | warm, weighty counsel
interrogation/seal.1 | insincere regret | icy mock sympathy
walls/go.2 | straining command | forceful order under strain
oracle/kitchen.4 | cozy delight | cheerful and homey
unplugged/deal.3 | flippant cruelty | casual menace
red-pill/dream.1 | serene and searching | calm, mysterious inquiry
plan/virus.5 | [mounting contempt] Humanity is a plague on this world. [pause] [cold satisfaction] And we are the remedy. | contemptuous and triumphant
pod/bot.2 | struggling in pain | choked defiance
neb/rest.1 | soothing and tender | gentle, fatherly comfort
plan/hate.4 | feverish desperation | intense, obsessive need
walls/grab.2 | choking struggle | gasping in pain
lobby/wave.4 | driving command | forceful order
plan/hate.2 | erupting hatred | years of loathing unleashed
subway/wake.3 | fierce urgency | desperate demand
chase/call.2 | breathless desperation | frantic plea
unplugged/sold.3 | outraged loyalty | fierce indignation
metacortex/alarm.1 | frantic scramble | flustered panic
ambush/down.1 | urgent warning | tense, hushed alert
plan/codes.2 | grief-laden duty | heartbroken resolve
unplugged/hello.2 | [startled confusion] Cypher? [sharp and suspicious] Put Tank on. | thrown and wary
unplugged/sold.2 | explosive resentment | raging bitterness
unplugged/rise.2 | vengeful fury | grim, unstoppable rage
unplugged/proof.5 | cruel coaxing | slow, sadistic persuasion
neb/found.1 | hushed awe and triumph | quiet, reverent joy
dojo/more.3 | eager confidence | exhilarated challenge
helicopter/run.1 | urgent beckoning shout | loud encouragement
helicopter/got.1 | strained triumph | victorious effort
chase/market.5 | frantic improvising | hurried, panicked directions
ambush/stand.3 | defiant desperation | fierce cry
walls/slip.1 | pained excuse | strained grunt
unplugged/deal.7 | raw, grieving rage | furious anguish
plan/first.3 | slow, dark conviction | low, contemptuous menace
plan/evo.1 | intimate cruelty | dry, sinister amusement
plan/ship.3 | heavy-hearted explanation | sorrowful patience
plan/bodies.1 | numb grief | quiet mourning
helicopter/knew.1 | ecstatic disbelief | overjoyed exultation
helicopter/drop.1 | commanding shout | forceful order
oracle/fate.4 | solemn certainty | grave, heartfelt weight
metacortex/giveup.1 | shaken surrender | frightened defeat
back-in/q_you.4 | profound faith | slow, sacred conviction
jump/free.1 | commanding instruction | firm, deliberate charge
adams-street/wake.1 | shaken self-reassurance | trembling after a nightmare
construct/control.1 | crisp and decisive | sharp conclusion
cypher/terms.1 | insistent demand | desperate bargaining
walls/duel.1 | effortless menace | composed threat
plan/agents.4 | hard, clipped orders | imperious command
metacortex/ledge.1 | terrified self-talk | trembling fear
plan/crazy.1 | incredulous alarm | frantic objection
subway/stand.2 | hushed urging | anxious plea
interrogation/bug.1 | cold inevitability | final, menacing promise
red-pill/pills.3 | grave invitation | solemn promise
construct/fields.3 | grim revulsion | heavy disgust
construct/deny.1 | desperate denial | shaken refusal
unplugged/yes.1 | quiet certainty | serene faith
plan/serum.3 | [icy quiet] Leave us. [sharp bark] Get out. | curt dismissal
subway/tracks.4 | gloating farewell | triumphant shout
fire-escape/left.3 | exasperated outburst | furious frustration
fire-escape/breach.1 | terrified alarm | panicked shout
construct/back.1 | quiet resignation | hollow sadness
fire-escape/breach.4 | desperate strain | frantic warning
the-one/how.2 | fulfilled faith | hushed, awed certainty
red-dress/gate.1 | grave resolve | measured determination
pod/skull.1 | escalating panic | horrified struggle
construct/fields.2 | haunted sorrow | slow, mournful grief
dojo/news.1 | ecstatic announcement | thrilled shout
dojo/know.3 | roaring exhortation | fierce command
red-dress/dodge.3 | serene wisdom | tranquil certainty
red-dress/call.1 | tense alert | clipped warning
oracle/fate.8 | hushed finality | somber verdict
walls/fire.1 | urgent battle cry | sharp shout
unplugged/sold.5 | insistent anger | passionate objection
plan/notone.2 | stricken refusal | desperate disbelief
lobby/wave.1 | controlled battle command | loud, focused order
bullet-time/dodge.1 | icy and lethal | quiet, merciless calm
subway/wake.4 | helpless frustration | loud, anguished protest
subway/threat.1 | seething venom breaking through | slow, hateful relish
chase/call.1 | breathless, urgent shout | calling for rescue on the run
chase/dead.2 | sudden, sharp discovery | snapped instruction
fire-escape/breach.3 | booming battlefield command | powerful order
the-one/love.4 | tearful plea | aching, imploring
flight/sky.1 | giddy excitement | overjoyed wonder
the-one/rage.1 | unhinged fury | explosive hatred
subway/name.1 | strained defiance | forcing the words out
interrogation/offer.3 | grave, confiding menace | intense warning up close
plan/virus.2 | mounting revulsion | contemptuous indictment
adams-street/call.3 | shaken and pleading | frightened bewilderment
plan/plug.2 | grim, sorrowful finality | heavy resignation
red-pill/arrest.1 | sharp alarm | panicked medical alert
walls/go.7 | anguished, heartbroken shout | torn and desperate
trace/exit2.2 | bitter exasperation | seething under her breath
chase/found.2 | rapid-fire urgency | fast, excited directions
oracle/vase.1 | offhand and knowing | breezy, sly amusement
white-rabbit/search.1 | intimate and mesmerizing | soft, knowing closeness
red-pill/offertruth.1 | momentous invitation | grave, solemn offer
the-one/how.1 | flabbergasted wonder | stunned amazement
subway/go.2 | alarmed cry | sudden warning shout
trace/call.6 | callous and blunt | cold, grim satisfaction
adams-street/leave.1 | fed up and defiant | curt irritation
red-pill/arrest.4 | full-blown alarm | desperate shout
red-pill/arrest.6 | explosive order | thunderous command
construct/real.2 | probing philosophical challenge | calm, incisive reasoning
back-in/ask_what.2 | hesitant, tender confession | faltering vulnerability
oracle/leave.1 | solemn discretion | low, respectful gravity
unplugged/love.1 | unsettling tenderness | wistful, obsessive intimacy
helicopter/rope.2 | sharp warning | urgent shout
plan/stop.1 | impulsive outburst | sudden, forceful cry
red-dress/red.4 | crisp command | abrupt authority
subway/beat.2 | brutal contempt | hard, vicious order
subway/crush.1 | erupting rage | furious outburst
red-pill/why.2 | gathering intensity | deep, penetrating conviction
walls/cough.1 | strained, choking struggle | labored and pained
trace/street2.3 | impassive verdict | chilling matter-of-factness
red-pill/pills.4 | plain, solemn sincerity | calm, unadorned honesty
interrogation/seal.3 | silken, cruel curiosity | softly taunting
unplugged/zap.1 | frustrated snarl | angry outburst
construct/one.3 | swelling prophetic faith | reverent, rising hope
adams-street/stay.3 | gentle certainty | soft, knowing compassion
red-pill/matrix.1 | sweeping, awe-filled gravity | grand and unhurried
red-pill/matrix.3 | fierce conviction | intense, deliberate emphasis
red-pill/dream.2 | contemplative wonder | thoughtful, probing calm
red-pill/dream.3 | horrified shock | frightened disbelief
red-pill/spread.1 | alarmed urgency | tense warning
red-pill/spread.5 | pressing command | controlled urgency
construct/one.2 | mounting fervor | reverent, rising belief
red-dress/prog.1 | rattled astonishment | stunned surprise
red-dress/what.3 | ominous warning | dark foreboding
sentinel/land.1 | decisive order | firm, instant decision
oracle/comfort.1 | motherly compassion | warm, sorrowful kindness
ambush/deja.1 | sudden alarm | sharp, startled demand
unplugged/apoc.3 | callous gloating | glib mockery
unplugged/proof.4 | pressing, sinister insistence | menacing persuasion
plan/serum.1 | fraying patience | clipped irritation
bullet-time/go.1 | instant resolve | crisp readiness
helicopter/approach.1 | focused command | cool, decisive piloting
chase/found.4 | fierce concern | urgent, loving demand
flight/call.6 | rising, controlled triumph | swelling conviction
flight/sky.3 | expansive reverence | grand, hopeful wonder
red-pill/slave.1 | smoldering intensity | low, fierce conviction
construct/panic.2 | frantic terror | panicked struggle
plan/agents.1 | withering disdain | icy contempt
adams-street/stay.2 | heated demand | angry challenge
dojo/load.6 | eager relish | confident grin in the voice
subway/flee.2 | frantic urging | desperate shout
pod/bot.1 | terrified recoil | frightened cry
unplugged/cy.2 | overacted panic | breathless urgency
adams-street/nolose.1 | steely defiance | fierce refusal
walls/duel.2 | gritty defiance | winded but unbowed
plan/first.4 | silken condescension | smug, possessive pride
chase/dead.4 | exasperated shout | impatient command
fire-escape/stairs.2 | breakneck urgency | frantic directions
fire-escape/flat.2 | rapid-fire directions | breathless urgency
fire-escape/alley.4 | snapped command | sharp, urgent order
the-one/love.7 | astonished joy | disbelieving elation
walls/go.4 | thunderous order | unarguable command
helicopter/hit.2 | strained composure | urgent, forced calm
subway/stand.1 | slow, savoring contempt | drawn-out disdain
subway/crush.2 | sinister curiosity | cruel, dawning delight
unplugged/sold.1 | scathing accusation | bitter disgust
plan/virus.4 | hushed, relishing contempt | quiet loathing
ambush/cut.2 | dismayed groan | frightened exasperation
white-rabbit/name.2 | starstruck disbelief | amazed recognition
interrogation/defy.1 | dry, defiant sarcasm | mocking bravado
adams-street/call.4 | lifelong conviction | solemn, heartfelt faith
fire-escape/swarm.1 | sinking fear | hushed dread
adams-street/car.1 | startled fear | alarmed protest
ambush/down.2 | abrupt command | sharp order
the-one/flat.3 | numb devastation | hollow grief
unplugged/cy.3 | frantic babbling | breathless, overexcited shock
unplugged/tr.4 | dreading demand | desperate question
adams-street/clear.1 | sharp medical command | crisp shout
unplugged/rise.1 | aghast disbelief | stunned shock
the-one/emp.1 | desperate shout | urgent cry
chase/found.1 | exultant relief | triumphant shout
bullet-time/roof.2 | sharp battle order | forceful command
fire-escape/left.1 | hurried instruction | snapped directions
interrogation/lives.1 | deliberate accusation | cold, measured statement
adams-street/meet.1 | quiet resolve | steady commitment
jump/mean.3 | needling smugness | gloating jab
unplugged/wake.1 | satisfied triumph | proud relief
bullet-time/call.3 | snapped urgency | sharp hurry
red-pill/arrest.2 | commanding urgency | forceful order
neb/eyes.1 | pained confusion | squinting discomfort
back-in/lift.2 | respectful reverence | measured esteem
lobby/spoon.1 | centered calm | quiet inner focus
"""

AGAIN_FOR = {}
for _r in _ROWS.strip().splitlines():
    _k, *_v = [s.strip() for s in _r.split('|')]
    AGAIN_FOR[_k] = _v
