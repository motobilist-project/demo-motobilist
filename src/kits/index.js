import { bilahA, bilahB } from './bilah.js';
import { jalan } from './jalan.js';
import { jalanB } from './jalan-b.js';
import { lintasan } from './lintasan.js';
import { lintasanB } from './lintasan-b.js';
import { standard } from './standard.js';
import { warisanA, warisanB } from './warisan.js';

// kit id -> slot -> generator(anchor) => THREE.Group
// What the user can choose is listed in src/data/parts.json; this only maps to code.
export const kits = {
  standard, 'jalan-a': jalan, 'jalan-b': jalanB, 'lintasan-a': lintasan, 'lintasan-b': lintasanB,
  'bilah-a': bilahA, 'bilah-b': bilahB, 'warisan-a': warisanA, 'warisan-b': warisanB,
};
export const SLOTS = ['front_bumper', 'side_skirt', 'rear_bumper'];
