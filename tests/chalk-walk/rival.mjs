// Stand in for the first guest while Bombadil drives the second. Use the
// same public socket and input contract as a browser, no debug routes.
import { guest } from '../realtime/helpers.mjs';
import { Brush } from '../../games/chalk-walk/js/live.js';
import { Walk } from '../../games/chalk-walk/js/walk.js';

const profile = await guest(`http://localhost:${Number(process.argv[2]) || 8766}`, '/realtime/v1/games/chalk-walk');
const { ws, control, send } = await profile.socket();
const { view } = await control('live.join', { mode: 'pavement-v3' });
const { roomId } = view;
let seq = 0, interrupted;
const ping = setInterval(() => control('ping'), 15000);
ws.on('close', () => clearInterval(ping));
ws.on('message', raw => {
  const msg = JSON.parse(raw);
  if (msg.t !== 'room.snapshot') return;
  const board = msg.view.shared;
  if (!board.match || interrupted === board.epoch) return;
  const g = new Walk(); g.reconcile(board, [], true, view.members[0].seatId);
  if (g.lines[1].run !== 2) return;
  interrupted = board.epoch;
  const brush = new Brush(board.epoch, true);
  brush.add(g.front * 5 + 7, 4);
  send({ t: 'room.state', seq: ++seq, roomId, state: brush.packet() });
});
console.log('Rival ready');
process.once('SIGTERM', async () => { await control('room.leave', { roomId }); ws.close(); });
