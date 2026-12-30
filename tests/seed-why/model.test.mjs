import test from 'node:test'
import assert from 'node:assert/strict'
import { scenario, answer } from '../../srv/plt/seed-why/model.js'

for (const [mode, count] of Object.entries({neither:0,sydney:1,melbourne:1,both:2})) {
  test(mode, () => {
    const s = Object.freeze(scenario(mode))
    assert.equal(s.count, count)
    assert.equal(answer('seed check ExclusiveAllocation', s).startsWith('FALSIFIED'), count > 1)
    assert.match(answer('seed why reservation/8421',s), s.m ? /Confirmed/ : /Pending/)
    assert.match(answer('seed invoke reserve',s), /Permission denied/)
    assert.match(answer('seed simulate melbourne',s), /8421 confirmed/)
    assert.match(answer('seed unknown',s), /Unknown/)
  })
}
