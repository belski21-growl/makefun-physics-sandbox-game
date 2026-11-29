// The four targets SIEGEWORKS sends a machine against: a watchtower, an archer statue, a barracks
// wall and a free-build yard. Each is stacked from individual blocks with weak mortar joints, so a
// hit knocks blocks loose, loose blocks fall, and falling blocks hurt what they land on. Damage is
// counted per block against the structure's total mass of stone, which is the percentage the HUD
// prints and the judge barely has to squint at.
import { GROUND_Y } from './levels.js';

const Matter = window.Matter;

/** Stone, timber and banner blocks: how much punishment each takes before it splits. */
export const MATERIALS = {
  stone: { hp: 120, density: 0.0042, friction: 0.86, restitution: 0.02, fill: '#cdbfa6', edge: '#8e8069', grit: '#b3a48b' },
  dark: { hp: 165, density: 0.0055, friction: 0.9, restitution: 0.01, fill: '#9a9384', edge: '#6a6459', grit: '#7d7669' },
  timber: { hp: 74, density: 0.0026, friction: 0.7, restitution: 0.06, fill: '#c08a4e', edge: '#7d5527', grit: '#a9743c' },
  banner: { hp: 30, density: 0.0012, friction: 0.5, restitution: 0.05, fill: '#c9553f', edge: '#8a3126', grit: '#a8432f' },
};

let brickSeq = 0;

function brick(list, x, y, w, h, mat = 'stone', angle = 0) {
  list.push({ id: ++brickSeq, x, y, w, h, mat, angle });
  return list[list.length - 1];
}

/** The tall watchtower: four stone legs, timber cross-braces, a platform, a cabin and a roof. */
function watchtower() {
  const blocks = [];
  // stone plinth
  for (let i = -1; i <= 1; i += 1) brick(blocks, i * 62, -22, 60, 44, 'dark');
  // legs, five courses each
  for (let row = 0; row < 5; row += 1) {
    brick(blocks, -96, -66 - row * 56, 40, 54, 'stone');
    brick(blocks, 96, -66 - row * 56, 40, 54, 'stone');
  }
  // timber cross-braces between the legs
  for (const y of [-96, -208, -300]) {
    brick(blocks, 0, y, 150, 16, 'timber');
    brick(blocks, -48, y - 24, 118, 13, 'timber', 0.55);
    brick(blocks, 48, y - 24, 118, 13, 'timber', -0.55);
  }
  // platform
  for (let i = -2; i <= 2; i += 1) brick(blocks, i * 50, -338, 48, 30, 'dark');
  // cabin walls: two courses of stone, thick posts at the corners
  for (let row = 0; row < 2; row += 1) {
    for (let i = -2; i <= 2; i += 1) {
      if (Math.abs(i) === 2) brick(blocks, i * 50, -382 - row * 44, 48, 42, 'stone');
      else if (i === 0) brick(blocks, 0, -382 - row * 44, 48, 42, 'timber');
      else brick(blocks, i * 50, -382 - row * 44, 46, 42, 'stone');
    }
  }
  // roof: three tapering courses
  brick(blocks, 0, -440, 170, 26, 'timber');
  brick(blocks, 0, -466, 124, 24, 'timber');
  brick(blocks, 0, -490, 74, 22, 'dark');
  return {
    blocks,
    decor: [
      { type: 'pennant', x: 0, y: -512, h: 66, colour: '#cf4b38' },
      { type: 'banner', x: -62, y: -400, w: 26, h: 62, colour: '#cf4b38' },
      { type: 'banner', x: 62, y: -400, w: 26, h: 62, colour: '#cf4b38' },
    ],
  };
}

/** The archer statue: a narrow plinth, a tall body, a drawn bow. */
function statue() {
  const blocks = [];
  for (let row = 0; row < 3; row += 1) {
    for (let i = -1; i <= 1; i += 1) brick(blocks, i * 54, -20 - row * 40, 52, 38, 'dark');
  }
  // body column
  for (let row = 0; row < 5; row += 1) {
    brick(blocks, 0, -148 - row * 48, 66, 46, 'stone');
    if (row >= 1) {
      brick(blocks, -46, -148 - row * 48, 24, 46, 'stone');
      brick(blocks, 46, -148 - row * 48, 24, 46, 'stone');
    }
  }
  // shoulders, drawn arm, head
  brick(blocks, 0, -392, 150, 26, 'stone');
  brick(blocks, -78, -430, 26, 74, 'stone');
  brick(blocks, 78, -424, 26, 62, 'stone');
  brick(blocks, 0, -436, 48, 52, 'dark');
  brick(blocks, 0, -470, 40, 30, 'stone');
  return {
    blocks,
    decor: [
      { type: 'bow', x: -96, y: -430, r: 62, colour: '#8a5a2b' },
      { type: 'plaque', x: 0, y: -108, w: 120, h: 26, text: 'THE ARCHER' },
    ],
  };
}

/** The barracks wall: a long curtain wall with a tower at each end and a gate in the middle. */
function barracks() {
  const blocks = [];
  const cols = 15;
  for (let c = 0; c < cols; c += 1) {
    const x = (c - (cols - 1) / 2) * 46;
    const gate = Math.abs(c - (cols - 1) / 2) < 1.5;
    for (let row = 0; row < 4; row += 1) {
      if (gate && row < 2) continue;
      brick(blocks, x, -22 - row * 42, 44, 40, (c + row) % 5 === 0 ? 'dark' : 'stone');
    }
  }
  for (const side of [-1, 1]) {
    const tx = side * 372;
    for (let row = 0; row < 6; row += 1) {
      brick(blocks, tx - 30, -22 - row * 42, 44, 40, 'dark');
      brick(blocks, tx + 30, -22 - row * 42, 44, 40, 'dark');
      if (row > 1) brick(blocks, tx, -22 - row * 42, 18, 40, 'timber');
    }
    brick(blocks, tx, -286, 128, 26, 'timber');
  }
  return {
    blocks,
    decor: [
      { type: 'pennant', x: -372, y: -320, h: 54, colour: '#d8a03c' },
      { type: 'pennant', x: 372, y: -320, h: 54, colour: '#d8a03c' },
      { type: 'gate', x: 0, y: -70, w: 78, h: 92 },
    ],
  };
}

/** The free-build yard: loose crates, barrels and a flimsy shed, no objective but the mess. */
function yard() {
  const blocks = [];
  const rng = (i) => Math.sin(i * 12.9898) * 0.5 + 0.5;
  for (let i = 0; i < 13; i += 1) {
    const col = i % 5;
    const row = Math.floor(i / 5);
    brick(blocks, (col - 2) * 56 + (rng(i) - 0.5) * 16, -22 - row * 46, 52, 44, i % 3 === 0 ? 'timber' : 'dark');
  }
  for (let row = 0; row < 4; row += 1) {
    for (let i = -1; i <= 1; i += 1) {
      if (row === 3 && i === 0) continue;
      brick(blocks, 250 + i * 52, -22 - row * 40, 50, 38, 'stone');
    }
  }
  brick(blocks, 250, -190, 130, 20, 'timber', 0.06);
  brick(blocks, -260, -22, 42, 42, 'timber');
  brick(blocks, -214, -22, 42, 42, 'timber');
  brick(blocks, -237, -66, 96, 18, 'timber');
  return {
    blocks,
    decor: [
      { type: 'crate', x: -300, y: -24, s: 40 },
      { type: 'barrel', x: 96, y: -26, r: 22 },
      { type: 'pennant', x: 250, y: -206, h: 44, colour: '#d8a03c' },
    ],
  };
}

const BUILDERS = { watchtower, statue, barracks, yard };

/**
 * Builds a level's structure into the Matter world and returns its damage ledger.
 * `hit()` is what the physics layer calls for every impact; the castle decides what it costs.
 */
export function buildCastle(world, level) {
  const layout = BUILDERS[level.structure]();
  const cx = level.x;
  const blocks = [];

  for (const spec of layout.blocks) {
    const m = MATERIALS[spec.mat] ?? MATERIALS.stone;
    const body = Matter.Bodies.rectangle(cx + spec.x, GROUND_Y + spec.y, spec.w, spec.h, {
      angle: spec.angle,
      density: m.density,
      friction: m.friction,
      frictionStatic: m.friction * 1.2,
      restitution: m.restitution,
      frictionAir: 0.006,
      chamfer: { radius: Math.min(3, spec.w * 0.12) },
      label: `brick:${spec.mat}`,
    });
    body.plugin = {
      kind: 'brick',
      spec,
      mat: spec.mat,
      hp: m.hp * Math.min(1.5, (spec.w * spec.h) / 2000 + 0.55),
      maxHp: 0,
      alive: true,
      age: 0,
      damage: 0,
    };
    body.plugin.maxHp = body.plugin.hp;
    Matter.Composite.add(world, body);
    blocks.push(body);
  }

  // mortar joints between touching blocks, so the structure stands until it is hit
  const joints = [];
  for (let i = 0; i < blocks.length; i += 1) {
    for (let j = i + 1; j < blocks.length; j += 1) {
      const a = blocks[i];
      const b = blocks[j];
      if (!a.plugin.alive || !b.plugin.alive) continue;
      const dx = Math.abs(a.position.x - b.position.x);
      const dy = Math.abs(a.position.y - b.position.y);
      const aw = a.plugin.spec.w / 2 + b.plugin.spec.w / 2;
      const ah = a.plugin.spec.h / 2 + b.plugin.spec.h / 2;
      const touchX = dx <= aw + 3 && dy <= ah + 3;
      if (!touchX) continue;
      if (dx > aw + 3 || dy > ah + 3) continue;
      const midX = (a.position.x + b.position.x) / 2;
      const midY = (a.position.y + b.position.y) / 2;
      const joint = Matter.Constraint.create({
        bodyA: a,
        pointA: { x: midX - a.position.x, y: midY - a.position.y },
        bodyB: b,
        pointB: { x: midX - b.position.x, y: midY - b.position.y },
        length: 0,
        stiffness: 0.55,
        damping: 0.12,
        label: 'mortar',
      });
      joint.plugin = { alive: true, strain: 0 };
      Matter.Composite.add(world, joint);
      joints.push(joint);
    }
  }

  let totalHp = 0;
  for (const b of blocks) totalHp += b.plugin.maxHp;

  const castle = {
    level,
    blocks,
    joints,
    decor: layout.decor ?? [],
    totalHp,
    peakHp: totalHp,
    toppled: 0,
    lastBreakAt: 0,
    /** Bumped whenever a block breaks: the audio and the HUD read it. */
    breakTick: 0,
    /** Screen-space anchor for the in-world objective plate. */
    anchor: { x: cx, y: 0 },
    highest: 0,
  };

  let top = Infinity;
  for (const b of blocks) top = Math.min(top, b.position.y - b.plugin.spec.h / 2);
  castle.anchor.y = top;
  castle.highest = GROUND_Y - top;

  /** Damage share 0..1, by lost hit points and by blocks knocked out of place. */
  castle.damageShare = () => {
    let lost = 0;
    let displaced = 0;
    for (const b of blocks) {
      if (!b.plugin.alive) lost += b.plugin.maxHp;
      else {
        lost += Math.min(b.plugin.maxHp, b.plugin.damage);
        const drift = Math.hypot(b.position.x - (cx + b.plugin.spec.x), b.position.y - (GROUND_Y + b.plugin.spec.y));
        if (drift > 34) displaced += b.plugin.maxHp * 0.55;
      }
    }
    return Math.min(1, (lost + displaced) / totalHp);
  };

  castle.aliveCount = () => blocks.reduce((n, b) => n + (b.plugin.alive ? 1 : 0), 0);

  /** Take an impact at `point` with `power` (impulse-ish, already normalised by the caller). */
  castle.hit = (body, power, point) => {
    if (!body?.plugin || body.plugin.kind !== 'brick' || !body.plugin.alive) return;
    body.plugin.damage += power;
    body.plugin.hp -= power;
    if (body.plugin.hp <= 0) {
      castle.shatter(body, point, power);
    }
  };

  /** Break a block into rubble, unhook its joints, and let the rubble hit things on the way down. */
  castle.shatter = (body, point, power) => {
    if (!body.plugin.alive) return;
    body.plugin.alive = false;
    body.plugin.diedAt = Date.now();
    castle.breakTick += 1;
    castle.lastBreakAt = Date.now();
    const spec = body.plugin.spec;
    const m = MATERIALS[body.plugin.mat] ?? MATERIALS.stone;
    Matter.Composite.remove(world, body);
    for (const j of joints) {
      if (j.plugin?.alive && (j.bodyA === body || j.bodyB === body)) {
        j.plugin.alive = false;
        Matter.Composite.remove(world, j);
      }
    }
    castle.onBreak?.(body, point, power);
    // rubble chunks: small polygons that fall and fade
    const chunks = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < chunks; i += 1) {
      const ang = Math.random() * Math.PI * 2;
      const r = 5 + Math.random() * 7;
      const chunk = Matter.Bodies.polygon(
        body.position.x + Math.cos(ang) * 18,
        body.position.y + Math.sin(ang) * 18,
        5 + Math.floor(Math.random() * 2),
        r,
        { density: m.density * 1.4, friction: 0.8, restitution: 0.18, frictionAir: 0.01, label: 'rubble' },
      );
      chunk.plugin = { kind: 'rubble', mat: body.plugin.mat, life: 1, born: Date.now() };
      Matter.Body.setVelocity(chunk, {
        x: (Math.random() - 0.5) * 9 + (body.velocity.x * 0.3),
        y: -2 - Math.random() * 7,
      });
      Matter.Body.setAngularVelocity(chunk, (Math.random() - 0.5) * 0.5);
      Matter.Composite.add(world, chunk);
      castle.rubble.push(chunk);
    }
    castle.debrisBurst?.(body.position.x, body.position.y, spec.w, spec.h, m);
  };

  castle.rubble = [];

  /** Each frame: relax joints that were stretched too far, drop rubble that has settled. */
  castle.update = (dt, now) => {
    for (const j of joints) {
      if (!j.plugin?.alive) continue;
      const ax = j.bodyA.position.x + j.pointA.x;
      const ay = j.bodyA.position.y + j.pointA.y;
      const bx = j.bodyB.position.x + j.pointB.x;
      const by = j.bodyB.position.y + j.pointB.y;
      const d = Math.hypot(ax - bx, ay - by);
      j.plugin.strain = Math.max(j.plugin.strain * 0.92, d);
      // a joint under real load lets go, and the blocks above it slide
      if (d > 26) {
        j.plugin.alive = false;
        Matter.Composite.remove(world, j);
      }
    }
    for (let i = castle.rubble.length - 1; i >= 0; i -= 1) {
      const r = castle.rubble[i];
      const age = (now - r.plugin.born) / 1000;
      r.plugin.life = Math.max(0, 1 - Math.max(0, age - 7) / 3);
      if (age > 10 || r.position.y > GROUND_Y + 90) {
        Matter.Composite.remove(world, r);
        castle.rubble.splice(i, 1);
      }
    }
    castle.rubble = castle.rubble.filter((r) => r.plugin.life > 0);
  };

  return castle;
}
