import { bilahA, bilahB } from './bilah.js';
import { bilahC } from './bilah-c.js';
import { jalan } from './jalan.js';
import { jalanB } from './jalan-b.js';
import { jalanC } from './jalan-c.js';
import { lintasan } from './lintasan.js';
import { lintasanB } from './lintasan-b.js';
import { lintasanC } from './lintasan-c.js';
import { standard } from './standard.js';
import { warisanA, warisanB } from './warisan.js';
import { warisanC } from './warisan-c.js';

// kit id -> slot -> generator(anchor) => THREE.Group
// What the user can choose is listed in src/data/parts.json; this only maps to code.
export const kits = {
  standard, 'jalan-a': jalan, 'jalan-b': jalanB, 'jalan-c': jalanC, 'lintasan-a': lintasan, 'lintasan-b': lintasanB, 'lintasan-c': lintasanC,
  'bilah-a': bilahA, 'bilah-b': bilahB, 'bilah-c': bilahC, 'warisan-a': warisanA, 'warisan-b': warisanB, 'warisan-c': warisanC,
};
export const SLOTS = ['front_bumper', 'side_skirt', 'rear_bumper'];
