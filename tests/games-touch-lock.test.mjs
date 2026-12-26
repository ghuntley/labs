import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const root = new URL('../games/', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const viewport = ['width=device-width', 'initial-scale=1', 'maximum-scale=1', 'user-scalable=no', 'viewport-fit=cover'];

for (const game of readdirSync(root, { withFileTypes: true }).filter(entry => entry.isDirectory())) {
  test(`${game.name}: every game page loads the touch lock and bypasses Rocket Loader`, () => {
    const files = readdirSync(new URL(`${game.name}/`, root));
    assert.ok(files.includes('index.html'));
    for (const file of files.filter(name => name.endsWith('.html'))) {
      const html = read(`${game.name}/${file}`);
      const metas = html.match(/<meta\b[^>]*name="viewport"[^>]*>/gi) ?? [];
      assert.equal(metas.length, 1, `${file}: expected one viewport`);
      const flags = metas[0].match(/content="([^"]+)"/)?.[1].split(/,\s*/);
      for (const flag of viewport) assert.ok(flags?.includes(flag), `${file}: ${flag}`);
      assert.match(html, /<link rel="stylesheet" href="\.\.\/touch-lock\.css"/);
      assert.ok(html.indexOf('../touch-lock.css') > html.lastIndexOf('style.css'));
      const scripts = [...html.matchAll(/(<script\b[^>]*>)([\s\S]*?)<\/script>/gi)];
      for (const [, tag] of scripts) assert.match(tag.split(/\ssrc\s*=/i)[0], /\sdata-cfasync="false"/, tag);
      assert.equal(scripts.filter(([, tag, code]) => tag.includes('src="../touch-lock.js"') ||
        code.includes("import('../touch-lock.js')")).length, 1, file);
      for (const [pad] of html.matchAll(/<div id="(?:controls|drive|mobile|touch|touch-ui)"[^>]*>/g)) {
        assert.match(pad, /\bdata-game-controls\b/, pad);
      }
    }
    for (const file of files.filter(name => name.endsWith('.css'))) {
      const css = read(`${game.name}/${file}`);
      assert.doesNotMatch(css, /(?:user-select|touch-callout)\s*:\s*(?:text|all|auto|default)|touch-action\s*:\s*(?:auto|pinch-zoom)/);
    }
  });
}

test('Surf bypasses Rocket Loader before setting the dynamic player script URL', () => {
  assert.match(read('surf/js/audio/youtube.js'), /createElement\('script'\);\s*tag\.dataset\.cfasync = 'false';\s*tag\.src =/);
});

test('nonselectable UI, locked play surfaces and editable fields, including the lazy panel', () => {
  const css = read('touch-lock.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = new Map();
  for (const [, selectors, declarations] of css.matchAll(/([^{}]+)\{([^}]+)\}/g)) {
    for (const selector of selectors.split(',')) rules.set(selector.trim(), declarations.replace(/\s+/g, '').split(';'));
  }
  for (const property of ['user-select:none', '-webkit-user-select:none', '-webkit-touch-callout:none',
    '-webkit-tap-highlight-color:transparent', 'touch-action:manipulation']) assert.ok(rules.get('*').includes(property), property);
  for (const selector of ['html', 'body', '#game', 'canvas', '[data-game-controls]', '[data-game-controls] *']) {
    assert.ok(rules.get(selector).includes('touch-action:none'), selector);
    assert.ok(rules.get(selector).includes('overscroll-behavior:none'), selector);
  }
  for (const selector of ['input', 'textarea', 'select', '[contenteditable="true"]', '[contenteditable="true"] *']) {
    for (const property of ['user-select:text', '-webkit-user-select:text', '-webkit-touch-callout:default']) {
      assert.ok(rules.get(selector).includes(property), `${selector}: ${property}`);
    }
  }
  const panel = read('labs-panel.css');
  assert.match(panel, /\.labs-scroll\s*\{[^}]*overflow-y: auto;[^}]*touch-action: manipulation/);
  assert.doesNotMatch(panel, /user-select:\s*(all|text)|touch-callout:\s*default/);
});

// Run the actual handlers without a browser. A text node has no matches() or
// closest(); only its composed path identifies the enclosing control.
function guards() {
  const handlers = new Map();
  const document = { addEventListener(type, handler, options) {
    assert.equal(options.passive, false, type);
    assert.equal(options.capture, true, type);
    handlers.set(type, handler);
  } };
  runInNewContext(read('touch-lock.js'), { document });
  return (type, selector, props = {}) => {
    const parent = { matches: list => list.split(/,\s*/).includes(selector) };
    // With retargeting only the path exposes the button/field. Older WebViews
    // without composedPath instead need the text node's parent chain.
    const target = 'composedPath' in props ? { parentNode: parent } : {};
    const event = {
      target, composedPath: () => [target, { matches: () => false }, parent, document],
      timeStamp: 10, touches: [], defaultPrevented: false, stopPropagation() {},
      preventDefault() { this.defaultPrevented = true; }, ...props,
    };
    handlers.get(type)(event);
    return event.defaultPrevented;
  };
}

test('pinches and rapid double taps are blocked, not single taps, scrolling or simultaneous controls', () => {
  const blocked = guards();
  for (const type of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick']) assert.ok(blocked(type, 'canvas'));
  for (const type of ['touchstart', 'touchmove']) {
    assert.ok(!blocked(type, 'panel', { touches: [{}] }));
    assert.ok(blocked(type, 'panel', { touches: [{}], scale: 1.2 }));
    assert.ok(blocked(type, 'canvas', { touches: [{}, {}] }));
    assert.ok(!blocked(type, '[data-game-controls]', { touches: [{}, {}], scale: 1 }));
    assert.ok(blocked(type, '[data-game-controls]', { touches: [{}, {}], scale: 1.2 }));
  }
  assert.ok(blocked('touchmove', 'button', { touches: [{}, {}] }));
  assert.ok(!blocked('touchend', 'canvas', { touches: [{}] }));
  assert.ok(!blocked('touchend', 'canvas'));
  assert.ok(blocked('touchend', 'canvas', { timeStamp: 250 }));
  assert.ok(!blocked('touchend', 'canvas', { timeStamp: 750 }));
  assert.ok(!blocked('wheel', 'panel'));
  assert.ok(blocked('wheel', 'panel', { ctrlKey: true }));
});

test('nested targets keep native taps and only text entry keeps selection, callouts and drag', () => {
  const blocked = guards();
  const fields = ['input', 'textarea', 'select', '[contenteditable="true"]'];
  assert.ok(!blocked('touchend', 'canvas')); // Even a tap immediately after gameplay must click.
  for (const selector of [...fields, 'button', 'a', 'summary', 'label', '[role="button"]', '[role="link"]']) {
    assert.ok(!blocked('touchstart', selector, { touches: [{}, {}], scale: 1.1 }), selector);
    assert.ok(!blocked('touchend', selector));
    assert.ok(!blocked('touchend', selector, { composedPath: undefined }));
    assert.ok(!blocked('dblclick', selector));
  }
  for (const type of ['selectstart', 'contextmenu', 'dragstart']) {
    for (const selector of fields) assert.ok(!blocked(type, selector), selector);
    for (const selector of ['button', 'canvas', 'output', 'a', 'div']) assert.ok(blocked(type, selector), selector);
  }
});
