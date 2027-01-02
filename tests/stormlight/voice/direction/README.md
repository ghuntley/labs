# Direction format

Each book has one file. A chapter starts with `== <chapter id>`, followed by one row per line of `core/script.js`:

```
<index> <emotion><intensity> [modifier ...]
```

## Emotions (pick exactly one)

| code | meaning |
|---|---|
| `warm` | friendly, kind, affectionate, reassuring |
| `joy` | happy, delighted, cheerful |
| `excite` | excited, eager, enthusiastic, thrilled |
| `triumph` | victorious, proud, exultant |
| `playful` | jokey, teasing, bantering, mischievous, a smile in the voice |
| `wry` | dry humour, sardonic, ironic, deadpan wit |
| `smug` | smug, condescending, arrogant, mocking, sneering |
| `sly` | scheming, insinuating, conspiratorial, persuasive with an angle |
| `menace` | cold threat, menacing, sinister, intimidating |
| `anger` | angry, furious, indignant, outraged |
| `annoy` | irritated, exasperated, impatient, grumbling |
| `disgust` | contempt, disdain, revulsion |
| `command` | commanding, authoritative, giving orders, rallying |
| `resolve` | determined, firm, defiant, steadfast, vowing |
| `solemn` | grave, weighty, ceremonial, reverent |
| `awe` | wonder, amazement, awe |
| `surprise` | surprised, startled, shocked, incredulous |
| `curious` | inquisitive, intrigued, genuinely asking |
| `think` | thoughtful, musing, explaining, reasoning, measured |
| `confuse` | confused, bewildered, uncertain |
| `nervous` | anxious, worried, hesitant, uneasy |
| `fear` | frightened, terrified, panicked, horrified |
| `urgent` | urgent, alarmed, hurried, desperate warning |
| `plead` | pleading, begging, imploring |
| `sad` | sad, melancholy, sorrowful, regretful |
| `grief` | grieving, anguished, heartbroken, close to tears |
| `guilt` | ashamed, guilty, apologetic |
| `bitter` | bitter, resentful, cynical, jaded |
| `weary` | exhausted, tired, resigned |
| `pain` | in physical pain, strained, struggling |
| `tender` | tender, gentle, intimate, comforting |
| `relief` | relieved |
| `hope` | hopeful, inspired, moved |
| `tense` | tense, guarded, suspicious, ominous |
| `dread` | foreboding, ominous, eerie (especially narration) |
| `cold` | icy, clipped, controlled hostility |
| `flat` | genuinely flat, numb, emotionless. Use sparingly and only when the character is flat in that moment (Nale, Moash as Vyre, a deadeye). |

Intensity: `1` subtle, `2` clear, `3` strong. Most lines should be 2. Save 3 for peaks. Avoid long runs of the same code; find the specific feeling of each line. `think` and `tense` are not dumping grounds.

## Modifiers (optional, space separated)

- `whisper` hushed or whispered. `shout` shouted or projected across a distance. `soft` quiet, intimate. `loud` raised voice.
- `fast`, `slow` pace.
- `thought` inner thought, not spoken aloud (for example a character line wrapped in parentheses that is a thought).
- Vocal events, at most one per line and only where it truly fits (roughly one line in fifteen or fewer): `laugh`, `chuckle`, `sigh`, `gasp`, `breath`, `scoff`, `sob`, `cough`, `groan`. Append `@end` to place it after the line (default is before), e.g. `sigh@end`.
- `emph=word` one stressed word, copied exactly from the line (single word, no spaces). Use on perhaps one line in five.
- `narr` the whole line is narration or stage direction even though it is attributed to a character, e.g. `Gaz nods slowly.` or `(Lirin says nothing.)` or `(Hold out your hand.)`. The narrator reads it. Check every `retort` and `claim` for this.
- `narr:N` the first N whitespace-separated words are narration and the rest is spoken by the character. Example: `Kaladin takes the spanreed letter and studies it upside down. We'll see.` -> `narr:10`.
- `narrend:N` the last N words are narration.
- `as=Name` the line is really spoken by another character (use `_` for spaces, e.g. `as=The_Mink`). Use for a NARRATOR line that is entirely a quotation of one character, or a misattributed line.
- `skip` do not voice (a choice that is a pure action and would sound odd read aloud, or a non-verbal line like `(a soft, comforting buzz)`). Prefer `narr` for stage directions in replies.
- `young` this speaker is a child or young teen in this scene (flashbacks).

Parenthesised actions inside an otherwise spoken choice are stripped automatically; direct the spoken part.

## Narration and epigraphs
The narrator is a storyteller in the scene, coloured by its mood: hushed dread in the chasms, brisk urgency in battle, warmth by Rock's stew pot. Clues are usually `think`, `curious`, `dread` or `awe` at intensity 1-2. Epigraphs are in-world quotations; direct them in their author's spirit.

## Careful chapters
In chapters with a content note, direct despair with restraint (`sad`, `weary`, `tender`, `hope`), never with relish. No `sob` or `groan` on lines about despair.

## Cast notes
`cast-notes.txt` has one row for every speaker outside the main cast, grouped under `== <batch> <chapter> ...`:

```
Name | gender | age | alias-of | description
```
- gender: `m`, `f` or `n` (genderless).
- age: `child`, `teen`, `young`, `adult`, `middle`, `old`.
- alias-of: the canonical name if this label is another character in disguise or under another name (e.g. `Darkness` -> `Nale`, `Gawx` -> `Yanagawn`, `Figure in gold` -> `Honor`), else `-`.
- description: a few words on voice, manner and nationality (e.g. `gruff Thaylen sea captain, hearty`).
