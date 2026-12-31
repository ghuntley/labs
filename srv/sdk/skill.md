# Add online play to a Labs game

Try [Ten-second dash](/sdk/demo/) or read its [game loop](/sdk/demo/main.js). The [SDK](/sdk/labs.js) is a dependency-free ES module, not an installed skill. Use any feature independently. See also the [integration checklist](/sdk/agent.md).

## Register a game

Add one reviewed entry to `services/realtime/registry.mjs`. Directories do not create API namespaces. Use 1–40 lowercase ASCII letters, numbers or hyphens. Omit unused features. Here is the shape for the demo (already registered):

```js
['realtime-demo', {
  modes: { 'dash-v1': {
    min: 2, max: 4, durationMs: 10000,
    validate: (s, prev) => exact(s, 'steps') && integer(s.steps, prev?.steps ?? 0, 100),
  } },
  boards: { 'steps-v1': ({ score, stats }) => integer(score, 0, 100) &&
    exact(stats, 'left', 'right') && integer(stats.left, 0) && integer(stats.right, 0) &&
    stats.left + stats.right === score && Math.abs(stats.left - stats.right) <= 1 },
  slots: { auto: { 1: data => exact(data, 'highestUnlocked') && integer(data.highestUnlocked, 1, 5) } },
}]
```

Version incompatible boards and modes with new IDs. Keep decoders for older save schemas, validate before migrating, then checkpoint the new format conditionally in the same slot. Don't strand installed clients. SQL migrations are separate.

## Local first

Start the game **before** importing. Supply your own UI callbacks in these examples. Each game gets one lazy client per page. No network is needed for local checkpoints. The demo has a built-in slot validator; other games must pass one per slot, matching the server.

```js
let client, room;
import('/sdk/labs.js').then(({ createLabs }) => {
  client = createLabs({ game: 'realtime-demo', slots: {
    auto: (schema, d) => schema === 1 && d && Object.keys(d).length === 1 &&
      Number.isInteger(d.highestUnlocked) && d.highestUnlocked >= 1 && d.highestUnlocked <= 5,
  } });
  client.onStatus(showConnection);
  client.saves.onChange(cacheForNextMenu);
  enableOnlineButtons();
}).catch(showSoloOnly);
```

`client.playerId` is initially null. Online actions bootstrap automatically, or `await client.connect()` for `{playerId,name,expiresAt}`. The public guest ID and label aren't credentials. A host-only, Secure, HttpOnly, Strict device cookie authenticates one anonymous profile per game per browser. Tabs and people sharing a browser profile share progress. The device credential lasts one year, renewed at most daily on bootstrap. Use the canonical HTTPS origin; LAN HTTP stays local. Development: `devenv shell`, `serve-realtime`, then `http://localhost:8766/sdk/demo/` (not the numeric IP). The localhost cookie and database are throwaway.

## Drop into a live world

Use `liveModes` for public, ongoing play and `modes` for private invites. These are separate allowlists. For example, register `liveModes: { 'field-v1': { max: 8, validate: s => exact(s, 'x') && integer(s.x, -500, 500) } }` on a game. Use 1–8 seats. No minimum, host, start command, countdown or duration.

```js
// Start local simulation first. Attach in the background on PLAY or resume.
let world, joining = false;
async function attach() {
  if (!playing || joining || world) return;
  joining = true;
  try {
    const handle = await client.joinLive('field-v1', {
      onView: view => { if (playing) drawPlayers(view.members.filter(m => m.online)); },
      onClose: reason => { world = null; clearPeers(); if (reason === 'room_gone') retryWhilePlaying(); },
    });
    if (playing) world = handle;
    else handle.leave(); // paused while the handshake was in flight
  } catch (err) { retryWhilePlaying(err); }
  finally { joining = false; }
}
function move(x) { world?.send({ x }); }
function pause() { playing = false; world?.leave(); }
```

`live.join` uses the same authenticated WebSocket, rate limits, `room.snapshot` and state validation as invites. The service picks an open instance of this game + mode or starts one immediately. The first view is already `running`; `endsAt` is null, `code` and `ownerId` are absent. Treat `roomId` as opaque. Live members have a server-assigned numeric `seatId` stable until leave, not an array index. Take the first sample as a baseline, never replay old actions. Explicit leave releases capacity immediately. Disconnect hides the player (`online:false`) but reserves the seat for 30 s. A world is removed when the last seat is released. A fresh PLAY from a disconnected profile starts a new seat; automatic SDK resume retains the old one.

Motion is latest-only (≤10 Hz, ≤256 bytes). For one-shot actions that cannot be coalesced, register a closed `validateEvent(event, previousEvent)` with strict bounds and a forward counter. Call `world.emit(event)` and handle `onEvent(event, senderSeatId)` on **other** clients. Events share the 20 messages/s state budget, are ≤256 bytes and are not replayed or guaranteed to reach slow/disconnected peers. The hub stamps the sender, not the outcome. Confirm outcomes in the next state. These are casual client-reported games, not authoritative physics. See [Blood Yard networking](/games/rambo/js/net.js) and its `yard-v1` contract.

For a bounded shared canvas, a registered live mode can also define `shared: { initial(), reduce(world, state, previousSeatState) }`. The hub folds each validated state into the room in receive order before coalescing snapshots. `view.shared` includes the result even on the first view. Keep it small, handle repeated samples idempotently and never accept a client replacement for the world. `world.leave({ flush: true })` makes a best-effort send of the last pending sample before leaving such a room. See [Chalk Walk](/games/chalk-walk/js/live.js).

On `retrying` or `offline`, hide stale peers and continue local play. The SDK handles transport reconnect and resume. Retry **initial admission** and `room_gone` with backoff and `retryAfterMs` while still playing; allow only one attempt at a time. Stop on policy, replacement or profile change. Leave on pause, visibility loss and teardown; rejoin on resume. Never block play, reset progress or submit a result on a transport transition.

## Race a friend (private invites)

```js
async function playWithFriends(code) {
  const opts = { mode: 'dash-v1', onView: drawLanes,
    onClose: reason => { room = null; finishOnlineOnce(reason); } };
  room = code ? await client.joinRoom({ ...opts, code }) : await client.createRoom(opts);
  inviteLabel.textContent = room.view.code;
}
// Only the owner, with 2–4 players all present:
function start() { room.start().catch(showProblem); }
function onLocalStep(steps) { room?.send({ steps }); }
function leave() { room?.leave(); }
```

Catch failed creation/join and leave solo playable. Joining is ready; no matchmaking, listing or chat. The invite is **not** a device code. Use complete `view` replacements: `roomId, mode, code, rev, seed, ownerId, phase, startsAt, endsAt, serverMs, members`. Each member has `playerId, name, online, seq, state`; state starts null. Render names with `textContent`. Use `client.now()` for the 3 s countdown and server deadline. Render self at display rate, interpolate peers ~100 ms behind and freeze stale peers. `send` is synchronous, latest-only at ≤10 Hz, false when unavailable. Send ≤256 bytes, not identity or clock data.

The server owns timing and seats, **not** physics. Lobbies expire after 5 minutes. On disconnect seats stay reserved for 30 s; time continues. One seat per profile, including linked devices. A replacement, missing room after restart, owner leaving a lobby or too few racers can end the race early. Make interrupted results practice only. Don't submit twice on a final snapshot and a close event.

### Opt-in refereed matches

[Paw Pop Sudoku](/games/raccoon-sudoku/) uses two extensions to `modes` that ordinary invite races do **not** enable. With `matchmaking: { waitMs, gatherMs }`, call `createRoom` to enter an automatic queue, not `joinRoom` or `start`. The hub groups guests of that game and mode in an ownerless, codeless lobby. It counts down after the gathering window with enough connected guests. An unmatched lobby closes with `expired`.

With `match: { initial, act, view, forfeit, finished }`, the hub initializes a private game at the start of play. `send` carries one validated command, not a state replacement. Keep only one command in flight until your member’s `seq` advances; drop unconfirmed inputs on loss. Member `state` stays null. `view.match` is projected per recipient and the `finished` phase carries the result. Use independent server-only randomness for hidden information, never the public `view.seed`. The game defines forfeiture on actual release, not on a transient disconnect. See `services/realtime/registry.mjs` and the [browser adapter](/games/raccoon-sudoku/js/live.js).

## Live personal bests

```js
const board = client.board('steps-v1');
const stop = board.watch({ period: 'daily', limit: 10 },
  ({ rows, me }) => drawTable(rows, me?.rank ?? '—'), showStale);
const weekly = await board.read({ period: 'weekly' });
const mine = await board.rank({ period: 'all-time' });
// At the start of a run the player opted to publish:
const runId = crypto.randomUUID();
// Once at finish, after recording the local result:
const result = { runId, score: left + right, stats: { left, right } };
board.submit(result).then(showReceipt).catch(showUnconfirmed);
// On leaving the board: stop();
```

One watch at a time; a new one replaces it. `BoardView` includes `board, period, bucket, endsAt, rows, me`. `me` is null or the viewer's row even outside the top N (1–25, default 10). Each row has `rank, playerId, name, score, achievedAt`. Highest integer wins, then earliest achievement, then binary player ID. One submission updates all-time (default), UTC day and Monday-based UTC week; live views roll over without a write. The receipt lists improved periods. These are **client-reported** scores, not proof of a win. Never queue scores, restore one from a save or post on reopening results. A timeout is unconfirmed: offer only a short, explicit retry with identical profile, run ID and payload. Receipts last 24 hours.

## Private checkpoints

Use `auto`, `slot-1` and/or `slot-2`, ≤3 KiB of UTF-8 JSON per slot; at most 4 KiB for the whole request. Save at a level boundary, not each frame. `schemaVersion` identifies the game format, `version` is the server counter, `rev` guards local edits. None are wall clocks.

```js
const saves = client.saves;
const v = await saves.load('auto'); // local immediately; list() gives metadata
if (v.status === 'conflict') showChoices(v, v.remote);
else if (v.status === 'blocked') showUpgradeRequired();
else {
  const level = v.data?.highestUnlocked ?? 1;
  startLevel(level, { onClear() {
    const data = { highestUnlocked: Math.min(5, level + 1) };
    saves.save('auto', { schemaVersion: 1, data }, { ifRev: v.rev })
      .then(showSaveStatus).catch(showProblem);
  } });
}
```

`save` and `delete` resolve on **local** commit. Show `local`, `pending`, `synced`, `conflict` or `blocked` separately from connection status. `durable:false` means memory only. `local_changed` means another edit won; reopen, don't retry blindly. Never treat an uncached offline slot as an empty cloud slot. Don't apply a download mid-round.

* Offer **Sync progress** separately from online play. Display the destination from `client.connect()` and explain retention before calling `await saves.enableSync()`. A first local import checks the destination; an existing different save or tombstone requires a choice. `disableSync()` stops network sync without deleting either copy. To deliberately import a surviving old profile's local copy into a fresh guest after loss, get separate confirmation and use `enableSync({importLocal:true})`.
* Call `await saves.sync()` on menu entry for an enabled profile. Foreground, online and debounced edits also reconcile. The SDK coalesces checkpoints in IndexedDB, preserves the original base offline and retries transient errors. There is no background worker or guarantee the page itself loads offline. On owner mismatch, stop and reload; don't send the old queue as another user.
* Show both copies before `await saves.resolve('auto', 'remote', {ifRev:v.rev})` or `'local'`. A validated `{schemaVersion,data}` is also a choice. Only combine monotone unlocks with `max` for **two live compatible documents**. Never add balances, mix purchases or merge across a reset. A new remote change can conflict again.
* After explicit confirmation, `await saves.delete('auto', {ifRev:v.rev})`. A synced deletion leaves a versioned tombstone, not a new empty slot, and doesn't change rank. With sync disabled reset is local only.

For legacy saves, import one named key once, before cloud opt-in. Keep the original as rollback, never scan browser storage. Example for a hypothetical integer unlock key (not a deployed game):

```js
async function importUnlock(saves, storage) {
  try {
    if (storage.getItem('example.imported')) return;
    const v = await saves.load('auto');
    const n = JSON.parse(storage.getItem('example.unlock'));
    if (v.untouched && Number.isInteger(n) && n >= 1 && n <= 5) {
      const saved = await saves.save('auto', { schemaVersion: 1, data: { highestUnlocked: n } }, { ifRev: v.rev });
      if (!saved.durable) return;
    }
    storage.setItem('example.imported', '1');
  } catch { /* Unavailable storage, malformed key or concurrent edit: keep local play. */ }
}
```

Mark intentional reset as imported too. Never upload preferences, filenames, audio, raw storage, secrets or personal information. All same-origin scripts share trust; local copies are visible in this browser. Server saves are private to the authenticated player, not end-to-end encrypted.

## Link or recover

Only by explicit user action: `await client.createDeviceCode()` (10 minutes) or `await client.createRecoveryCode()` (one year). Show `{code,expiresAt}` once. Generating again rotates that kind. Store a recovery code privately away from the device. Anyone with it can control the same progress and rank. Never put either code in URLs, storage, logs or screenshots.

On a fresh device confirm switching, then `await client.linkDevice(code)` or `await client.recover(code)` and reload. Codes are single-use. Issuing devices stay signed in; the new device has its own credential. No merging into a destination with local edits, saves, scores or a seat. Don't automatically retry a claim. Opt in to progress sync on each device. Unreachable saves are pruned when **all** devices and codes expire; all-time scores persist. Without any credential there is no reclaim by display name. A recovery code isn't a backup against host loss.

## Failure and mobile checklist

* `LabsError.code` and optional `retryAfterMs` are safe for UI. Allow for 5 s deadlines, proxy HTML, `rate_limited`, `player_changed` and blocked cookies. Show stale boards. The shared socket heartbeats, reconnects, resumes and rewatches; never replay create/join/start or motion. `onStatus` reports `idle`, `connecting`, `online`, `retrying`, `offline`, `closed` and returns unsubscribe, as does `saves.onChange`. Call `client.close()` on actual teardown.
* On visibility loss or `pagehide`, pause solo, drop inputs, not saves. The SDK suspends the socket without leaving unless the game explicitly calls `leave()` first. On `pageshow`/foreground reset frame deltas; online clocks didn't pause. Resume audio by gesture. Never await network in the render loop.
* Use `viewport-fit=cover`, all four safe-area insets, ≥44 px targets, pointer capture with cancel/lost-capture cleanup, keyboard equivalents, no scroll/selection/zoom during play. Leave code entry, copying and menu scrolling usable. Test Safari on an actual phone.
