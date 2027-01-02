// Sets shared by several acts. Pure data. Keep every mark, prop and shot promised in tests/spaceballs/tools/frozen.json.
// Marks are [x, y, z, yaw]. Yaw 0 faces +z; PI/2 faces +x.
import { space } from './data/space.js';
import { bridge } from './data/bridge.js';
import { rv } from './data/rv.js';
import { car } from './data/car.js';
import { office } from './data/office.js';
import { control } from './data/control.js';
import { chapel } from './data/chapel.js';
import { grounds } from './data/grounds.js';
import { desert } from './data/desert.js';
import { throne } from './data/throne.js';
import { lair, news, royal, comms } from './data/booths.js';

export { DUNES, dune } from './data/desert.js';
export const sets = { space, bridge, rv, car, office, control, chapel, grounds, desert, throne, lair, news, royal, comms };
