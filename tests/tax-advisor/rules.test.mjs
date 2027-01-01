import test from 'node:test';
import assert from 'node:assert/strict';
import { RULES, CLAIMS, SOURCES, TOPICS, sourceUrl } from '../../games/tax-advisor/src/rules.js';
import { KEY } from '../../games/tax-advisor/src/key.js';
import { truthOf } from '../../games/tax-advisor/src/firm.js';

test('the shared answer key matches every claim', () => {
  assert.equal(KEY, CLAIMS.map(c => (c.truth ? '1' : '0')).join(''), 'regenerate src/key.js from rules.js');
  for (const c of CLAIMS) assert.equal(truthOf(c.id), c.truth);
  assert.ok(RULES.length <= 128, 'handbook bitmask holds 128 rules');
});

test('every rule cites canada.ca and has both a sound and a false claim', () => {
  const ids = new Set(), texts = new Set();
  for (const r of RULES) {
    assert.ok(!ids.has(r.id), r.id); ids.add(r.id);
    assert.ok(SOURCES[r.src], `${r.id} source`);
    assert.match(sourceUrl(r.src), /^https:\/\/www\.canada\.ca\/en\/[a-z0-9/_.-]+\.html$/);
    assert.ok(r.good.length && r.bad.length, r.id);
    assert.ok(r.memo.length <= 54, `memo too long: ${r.memo}`);
    assert.ok(r.why.length <= 125, `explanation too long: ${r.id}`);
  }
  for (const c of CLAIMS) {
    assert.ok(c.text.length >= 15 && c.text.length <= 70, `claim length ${c.text.length}: ${c.text}`);
    assert.ok(!texts.has(c.text)); texts.add(c.text);
  }
  for (const k in SOURCES) assert.ok(RULES.some(r => r.src === k), `unused source ${k}`);
});

test('each topic has enough everyday and noted rules for a shift', () => {
  TOPICS.forEach((_, t) => {
    assert.ok(RULES.filter(r => r.topic === t && !r.memoNeeded).length >= 5);
    assert.ok(RULES.filter(r => r.topic === t && r.memoNeeded).length >= 10);
  });
});
