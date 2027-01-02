// Just the camera-side key light.
import { keyLight } from './common.js';
export default function (S, g) { return { after() { keyLight(S, g); } }; }
