// The siege machine: a chassis with sockets, and from those sockets the welded armour, the driven
// wheels, the servo arms and the loose loads. Building is a socket map; every rebuild tears the old
// bodies out of the world and mounts the new ones, so a machine is always exactly what the hotbar says.
import { PART_BY_ID, SOCKETS } from './parts.js';
import { GROUND_Y } from './levels.js';

const Matter = window.Matter;
const { Bodies, Body, Composite, Constraint } = Matter;

const BASE_W = 182;
const BASE_H = 26;
const WHEEL_R = 26;

/** Chassis-local design coordinates: the base plate's centre is the origin, +x is forward. */
const AXLES = { axleF: { x: 58, y: 24 }, axleR: { x: -58, y: 24 } };

/** Where each arm pivots on the chassis, in design coordinates. */
const ARM_PIVOT = { deckF: { x: 58, y: -22 }, deckR: { x: -24, y: -30 } };

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

function centroidOf(parts) {
  let mass = 0;
  let x = 0;
  let y = 0;
  for (const p of parts) {
    mass += p.mass;
    x += p.position.x * p.mass;
    y += p.position.y * p.mass;
  }
  return { x: x / mass, y: y / mass };
}

/** Put a design-space point of `body` at `target` in the world, by moving the body's centre of mass. */
function setDesignPointAt(body, designOffset, target, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  Body.setAngle(body, angle);
  Body.setPosition(body, {
    x: target.x - (designOffset.x * c - designOffset.y * s),
    y: target.y - (designOffset.x * s + designOffset.y * c),
  });
}

export function createMachine({ physics, audio }) {
  const self = {
    chassis: null,
    parts: [],
    wheels: [],
    arms: [],
    loads: [],
    charges: [],
    build: {},
    level: null,
    stress: 0,
    hits: 0,
    maxImpact: 0,
    control: { throttle: 0, armDir: 0, slam: false },
    cost: 0,
    /** Design-space offsets of the chassis centre of mass, fixed when the chassis is assembled. */
    chassisCentroid: { x: 0, y: 0 },
    lastWorld: null,
  };

  function destroy() {
    for (const p of self.parts) {
      if (p.body) Composite.remove(physics.world, p.body);
      if (p.constraint) Composite.remove(physics.world, p.constraint);
    }
    for (const p of self.parts) {
      if (p.second) Composite.remove(physics.world, p.second);
    }
    self.parts = [];
    self.wheels = [];
    self.arms = [];
    self.loads = [];
    self.charges = [];
    self.chassis = null;
  }

  /** Socket base geometry: the welded armature that is always part of the machine. */
  function chassisChildren() {
    const kids = [];
    const plate = Bodies.rectangle(0, 0, BASE_W, BASE_H, {
      density: 0.0062,
      friction: 0.62,
      frictionAir: 0.008,
      chamfer: { radius: 5 },
      label: 'chassis',
    });
    kids.push(plate);
    // cab
    kids.push(Bodies.rectangle(-14, -26, 62, 30, { density: 0.004, chamfer: { radius: 4 }, label: 'cab' }));
    // mast that the arms hang from
    kids.push(Bodies.rectangle(30, -30, 14, 34, { density: 0.004, chamfer: { radius: 3 }, label: 'mast' }));
    // tail counterweight
    kids.push(Bodies.rectangle(-84, -10, 22, 30, { density: 0.005, chamfer: { radius: 3 }, label: 'tail' }));
    for (const k of kids) {
      k.plugin = { kind: 'machine', role: k.label, damageMultiplier: 1 };
    }
    return kids;
  }

  /** A welded part: two shapes added to the chassis compound, so the joint is perfectly rigid. */
  function weldedShapes(part, socket) {
    const out = [];
    if (part.id === 'ram') {
      const wedge = Bodies.rectangle(socket.x + 30, socket.y + 2, 54, 44, {
        density: 0.0075, chamfer: { radius: 6 }, label: 'ram', angle: 0,
      });
      out.push(wedge);
      out.push(Bodies.rectangle(socket.x + 2, socket.y + 2, 26, 48, { density: 0.005, chamfer: { radius: 4 }, label: 'ram-mount' }));
    } else if (part.id === 'timber' || part.id === 'steel') {
      const along = socket.id === 'deckF' || socket.id === 'deckR';
      const len = part.w;
      const x = socket.x + (socket.id === 'tail' ? -len / 2 : len / 2);
      out.push(Bodies.rectangle(along ? socket.x : x, along ? socket.y - len / 2 : socket.y, along ? 16 : len, along ? len : 16, {
        density: part.id === 'steel' ? 0.008 : 0.0045,
        chamfer: { radius: 3 },
        label: part.id,
      }));
    }
    return out;
  }

  /** Assemble the chassis and every part the build map names. */
  function assemble(level, build) {
    destroy();
    self.level = level;
    self.build = { ...build };
    const kids = chassisChildren();
    for (const socket of SOCKETS) {
      const id = build[socket.id];
      const part = id ? PART_BY_ID.get(id) : null;
      if (!part || part.kind !== 'weld') continue;
      kids.push(...weldedShapes(part, socket));
    }
    const centroid = centroidOf(kids);
    const chassis = Body.create({
      parts: kids,
      friction: 0.62,
      frictionAir: 0.008,
      restitution: 0,
      label: 'machine',
    });
    let mult = 1;
    for (const id of Object.values(build)) {
      const p = PART_BY_ID.get(id);
      if (p?.kind === 'weld' && p.ram) mult = Math.max(mult, p.ram);
    }
    for (let i = 1; i < chassis.parts.length; i += 1) {
      chassis.parts[i].plugin = { ...chassis.parts[i].plugin, kind: 'machine', damageMultiplier: mult };
    }
    chassis.plugin = { kind: 'machine', damageMultiplier: mult, role: 'chassis' };
    self.chassis = chassis;
    self.chassisCentroid = centroid;
    Composite.add(physics.world, chassis);

    const spawn = { x: level.startX ?? 430, y: GROUND_Y - (BASE_H / 2 + WHEEL_R + 2) };
    setDesignPointAt(chassis, { x: -centroid.x, y: -centroid.y }, spawn, 0);

    self.cost = 0;
    for (const socket of SOCKETS) {
      const id = build[socket.id];
      if (!id) continue;
      const part = PART_BY_ID.get(id);
      if (!part) continue;
      self.cost += part.price;
      const entry = { socket, part, body: null, constraint: null, second: null };
      self.parts.push(entry);
      if (part.kind === 'wheel') mountWheel(entry);
      else if (part.kind === 'arm') mountArm(entry);
      else if (part.kind === 'load') mountLoad(entry);
    }
    // welded parts were baked into the chassis: record them so the HUD and undo can see them
    return self;
  }

  function socketWorld(socket) {
    return self.localToWorld(socket);
  }

  function mountWheel(entry) {
    const axle = AXLES[entry.socket.id];
    const w = Bodies.circle(0, 0, WHEEL_R, {
      density: 0.0034,
      friction: 1.15,
      frictionStatic: 1.5,
      frictionAir: 0.004,
      restitution: 0.02,
      label: 'wheel',
    });
    w.plugin = { kind: 'machine', role: 'wheel', damageMultiplier: 1 };
    Composite.add(physics.world, w);
    const target = self.localToWorld({ x: axle.x, y: axle.y + 0 });
    Body.setPosition(w, target);
    const pin = Constraint.create({
      bodyA: self.chassis,
      pointA: { x: axle.x - self.chassisCentroid.x, y: axle.y - self.chassisCentroid.y },
      bodyB: w,
      length: 0,
      stiffness: 0.7,
      damping: 0.3,
      label: 'axle',
    });
    Composite.add(physics.world, pin);
    entry.body = w;
    entry.constraint = pin;
    entry.axle = axle;
    self.wheels.push(entry);
  }

  function mountArm(entry) {
    const pivot = ARM_PIVOT[entry.socket.id] ?? entry.socket;
    const part = entry.part;
    const reach = part.reach;
    const beam = Bodies.rectangle(0, reach / 2, part.w * 0.9, part.h, {
      density: 0.002,
      chamfer: { radius: 3 },
      label: 'arm',
    });
    const head = Bodies.rectangle(0, reach, part.w * 0.34, part.w * 0.34, {
      density: 0.004,
      chamfer: { radius: 5 },
      label: 'arm-head',
    });
    const kids = [beam, head];
    for (const k of kids) k.plugin = { kind: 'machine', role: 'arm', damageMultiplier: part.hammer ?? part.launch ?? 1 };
    const c = centroidOf(kids);
    const body = Body.create({ parts: kids, friction: 0.5, frictionAir: 0.012, restitution: 0.05, label: 'arm' });
    for (let i = 1; i < body.parts.length; i += 1) {
      body.parts[i].plugin = { ...body.parts[i].plugin, kind: 'machine', damageMultiplier: part.hammer ?? part.launch ?? 1 };
    }
    body.plugin = { kind: 'machine', damageMultiplier: part.hammer ?? part.launch ?? 1, role: 'arm' };
    Composite.add(physics.world, body);
    const offset = { x: 0, y: 0 };
    const world = self.localToWorld(pivot);
    const rest = 0;
    Body.setPosition(body, world);
    Body.setAngle(body, rest);
    const pin = Constraint.create({
      bodyA: self.chassis,
      pointA: { x: pivot.x - self.chassisCentroid.x, y: pivot.y - self.chassisCentroid.y },
      bodyB: body,
      pointB: offset,
      length: 0,
      stiffness: 0.85,
      damping: 0.25,
      label: 'arm-pivot',
    });
    Composite.add(physics.world, pin);
    entry.body = body;
    entry.constraint = pin;
    entry.pivot = pivot;
    entry.offset = offset;
    entry.aim = rest;
    entry.servoTarget = rest;
    entry.kind = part.id;
    self.arms.push(entry);
  }

  function mountLoad(entry) {
    const part = entry.part;
    const socket = entry.socket;
    const deckY = socket.y - 18;
    const isBoulder = part.id === 'boulder';
    const body = isBoulder
      ? Bodies.polygon(0, 0, 9, part.w / 2, { density: 0.0072, friction: 0.85, restitution: 0.12, label: 'boulder' })
      : Bodies.rectangle(0, 0, part.w, part.h, { density: 0.0035, chamfer: { radius: 4 }, label: 'charge' });
    body.plugin = { kind: 'load', role: part.id, damageMultiplier: part.boulder ?? 1, partId: part.id };
    const world = self.localToWorld({ x: socket.x, y: deckY });
    Body.setPosition(body, world);
    Composite.add(physics.world, body);
    entry.body = body;
    if (!isBoulder) {
      const pin = Constraint.create({
        bodyA: self.chassis,
        pointA: { x: socket.x - self.chassisCentroid.x, y: socket.y - self.chassisCentroid.y },
        bodyB: body,
        length: 16,
        stiffness: 0.9,
        damping: 0.3,
        label: 'charge-strap',
      });
      Composite.add(physics.world, pin);
      entry.constraint = pin;
      self.charges.push(entry);
    }
    self.loads.push(entry);
  }

  self.localToWorld = (p) => {
    if (!self.chassis) return { x: 0, y: 0 };
    const a = self.chassis.angle;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const dx = p.x - self.chassisCentroid.x;
    const dy = p.y - self.chassisCentroid.y;
    return { x: self.chassis.position.x + dx * c - dy * s, y: self.chassis.position.y + dx * s + dy * c };
  };

  self.worldToLocal = (p) => {
    if (!self.chassis) return { x: 0, y: 0 };
    const a = -self.chassis.angle;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const dx = p.x - self.chassis.position.x;
    const dy = p.y - self.chassis.position.y;
    return { x: dx * c - dy * s + self.chassisCentroid.x, y: dx * s + dy * c + self.chassisCentroid.y };
  };

  /** One fixed physics step of input: wheel servo, arm servo, upright assist, charge fuses. */
  self.applyControls = (dt) => {
    if (!self.chassis) return;
    const k = self.control.throttle;
    const wheelSpeed = 0.85;
    for (const w of self.wheels) {
      const cur = w.body.angularVelocity;
      const want = k * wheelSpeed;
      if (k === 0) Body.setAngularVelocity(w.body, cur * 0.96);
      else Body.setAngularVelocity(w.body, cur + (want - cur) * 0.34);
    }
    for (const arm of self.arms) {
      const minA = arm.kind === 'catapult' ? -1.35 : -1.35;
      const maxA = arm.kind === 'catapult' ? 0.6 : 1.15;
      const dir = self.control.slam ? 1 : self.control.armDir;
      const speed = arm.kind === 'catapult' ? 1.5 : 1.25;
      arm.servoTarget = clamp(arm.servoTarget + dir * speed * dt, minA, maxA);
      const err = arm.servoTarget - arm.body.angle;
      const want = clamp(err * 3.2, -2.2, 2.2);
      const cur = arm.body.angularVelocity;
      Body.setAngularVelocity(arm.body, cur + (want - cur) * (self.control.slam ? 0.4 : 0.2));
      arm.aim = arm.body.angle;
    }
    // upright assist: a machine that shoves a wall should shove, not somersault
    const ch = self.chassis;
    Body.setAngularVelocity(ch, ch.angularVelocity * 0.62 - ch.angle * 0.16);
    // charges burn down while the fuse is lit
    for (const c of self.charges) {
      if (c.lit) {
        c.fuse -= dt;
        if (c.fuse <= 0) self.detonate(c);
      }
    }
  };

  /** Blow a charge: radial impulse on everything nearby, plus real damage to the castle. */
  self.detonate = (entry) => {
    if (!entry || entry.spent) return;
    entry.spent = true;
    const p = entry.body.position;
    const power = 1;
    const radius = 210;
    const bodies = Composite.allBodies(physics.world);
    for (const b of bodies) {
      if (b.isStatic) continue;
      const dx = b.position.x - p.x;
      const dy = b.position.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > radius) continue;
      const falloff = 1 - d / radius;
      const f = 0.055 * falloff * falloff * b.mass;
      Body.applyForce(b, b.position, { x: (dx / (d || 1)) * f * 60, y: (dy / (d || 1)) * f * 60 - 0.02 * falloff * b.mass });
      if (b.plugin?.kind === 'brick') {
        self.blastBricks?.push({ body: b, power: 150 * falloff, x: p.x, y: p.y });
      }
    }
    self.chargesBlown = (self.chargesBlown ?? 0) + 1;
    self.onBlast?.(p.x, p.y, power);
    Composite.remove(physics.world, entry.body);
    if (entry.constraint) Composite.remove(physics.world, entry.constraint);
    entry.body = null;
    self.build[entry.socket.id] = null;
    audio?.detonate?.();
  };

  self.detonateAll = () => {
    let n = 0;
    for (const c of self.charges) {
      if (!c.spent && c.body) {
        self.detonate(c);
        n += 1;
      }
    }
    return n;
  };

  self.update = (now) => {
    // stress: the worst recent impact, decaying
    self.stress = Math.max(0, self.stress - 0.006);
    if (self.chassis && self.chassis.position.y > GROUND_Y + 220) {
      self.fallen = true;
    }
  };

  self.reportImpact = (damage, speed) => {
    self.hits += 1;
    self.maxImpact = Math.max(self.maxImpact, speed);
    self.stress = Math.min(1, self.stress + damage / 220);
  };

  self.position = () => (self.chassis ? { ...self.chassis.position } : { x: 0, y: 0 });

  self.assemble = assemble;
  self.destroy = destroy;
  self.socketWorld = socketWorld;
  return self;
}
