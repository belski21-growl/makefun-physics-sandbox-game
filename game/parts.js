// The part catalogue SIEGEWORKS sells in its bottom hotbar: what each part is, what it costs, and
// what it does to the machine. Every number here is the one the build economy, the physics rig and
// the HUD read, so a price or a mass never drifts between the three.

/**
 * kind tells siege-machine.js how to mount a part:
 *   weld  — a rigid member bolted to the chassis (two pins), adds mass and reach
 *   wheel — a driven wheel on an axle socket
 *   arm   — a pinned arm that swings under servo control (hammer / catapult)
 *   load  — a loose payload carried on the deck, flung or detonated
 */
export const PART_CATALOG = [
  {
    id: 'timber', key: '1', name: 'Timber', price: 10, kind: 'weld',
    w: 96, h: 16, mass: 3.2, colour: '#c98a4b', trim: '#8e5a2c',
    blurb: 'Cheap reach. Light.',
  },
  {
    id: 'steel', key: '2', name: 'Steel', price: 18, kind: 'weld',
    w: 84, h: 14, mass: 6.4, colour: '#7c8ea4', trim: '#4b5a6b',
    blurb: 'Armour. Heavy, holds.',
  },
  {
    id: 'wheel', key: '3', name: 'Wheel', price: 30, kind: 'wheel',
    w: 52, h: 52, mass: 4.0, colour: '#3b4757', trim: '#e3b04b',
    blurb: 'Motorised axle. Fast.',
  },
  {
    id: 'ram', key: '4', name: 'Ram Head', price: 35, kind: 'weld',
    w: 54, h: 40, mass: 11.0, colour: '#6e7f94', trim: '#2f3b48', ram: 1.9,
    blurb: 'Steel wedge. 1.9x.',
  },
  {
    id: 'hammer', key: '5', name: 'Hammer', price: 40, kind: 'arm',
    w: 132, h: 14, mass: 4.4, headMass: 13.0, colour: '#b8803f', trim: '#6d4a24',
    hammer: 2.4, reach: 118,
    blurb: 'Swings on W/S. 2.4x.',
  },
  {
    id: 'catapult', key: '6', name: 'Catapult', price: 45, kind: 'arm',
    w: 118, h: 13, mass: 3.6, headMass: 2.0, colour: '#a9743c', trim: '#63421f',
    launch: 1, reach: 104,
    blurb: 'Fling a boulder. Huge.',
  },
  {
    id: 'boulder', key: '7', name: 'Boulder', price: 20, kind: 'load',
    w: 34, h: 34, mass: 14.0, colour: '#a9a094', trim: '#6f685e', boulder: 1.7,
    blurb: 'Granite shot. 1.7x.',
  },
  {
    id: 'charge', key: '8', name: 'Charge', price: 25, kind: 'load',
    w: 26, h: 34, mass: 2.6, colour: '#c8453b', trim: '#7d2620', blast: 1,
    blurb: 'Press X. Shoves.',
  },
];

export const PART_BY_ID = new Map(PART_CATALOG.map((p) => [p.id, p]));

/** Sockets on the machine, in chassis-local pixels. Each socket takes one part; the axles take wheels only. */
export const SOCKETS = [
  { id: 'nose', x: 84, y: -2, label: 'NOSE', accepts: ['ram', 'timber', 'steel', 'charge', 'boulder'] },
  { id: 'deckF', x: 46, y: -30, label: 'DECK F', accepts: ['hammer', 'catapult', 'timber', 'steel', 'boulder', 'charge'] },
  { id: 'deckR', x: -46, y: -30, label: 'DECK R', accepts: ['hammer', 'catapult', 'timber', 'steel', 'boulder', 'charge'] },
  { id: 'tail', x: -84, y: -2, label: 'TAIL', accepts: ['timber', 'steel', 'boulder', 'charge'] },
  { id: 'axleF', x: 52, y: 22, label: 'AXLE F', accepts: ['wheel'] },
  { id: 'axleR', x: -52, y: 22, label: 'AXLE R', accepts: ['wheel'] },
];

/** Budget left after a list of part ids. */
export function spent(partIds) {
  let total = 0;
  for (const id of partIds) total += PART_BY_ID.get(id)?.price ?? 0;
  return total;
}
