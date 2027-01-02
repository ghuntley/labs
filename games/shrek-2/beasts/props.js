import { standInProp } from '../app/standin.js';
import { HAND_PROPS } from '../core/ids.js';
export function createProps() { return { load() {}, ready() {}, trim() {}, make: id => HAND_PROPS.includes(id) ? standInProp(id) : null }; }
