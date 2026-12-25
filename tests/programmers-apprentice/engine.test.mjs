import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_BUCKETS,
  DEFAULT_VECTOR,
  SCENARIO_FRAMES,
  evaluateLoopPlan,
  simulateHashDelete,
} from "../../srv/plt/programmers-apprentice/plan-engine.js";

test("Waters Section IV original loop sums positive elements", () => {
  const res = evaluateLoopPlan({ generator: "index", terminator: "length", filter: "positive", accumulator: "sum" }, DEFAULT_VECTOR);
  assert.equal(res.result, 13);
  assert.match(res.lisp, /GREATERP \(AREF A I\) 0/);
  assert.match(res.lisp, /PLUS SUM/);
});

test("Waters Section IV edit removes filter and swaps to product", () => {
  const res = evaluateLoopPlan({ generator: "index", terminator: "length", filter: "none", accumulator: "product" }, DEFAULT_VECTOR);
  assert.equal(res.result, 120);
  assert.doesNotMatch(res.lisp, /GREATERP \(AREF A I\) 0/);
  assert.match(res.lisp, /TIMES PROD/);
});

test("Figure 4 hash table DELETE splices out existing symbol and leaves NIL header", () => {
  const res = simulateHashDelete(DEFAULT_BUCKETS, "E");
  assert.equal(res.found, true);
  assert.equal(res.bucketIndex, 0);
  assert.deepEqual(res.buckets[0], ["NIL", "A", "I", "M"]);
});

test("Figure 4 hash table DELETE returns NIL for missing symbol without mutating", () => {
  const res = simulateHashDelete(DEFAULT_BUCKETS, "Z");
  assert.equal(res.found, false);
  assert.deepEqual(res.buckets, DEFAULT_BUCKETS);
});

test("All 6 Waters IJCAI-81 scenario frames are present and well-formed", () => {
  assert.equal(SCENARIO_FRAMES.length, 6);
  assert.equal(SCENARIO_FRAMES[5].sideEffectTrace, true);
  for (let i = 0; i < SCENARIO_FRAMES.length; i++) {
    assert.ok(SCENARIO_FRAMES[i].nodes.length >= 5);
    assert.ok(SCENARIO_FRAMES[i].edges.length >= 4);
    assert.ok(SCENARIO_FRAMES[i].lisp.includes("DEFINE DELETE"));
  }
});