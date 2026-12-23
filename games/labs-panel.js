// Only the lazy panel import waits for styled touch targets. A failed sheet
// takes the same local-play fallback as a failed SDK import.
await new Promise((resolve, reject) => {
  const sheet = document.createElement('link');
  sheet.rel = 'stylesheet';
  sheet.href = new URL('./labs-panel.css', import.meta.url).href;
  sheet.onload = resolve;
  sheet.onerror = reject;
  document.head.append(sheet);
});

// Optional online drawer. Only mount on a menu/results screen, never the HUD.
// boards maps public IDs to labels. describe() formats a validated live save.
export function mountPanel({ client, hosts, boards, describe, refresh, reset, formatScore = n => n.toLocaleString() }) {
  const dialog = document.createElement('dialog');
  dialog.id = 'labs-panel';
  dialog.setAttribute('aria-label', 'Leaderboard and progress');
  // All dynamic text (including profile names and private codes) goes through
  // textContent. No forms, query strings, storage or logging for credentials.
  dialog.innerHTML = `
    <header>
      <button id="labs-board" aria-pressed="true">Leaderboard</button>
      <button id="labs-progress" aria-pressed="false">Progress</button>
      <button id="labs-close" aria-label="Close" autofocus>×</button>
    </header>
    <div class="labs-scroll">
      <div id="labs-ranking">
        <div class="labs-line"><strong id="labs-metric"></strong><span class="labs-pill" id="labs-feed" role="status"></span></div>
        <select id="labs-category" aria-label="Leaderboard category"></select>
        <div class="labs-group" id="labs-periods" role="group" aria-label="Period">
          <button value="all-time" aria-pressed="true">All-time</button>
          <button value="weekly" aria-pressed="false">Weekly</button>
          <button value="daily" aria-pressed="false">Daily</button>
        </div>
        <div id="labs-me"></div>
        <ol id="labs-rows"></ol>
        <p>Casual, client-reported scores. UTC days and weeks (Monday).</p>
        <label><input id="labs-publish" type="checkbox"> Publish my runs this visit</label>
        <p id="labs-receipt" role="status"></p>
      </div>
      <div id="labs-checkpoints" hidden>
        <div class="labs-line"><strong>Progress sync</strong><span class="labs-pill" id="labs-badge" role="status"></span></div>
        <p id="labs-current"></p>
        <p id="labs-info"></p>
        <div id="labs-conflict" class="labs-card" hidden>
          <strong>Choose one copy</strong>
          <p id="labs-here"></p><p id="labs-there"></p>
          <div class="labs-group"><button id="labs-local">Keep local</button><button id="labs-remote">Use cloud</button></div>
        </div>
        <div id="labs-controls" class="labs-group">
          <button id="labs-sync"></button><button id="labs-reset">Reset progress</button>
        </div>
        <div id="labs-question" class="labs-card" hidden>
          <strong id="labs-destination"></strong>
          <p id="labs-detail"></p>
          <div class="labs-group"><button id="labs-confirm"></button><button id="labs-cancel">Cancel</button></div>
        </div>
        <details id="labs-devices">
          <summary>Link a device or recover</summary>
          <p>Private, single-use codes for this game. Anyone with a code can control your progress and rank. Reissuing replaces that kind. Keep recovery codes away from this device.</p>
          <div class="labs-group"><button id="labs-issue">Link code<br>10 min</button><button id="labs-recovery">Recovery code<br>1 year</button></div>
          <div id="labs-reveal" class="labs-card" hidden>
            <output id="labs-secret"></output><p id="labs-expiry"></p>
            <div class="labs-group"><button id="labs-copy">Copy</button><button id="labs-hide">Hide</button></div>
          </div>
          <p>On a fresh device with no edits, scores or saves, enter a code from your other device. This switches profiles, not a merge. Opt in to sync here separately.</p>
          <input id="labs-code" type="password" aria-label="Private code" placeholder="Private code" autocomplete="off" autocorrect="off" autocapitalize="none" spellcheck="false" maxlength="64">
          <div class="labs-group"><button id="labs-link">Link device</button><button id="labs-recover">Recover</button></div>
        </details>
      </div>
      <p role="alert" id="labs-error"></p>
    </div>`;
  document.body.append(dialog);
  const $ = name => dialog.querySelector(`#labs-${name}`);
  const text = (id, value) => { $(id).textContent = value; };
  const show = (id, visible) => { $(id).hidden = !visible; };
  const selected = (button, yes) => button.setAttribute('aria-pressed', String(yes));
  const scroll = dialog.querySelector('.labs-scroll');
  const saves = client.saves;
  const category = $('category');
  const display = data => data ? describe(data) : 'No progress (reset)';
  let view, stop, status, question, lostOwner = false, generation = 0;
  let period = 'all-time', lastRun, editing = false;

  function problem(err) {
    const messages = {
      player_changed: 'Profile changed. Stop sync and reload before choosing a destination.',
      unauthorized: 'Session expired or cookies are disabled. Check cookies and reload.',
      local_changed: 'Progress changed elsewhere. Reopen Progress to review it.',
      target_in_use: 'Use a fresh browser profile without edits, saves or scores.',
      invalid_code: 'Invalid, expired or already used code.',
      blocked: 'This save needs a newer game. Reload to check for updates.',
      conflict: 'Choose which copy to keep before saving again.',
      rate_limited: 'Too many requests. Wait a minute and try again.',
    };
    if (err.code === 'player_changed' || err.code === 'unauthorized') {
      lostOwner = true;
      $('publish').checked = false;
      if (view) update(view);
    }
    text('error', messages[err.code] ?? 'Offline or unavailable. Solo play still works.');
  }
  function action(id, fn) {
    const button = $(id);
    button.onclick = async () => {
      if (button.disabled) return;
      button.disabled = true;
      text('error', '');
      try { await fn(); }
      catch (err) { problem(err); }
      finally {
        button.disabled = false;
        if (view) update(view);
      }
    };
  }

  // Keep at most one watch, and none during play. Preserve the last snapshot
  // while disconnected, but never show it under another period or course.
  for (const [id, name] of Object.entries(boards)) category.add(new Option(name, id));
  category.hidden = category.length === 1;
  const stale = () => text('feed', 'Stale · offline');
  client.onStatus(next => {
    status = next;
    if (stop && status !== 'online') stale();
  });
  function unwatch() {
    stop?.();
    stop = null;
  }
  function watch() {
    unwatch();
    text('metric', boards[category.value]);
    text('feed', 'Connecting…');
    text('me', 'Your rank —');
    $('me').dataset.rank = '';
    $('rows').replaceChildren();
    stop = client.board(category.value).watch({ period, limit: 10 }, ({ rows, me }) => {
      if (status === 'online') text('feed', 'Live'); else stale();
      text('me', me ? `Your rank #${me.rank} · ${formatScore(me.score, category.value)}` : 'Not ranked yet');
      $('me').dataset.rank = me?.rank ?? '';
      $('rows').replaceChildren(...rows.map(row => {
        const li = document.createElement('li');
        const mine = row.playerId === client.playerId;
        Object.assign(li.dataset, { rank: row.rank, score: row.score, player: row.playerId, mine });
        const score = document.createElement('b');
        score.textContent = formatScore(row.score, category.value);
        li.append(`${row.rank}. ${row.name}${mine ? ' · you' : ''}`, score);
        return li;
      }));
    }, err => {
      stale();
      if (err.code === 'player_changed' || err.code === 'unauthorized') problem(err);
    });
    if (lostOwner || !navigator.onLine) stale();
  }
  category.onchange = watch;
  for (const button of $('periods').children) button.onclick = () => {
    if (period === button.value) return;
    period = button.value;
    for (const tab of $('periods').children) selected(tab, tab === button);
    watch();
  };
  $('publish').onchange = async () => {
    if (!$('publish').checked) return;
    try {
      if (!crypto.randomUUID) throw new Error();
      await client.connect();
    } catch (err) { $('publish').checked = false; problem(err); }
  };
  function begin(id = category.value) {
    category.value = id;
    text('receipt', '');
    lastRun = null;
    const owner = client.playerId;
    if (!$('publish').checked || !owner || lostOwner || !crypto.randomUUID) return;
    const runId = lastRun = crypto.randomUUID();
    return score => {
      if (owner !== client.playerId || lostOwner) return;
      text('receipt', 'Submitting…');
      const receipt = msg => { if (lastRun === runId) text('receipt', msg); };
      client.board(id).submit({ runId, score, stats: {} }).then(() => receipt('Run recorded'), err => {
        receipt('Score unconfirmed · not queued');
        if (err.code === 'player_changed' || err.code === 'unauthorized') problem(err);
      });
    };
  }

  function update(next) {
    view = next;
    const conflict = next.status === 'conflict', blocked = next.status === 'blocked';
    text('badge', next.status);
    const unchecked = next.enabled && next.status === 'local' && !next.data && !next.version;
    text('current', blocked ? 'Save unavailable' : unchecked ? 'Cloud copy not checked yet' : display(next.data));
    text('info', [next.durable ? 'Local checkpoint' : 'Memory only', next.enabled ? 'Sync on' : 'Sync off',
      blocked ? 'Newer save format. Update before editing.' : '', lostOwner ? 'Profile changed · reload required' : ''].filter(Boolean).join(' · '));
    show('conflict', conflict);
    if (conflict) {
      text('here', `Local: ${display(next.data)}`);
      text('there', `Cloud: ${display(next.remote.data)}`);
    }
    text('sync', next.enabled ? 'Stop syncing' : 'Sync progress');
    $('sync').disabled = editing || !next.enabled && (blocked || conflict || lostOwner);
    $('reset').disabled = editing || unchecked || blocked || conflict || lostOwner;
    $('local').disabled = $('remote').disabled = editing || lostOwner;
    for (const host of launchers) host.dataset.save = next.status;
    Object.assign(dialog.dataset, { save: next.status, durable: next.durable, enabled: !!next.enabled });
  }
  function dismiss() {
    question = null;
    show('controls', true);
    show('question', false);
  }
  function confirm(title, detail, label, fn) {
    question = fn;
    text('destination', title);
    text('detail', detail);
    text('confirm', label);
    show('controls', false);
    show('question', true);
    $('confirm').focus();
  }
  action('cancel', dismiss);
  action('confirm', async () => {
    const execute = question;
    dismiss();
    editing = true;
    update(view);
    try { await execute?.(); }
    finally { editing = false; }
  });
  action('sync', async () => {
    if (view.enabled) return saves.disableSync();
    const current = generation;
    const profile = await client.connect();
    if (current !== generation) return;
    const { rev, ownerId, data } = view;
    const moving = data && (!view.durable || ownerId && ownerId !== profile.playerId);
    async function enable(importLocal) {
      const now = await saves.load('auto');
      if (now.rev !== rev || now.ownerId !== ownerId) return problem({ code: 'local_changed' });
      try { await saves.enableSync({ importLocal }); }
      finally { update(await saves.load('auto')); }
    }
    confirm(`Sync with ${profile.name}?`,
      'Private to this profile, shared by this browser. Saves are pruned after all devices and codes expire. All-time scores persist. Stopping sync keeps both copies.',
      'Enable sync', () => {
        if (!moving) return enable(false);
        confirm(`Move this local copy to ${profile.name}?`, `It may belong to an earlier profile. ${display(data)}. This does not recover its rank.`,
          'Import copy', () => enable(true));
      });
  });
  for (const choice of ['local', 'remote']) action(choice, () => saves.resolve('auto', choice, { ifRev: view.rev }));
  action('reset', () => {
    const { rev, enabled } = view;
    confirm(enabled ? 'Reset here and on linked devices?' : 'Reset on this device?', 'This removes progress, not leaderboard rank.', 'Confirm reset', async () => {
      const current = await saves.load('auto');
      if (current.enabled !== enabled) return problem({ code: 'local_changed' });
      reset(await saves.delete('auto', { ifRev: rev }));
    });
  });

  function forget() {
    text('secret', '');
    text('expiry', '');
    text('copy', 'Copy');
    $('code').value = '';
    show('reveal', false);
  }
  $('devices').ontoggle = () => {
    if (!$('devices').open) { forget(); dismiss(); }
  };
  for (const id of ['issue', 'recovery']) action(id, async () => {
    forget();
    const current = ++generation;
    const result = await (id === 'issue' ? client.createDeviceCode() : client.createRecoveryCode());
    if (current !== generation || !$('devices').open || document.hidden) return;
    text('secret', result.code);
    text('expiry', `Shown once · expires ${new Date(result.expiresAt).toLocaleString()}`);
    show('reveal', true);
  });
  action('hide', forget);
  action('copy', async () => {
    try { await navigator.clipboard.writeText($('secret').textContent); text('copy', 'Copied'); }
    catch { text('copy', 'Select text to copy'); }
  });
  for (const id of ['link', 'recover']) action(id, () => {
    const code = $('code').value.trim();
    forget();
    if (!/^[a-f0-9]{32}$/.test(code)) return problem({ code: 'invalid_code' });
    confirm('Switch profile on this device?', 'Only continue on a fresh device. The code is single-use. This page will reload.', 'Switch profile', async () => {
      if (id === 'link') await client.linkDevice(code);
      else await client.recover(code);
      location.reload();
    });
  });

  function clear() {
    generation++;
    unwatch();
    dismiss();
    forget();
    $('devices').open = false;
  }
  function select(progress) {
    clear();
    show('ranking', !progress);
    show('checkpoints', progress);
    selected($('board'), !progress);
    selected($('progress'), progress);
    scroll.scrollTop = 0;
    if (progress) refresh().catch(problem);
    else watch();
  }
  $('board').onclick = () => select(false);
  $('progress').onclick = () => select(true);
  $('close').onclick = () => dialog.close();
  dialog.addEventListener('close', clear);
  // Isolate code entry, selection/copy and native scrolling from game-wide
  // keyboard shortcuts and touch/gesture locks.
  for (const type of ['keydown', 'keyup', 'dblclick', 'gesturestart', 'selectstart', 'contextmenu', 'touchend', 'touchmove']) {
    dialog.addEventListener(type, e => e.stopPropagation());
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { generation++; forget(); dismiss(); }
  });
  const launchers = hosts.map((host, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'labs-open';
    button.id = i ? 'labs-results' : 'labs-open';
    button.setAttribute('aria-haspopup', 'dialog');
    button.textContent = 'Leaderboard · Progress';
    button.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') e.stopPropagation(); };
    button.onclick = () => { dialog.showModal(); select(false); };
    host.after(button);
    return button;
  });
  // Games with an existing reset button must use exactly the same guarded
  // confirmation, revision and tombstone as the Progress tab.
  function requestReset() {
    dialog.showModal();
    select(true);
    $('reset').click();
  }
  return { update, problem, begin, requestReset };
}
