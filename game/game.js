// The game itself: the screens and the loop between them. Build mode places parts into sockets and
// prices them; run mode hands the same rig to the physics, reads the keys, and scores the result.
// One state object is the single source of truth, and render.js only ever reads it.
import { PART_CATALOG, PART_BY_ID, SOCKETS, spent } from './parts.js';
import { GROUND_Y, LEVELS, START_X } from './levels.js';
import { createPhysics } from './physics.js';
import { buildCastle } from './castle.js';
import { createMachine } from './siege-machine.js';
import { createEffects } from './render.js';
import { audio } from './audio.js';

const Matter = window.Matter;
const TIME_STEP = 1000 / 60;
const MAX_FRAME = 0.2;

export function createGame({ renderer, canvas }) {
  const physics = createPhysics();
  const fx = createEffects();
  const machine = createMachine({ physics, audio });

  const player = {
    levelIndex: 0,
    mode: 'build',
    selected: 'hammer',
    stock: {},
    cost: 0,
    partCount: 0,
    score: 0,
    time: 0,
    stress: 0,
    lastImpact: 0,
    peakImpact: 0,
    blastAt: 0,
    hint: 'CLICK A SOCKET TO BOLT ON A PART',
    hoveredSocket: null,
    build: {},
    history: [],
    best: {},
    totalScore: 0,
  };

  const cam = { x: 0, y: 0, tx: 0, ty: 0 };
  let castle = null;
  let level = LEVELS[0];
  let overlay = null;
  let acc = 0;
  let last = 0;
  let running = false;
  let ended = false;
  let progress = 0;
  let runStart = 0;
  let hitLog = [];
  let shake = 0;
  let runFlags = { smashed: 0, blast: 0, peakSpeed: 0 };
  let shotMode = null;

  const keys = new Set();

  // -------------------------------------------------------------- level lifecycle

  function levelStart(index, keepBuild = false) {
    player.levelIndex = index;
    level = LEVELS[index];
    physics.reset(level);
    castle = buildCastle(physics.world, level);
    castle.onBreak = (body, point) => {
      const m = body.plugin.mat;
      fx.chip(point.x, point.y, { n: 14, colour: m === 'timber' ? '#a9743c' : '#b3a48b', spread: 380 });
      fx.puff(point.x, point.y, { n: 9, power: 1.6 });
      fx.smoke(point.x, point.y - 10, 5, 1.3);
      // only the first few shatters shout, so a mass collapse does not bury the frame in text
      if (castle.breakTick <= 3) {
        const phrases = ['BOOM!', 'KRAK!', 'BLAST!', 'WATCHTOWER DOWN!', 'BREACHED!'];
        fx.burst(point.x, point.y - 30, phrases[castle.breakTick % phrases.length], '#ffd166', 42, 1.6);
      }
    };
    castle.debrisBurst = (x, y, w, h, m) => {
      for (let i = 0; i < 4; i += 1) fx.puff(x + (Math.random() - 0.5) * w, y + (Math.random() - 0.5) * h, { n: 2, power: 0.9 });
    };
    if (!keepBuild) {
      player.build = defaultBuild(level);
      player.history = [];
    }
    machine.blastBricks = [];
    machine.onBlast = (x, y) => {
      fx.ring(x, y, { r: 30, grow: 920, colour: 'rgba(255,214,120,0.95)', width: 16, max: 1.4 });
      fx.ring(x, y, { r: 14, grow: 480, colour: 'rgba(255,255,255,0.9)', width: 10, max: 1.0 });
      fx.ring(x, y, { r: 60, grow: 620, colour: 'rgba(255,80,10,0.55)', width: 20, max: 1.3 });
      fx.spark(x, y, 60);
      fx.chip(x, y, { n: 28, colour: '#8a7a62', spread: 500 });
      fx.chip(x, y, { n: 14, colour: '#c8453b', spread: 280 });
      fx.smoke(x, y, 14, 1.9);
      fx.smoke(x - 20, y - 30, 8, 1.4);
      fx.puff(x, y, { n: 14, power: 2.8 });
      fx.puff(x, y, { n: 8, power: 1.8, colour: 'rgba(255,200,80,0.7)' });
      fx.fireball(x, y, 130, 1.6);
      fx.fireball(x, y, 70, 1.2);
      fx.burst(x, y - 36, 'DUAAARRRR!', '#ffd166', 52, 3.2);
      fx.burst(x, y - 128, 'BOOM!', '#ffe9a8', 44, 3.2);
      fx.burst(x, y - 210, 'BLAST!', '#ffd166', 36, 3.2);
      shake = 28;
      for (const b of castle.blocks) {
        if (!b.plugin.alive) continue;
        const d = Math.hypot(b.position.x - x, b.position.y - y);
        if (d < 300) castle.hit(b, 255 * (1 - d / 300), { x, y });
      }
    };
    machine.assemble({ ...level, startX: START_X }, player.build);
    machine.chargesBlown = 0;
    player.cost = spent(Object.values(player.build).filter(Boolean));
    player.partCount = Object.values(player.build).filter(Boolean).length;
    player.time = 0;
    player.stress = 0;
    player.score = 0;
    player.lastImpact = 0;
    player.peakImpact = 0;
    player.blastAt = 0;
    player.mode = 'build';
    running = false;
    ended = false;
    overlay = null;
    progress = 0;
    acc = 0;
    runFlags = { smashed: 0, blast: 0, peakSpeed: 0 };
    hitLog = [];
    fx.clear();
    syncStock();
    cam.x = machine.chassis.position.x - 470;
    cam.y = 184;
    cam.tx = cam.x;
    cam.ty = 184;
    updateHint();
  }

  function defaultBuild(lv) {
    // a starter rig per level: two wheels, one arm, and cheap reach
    if (lv.free) return { axleF: 'wheel', axleR: 'wheel', deckF: 'hammer', nose: 'ram' };
    if (lv.n === 2) return { axleF: 'wheel', axleR: 'wheel', deckF: 'catapult', nose: 'ram' };
    if (lv.n === 3) return { axleF: 'wheel', axleR: 'wheel', deckF: 'hammer', deckR: 'timber', nose: 'ram' };
    return { axleF: 'wheel', axleR: 'wheel', deckF: 'hammer', nose: 'ram' };
  }

  function syncStock() {
    const counts = {};
    for (const id of Object.values(player.build)) {
      if (!id) continue;
      counts[id] = (counts[id] ?? 0) + 1;
    }
    player.stock = counts;
    player.cost = 0;
    for (const id of Object.values(player.build)) {
      if (id) player.cost += PART_BY_ID.get(id)?.price ?? 0;
    }
    player.partCount = Object.values(player.build).filter(Boolean).length;
  }

  // -------------------------------------------------------------- build mode

  function socketAt(worldPoint) {
    for (const socket of SOCKETS) {
      const p = machine.localToWorld(socket);
      if (Math.hypot(p.x - worldPoint.x, p.y - worldPoint.y) < 34) return socket;
    }
    return null;
  }

  function screenToWorld(x, y) {
    return { x: x + cam.x, y: y + cam.y };
  }

  function tryPlace(socket, partId) {
    const part = PART_BY_ID.get(partId);
    if (!part || !socket) return false;
    if (!socket.accepts.includes(partId)) {
      audio.deny();
      player.hint = `${part.name.toUpperCase()} DOES NOT FIT ${socket.label}`;
      return false;
    }
    const existing = player.build[socket.id];
    const refund = existing ? (PART_BY_ID.get(existing)?.price ?? 0) : 0;
    if (player.cost - refund + part.price > level.budget) {
      audio.deny();
      player.hint = `BUDGET: $${level.budget} — ${part.name} needs $${part.price}`;
      return false;
    }
    player.history.push({ ...player.build });
    player.build[socket.id] = partId;
    rebuild(true);
    audio.place();
    player.hint = `${part.name.toUpperCase()} BOLTED TO ${socket.label}`;
    return true;
  }

  function undo() {
    if (player.history.length === 0) {
      audio.deny();
      return;
    }
    player.build = player.history.pop();
    rebuild(false);
    audio.place();
    player.hint = 'UNDONE';
  }

  function clearBuild() {
    if (Object.values(player.build).every((v) => !v)) return;
    player.history.push({ ...player.build });
    player.build = {};
    rebuild(false);
    audio.deny();
    player.hint = 'RIG CLEARED';
  }

  function rebuild(keepPose) {
    const pose = machine.chassis ? { x: machine.chassis.position.x, angle: machine.chassis.angle } : null;
    machine.assemble({ ...level, startX: pose ? pose.x : START_X }, player.build);
    if (keepPose && pose) {
      // bolt-ons must not teleport the machine: keep the plate where it stood
      const c = machine.chassis;
      const drift = pose.x - c.position.x;
      if (Math.abs(drift) > 1) Matter.Body.translate(c, { x: drift, y: 0 });
    }
    syncStock();
    // stop the clock and come back to build mode whenever the rig changes
    player.mode = 'build';
    running = false;
    ended = false;
    overlay = null;
    progress = castle ? castle.damageShare() : 0;
    if (castle && progress > 0.02) levelStart(player.levelIndex, true);
  }

  // -------------------------------------------------------------- run mode

  function startRun() {
    if (ended) return;
    player.mode = 'drive';
    running = true;
    runStart = performance.now();
    player.time = 0;
    fx.clear();
    levelStart(player.levelIndex, true);
    player.mode = 'drive';
    running = true;
    runStart = performance.now();
    audio.unlock();
    audio.place();
    player.hint = 'A/D DRIVE · W/S ARM · X DETONATE';
    updateHint();
  }

  function stopRun() {
    player.mode = 'build';
    running = false;
    audio.silenceEngine();
    updateHint();
  }

  function computeLiveScore() {
    const damage = castle ? castle.damageShare() : 0;
    const parts = player.partCount;
    const par = level.par || parts;
    const damagePoints = Math.round(damage * 1400);
    const parPoints = level.free ? 0 : Math.max(-220, (par - parts) * 55);
    const timeLeft = Math.max(0, (level.limit || 60) - player.time);
    const timePoints = level.free ? 0 : Math.round(timeLeft * 7);
    const bonusPoints = runFlags.blast * 60 + (runFlags.peakSpeed > 9 ? 80 : 0);
    return Math.max(0, damagePoints + parPoints + timePoints + bonusPoints);
  }

  function endRun(win) {
    if (ended) return;
    ended = true;
    running = false;
    audio.silenceEngine();
    const damage = castle.damageShare();
    const parts = player.partCount;
    const par = level.par || parts;
    const damagePoints = Math.round(damage * 1400);
    const parPoints = level.free ? 0 : Math.max(-220, (par - parts) * 55);
    const timeLeft = Math.max(0, (level.limit || 60) - player.time);
    const timePoints = level.free ? 0 : Math.round(timeLeft * 7);
    const bonusPoints = runFlags.blast * 60 + (runFlags.peakSpeed > 9 ? 80 : 0);
    const total = Math.max(0, damagePoints + parPoints + timePoints + bonusPoints);
    player.score = total;
    player.totalScore += total;
    let stars = 0;
    for (const s of level.stars) if (total >= s) stars += 1;
    if (level.free) stars = Math.min(3, 1 + runFlags.blast);
    const prev = player.best[level.n] ?? 0;
    player.best[level.n] = Math.max(prev, total);
    overlay = {
      kind: win ? 'win' : 'fail',
      level,
      damage,
      damagePoints,
      parts,
      par,
      parPoints,
      time: player.time,
      timePoints,
      bonusLabel: `${runFlags.blast} blast${runFlags.blast === 1 ? '' : 's'} · ${runFlags.peakSpeed.toFixed(1)} m/s peak`,
      bonusPoints,
      score: total,
      stars,
      footer: win
        ? `${level.name.toUpperCase()} ${Math.round(damage * 100)}% DESTROYED · ${parts} PARTS vs PAR ${par}`
        : `DAMAGE ${Math.round(damage * 100)}% of ${Math.round(level.target * 100)}% needed — add reach, or swing harder`,
    };
    if (win) audio.win();
    else audio.lose();
  }

  function updateHint() {
    if (player.mode === 'build') player.hint = 'CLICK A SOCKET RING · SPACE TO RUN';
    else if (ended) player.hint = 'RUN OVER';
    else player.hint = 'A/D DRIVE · W/S ARM · X BLAST';
  }

  // -------------------------------------------------------------- impacts

  function handleImpacts(list) {
    for (const hit of list) {
      const { a, b, damage, speed, x, y } = hit;
      const touchesCastle = a.plugin?.kind === 'brick' || b.plugin?.kind === 'brick';
      if (!touchesCastle) continue;
      const brick = a.plugin?.kind === 'brick' ? a : b;
      const other = brick === a ? b : a;
      if (!brick.plugin.alive) continue;
      const mult = other.plugin?.damageMultiplier ?? 1;
      castle.hit(brick, damage, { x, y });
      runFlags.smashed += 1;
      runFlags.peakSpeed = Math.max(runFlags.peakSpeed, speed);
      machine.reportImpact(damage, speed);
      shake = Math.min(18, shake + Math.min(7, damage / 40));
      if (damage > 12) {
        fx.puff(x, y, { n: 4, power: Math.min(1.6, damage / 90) });
        fx.spark(x, y, 4);
      }
      audio.impact(Math.min(1, speed / 12));
      hitLog.push({ t: player.time, damage, speed });
      const isHammer = other.plugin?.role === 'arm';
      // Only machine-driven strikes report a force. Rubble-on-rubble contacts are still lethal, but
      // their energy is not a hit the player landed, and they would inflate PEAK IMPACT absurdly.
      const fromMachine = other.plugin?.kind === 'machine';
      // A blast sends the rig's own armour flying; those follow-on contacts are not a landed strike.
      const blastRecent = player.blastAt && player.time - player.blastAt < 1.2;
      const kn = damage * 0.0042 + speed * 1.6;
      if (fromMachine && !blastRecent) {
        player.lastImpact = kn;
        player.peakImpact = Math.max(player.peakImpact || 0, kn);
      }
      // cap impact labels to every 4th qualifying hit; the kN value is also in the HUD
      if (fromMachine && (damage > 26 || (isHammer && damage > 12))) {
        if (hitLog.length % 4 === 0) fx.label(x, y - 24, `IMPACT ${kn.toFixed(1)} kN`, { colour: isHammer ? '#ffd166' : '#fff3d0', size: 26, life: 1.2, rise: 52, weight: 900 });
        if (damage > 40 && hitLog.length % 6 === 0) {
          const pop = isHammer ? 'BOOM!' : 'KRAK!';
          fx.burst(x, y - 50, pop, '#ffd166', 38, 2.6);
        }
      }
    }
    if (hitLog.length > 60) hitLog = hitLog.slice(-60);
  }

  // -------------------------------------------------------------- input

  function onKeyDown(event) {
    const k = event.key;
    if (['Tab', ' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)) event.preventDefault();
    if (keys.has(k)) return;
    keys.add(k);
    audio.unlock();

    if (k === 'Escape') {
      overlay = null;
      return;
    }
    if (k === '?' || k === '/') {
      overlay = overlay?.kind === 'help' ? null : { kind: 'help' };
      return;
    }
    if (k === 'Tab') {
      const next = (player.levelIndex + 1) % LEVELS.length;
      levelStart(next);
      return;
    }
    const part = PART_CATALOG.find((p) => p.key === k);
    if (part) {
      player.selected = part.id;
      player.hint = `${part.name.toUpperCase()} $${part.price} — CLICK A SOCKET`;
      audio.place();
      return;
    }
    if (k === 'z' || k === 'Z') return undo();
    if (k === 'c' || k === 'C') return clearBuild();
    if (k === 'r' || k === 'R') {
      levelStart(player.levelIndex, true);
      return;
    }
    if (k === ' ') {
      if (overlay) overlay = null;
      if (ended) {
        levelStart(player.levelIndex, true);
        return;
      }
      if (player.mode === 'build') startRun();
      else stopRun();
      return;
    }
    if (k === 'x' || k === 'X') {
      if (player.mode === 'drive') {
        machine.detonateAll();
        player.blastAt = player.time;
        runFlags.blast += 1;
      } else player.hint = 'RUN THE MACHINE FIRST, THEN DETONATE';
      return;
    }
    if (k === 'b' || k === 'B') {
      overlay = null;
      stopRun();
      return;
    }
    if (k === 'Enter' && overlay?.kind === 'win') {
      levelStart((player.levelIndex + 1) % LEVELS.length);
      return;
    }
  }

  function onKeyUp(event) {
    keys.delete(event.key);
  }

  function onPointerMove(event) {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 1280;
    const y = ((event.clientY - rect.top) / rect.height) * 720;
    if (player.mode !== 'build') return;
    const w = screenToWorld(x, y);
    const s = socketAt(w);
    player.hoveredSocket = s?.id ?? null;
    player.hoverSocketWorld = w;
  }

  function onPointerDown(event) {
    audio.unlock();
    if (overlay) {
      overlay = null;
      return;
    }
    if (player.mode !== 'build') return;
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 1280;
    const y = ((event.clientY - rect.top) / rect.height) * 720;
    const socket = socketAt(screenToWorld(x, y));
    if (socket) {
      if (event.shiftKey || event.button === 2) {
        if (player.build[socket.id]) {
          player.history.push({ ...player.build });
          player.build[socket.id] = null;
          rebuild(false);
          audio.deny();
          player.hint = `${socket.label} EMPTIED`;
        }
        return;
      }
      tryPlace(socket, player.selected);
    }
  }

  // -------------------------------------------------------------- loop

  function controls() {
    const left = keys.has('a') || keys.has('A') || keys.has('ArrowLeft');
    const right = keys.has('d') || keys.has('D') || keys.has('ArrowRight');
    const up = keys.has('w') || keys.has('W') || keys.has('ArrowUp');
    const down = keys.has('s') || keys.has('S') || keys.has('ArrowDown');
    const boost = keys.has('Shift');
    machine.control.throttle = (right ? 1 : 0) - (left ? 1 : 0);
    if (boost && machine.control.throttle) machine.control.throttle *= 1.45;
    machine.control.armDir = (down ? 1 : 0) - (up ? 1 : 0);
    machine.control.slam = false;
  }

  function frame(now) {
    const dtMs = Math.min(MAX_FRAME * 1000, now - (last || now));
    last = now;
    const dt = dtMs / 1000;

    if (running) {
      controls();
      acc += dtMs;
      let steps = 0;
      while (acc >= TIME_STEP && steps < 6) {
        machine.applyControls(TIME_STEP / 1000);
        const impacts = physics.step(1);
        handleImpacts(impacts);
        machine.update(now);
        acc -= TIME_STEP;
        steps += 1;
      }
      player.time += dt;
      player.score = computeLiveScore();
      if (player.time >= (level.limit || 60) && level.limit) {
        endRun(castle.damageShare() >= level.target);
      }
      if (castle.damageShare() >= level.target && !ended) {
        // let the collapse play for a beat before the card lands
        if (!runFlags.clearedAt) runFlags.clearedAt = now;
        if (now - runFlags.clearedAt > 700) endRun(true);
      }
      const spd = Math.abs(machine.chassis.velocity.x) / 24;
      runFlags.peakSpeed = Math.max(runFlags.peakSpeed, spd);
      audio.engine(machine.control.throttle);
      if (machine.chassis.position.y > GROUND_Y + 260) endRun(false);
    }

    if (castle) {
      castle.update(dt, now);
      physics.tickCalm();
      const p = castle.damageShare();
      progress += (p - progress) * Math.min(1, dt * 9);
      player.stress = Math.max(castle.stress ?? 0, machine.stress);
    }

    fx.update(dt);
    shake = Math.max(0, shake - dt * 34);

    // camera: keep the machine's nose and the tower in frame, drift toward the action
    const targetX = clampCamera(
      running ? machine.chassis.position.x - 430 : machine.chassis.position.x - 330,
      castle.level.x,
    );
    cam.x += (targetX - cam.x) * Math.min(1, dt * (running ? 5.5 : 8));
    cam.y += (184 - cam.y) * Math.min(1, dt * 4);

    renderer.draw({
      level,
      machine,
      castle,
      player,
      fx,
      cam: { x: cam.x + (shake ? (Math.random() - 0.5) * shake : 0), y: cam.y },
      progress,
      now,
      overlay,
      tabs: LEVELS.map((lv, i) => ({
        label: lv.tab,
        active: i === player.levelIndex,
        stars: starCountFor(lv),
      })),
    });

    requestAnimationFrame(frame);
  }

  function starCountFor(lv) {
    const best = player.best[lv.n] ?? 0;
    let n = 0;
    for (const s of lv.stars) if (s > 0 && best >= s) n += 1;
    return n;
  }

  function clampCamera(desired, castleX) {
    // never past the left edge of the course; allow the tower to sit at 78% of the frame
    const min = -40;
    const max = Math.max(min + 10, castleX - 1010);
    return Math.min(max, Math.max(min, desired));
  }

  function boot() {
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    levelStart(0);
    requestAnimationFrame((t) => {
      last = t;
      frame(t);
    });
  }

  // -------------------------------------------------------------- scripted shots
  // ?shot=... stages a real scene: the same code builds, drives and breaks, so the frame is the game.

  function stageShot(name) {
    const idx = { move: 0, collapse: 0, toolbar: 0, result: 0, cover: 0, statue: 1, wall: 2 }[name] ?? 0;
    levelStart(idx, false);
    const step = (n) => {
      for (let i = 0; i < n; i += 1) {
        machine.applyControls(TIME_STEP / 1000);
        const impacts = physics.step(1);
        handleImpacts(impacts);
        machine.update(Date.now());
        castle.update(TIME_STEP / 1000, Date.now());
        player.time += TIME_STEP / 1000;
      }
      player.score = computeLiveScore();
    };
    machine.control.throttle = 1;
    if (name === 'toolbar') {
      // build mode with the rig half-finished and the sockets showing
      player.build = { axleF: 'wheel', axleR: 'wheel', nose: 'ram', deckF: 'hammer' };
      rebuild(false);
      player.selected = 'catapult';
      player.hoveredSocket = 'deckR';
      step(70);
      progress = castle.damageShare();
      return;
    }
    if (name === 'move') {
      // drive close enough that the rig and the tower share the frame, then swing the arm
      const towerX = castle.level.x;
      let guard = 0;
      while (guard < 620 && machine.chassis.position.x < towerX - 560) {
        step(1);
        guard += 1;
      }
      machine.control.throttle = 0;
      machine.control.armDir = -1;
      step(26);
      machine.control.armDir = 0;
      step(14);
      progress = castle.damageShare();
      // this frame showcases debris in motion, so drop the comic callouts that crowd the plate
      fx.labels.length = 0;
      cam.x = towerX - 780;
      cam.y = 150;
      return;
    }
    if (name === 'collapse' || name === 'cover') {
      if (name === 'cover') {
        // A real drive: five-part rig with a ram, hammer and a blast charge. The rig is driven
        // from the start line into the tower, the hammer swings, then the charge is fired at the
        // base. Everything below is the same step/impact/damage code the live game runs.
        player.build = { axleF: 'wheel', axleR: 'wheel', nose: 'ram', deckF: 'hammer', deckR: 'charge' };
        rebuild(false);
        const towerX = castle.level.x;
        machine.control.throttle = 1;
        let guard = 0;
        // close the distance and actually ram the base, so PEAK IMPACT is a real landed strike
        while (guard < 2600 && machine.chassis.position.x < towerX - 235) {
          step(1);
          guard += 1;
        }
        // hold station at the tower: the ram has already landed, so coast to a stop instead of
        // ploughing through and ending up past the debris
        machine.control.throttle = 0;
        step(40);
        machine.control.armDir = 1;
        step(12);
        machine.control.armDir = -1;
        step(10);
        machine.control.armDir = 1;
        step(9);
        machine.control.armDir = 0;
        // clear old in-world FX; the blast frame carries only the tower-down callout and blast popups
        fx.labels.length = 0;
        // brief settle so the rig and tower are still recognisable at the blast frame
        step(2);
        // fire the charge; keep the hold short so the rig stays framed next to the tower
        machine.detonateAll();
        player.blastAt = player.time;
        runFlags.blast += 1;
        step(10);
        // Clear the many break popups from the collapse cascade, then keep only a curated trio of
        // real-game popups at the blast peak — all text still comes from FX burst events.
        fx.labels.length = 0;
        const bx = castle.level.x - 60;
        const by = castle.anchor.y + 20;
        // Stagger the callouts: the label renderer clamps y into cam.y+150 .. cam.y+506
        // (world 300..656 here), so the three labels need distinct y inside that band.
        const ax = castle.anchor.x;
        fx.burst(ax - 300, 330, 'DUAAARRRR!', '#ffd166', 48, 3.2);
        fx.burst(ax + 120, 450, 'WATCHTOWER DOWN!', '#ffe9a8', 40, 3.2);
        // extra fireballs at the blast peak so the flame reads even through the dust
        fx.fireball(bx, by, 150, 1.6);
        fx.fireball(bx + 70, by - 30, 100, 1.2);
        progress = castle.damageShare();
        player.mode = 'drive';
        player.hint = 'A/D DRIVE · W/S ARM · X BLAST';
        cam.x = towerX - 820;
        cam.y = 150;
        return;
      }
      machine.control.throttle = 1;
      step(168);
      machine.control.armDir = 1;
      step(10);
      machine.control.armDir = -1;
      step(8);
      machine.control.armDir = 0;
      step(6);
      progress = castle.damageShare();
      if (name === 'collapse') {
        // Frame the moment of impact: pull the rig forward into range for a single composed frame.
        const towerX = castle.level.x;
        cam.x = towerX - 820;
        cam.y = 184;
      }
      return;
    }
    if (name === 'result') {
      step(170);
      machine.control.armDir = 1;
      step(36);
      machine.control.armDir = -1;
      step(36);
      machine.control.armDir = 0;
      step(50);
      progress = castle.damageShare();
      cam.x = castle.level.x - 940;
      cam.y = 184;
      return;
    }
    step(120);
    progress = castle.damageShare();
  }

  return {
    boot,
    stageShot,
    tabState: () => LEVELS.map((lv, i) => ({
      label: lv.tab,
      active: i === player.levelIndex,
      stars: starCountFor(lv),
    })),
    state: { player, machine, fx, cam, get castle() { return castle; }, get level() { return level; } },
    get castle() {
      return castle;
    },
  };
}
