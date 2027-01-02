# cast

Characters for kit games. Provisional: bodies, rig, face channels and loading work; final skin and eyes are in progress.

```js
import { install } from './kit/cast/index.js';
const cast = await install(engine);
await cast.load(['base_m']);
const fig = cast.create('base_m');
engine.scene.add(fig.root);
```
