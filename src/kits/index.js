import { jalan } from './jalan.js';
import { lintasan } from './lintasan.js';
import { standard } from './standard.js';

// family id -> slot -> generator(anchor) => THREE.Group
// What the user can choose is listed in src/data/parts.json; this only maps to code.
export const kits = { standard, jalan, lintasan };
export const SLOTS = ['front_bumper', 'side_skirt', 'rear_bumper'];
