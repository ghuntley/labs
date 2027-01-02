# people: the human cast

Descriptions of every human character. The builder, runtime, animation, crowds and their API live in `beasts/`; see [`beasts/README.md`](../beasts/README.md).

## Roster

×N marks N looks chosen by `seed` (seed 1 is the first). Posture and fight style are for the default costume.

| id | costumes | posture | fight / special |
| --- | --- | --- | --- |
| `artie` | tunic, armour, crowned | slouch | sloppy / trip |
| `charming` | doublet, cloak, king, stage | preen | fence / flourish |
| `merlin` | robe | old | magic / song |
| `lillian` | gown, mourning, battle | prim | kungfu / haymaker |
| `snow` | gown, battle | prim | sloppy / song |
| `cinderella` | gown, battle | lady | kungfu / flourish |
| `beauty` | gown, battle | lady | sloppy / nap |
| `rapunzel` | gown, queen, bald | lady | sloppy / song |
| `doris` | dress, battle | hips | brute / haymaker |
| `mabel` | barmaid | crossed | brute / haymaker |
| `hook` (removable hat) | coat, conductor | swagger | fence / flourish |
| `evilqueen` | robe | prim | magic / song |
| `rumple` (removable hat) | plain | sneaky | sloppy / fury |
| `stromboli` | plain | brute | brute / haymaker |
| `horseman` | plain | guard | fence / haymaker |
| `redhood` | hood | crossed | sloppy / fury |
| `witch` (removable hat) | hag ×3, singer, crone | witch | magic / fury |
| `pirate` (removable hat) | deckhand ×3, pegleg ×2, burly ×2 | swagger | fence / flourish |
| `knight` | royal ×2, evil ×2, squire ×2 | guard | fence / flourish |
| `dwarf` | nanny, evil ×3, cherub | waddle | sloppy / fury |
| `captain` (removable hat) | coat | hips | brute / haymaker |
| `raul` | stylist | preen | sloppy / flourish |
| `fiddlesworth` (removable hat) | livery | attendant | sloppy / trip |
| `lancelot` | armour, helmet, tunic | preen | sloppy / trip |
| `bohort` | armour, tunic | crossed | brute / haymaker |
| `gwen` | school | lady | sloppy / – |
| `tiffany` | school | hips | sloppy / – |
| `gary` | school | slouch | sloppy / trip |
| `xavier` | school | waddle | sloppy / trip |
| `principal` | gown | attendant | sloppy / – |
| `monitor` | sash | hips | sloppy / – |
| `student` | boy ×4, girl ×4, jock ×3, cheer ×3, band ×2, mascot, mascot2 | – | sloppy / trip |
| `muffinman` (removable hat) | apron | waddle | sloppy / trip |
| `farquaad` | plain | preen | sloppy / fury |
| `actor` | ogre, princess, standin, stagehand ×2 | waddle | sloppy / trip |
| `townsman` | common ×5, noble ×4, old ×2, waiter ×2, page ×2, herald, fan ×5 | – | sloppy / trip |
| `townswoman` | common ×4, noble ×4, old ×2, mother | lady | sloppy / trip |
| `child` | boy ×3, girl ×3 | bouncy | sloppy / fury |
## Notes for staging

- Generic extras vary face, skin, hair, build and clothing with `seed`. Pass explicit seeds to choose a look. `townsman:fan` seeds 1–5 spell S H R E K on their bellies.
- `artie:crowned` drops the slouch. `rapunzel:bald` has lost her hair.
- Hook's hook (a baton in `hook:conductor`) replaces his left hand, so give him items in the right.
- Knights in closed helms lift their visors to speak. An ember glows in the Horseman's empty collar.
- `student:mascot` is a dragon suit and `student:mascot2` a griffin. `actor:ogre` and `actor:standin` wear cardboard ogre costumes.
- `muffinman` and `farquaad` carry extra detail because Gingy's memories show them at giant scale.
- The `special` clip plays each character's signature move: `flourish`, `trip`, `song`, `nap`, `haymaker`, `fury` or a default burst.

## Code

- `cast/leads.js`: Artie and Prince Charming.
- `cast/royals.js`: Merlin, Lillian, the princesses, Doris and Mabel.
- `cast/villains.js`: tavern villains, witches, pirates, knights and dwarfs.
- `cast/school.js`: Worcestershire Academy.
- `cast/extras.js`: captain, palace staff, Muffin Man, Farquaad, actors and townsfolk.
- `cast/common.js`: shared outfits (doublet, gown, robe, school uniform, peasant clothes) and details (war paint, decals, bracers, straps, masks).
- `roster.js` registers each character with its detail level and number of looks. `meta.js` takes additions to the vocabulary.

A character is a function of `{ id, costume, H, v, rnd, q, is }` returning a description:

```js
export function baker(c) {
  return {
    skin: '#dca684', build: K.build('stout'), head: K.face('stout', eyes('brown')),
    hair: { style: 'short', col: '#5a3a20' }, hat: { k: 'chef' },
    style: { gait: 'waddle', fight: 'sloppy' }, info: { rest: { sm: 0.4 } },
    dress: wear(k => { k.tunic('#d8ccb0'); k.pants('#5a4630'); k.boots(); apron(k, '#f0ece0'); }),
  };
}
```

Body presets: `man slim hero brute stout woman teen girl kid dwarf old`. Hair styles: `short crop messy mane charming long bob wavy bun updo pony pigtails braid curly fringe wig pouf spiky slick bowl tuft custom`. Hats: `cavalier wizard witch crown tiara circlet flowers helmet cap toque beret tricorn bandana chef mortar top straw hennin veil bonnet jester headband buccaneer custom`.

Tests are in `tests/shrek-the-third/people/`.
