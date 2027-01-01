# Golem Duel source

`games/golem-duel/game.wasm` and `games/golem-duel/assets/{models,sound}` are built from here with
[ORC BLOOD](https://github.com/TheOrcDev/orc-blood) 0.11.1 (commit `31b3d3d1866ac0017a0aaee17a5536e9d16163b8`).
The engine is not kept in this repository.

- `game/tuning.blood`: every number that decides how the duel feels.
- `game/duel.blood`: rules. `pilot.blood`: the autopilot. `duel_tests.blood`: unit tests.
- `game/game.blood`, `flow.blood`: flow, input, camera and the `duel …` commands the page sends.
- `game/*rig.blood`, `picture.blood`, `fx.blood`, `shapes.blood`, `hud.blood`, `listen.blood`: presentation.
- `art/`: scripts that generate every model, sound and music loop.
- `plays/`: recorded win, loss and restart.

## Rebuild

```sh
git clone https://github.com/TheOrcDev/orc-blood && git -C orc-blood checkout 31b3d3d1866ac0017a0aaee17a5536e9d16163b8
alias orc="node $PWD/orc-blood/cli/orc.mjs"
orc doctor --install
mkdir duel && cd duel && orc new . --from arena
find game -name '*.blood' ! -name web.blood ! -name package.blood -delete; rm -rf assets/* plays/*
cp -r "$SRC"/. .
mkdir -p assets/models assets/sound
for s in golem knight arena backdrop index sfx sounds; do node art/$s.mjs; done
for m in calm battle fury; do node art/music.mjs $m; done
cp -r assets/models /tmp/full && node art/slim.mjs /tmp/full assets/models   # needs ffmpeg
orc check && orc publish --out ../pub
cp ../pub/game.wasm "$LABS/games/golem-duel/" && cp -r ../pub/assets/. "$LABS/games/golem-duel/assets/"
```

`games/golem-duel/engine/` holds five files of the engine's browser runtime. In `game.js` the voice and
gamepad helpers are stubbed out; the page in `games/golem-duel/js/` handles input, sound and menus itself.
