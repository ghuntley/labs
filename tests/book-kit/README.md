# book-kit

Shared rendering kit used by the book adaptations in `games/`. Nothing here is served directly: `tools/install.mjs` copies what a game uses into that game.

```
sh tests/book-kit/tools/setup.sh          # add `gpu` for WebGPU on Mesa lavapipe
node --test tests/book-kit/test/*.test.mjs
node tests/book-kit/tools/shoot.mjs ./demo.js /tmp/out.jpg --tier high
node tests/book-kit/tools/install.mjs <slug> --modules surface,cast,anim,face
```

`CONTRACT.md` describes the layout and the interfaces between modules. Each module has a README in `runtime/<module>/`.
