const $ = id => document.getElementById(id);
const text = (id, value) => { $(id).textContent = value; };
const show = (id, visible) => { $(id).hidden = !visible; };
const targets = [8, 16, 25, 35, 50];
const page = document.body.dataset;
let client, saves, board, room, view, stop, run, retryRun, pauseAt, best = 0;
let checkpoint = { status: 'local', data: null }, deferred;
const level = () => checkpoint.data?.highestUnlocked ?? 1;
const display = data => data ? `level ${data.highestUnlocked}` : 'reset';
try { best = Number(localStorage.getItem('dash-best')) || 0; } catch {}
text('best', best);

function panel(state) {
  const playing = ['running', 'countdown'].includes(state);
  page.state = state;
  document.body.classList.toggle('racing', playing);
  for (const id of ['menu', 'play', 'lobby', 'results']) show(id, id === state || (id === 'play' && playing));
  show('board', !playing);
  show('notice', !playing);
  show('settings', state === 'menu');
  if (state !== 'menu') {
    show('devicePanel', false);
    text('secret', '');
    $('credential').value = '';
    for (const id of ['confirmSwitch', 'consent', 'confirmReset']) show(id, false);
  }
}
function problem(err) {
  const messages = { local_changed: 'Progress changed in another tab. Reopen the track.',
    player_changed: 'Profile changed. Reload before syncing.', target_in_use: 'Link on a fresh device without progress or scores.',
    invalid_code: 'Invalid or expired private code.', not_found: 'Room not found.', full: 'That race is full.' };
  text('notice', messages[err.code] ?? `Online action failed (${err.code ?? 'offline'}). Solo play is still available.`);
}
function action(id, fn) {
  const el = $(id);
  el.onclick = async () => {
    text('notice', '');
    el.disabled = true;
    try { await fn(); } catch (err) { problem(err); }
    finally { el.disabled = false; }
  };
}
function progress(next) {
  if (run) { deferred = next; return; }
  deferred = null;
  checkpoint = next;
  page.save = next.status;
  page.durable = String(next.durable);
  page.enabled = String(!!next.enabled);
  text('level', level());
  text('goal', `${targets[level() - 1]} steps to clear`);
  text('saveStatus', `${next.status}${next.durable ? '' : ' · memory only'}`);
  text('sync', next.enabled ? 'Stop syncing' : 'Sync progress');
  const conflict = next.status === 'conflict';
  show('conflict', conflict);
  if (conflict) text('choices', `Here: ${display(next.data)} · Cloud: ${display(next.remote.data)}`);
  $('reset').disabled = conflict || next.status === 'blocked';
}
async function refresh() {
  if (!saves) return;
  progress(await saves.load('auto'));
  if (checkpoint.enabled) await saves.sync();
}
function menu() {
  panel('menu');
  retryRun = null;
  if (deferred) { progress(deferred); deferred = null; }
  refresh().catch(problem);
}
function lanes(members = []) {
  const people = [{ playerId: 'self', name: 'You', online: true }, ...members.filter(m => m.playerId !== client?.playerId)];
  $('lanes').replaceChildren(...people.map(person => {
    const lane = document.createElement('div');
    lane.className = 'lane';
    lane.dataset.id = person.playerId;
    lane.append(document.createElement('span'), document.createElement('i'));
    lane.lastChild.className = 'runner';
    return lane;
  }));
  people.forEach((person, i) => draw(i, person, 0));
}
function draw(i, person, steps) {
  const lane = $('lanes').children[i];
  if (!lane) return;
  lane.firstChild.textContent = `${person.name} · ${steps}${person.online ? '' : ' · offline'}`;
  lane.lastChild.style.left = `calc(${steps}% - ${steps / 5}px)`;
  lane.dataset.steps = steps;
}
function begin(online) {
  if (run) return;
  const start = online ? view.startsAt : performance.now() + 3000;
  const end = online ? view.endsAt : start + 10000;
  const publish = $('publish').checked && client?.playerId && crypto.randomUUID;
  run = { online, start, end, level: level(), rev: checkpoint.rev, left: 0, right: 0, last: -Infinity,
    id: publish ? crypto.randomUUID() : null, owner: client?.playerId };
  page.resultCount = '0';
  page.peer = '0';
  text('target', `Goal ${targets[run.level - 1]}`);
  text('steps', 0);
  text('timer', '3');
  lanes(online ? view.members : []);
  panel('countdown');
  requestAnimationFrame(frame);
}
function clock() { return run.online ? client.now() : performance.now(); }
function frame() {
  if (!run || pauseAt !== undefined) return;
  const t = clock();
  if (t >= run.end) return finish();
  if (t >= run.start && page.state !== 'running') panel('running');
  text('timer', t < run.start ? Math.ceil((run.start - t) / 1000) : `${((run.end - t) / 1000).toFixed(1)}s`);
  requestAnimationFrame(frame);
}
function press(side) {
  if (!run || document.hidden || pauseAt !== undefined || page.state !== 'running') return;
  const t = clock();
  if (t >= run.end || t < run.start || t - run.last < 100 || run.side === side || run.left + run.right >= 100) return;
  run.last = t;
  run.side = side;
  run[side]++;
  const steps = run.left + run.right;
  text('steps', steps);
  draw(0, { name: 'You', online: true }, steps);
  if (run.online) room?.send({ steps });
}
for (const side of ['left', 'right']) {
  const el = $(side);
  el.onpointerdown = e => {
    e.preventDefault();
    el.setPointerCapture(e.pointerId);
    el.classList.add('held');
    press(side);
  };
  el.onpointerup = el.onpointercancel = el.onlostpointercapture = () => el.classList.remove('held');
  el.onclick = e => { if (e.detail === 0) press(side); };
}
window.addEventListener('keydown', e => {
  if (!run || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
  e.preventDefault();
  if (!e.repeat) press(e.key === 'ArrowLeft' ? 'left' : 'right');
});
function suspend() {
  if (!run || pauseAt !== undefined) return;
  $('left').classList.remove('held');
  $('right').classList.remove('held');
  if (run.online) run.interrupted = true;
  else pauseAt = performance.now();
}
function resume() {
  if (!run || pauseAt === undefined || document.hidden) return;
  const delta = performance.now() - pauseAt;
  run.start += delta;
  run.end += delta;
  pauseAt = undefined;
  requestAnimationFrame(frame);
}
document.addEventListener('visibilitychange', () => document.hidden ? suspend() : resume());
window.addEventListener('pagehide', suspend);
window.addEventListener('pageshow', resume);

async function submit(result) {
  show('retry', false);
  text('receipt', 'Submitting…');
  try {
    await board.submit(result.body);
    if (result === retryRun) text('receipt', 'Run recorded');
  } catch {
    if (result !== retryRun) return;
    text('receipt', 'Score unconfirmed');
    show('retry', true);
  }
}
function finish(interrupted = false) {
  if (!run) return;
  const result = run;
  run = null;
  const score = result.left + result.right;
  const clear = score >= targets[result.level - 1];
  const practice = interrupted || result.interrupted;
  page.resultCount = String(Number(page.resultCount) + 1);
  panel('results');
  text('finish', practice ? 'Practice' : clear ? 'Level clear!' : 'Finish');
  text('summary', `${score} steps · ${result.left} left / ${result.right} right`);
  best = Math.max(best, score);
  text('best', best);
  try { localStorage.setItem('dash-best', String(best)); } catch {}
  if (clear && result.level < 5) {
    const data = { highestUnlocked: result.level + 1 };
    if (saves) saves.save('auto', { schemaVersion: 1, data }, { ifRev: result.rev }).catch(problem);
    else progress({ ...checkpoint, data });
  }
  show('retry', false);
  text('receipt', 'Local result');
  if (result.id && !practice && client.playerId === result.owner) {
    retryRun = { owner: result.owner, at: Date.now(), body: { runId: result.id, score, stats: { left: result.left, right: result.right } } };
    submit(retryRun);
  }
}
action('retry', () => {
  if (retryRun?.owner === client.playerId && Date.now() - retryRun.at < 60000) return submit(retryRun);
  show('retry', false);
});
action('again', menu);
action('solo', () => begin(false));

function roomView(next) {
  view = next;
  const { members } = next;
  if (next.phase === 'lobby') {
    panel('lobby');
    text('code', next.code);
    $('members').replaceChildren(...members.map(m => {
      const li = document.createElement('li');
      li.dataset.id = m.playerId;
      li.textContent = m.name + (m.playerId === client.playerId ? ' · you' : '') + (m.online ? '' : ' · offline');
      return li;
    }));
    $('start').disabled = next.ownerId !== client.playerId || members.length < 2 || members.some(m => !m.online);
    return;
  }
  if (!run && page.state === 'lobby') begin(true);
  if (!run) return;
  members.filter(m => m.playerId !== client.playerId).forEach((m, i) => {
    const steps = m.state?.steps ?? 0;
    draw(i + 1, m, steps);
    page.peer = String(Math.max(Number(page.peer), steps));
  });
}
async function enter(code) {
  const opts = { mode: 'dash-v1', onView: roomView, onClose(reason) {
    room = view = null;
    if (run) finish(reason !== 'finished');
    else if (page.state === 'lobby') menu();
    if (!['finished', 'left'].includes(reason)) text('notice', `Race closed: ${reason}`);
  } };
  $('solo').disabled = $('create').disabled = $('join').disabled = true;
  try { room = await (code === undefined ? client.createRoom(opts) : client.joinRoom({ ...opts, code })); }
  finally { $('solo').disabled = $('create').disabled = $('join').disabled = false; }
}
action('create', () => enter());
action('join', () => enter($('invite').value.trim().toUpperCase()));
action('leave', () => room?.leave());
action('start', () => room?.start());

function watch() {
  show('ranking', true);
  text('watch', 'Hide board');
  text('feed', 'connecting');
  stop = board.watch({ period: $('period').value, limit: 10 }, ({ rows, me }) => {
    text('feed', $('connection').textContent === 'online' ? 'live' : 'stale');
    text('rank', me ? `You #${me.rank}` : 'Unranked');
    $('rank').dataset.place = me?.rank ?? '';
    $('rows').replaceChildren(...rows.map(row => {
      const li = document.createElement('li');
      li.dataset.id = row.playerId;
      li.dataset.score = row.score;
      li.dataset.rank = row.rank;
      li.textContent = `${row.rank}. ${row.name}${row.playerId === client.playerId ? ' · you' : ''} — ${row.score}`;
      return li;
    }));
  }, () => text('feed', 'stale'));
}
action('watch', () => {
  if (!stop) return watch();
  stop(); stop = null;
  text('watch', 'View live');
  text('feed', 'not connected');
  show('ranking', false);
});
$('period').onchange = watch;
$('publish').onchange = async () => {
  if (!$('publish').checked) return;
  try { await client.connect(); if (!stop) watch(); }
  catch (err) { $('publish').checked = false; problem(err); }
};

action('sync', async () => {
  if (checkpoint.enabled) return saves.disableSync();
  const profile = await client.connect();
  text('destination', `Sync this level with ${profile.name}?`);
  show('consent', true);
});
action('enable', async () => {
  show('consent', false);
  try { await saves.enableSync({ importLocal: true }); } finally { progress(await saves.load('auto')); }
});
action('cancelSync', () => show('consent', false));
for (const choice of ['local', 'remote']) action(choice, () => saves.resolve('auto', choice, { ifRev: checkpoint.rev }));
let resetRev;
action('reset', () => {
  resetRev = checkpoint.rev;
  text('resetPrompt', `Reset ${checkpoint.enabled ? 'here and on linked devices' : 'on this device'}? Your rank stays.`);
  show('confirmReset', true);
});
action('cancelReset', () => show('confirmReset', false));
action('erase', () => {
  show('confirmReset', false);
  if (saves) return saves.delete('auto', { ifRev: resetRev });
  progress({ status: 'local', data: null });
});
action('devices', () => {
  text('secret', '');
  $('credential').value = '';
  show('confirmSwitch', false);
  show('devicePanel', $('devicePanel').hidden);
});
action('issue', async () => text('secret', (await client.createDeviceCode()).code));
action('recovery', async () => text('secret', (await client.createRecoveryCode()).code));
let switchKind;
for (const id of ['claim', 'recover']) action(id, () => { switchKind = id; show('confirmSwitch', true); });
action('confirmSwitch', async () => {
  show('confirmSwitch', false);
  const code = $('credential').value.trim();
  $('credential').value = '';
  await (switchKind === 'claim' ? client.linkDevice(code) : client.recover(code));
  location.reload();
});

import('/sdk/labs.js').then(async ({ createLabs }) => {
  client = createLabs({ game: 'realtime-demo' });
  saves = client.saves;
  board = client.board('steps-v1');
  client.onStatus(status => {
    text('connection', status);
    if (client.playerId) page.player = client.playerId;
    if (stop && status !== 'online') text('feed', 'stale');
    if (run?.online && ['retrying', 'offline'].includes(status)) run.interrupted = true;
  });
  saves.onChange(progress);
  for (const id of ['watch', 'publish', 'join', 'create', 'sync', 'devices']) $(id).disabled = false;
  await refresh();
}).catch(problem);
