"""The cast. Each role names the voice it wants and how ZONOS3-Mini should shape it.
  r(id, name, sex, age, pitch Hz, accent, note, pace=1, gain=1, base=None, like=None, **texture)
Texture doses are baked into the voice; `base` holds constant delivery controls;
`like` derives an older version of another role's voice."""
import json, os

ROLES = {}
def r(k, name, sex, age, f0, acc, note, pace=1.0, gain=1.0, base=None, like=None, older=0, **tex):
    if older: tex['age'] = older
    ROLES[k] = dict(name=name, sex=sex, age=age, f0=f0, acc=acc, note=note, pace=pace, gain=gain, base=base or {}, like=like, tex=tex)

DOM, CHAT, HES, ART = 'mood.dominance', 'delivery.conversational', 'disfluency.disfluent', 'mood.articulation'

r('N', 'Narrator', 'f', 45, 180, 'british', 'Rich, warm alto; an intimate, intelligent storyteller of epic history.', 0.98, 0.85, {CHAT: -1.0}, pitch_range=0.6, clean=1.0, authoritative=0.8)

# Part I: The Psychohistorians
r('Gaal', 'Gaal Dornick', 'm', 25, 130, 'american', 'Earnest young provincial mathematician, open and wide-eyed.', 1.04, 1.0, {DOM: -0.6}, pitch_range=0.5)
r('Seldon', 'Hari Seldon', 'm', 78, 118, 'british', 'Old, soft and wise, conversational, with a twinkle of dry humour.', 0.93, 0.95, soft=1.5, raspy=0.8, pitch_range=0.4)
r('Officer', "Ship's officer", 'm', 40, 112, 'american', 'Brisk, friendly liner officer.', 1.03, authoritative=1.0)
r('Clerk', 'Immigration clerk', 'm', 50, 125, 'american', 'Bored, nasal, harried clerk.', 1.1, shrill=1.0)
r('Clerk2', 'Hotel clerk', 'm', 30, 148, 'australian', 'Chirpy, obliging concierge.', 1.08, pitch_range=0.8)
r('Supervisor', 'Taxi supervisor', 'm', 52, 102, 'british', 'Gruff dispatcher with no patience.', 1.08, raspy=1.5)
r('Driver', 'Taxi driver', 'm', 35, 118, 'irish', 'Businesslike taxi driver.', 1.05)
r('Operator', 'Elevator operator', 'm', 45, 135, 'welsh', 'Impatient elevator operator.', 1.08)
r('Jerril', 'Jerril', 'm', 40, 118, 'american', 'Smooth and affable, shrewd underneath.', 1.02, 1.0, {CHAT: 1.5}, husky=1.0)
r('Inquisitor', 'Inquisitor', 'm', 50, 100, 'british', 'Cold, methodical interrogator.', 0.94, 0.9, {DOM: 1.0}, pitch_range=-0.6, soft=0.8)
r('Avakim', 'Lors Avakim', 'm', 55, 125, 'scottish', 'Gaunt, austere, precise lawyer.', 0.98, 0.9, {ART: 1.0}, pitch_range=-0.3)
r('Guard', 'Guard', 'm', 35, 92, 'american', 'Heavy, gruff guard.', 0.98, deep=2.0, raspy=1.0)
r('Advocate', 'The Advocate', 'm', 45, 140, 'british', 'Sharp, strident, theatrical prosecutor.', 1.05, 1.05, {DOM: 0.8}, pitch_range=0.8, shrill=0.8)
r('Chen', 'Linge Chen', 'm', 60, 90, 'british', 'Deep, soft and sparing; the real power in the Empire.', 0.88, 0.85, {DOM: 1.5}, deep=2.0, soft=1.2, authoritative=1.5)
r('Captain', 'Captain', 'm', 38, 105, 'american', 'Clipped, hard military captain.', 1.04, 1.0, {DOM: 1.0}, authoritative=2.0)

# Part II: The Encyclopedists
r('Hardin', 'Salvor Hardin', 'm', 34, 115, 'american', 'Warm, confident baritone; quick-witted, wry and unflappable.', 1.02, 1.0, {DOM: 0.6, CHAT: 1.0}, pitch_range=0.6, authoritative=0.8)
r('Pirenne', 'Lewis Pirenne', 'm', 65, 145, 'british', 'Fussy, reedy, irritable academic.', 1.03, 1.05, shrill=1.2)
r('Rodric', 'Anselm haut Rodric', 'm', 45, 108, 'british', 'Bluff, booming cavalry officer.', 1.0, 1.05, {'delivery.loud': 0.5}, authoritative=1.5, pitch_range=0.6)
r('Sutt', 'Tomaz Sutt', 'm', 60, 112, 'american', 'Sour, stiff, disdainful trustee.', 0.96, raspy=1.2, pitch_range=-0.4)
r('Fulham', 'Yate Fulham', 'm', 58, 135, 'british', 'Querulous, anxious committee member.', 1.05, 1.0, {HES: 1.5}, pitch_range=0.6)
r('Crast', 'Lundin Crast', 'm', 62, 105, 'irish', 'Obstinate, croaky old scholar.', 1.0, raspy=1.8)
r('Fara', 'Jord Fara', 'm', 60, 82, 'american', 'Enormous, ponderous, rumbling bass.', 0.88, 0.9, deep=3.0, pitch_range=-0.3)
r('Dorwin', 'Lord Dorwin', 'm', 50, 155, 'british', 'Languid, affected, over-precise dandy.', 0.93, 1.0, {ART: 1.0}, shrill=1.5, pitch_range=1.0)
r('Lee', 'Yohan Lee', 'm', 40, 98, 'american', 'Gruff, gravelly, loyal fixer.', 1.03, 1.0, {CHAT: 1.0}, raspy=1.5, husky=1.0)

# Part III: The Mayors. Hardin and Lee are thirty years older.
r('Hardin3', 'Salvor Hardin', 'm', 62, 110, 'american', 'The same Hardin, thirty years on.', 0.97, 0.95, {DOM: 0.8, CHAT: 1.0}, like='Hardin', older=1.6, husky=0.8)
r('Lee3', 'Yohan Lee', 'm', 66, 96, 'american', 'The same Lee, thirty years on.', 0.98, 1.0, {CHAT: 1.0}, like='Lee', older=1.6, raspy=0.8)
r('Sermak', 'Sef Sermak', 'm', 30, 130, 'american', 'Fiery young agitator.', 1.08, 1.1, {DOM: 0.8}, authoritative=1.0, pitch_range=0.6)
r('Verisof', 'Poly Verisof', 'm', 50, 122, 'irish', 'Mellow, urbane, worldly diplomat-priest.', 1.02, 1.0, {CHAT: 1.2}, pitch_range=0.6)
r('Lepold', 'King Lepold', 'm', 20, 165, 'british', 'Boyish, excitable young king.', 1.08, 1.1, {DOM: -0.8}, shrill=1.0, pitch_range=0.8)
r('Wienis', 'Prince Regent Wienis', 'm', 55, 98, 'british', 'Dark, heavy baritone; silky courtesy over a bull voice.', 0.97, 1.0, {DOM: 1.2}, deep=1.5, authoritative=1.5)
r('Bort', 'Lewis Bort', 'm', 32, 145, 'american', 'Excitable, breathless investigator.', 1.1, 1.1, shrill=0.8, pitch_range=0.8)
r('Walto', 'Dokor Walto', 'm', 35, 110, 'australian', 'Officious and hot-headed.', 1.05, authoritative=1.0)
r('Aporat', 'Theo Aporat', 'm', 45, 92, 'british', 'Deep, sonorous, fervent priest.', 0.9, 1.0, {DOM: 1.2, ART: 1.0}, deep=2.5, authoritative=2.0)
r('Lefkin', 'Prince Lefkin', 'm', 30, 125, 'british', 'Arrogant, sneering young admiral.', 1.06, 1.1, {DOM: 1.0}, raspy=0.8)

# Part IV: The Traders
r('Ponyets', 'Limmar Ponyets', 'm', 40, 128, 'american', 'Roguish, quick, persuasive salesman.', 1.07, 1.0, {CHAT: 1.5}, husky=1.0, pitch_range=0.8)
r('Gorm', 'Les Gorm', 'm', 26, 122, 'american', 'Cheerful, nosy young trader.', 1.06, 1.0, {CHAT: 1.5}, pitch_range=0.6)
r('Master', 'The Grand Master', 'm', 85, 145, 'british', 'Ancient, petulant, thin-voiced ruler.', 0.95, 1.05, {DOM: 1.0}, shrill=1.0, raspy=1.0)
r('Gorov', 'Eskel Gorov', 'm', 35, 125, 'american', 'Earnest, stubborn, easily wound-up agent.', 1.05, 1.05, pitch_range=0.4)
r('Pherl', 'Pherl', 'm', 40, 112, 'british', 'Soft, oily, calculating courtier.', 0.97, 0.95, {DOM: 0.6}, soft=1.5)

# Part V: The Merchant Princes
r('Mallow', 'Hober Mallow', 'm', 42, 92, 'scottish', 'Huge merchant captain; deep, clipped, blunt and commanding.', 0.98, 1.0, {DOM: 1.2}, deep=2.0, authoritative=1.5)
r('Sutt5', 'Jorane Sutt', 'm', 50, 120, 'british', 'Icy, precise, sardonic schemer.', 1.0, 0.9, {DOM: 1.0, ART: 1.0}, authoritative=1.0)
r('Twer', 'Jaim Twer', 'm', 35, 142, 'american', 'Eager, anxious, talkative organiser.', 1.1, 1.05, {DOM: -0.6, HES: 1.0}, pitch_range=0.6)
r('Sergeant', 'Sergeant', 'm', 45, 100, 'welsh', 'Craggy, hoarse veteran.', 1.02, raspy=1.5)
r('Demen', 'Demen', 'm', 35, 108, 'british', 'Stolid, blank-faced watch sergeant.', 0.95, 0.8, pitch_range=-0.8)
r('Parma', 'Jord Parma', 'm', 50, 140, 'british', 'Strained, melodramatic preacher.', 1.04, 1.15, shrill=1.0, pitch_range=1.0)
r('Tinter', 'Lieutenant Tinter', 'm', 30, 125, 'american', 'Tense, dutiful lieutenant.', 1.08)
r('Drawt', 'Lieutenant Drawt', 'm', 42, 108, 'australian', 'Steady, dependable senior officer.', 1.0, authoritative=0.8)
r('Asper', 'Commdor Asper', 'm', 68, 130, 'american', 'Wheedling, crafty old dictator with a plaintive whine.', 0.97, 1.05, shrill=1.0, husky=1.0, pitch_range=0.8)
r('Licia', 'Licia, the Commdora', 'f', 32, 200, 'british', 'Sleek, icy, contemptuous noblewoman.', 1.0, 1.05, {DOM: 1.2}, authoritative=1.5)
r('Barr', 'Onum Barr', 'm', 78, 105, 'british', 'Weary, dignified, grieving old patrician.', 0.9, 0.95, soft=1.5, deep=1.0)
r('Tech', 'The tech-man', 'm', 50, 155, 'british', 'Plump, vain, plummy official.', 1.05, 1.1, shrill=1.5, pitch_range=0.8)
r('Jael', 'Ankor Jael', 'm', 60, 110, 'american', 'Husky, worldly old political operator.', 1.03, 1.0, {CHAT: 1.2}, husky=1.5, raspy=0.6)
r('Lieutenant', 'Lieutenant', 'm', 26, 138, 'american', 'Young, easily astonished patrol officer.', 1.1, 1.1)

if __name__ == '__main__':
    here = os.path.dirname(os.path.abspath(__file__))
    with open(f'{here}/cast.json', 'w') as f:
        f.write('{\n' + ',\n'.join(f'  {json.dumps(k)}: {json.dumps(dict(name=v["name"], note=v["note"]))}' for k, v in ROLES.items()) + '\n}\n')
