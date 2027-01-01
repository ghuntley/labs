import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compile, run, unparse, CodeError } from '../../games/stem-action/js/lang.js';
import { TEMPLATES, WORLDS } from '../../games/stem-action/js/content.js';

function exec(src, sense = () => 0, max = 500) {
  const c = compile(src); assert.ok(c.ok, c.error);
  const vm = run(c.ast, sense), out = [];
  for (let i = 0; i < 100000 && out.length < max; i++) { const r = vm.next(); if (r.done) return out; if (r.value.cmd) out.push(r.value.args.length ? `${r.value.cmd}(${r.value.args})` : r.value.cmd); }
  return out;
}
const val = e => { let got; const c = compile(`x = ${e}\nturn(x)`); assert.ok(c.ok, c.error); const vm = run(c.ast, () => 0); vm.next(); got = vm.state.vars.get('x'); return got; };

test('sequences, loops and arithmetic', () => {
  assert.deepEqual(exec('zap()\nrepeat 2:\n    turn(90)\n    move(2)'), ['zap', 'turn(90)', 'move(2)', 'turn(90)', 'move(2)']);
  assert.deepEqual(exec('for i in range(1, 4):\n    move(i)'), ['move(1)', 'move(2)', 'move(3)']);
  assert.equal(val('2 + 3 * 4'), 14); assert.equal(val('(2 + 3) * 4'), 20); assert.equal(val('7 // 2'), 3); assert.equal(val('-7 % 3'), 2); assert.equal(val('7 / 2'), 3.5);
  assert.equal(val('not 1 > 2 and 3 >= 3'), 1); assert.equal(val('max(2, abs(-5))'), 5);
});
test('variables, while, if/elif/else, break and continue', () => {
  assert.deepEqual(exec('n = 0\nwhile True:\n    n += 1\n    if n == 2:\n        continue\n    elif n > 4:\n        break\n    else:\n        move(n)'), ['move(1)', 'move(3)', 'move(4)']);
  const src = 'if health() < 50:\n    shield()\nelse:\n    zap()';
  assert.deepEqual(exec(src, () => 20), ['shield']); assert.deepEqual(exec(src, () => 90), ['zap']);
});
test('functions take parameters, return values and keep locals', () => {
  assert.deepEqual(exec('def twice(a):\n    return a * 2\ndef go(k):\n    repeat k:\n        move(twice(k))\ngo(2)'), ['move(4)', 'move(4)']);
});
test('one-line bodies work as in the lessons, and only called functions count', () => {
  assert.deepEqual(exec('if health() < 60: shield()\nelse: zap()', () => 20), ['shield']);
  assert.deepEqual(exec('while enemies() > 2: nova()', (() => { let n = 4; return () => n--; })()), ['nova', 'nova']);
  assert.equal(compile('if True: if True: zap()').ok, false);
  assert.equal(compile('def f():\n    zap()').info.defs, 0);
  assert.equal(compile('def f():\n    zap()\nf()').info.defs, 1);
});
test('arguments are clamped to safe ranges', () => { assert.deepEqual(exec('move(1000)\nturn(-9999)\nwait()'), ['move(10)', 'turn(-360)', 'wait(0.5)']); });
test('friendly errors carry line numbers', () => {
  for (const [src, line, re] of [['zap()\nshoot()', 2, /zap\(\)/], ['repeat 3\n    zap()', 1, /":"/], ['repeat 3:\nzap()', 1, /Indent/], ['zap', 1, /brackets/], ['  ', 0, null],
    ['if x = 3:\n    zap()', 1, /==/], ['while true:\n    zap()', 1, /True/], ['zap();', 1, /";"/], ['break', 1, /loop/], ['move(1, 2)', 1, /takes 1/]]) {
    const c = compile(src); if (!re) { assert.ok(c.ok); continue; }
    assert.equal(c.ok, false, src); assert.equal(c.line, line, src); assert.match(c.error, re, src);
  }
});
test('runtime errors are reported, runaway code is stopped', () => {
  for (const src of ['x = 1 / 0', 'move(y)', 'while True:\n    pass', 'def f():\n    f()\nf()', 'def f(n):\n    return f(n) + f(n)\nx = f(1)'])
    assert.throws(() => exec(src), CodeError, src);
  // an endless loop that does real work is allowed
  assert.equal(exec('while True:\n    zap()', () => 0, 3000).length, 3000);
});
test('the sandbox exposes nothing from JavaScript', () => {
  for (const src of ['constructor()', 'fetch(1)', 'alert(1)', 'eval(1)', '__proto__()', 'toString()', 'process.exit()', 'import os', 'x = "a"', 'this.x', 'a[0]', '`${1}`', 'valueOf(2)', 'hasOwnProperty(1)'])
    assert.equal(compile(src).ok, false, src);
  for (const src of ['x = constructor', 'x = __proto__', 'toString = 4\nglobalThis = toString']) { try { exec(src); } catch (e) { assert.ok(e instanceof CodeError); } }
  assert.equal(({}).polluted, undefined); assert.equal(globalThis.toString, Object.prototype.toString);
  assert.equal(compile('x = ' + '('.repeat(500) + '1' + ')'.repeat(500)).ok, false);
  assert.equal(compile('x = ' + '-'.repeat(900) + '1').ok, false);
  assert.equal(compile('zap()\n'.repeat(400)).ok, false);
  const code = readFileSync(new URL('../../games/stem-action/js/lang.js', import.meta.url), 'utf8');
  assert.doesNotMatch(code, /\beval\(|new Function|Function\(|import\(|\bwindow\b|\bdocument\b|fetch\(/);
});
test('templates compile, fit their memory and round-trip through the block printer', () => {
  for (const t of TEMPLATES) {
    const c = compile(t.code); assert.ok(c.ok, `${t.name}: ${c.error}`);
    assert.ok(c.info.lines <= WORLDS[t.tier].lines, t.name);
    const again = unparse(c.ast);
    assert.deepEqual(exec(again, n => (n === 'health' ? 40 : 3), 60), exec(t.code, n => (n === 'health' ? 40 : 3), 60), t.name);
  }
  for (const e of ['(1 + 2) * 3', '1 - (2 - 3)', '-(2 + 3)', 'not (1 > 2 or 3 > 4)', '(1 > 2) == 0', '8 / 4 / 2', '2 * -3']) {
    const c = compile(`x = ${e}`); assert.equal(val(unparse(c.ast).slice(4)), val(e), e);
  }
});
