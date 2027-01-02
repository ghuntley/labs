// The one way the game gets effects. Views ask for them through view.fx:
//
//   bursts      sparks(x,y,z,n,col,speed,dir)  puff(x,y,z,n,o)  pixels(x,y,z,n,col,speed)
//               ring(x,y,z,r,col,life)  explode(x,y,z,s)  splash(x,y,z,s)  fire(x,y,z,s,dt)
//               light(x,y,z,col,r,power,life)  emit(particle)
//   per frame   sprite(x,y,z,size,col,gain,kind,a)  decal(x,y,z,r,col,{fill,a,kind,len,rot})
//               beam(ax,ay,az,bx,by,bz,width,col,gain,soft)
//   kept        trail(col) -> { track(a, b, centre, dt, on), reset() }
//   frame       begin(), update(dt), clear(), dispose() (drops trails), lights, k (density), setAmbient(night)
// Sprite kinds: 0 glow, 1 smoke, 2 ring, 3 square. Decal kinds: 0 circle, 1 lane, 2 pool, 3 cone.
// Beam softness: 0 hard, 1 soft, 2 fading along its length.
import { Fx } from '../gfx/fx.js';
import { Contacts } from '../gfx/decals.js';

export const createEffects = R => new Fx(R.scene, R.q.fx);
export function dropEffects(fx) { fx.dispose(); fx.group.removeFromParent(); }

// Soft shadows under moving things: { mesh, begin(), add(x, y, z, hw, hd, yaw, soft, k), end(), dispose() }.
export const createContacts = (max = 160) => new Contacts(max, true);
