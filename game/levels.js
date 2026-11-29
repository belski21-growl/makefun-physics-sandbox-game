// The three challenge contracts and the free-build yard. A level owns its target structure, the par
// it scores against, the budget the player may spend, and the damage share that counts as breached.

export const GROUND_Y = 780;

export const LEVELS = [
  {
    n: 1,
    tab: '01 · TOWER SIEGE',
    name: 'Watchtower Siege',
    objective: 'DESTROY TOWER',
    brief: 'Ram the legs until the watchtower folds. Cheaper builds score higher.',
    structure: 'watchtower',
    x: 1880,
    par: 5,
    budget: 265,
    target: 0.62,
    limit: 80,
    stars: [1400, 2100, 2800],
    sky: 0,
  },
  {
    n: 2,
    tab: '02 · ARCHER STATUE',
    name: 'The Archer Statue',
    objective: 'DESTROY STATUE',
    brief: 'The plinth is narrow: a hammer or a flung boulder, not a blunt shove.',
    structure: 'statue',
    x: 1900,
    par: 6,
    budget: 320,
    target: 0.6,
    limit: 85,
    stars: [1500, 2200, 3000],
    sky: 1,
  },
  {
    n: 3,
    tab: '03 · BARRACKS WALL',
    name: 'Barracks Wall',
    objective: 'BREACH THE WALL',
    structure: 'barracks',
    x: 1960,
    par: 7,
    budget: 385,
    target: 0.55,
    limit: 95,
    brief: 'A long wall with two towers. Break the middle and the ends follow.',
    stars: [1700, 2500, 3400],
    sky: 2,
  },
  {
    n: 4,
    tab: '04 · FREE BUILD',
    name: 'Free Build Yard',
    objective: 'WRECK EVERYTHING',
    structure: 'yard',
    x: 1940,
    par: 0,
    budget: 9999,
    target: 1.0,
    limit: 0,
    free: true,
    brief: 'No par, no timer, no budget. Rebuild the yard and flatten it again.',
    stars: [0, 0, 0],
    sky: 3,
  },
];

export const START_X = 430;

/** Sun and haze per level, so the four screens are not the same photograph. */
export const SKY_PRESETS = [
  { top: '#7cc4f2', mid: '#b9e2fb', low: '#e6f4ff', sun: '#fff3c4', sunY: 120, sunX: 1040, haze: 'rgba(255,255,255,0.55)', hill: '#7fae72', hillFar: '#9dc0d8', warm: '#ffe9b8' },
  { top: '#8ecbf5', mid: '#c9e8fb', low: '#f2f8ff', sun: '#fff6d2', sunY: 96, sunX: 300, haze: 'rgba(255,255,255,0.6)', hill: '#86b479', hillFar: '#a6c6dc', warm: '#ffedc4' },
  { top: '#8bc7ef', mid: '#c4e4f7', low: '#eef8ff', sun: '#ffefbf', sunY: 132, sunX: 820, haze: 'rgba(255,255,255,0.5)', hill: '#79a96d', hillFar: '#9cbfd6', warm: '#ffe7b0' },
  { top: '#84c9f5', mid: '#bfe6fd', low: '#e9f7ff', sun: '#fff8d8', sunY: 108, sunX: 620, haze: 'rgba(255,255,255,0.58)', hill: '#83b374', hillFar: '#a2c4da', warm: '#ffeecc' },
];
