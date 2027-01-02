# three.js

`vendor.mjs` builds `games/shrek-2/vendor/` from the npm release.

```
npm i --prefix /tmp/vend three@0.188.0 esbuild@0.28.2
node tests/shrek-2/vendor/vendor.mjs /tmp/vend
```

`brdf.mjs` keeps the physical BRDF interface the game's shaders were written against. The stock chunks of the release are exported as `STOCK_CHUNKS`.
