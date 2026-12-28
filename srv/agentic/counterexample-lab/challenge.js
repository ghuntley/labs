// Run: node challenge.js                         (Node 18+, no dependencies)
// Or:  node challenge.js ./reader.cjs           (local, synchronous test adapter)
// A faithful illustration of ONE member lookup over ASCII data, not a Seed evaluator.
// The fixed request and suffixes come from Navigate.main.exactlyOneRequest.v1.
// Use evidence/traces.json for the observations from the real implementation.
(function () {
  "use strict";
  const name = "ResultOps.bindResult.implementation.fn.bindResult";
  const base = "member\t" + name + "\n";
  const extra = "attempt\t341b71da63aac5dcfd1d07b99631cbf16929d1961f14d8ec9379e05415ff0f4a\n";
  const table = name + "\tknown-row\n"; // One synthetic matching row.
  function lookup(request, framed) {
    const joined = request + (framed ? "\0" : "") + table;
    const start = joined.indexOf("\n") + 1;
    if (joined.slice(0, start) !== base) throw Error("Outside fixed request domain");
    if (framed && joined[start] !== "\0") return false;
    const history = joined.slice(start + Number(framed));
    let found = false;
    for (const row of history.split("\n").slice(0,-1)) {
      const tab = row.indexOf("\t");
      // Reading the first field encounters LF before TAB on an empty line.
      if (tab < 0 || /[\x00-\x20]/.test(row.slice(0,tab))) return false;
      if (row.slice(0,tab) === name) found = true;
    }
    return found;
  }

  // Keep the valid request and the terminating LF fixed. A harness exception
  // propagates. Treating it as a parser refusal would erase an important failure.
  function minimize(accepts, valid, suffix, sameFailure) {
    function fails(tail) {
      const actual = accepts(valid + tail);
      if (typeof actual !== "boolean") throw Error("Expected a Boolean verdict");
      return actual && sameFailure(tail);
    }
    if (accepts(valid) !== true) throw Error("Valid control failed");
    if (!suffix.endsWith("\n") || /[^\x09\x20-\x7e]/.test(suffix.slice(0,-1)))
      throw Error("Supply one ASCII line terminated with LF");
    if (!fails(suffix)) return null;
    let smaller = suffix;
    for (let i = 0; i < smaller.length-1;) {
      const trial = smaller.slice(0,i) + smaller.slice(i+1);
      if (fails(trial)) {
        smaller = trial;
        i = 0;
      } else i++;
    }
    return smaller;
  }

  const before = request => lookup(request, false);
  const after = request => lookup(request, true);
  const witness = minimize(before, base, extra, () => true);
  const cases = ["", extra, "\n", witness];
  const check = accept => cases.map(tail => accept(base+tail));
  if (typeof document === "undefined") {
    const assert = require("node:assert/strict");
    assert.equal(witness, "\t\n");
    assert.deepEqual(check(before), [true,true,false,true]);
    assert.deepEqual(check(after), [true,false,false,false]);
    assert.equal(minimize(after, base, extra, () => true), null);
    console.table(cases.map((tail,i) => ({
      bytes: tail.length, expected:i===0, before:before(base+tail), repaired:after(base+tail)
    })));
    console.log("Witness:", JSON.stringify(witness), Buffer.from(witness).toString("hex"));
    console.log("PASS: the model reproduces all eight recorded acceptance decisions.");
    if (process.argv[2]) {
      const adapter = require(require("node:path").resolve(process.argv[2]));
      const small = minimize(adapter.accepts, adapter.valid, adapter.suffix, adapter.sameFailure || (() => true));
      if (small === null) {
        console.log("No false acceptance for this input. Other inputs are untested.");
      } else {
        console.log("Unexpected acceptance. Reduced suffix:", JSON.stringify(small));
        process.exitCode = 1;
      }
    }
    return;
  }
  const $ = id => document.getElementById(id);
  const buttons = Array.from($("trials").querySelectorAll("button"));
  const verdict = x => x ? "Accepted" : "Refused";
  function show(i) {
    const tail = cases[i];
    const expected = i===0, old = before(base+tail), fixed = after(base+tail);
    buttons.forEach((b,j)=>b.setAttribute("aria-pressed", String(i===j)));
    $("suffix").textContent = tail ? JSON.stringify(tail).slice(1,-1) : "(nothing appended)";
    $("size").textContent = (base+tail).length + " bytes total";
    $("hex").textContent = tail ? Array.from(tail, c => c.charCodeAt(0).toString(16).padStart(2,"0")).join(" ") : "—";
    $("reason").textContent = [
      "The reader should accept the original request. Both versions do. Keep this control so a repair that rejects everything cannot pass.",
      "The old reader takes the extra selector for a history row. It returns the ordinary answer even though a second request should be refused.",
      "One newline looks like the smallest test. It fails to expose the bug. The old reader encounters the end of a line before it finds a tab.",
      "The tab supplies an empty first field. The reader skips that row and returns the original answer. Two extra bytes are enough."
    ][i];
    $("results").innerHTML = [["Contract",expected],["Old reader",old],["Repaired reader",fixed]].map(([label,ok])=>
      '<tr><th>'+label+'</th><td class="'+(ok===expected?'':'wrong')+'">'+verdict(ok)+'</td></tr>').join("");
  }
  buttons.forEach((b,i)=>b.addEventListener("click",()=>show(i)));
  show(3);
})();
