// The Matter.js world: gravity, the ground the machine drives on, the collision rule that turns a
// contact into damage, and the per-frame bookkeeping (fixed 1/60 s steps, rubble ageing, impact
// events queued for the effects layer). Nothing here draws; nothing here reads a key.
import { GROUND_Y } from './levels.js';

const Matter = window.Matter;
const { Engine, Bodies, Body, Composite, Events } = Matter;

/** World units are pixels at 1:1. One step is 1/60 s. */
export const STEP_MS = 1000 / 60;

/** How hard a contact has to be before it is worth a sound, a spark and a line in the log. */
const MIN_IMPACT = 1.6;

/**
 * Damage conversion: kinetic energy of the contact, scaled into the hit-points the castle's blocks
 * carry. Tuned by simulation so a full-speed ram needs two hits and a swung hammer needs one.
 */
const DAMAGE_PER_ENERGY = 0.34;

export function createPhysics() {
  const engine = Engine.create({
    gravity: { x: 0, y: 1.0 },
    enableSleeping: false,
    positionIterations: 10,
    velocityIterations: 8,
    constraintIterations: 3,
  });
  const world = engine.world;
  let ground = null;
  let scenery = [];
  let impactQueue = [];
  let calm = 0;

  /** One call per contact pair, in world units, already multiplied by the striker's damage factor. */
  function damageFor(a, b, relSpeed) {
    if (!Number.isFinite(a.mass) || !Number.isFinite(b.mass) || !Number.isFinite(relSpeed)) return 0;
    const massEff = (a.mass * b.mass) / Math.max(0.001, a.mass + b.mass);
    const energy = 0.5 * massEff * relSpeed * relSpeed;
    let mult = 1;
    for (const body of [a, b]) {
      const k = body.plugin?.damageMultiplier ?? 1;
      if (k > mult) mult = k;
    }
    return energy * DAMAGE_PER_ENERGY * mult;
  }

  Events.on(engine, 'collisionStart', (event) => {
    for (const pair of event.pairs) {
      const { bodyA, bodyB } = pair;
      const dvx = bodyA.velocity.x - bodyB.velocity.x;
      const dvy = bodyA.velocity.y - bodyB.velocity.y;
      const relSpeed = Math.hypot(dvx, dvy);
      if (relSpeed < MIN_IMPACT) continue;
      const damage = damageFor(bodyA, bodyB, relSpeed);
      if (damage < 0.35) continue;
      const point = pair.collision?.supports?.[0] ?? {
        x: (bodyA.position.x + bodyB.position.x) / 2,
        y: (bodyA.position.y + bodyB.position.y) / 2,
      };
      impactQueue.push({ a: bodyA, b: bodyB, damage, speed: relSpeed, x: point.x, y: point.y });
      calm = 0;
    }
  });

  function addGround() {
    ground = Bodies.rectangle(1200, GROUND_Y + 60, 4200, 120, {
      isStatic: true,
      friction: 1.0,
      frictionStatic: 1.4,
      restitution: 0,
      label: 'ground',
    });
    ground.plugin = { kind: 'ground' };
    Composite.add(world, ground);
  }

  /** Static dressing that is part of the course: a bank at the far end, marker posts, a fence. */
  function addScenery(level) {
    const posts = [];
    // Behind the start line: a fence in front of the spawn blocked the only drive lane, so the rig
    // could never reach the target and no strike ever registered.
    for (let i = 0; i < 6; i += 1) {
      const p = Bodies.rectangle(150 + i * 42, GROUND_Y - 26, 10, 52, {
        isStatic: true, friction: 0.8, label: 'post',
      });
      p.plugin = { kind: 'post', h: 52 };
      posts.push(p);
    }
    const bank = Bodies.rectangle(level.x + 470, GROUND_Y - 40, 130, 100, {
      isStatic: true, friction: 0.9, label: 'bank',
    });
    bank.plugin = { kind: 'bank' };
    scenery = [...posts, bank];
    Composite.add(world, scenery);
  }

  function reset(level) {
    Composite.clear(world, false, true);
    impactQueue = [];
    calm = 0;
    addGround();
    addScenery(level);
  }

  /**
   * Advance the simulation and drain the impacts of the contacts that happened in those steps.
   * `fixedSteps` is the accumulator's whole number of 1/60 s steps.
   */
  function step(fixedSteps) {
    for (let i = 0; i < fixedSteps; i += 1) Engine.update(engine, STEP_MS);
    const drained = impactQueue;
    impactQueue = [];
    return drained;
  }

  /** True when everything that matters has been still for a while: used to auto-end a run. */
  function settled() {
    return calm > 34;
  }

  function tickCalm() {
    calm += 1;
  }

  return {
    engine,
    world,
    get ground() {
      return ground;
    },
    get scenery() {
      return scenery;
    },
    reset,
    step,
    settled,
    tickCalm,
    /** Bodies that are neither the ground nor static dressing. */
    isLive(body) {
      return body.plugin && (body.plugin.kind === 'machine' || body.plugin.kind === 'brick' || body.plugin.kind === 'rubble' || body.plugin.kind === 'load');
    },
  };
}
