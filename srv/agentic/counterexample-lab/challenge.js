// Save as challenge.js and run with Node 18+ using node challenge.js.
// This file also powers the browser demo. No packages or network required.
(function () {
  "use strict";
  // Contract: unit prices are fixed for a run. Quantities are 1, 2 or 3.
  // Every quote must equal a fresh calculation in integer cents.
  const prices = { tea: 300, mug: 800, bag: 100 };
  function fresh({ item, quantity }) {
    return prices[item] * quantity;
  }
  function cached(key) {
    const cache = new Map();
    return request => {
      const id = key(request);
      if (!cache.has(id)) cache.set(id, fresh(request));
      return cache.get(id);
    };
  }
  const complete = r => r.item + ":" + r.quantity;
  const broken = r => r.item; // Deliberately remove one dependency.

  function compare(history, key = broken) {
    const quote = cached(key); // Never share state between trials.
    return history.map(request => ({
      ...request, expected: fresh(request), actual: quote(request)
    }));
  }
  function fails(history) {
    return compare(history).some(r => r.actual !== r.expected);
  }
  function shrink(history) {
    if (!fails(history)) throw Error("Start with a failing history");
    let small = history.slice();
    for (let i = 0; i < small.length;) {
      const trial = small.filter((_, j) => j !== i);
      if (fails(trial)) {
        small = trial;
        i = 0;
      } else i++;
    }
    return small;
  }
  const original = [
    {item:"mug",quantity:1}, {item:"tea",quantity:1},
    {item:"bag",quantity:3}, {item:"tea",quantity:2}
  ];
  const control = original.map(r => r.item === "tea" ? {...r,quantity:1} : r);
  const reduced = shrink(original);
  const requests = Object.keys(prices).flatMap(item =>
    [1,2,3].map(quantity => ({item, quantity})));
  const pairs = requests.flatMap(a => requests.map(b => [a,b]));
  const failures = pairs.filter(fails);
  const repairedFailures = pairs.filter(h =>
    compare(h, complete).some(r => r.expected !== r.actual));

  if (typeof document === "undefined") {
    console.table(compare(original));
    console.log("Reduced witness");
    console.table(compare(reduced));
    console.log("Failing pairs: mutant", failures.length, "repair", repairedFailures.length,
      "out of", pairs.length);
    if (fails(control) || reduced.length !== 2 || failures.length !== 18 ||
        repairedFailures.length || pairs.length !== 81 ||
        reduced.some((_, i) => fails(reduced.filter((_, j) => j !== i))) ||
        [original, control, reduced].some(h => compare(h, complete).some(r => r.expected !== r.actual)))
      throw Error("Unexpected outcome. Inspect the witness.");
    // Pin the critical case independently of the comparison function.
    const repaired = cached(complete);
    if (repaired({item:"tea",quantity:1}) !== 300 ||
        repaired({item:"tea",quantity:2}) !== 600) throw Error("Regression");
    console.log("PASS: detected the mutation and checked the repair.");
    return;
  }
  const buttons = Array.from(document.querySelectorAll("#trials button"));
  function show(index) {
    const history = [control, original, reduced, reduced][index];
    const rows = compare(history, index === 3 ? complete : broken);
    buttons.forEach((b,i) => b.setAttribute("aria-pressed", String(i === index)));
    document.getElementById("key").textContent = index === 3 ?
      'key = r => r.item + ":" + r.quantity' : 'key = r => r.item';
    document.getElementById("quotes").innerHTML = rows.map(r =>
      '<tr class="' + (r.actual !== r.expected ? 'wrong' : '') + '"><td>' +
      r.item + ' × ' + r.quantity + '</td><td>' + r.expected + '</td><td>' +
      r.actual + '</td><td>' + (r.actual === r.expected ? "Match" : "Wrong") + '</td></tr>').join("");
    document.getElementById("explanation").textContent = [
      "Tea appears twice at the same quantity. The broken cache looks correct. This test alone would miss the defect.",
      "The second tea request asks for two units. The cache remembers the price for one and returns 300 cents instead of 600.",
      "Deleting the mug and bag keeps the error. Remove either tea request and it disappears. One request cannot expose stale data in a fresh cache.",
      "The key now includes quantity. The two requests have distinct keys. If prices can change, add a price version or invalidate entries and test that rule separately."
    ][index];
  }
  buttons.forEach((b,i) => b.addEventListener("click", () => show(i)));
  show(1);
  document.getElementById("counts").textContent =
    failures.length + " of " + pairs.length + " pairs failed with the mutation. " +
    repairedFailures.length + " failed after the repair.";
})();
