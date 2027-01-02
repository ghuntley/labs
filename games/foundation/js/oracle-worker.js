// Runs projections off the main thread.
import { projector } from '../core/project.js';
import { unpack } from '../core/codec.js';

const jobs = new Map();
let running = false;
const wire = P => ({ y0: P.y0, y1: P.y1, dy: P.dy, n: P.n, runs: P.runs, done: P.done, whatIf: P.whatIf, hold: P.hold, out: P.out, paths: P.paths });

function pump() {
  const [slot, j] = [...jobs].at(-1) || [];
  if (!j) { running = false; return; }
  running = true;
  const end = performance.now() + 120;
  let fin = false;
  while (!fin && performance.now() < end) fin = j.P.work(100);
  if (j.P.done > j.sent) { j.sent = j.P.done; postMessage({ slot, id: j.id, P: wire(j.P) }); }
  if (fin) jobs.delete(slot);
  setTimeout(pump, 0);
}
onmessage = ({ data: { slot, id, s, o } }) => {
  jobs.delete(slot);
  if (s) jobs.set(slot, { id, sent: 0, P: projector(unpack(s), o) });
  if (!running) pump();
};
