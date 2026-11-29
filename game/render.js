// All drawing: the layered daylight backdrop, the castle and machine in world space through a
// following camera, the particle effects that make a hit read as an event, and the two HUD strips
// with their numbers. Nothing in this file changes state; it paints what main.js hands it.
import { PART_CATALOG, PART_BY_ID, SOCKETS } from './parts.js';
import { GROUND_Y, SKY_PRESETS } from './levels.js';

const W = 1280;
const H = 720;
const GROUND_SCREEN = 596;
const HUD_TOP = 68;
const HUD_OBJ = 44;
const HUD_BOTTOM = 128;

const INK = '#1b2738';
const CREAM = '#fdf6e6';
const PAPER = '#fffaf0';
const ORANGE = '#e8802f';
const ORANGE_DARK = '#b85f1a';
const TEAL = '#1f7a8c';
const RED = '#c8453b';
const GREEN = '#4a8c4a';

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a, b, t) => a + (b - a) * t;

function rr(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function text(ctx, str, x, y, { font = '600 16px "DejaVu Sans", sans-serif', fill = INK, align = 'left', base = 'alphabetic', spacing = 0 } = {}) {
  ctx.font = font;
  ctx.fillStyle = fill;
  ctx.textAlign = align;
  ctx.textBaseline = base;
  if (spacing && 'letterSpacing' in ctx) {
    ctx.letterSpacing = `${spacing}px`;
    ctx.fillText(str, x, y);
    ctx.letterSpacing = '0px';
  } else {
    ctx.fillText(str, x, y);
  }
}

function measure(ctx, str, font) {
  ctx.font = font;
  return ctx.measureText(str).width;
}

/** Deterministic pseudo-random from an integer, so scenery is stable frame to frame. */
function hash(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

// ---------------------------------------------------------------- effects

export function createEffects() {
  const dust = [];
  const debris = [];
  const sparks = [];
  const rings = [];
  const labels = [];
  const smoke = [];
  const fireballs = [];

  return {
    dust, debris, sparks, rings, labels, smokePuffs: smoke, fireballs,
    puff(x, y, { n = 4, power = 1, colour = 'rgba(214,196,166,0.85)' } = {}) {
      for (let i = 0; i < n; i += 1) {
        const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
        const sp = (0.7 + Math.random() * 1.9) * power;
        dust.push({ x, y, vx: Math.cos(a) * sp * 22, vy: Math.sin(a) * sp * 16, r: 6 + Math.random() * 12 * power, life: 0, max: 0.8 + Math.random() * 0.7, colour });
      }
    },
    fireball(x, y, size = 90, life = 0.5) {
      // expand for the first ~35% of life, then hold at peak radius while fading
      fireballs.push({ x, y, r: size, life: 0, max: life, born: life });
    },
    burst(x, y, text, colour = '#ffd166', size = 48, life = 1.6, pop = true) {
      labels.push({ x, y, str: text, colour, size, life: 0, max: life, rise: pop ? 38 : 14, weight: 900, font: '"DejaVu Sans", sans-serif', pop });
    },
    chip(x, y, { n = 6, colour = '#b58a5c', spread = 240 } = {}) {
      for (let i = 0; i < n; i += 1) {
        debris.push({
          x, y,
          vx: (Math.random() - 0.5) * spread,
          vy: -60 - Math.random() * spread * 0.7,
          rot: Math.random() * 6.28,
          spin: (Math.random() - 0.5) * 14,
          w: 3 + Math.random() * 7,
          h: 2 + Math.random() * 4,
          life: 0,
          max: 1.4 + Math.random() * 1.2,
          colour,
        });
      }
    },
    spark(x, y, n = 8) {
      for (let i = 0; i < n; i += 1) {
        const a = Math.random() * Math.PI * 2;
        const sp = 120 + Math.random() * 320;
        sparks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, life: 0, max: 0.16 + Math.random() * 0.22 });
      }
    },
    ring(x, y, { r = 30, grow = 320, colour = 'rgba(255,224,160,0.9)', width = 5, max = 0.45 } = {}) {
      // rings grow quickly for the first ~0.25s then linger at their peak radius
      rings.push({ x, y, r, grow, colour, width, life: 0, max, linger: Math.max(0, max - 0.25) });
    },
    smoke(x, y, n = 3, scale = 1) {
      for (let i = 0; i < n; i += 1) {
        smoke.push({
          x: x + (Math.random() - 0.5) * 30, y: y + (Math.random() - 0.5) * 20,
          vx: (Math.random() - 0.5) * 26, vy: -18 - Math.random() * 22,
          r: (14 + Math.random() * 18) * scale, life: 0, max: 1.8 + Math.random() * 1.4,
          grey: 0.16 + Math.random() * 0.14,
        });
      }
    },
    label(x, y, str, { colour = '#fff', size = 26, life = 1.1, rise = 46, weight = 800, font = '"DejaVu Sans", sans-serif' } = {}) {
      labels.push({ x, y, str, colour, size, life: 0, max: life, rise, weight, font });
    },
    update(dt) {
      for (let i = dust.length - 1; i >= 0; i -= 1) {
        const p = dust[i];
        p.life += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.95;
        p.vy = p.vy * 0.95 - 12 * dt;
        p.r += 14 * dt;
        if (p.life > p.max) dust.splice(i, 1);
      }
      for (let i = debris.length - 1; i >= 0; i -= 1) {
        const p = debris[i];
        p.life += dt;
        p.vy += 900 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.spin * dt;
        if (p.y > GROUND_Y - 2 && p.vy > 0) {
          p.y = GROUND_Y - 2;
          p.vy *= -0.32;
          p.vx *= 0.6;
          p.spin *= 0.5;
        }
        if (p.life > p.max) debris.splice(i, 1);
      }
      for (let i = sparks.length - 1; i >= 0; i -= 1) {
        const p = sparks[i];
        p.life += dt;
        p.vy += 620 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.life > p.max) sparks.splice(i, 1);
      }
      for (let i = rings.length - 1; i >= 0; i -= 1) {
        const p = rings[i];
        p.life += dt;
        // expand only while within the growth window, then hold the ring at peak size
        if (p.life < 0.28) p.r += p.grow * dt;
        if (p.life > p.max) rings.splice(i, 1);
      }
      for (let i = smoke.length - 1; i >= 0; i -= 1) {
        const p = smoke[i];
        p.life += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.985;
        p.vy *= 0.99;
        p.r += 16 * dt;
        if (p.life > p.max) smoke.splice(i, 1);
      }
      for (let i = labels.length - 1; i >= 0; i -= 1) {
        const p = labels[i];
        p.life += dt;
        // slow the rise for long-lived popups so they stay near the impact point and read clearly
        const riseRate = p.pop && p.max > 2 ? 14 : p.rise;
        p.y -= riseRate * dt;
        if (p.life > p.max) labels.splice(i, 1);
      }
      for (let i = fireballs.length - 1; i >= 0; i -= 1) {
        const p = fireballs[i];
        p.life += dt;
        if (p.life > p.max) fireballs.splice(i, 1);
      }
    },
    clear() {
      for (const arr of [dust, debris, sparks, rings, labels, smoke, fireballs]) arr.length = 0;
    },
  };
}

// ---------------------------------------------------------------- renderer

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const sky = {};
  let clouds = null;

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
  }

  function makeClouds() {
    const list = [];
    for (let i = 0; i < 9; i += 1) {
      list.push({
        x: hash(i + 1) * 1500,
        y: 60 + hash(i + 21) * 210,
        s: 0.55 + hash(i + 41) * 0.95,
        v: 4 + hash(i + 61) * 9,
        puffs: 3 + Math.floor(hash(i + 81) * 4),
      });
    }
    return list;
  }

  // ------------------------------------------------------------ backdrop

  function drawSky(level, t, camX) {
    const p = SKY_PRESETS[level.sky ?? 0];
    const g = ctx.createLinearGradient(0, 0, 0, GROUND_SCREEN + 40);
    g.addColorStop(0, p.top);
    g.addColorStop(0.52, p.mid);
    g.addColorStop(1, p.low);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // sun with halo and rays
    const sx = p.sunX;
    const sy = p.sunY;
    const halo = ctx.createRadialGradient(sx, sy, 8, sx, sy, 240);
    halo.addColorStop(0, 'rgba(255,247,214,0.95)');
    halo.addColorStop(0.28, 'rgba(255,238,178,0.55)');
    halo.addColorStop(1, 'rgba(255,238,178,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(sx, sy, 240, 0, 6.2832);
    ctx.fill();
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(t * 0.02);
    ctx.fillStyle = 'rgba(255,246,205,0.16)';
    for (let i = 0; i < 12; i += 1) {
      ctx.rotate(6.2832 / 12);
      ctx.beginPath();
      ctx.moveTo(0, -70);
      ctx.lineTo(30, -160);
      ctx.lineTo(-30, -160);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = p.sun;
    ctx.beginPath();
    ctx.arc(sx, sy, 42, 0, 6.2832);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 3;
    ctx.stroke();

    // clouds, parallaxed a third of the camera
    if (!clouds) clouds = makeClouds();
    const offset = camX * 0.18;
    for (const c of clouds) {
      const x = ((c.x + t * c.v - offset) % 1560 + 1560) % 1560 - 140;
      drawCloud(x, c.y, c.s);
    }

    // far ridge, then near ridge, then haze
    drawRidge(p.hillFar, 300, 0.06, camX, 0.6, 0.7);
    drawRidge(p.hill, 372, 0.12, camX, 1, 0.92);
    // haze band
    const haze = ctx.createLinearGradient(0, 340, 0, GROUND_SCREEN);
    haze.addColorStop(0, 'rgba(255,255,255,0)');
    haze.addColorStop(0.62, p.haze);
    haze.addColorStop(1, 'rgba(255,252,240,0.15)');
    ctx.fillStyle = haze;
    ctx.fillRect(0, 340, W, GROUND_SCREEN - 340);
  }

  function drawCloud(x, y, s) {
    ctx.save();
    ctx.globalAlpha = 0.9;
    const g = ctx.createLinearGradient(0, y - 30 * s, 0, y + 26 * s);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(1, '#dceaf6');
    ctx.fillStyle = g;
    for (let i = 0; i < 5; i += 1) {
      const px = x + (i - 2) * 26 * s;
      const py = y + Math.sin(i * 2.1) * 7 * s;
      const r = (18 + (i % 3) * 9) * s;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, 6.2832);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    ctx.ellipse(x, y + 12 * s, 74 * s, 12 * s, 0, 0, 6.2832);
    ctx.fill();
    ctx.restore();
  }

  function drawRidge(colour, baseY, parallax, camX, scale, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(-60, GROUND_SCREEN + 10);
    const shift = camX * parallax;
    const step = 120 * scale;
    for (let i = -1; i < 16; i += 1) {
      const x = i * step - (shift % step);
      const h = 40 + Math.sin((i + parallax * 40) * 0.9) * 26 + hash(i + scale * 100) * 34;
      const y = baseY - Math.abs(h) * scale;
      ctx.lineTo(x + step * 0.5, y - 20 * scale);
      ctx.lineTo(x + step, baseY - 18 * scale);
    }
    ctx.lineTo(W + 60, GROUND_SCREEN + 10);
    ctx.closePath();
    ctx.fill();
    // trees along the ridge
    ctx.globalAlpha = alpha * 0.5;
    for (let i = -1; i < 22; i += 1) {
      const x = i * 66 * scale - ((shift * 1.1) % (66 * scale));
      const y = baseY - 14 * scale + hash(i * 3.1) * 8;
      const th = (8 + hash(i * 7.7) * 16) * scale;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 4 * scale, y + th);
      ctx.lineTo(x + 4 * scale, y + th);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawGround(level, camX, mode) {
    // top soil band
    const g = ctx.createLinearGradient(0, GROUND_SCREEN - 8, 0, H);
    g.addColorStop(0, '#a8c982');
    g.addColorStop(0.09, '#8fb96d');
    g.addColorStop(0.13, '#c9a878');
    g.addColorStop(0.42, '#b99568');
    g.addColorStop(1, '#8e7048');
    ctx.fillStyle = g;
    ctx.fillRect(0, GROUND_SCREEN - 6, W, H - GROUND_SCREEN + 6);

    // strata
    ctx.strokeStyle = 'rgba(120,90,52,0.28)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i += 1) {
      const y = GROUND_SCREEN + 26 + i * 16;
      ctx.beginPath();
      for (let x = -20; x < W + 20; x += 40) {
        ctx.lineTo(x, y + Math.sin((x + camX) * 0.02 + i) * 4);
      }
      ctx.stroke();
    }

    // grass tufts and pebbles, camera-parallaxed at 1:1 since the ground is close
    for (let i = 0; i < 90; i += 1) {
      const wx = i * 47.3;
      const x = wx - camX;
      if (x < -30 || x > W + 30) continue;
      const y = GROUND_SCREEN + 2 + hash(i * 1.7) * 12;
      if (i % 3 === 0) {
        ctx.strokeStyle = 'rgba(110,150,80,0.85)';
        ctx.lineWidth = 2;
        for (let b = 0; b < 3; b += 1) {
          ctx.beginPath();
          ctx.moveTo(x + b * 3, y);
          ctx.quadraticCurveTo(x + b * 3 + (b - 1) * 5, y - 8, x + b * 3 + (b - 1) * 9, y - 13);
          ctx.stroke();
        }
      } else {
        ctx.fillStyle = i % 2 ? 'rgba(150,124,90,0.55)' : 'rgba(196,176,142,0.5)';
        ctx.beginPath();
        ctx.ellipse(x, y + 4, 4 + hash(i) * 5, 2.4, 0, 0, 6.2832);
        ctx.fill();
      }
    }
    // the packed track the wheels drive on
    const tg = ctx.createLinearGradient(0, GROUND_SCREEN - 4, 0, GROUND_SCREEN + 14);
    tg.addColorStop(0, 'rgba(214,190,150,0.9)');
    tg.addColorStop(1, 'rgba(176,148,108,0.25)');
    ctx.fillStyle = tg;
    ctx.fillRect(0, GROUND_SCREEN - 4, W, 18);
  }

  // ------------------------------------------------------------ castle

  function blockPath(ctx, b, spec) {
    const w = spec.w;
    const h = spec.h;
    ctx.translate(b.position.x, b.position.y);
    ctx.rotate(b.angle);
    rr(ctx, -w / 2, -h / 2, w, h, Math.min(4, w * 0.14));
  }

  function drawBricks(castle, camX, camY, now) {
    for (const b of castle.blocks) {
      if (!b.plugin.alive) continue;
      const spec = b.plugin.spec;
      const x = b.position.x - camX;
      const y = b.position.y - camY;
      if (b.position.x < activeCam.x - 140 || b.position.x > activeCam.x + W + 140) continue;
      const m = b.plugin.mat === 'timber'
        ? { fill: '#c08a4e', edge: '#7d5527', grit: '#a9743c' }
        : b.plugin.mat === 'dark'
          ? { fill: '#9a9384', edge: '#5f5a4f', grit: '#7d7669' }
          : { fill: '#cdbfa6', edge: '#8a7c66', grit: '#b3a48b' };
      ctx.save();
      blockPath(ctx, b, spec);
      const dmg = 1 - clamp(b.plugin.hp / b.plugin.maxHp, 0, 1);
      const g = ctx.createLinearGradient(-spec.w / 2, -spec.h / 2, spec.w / 2, spec.h / 2);
      g.addColorStop(0, m.grit);
      g.addColorStop(0.45, m.fill);
      g.addColorStop(1, m.grit);
      ctx.fillStyle = g;
      ctx.fill();
      // bevel: lit top-left, shadowed bottom-right
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-spec.w / 2 + 3, -spec.h / 2 + 3);
      ctx.lineTo(spec.w / 2 - 3, -spec.h / 2 + 3);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(60,48,34,0.35)';
      ctx.beginPath();
      ctx.moveTo(-spec.w / 2 + 3, spec.h / 2 - 3);
      ctx.lineTo(spec.w / 2 - 3, spec.h / 2 - 3);
      ctx.stroke();
      ctx.strokeStyle = m.edge;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      // stone speckle
      ctx.fillStyle = 'rgba(90,76,56,0.13)';
      const seed = (b.id ?? 1) * 7.13;
      for (let i = 0; i < 6; i += 1) {
        const px = (hash(seed + i) - 0.5) * spec.w * 0.8;
        const py = (hash(seed + i * 3.3) - 0.5) * spec.h * 0.7;
        ctx.beginPath();
        ctx.arc(px, py, 1.2 + hash(seed + i * 5) * 1.6, 0, 6.2832);
        ctx.fill();
      }
      // cracks grow with damage
      if (dmg > 0.14) {
        ctx.strokeStyle = `rgba(52,42,30,${0.28 + dmg * 0.5})`;
        ctx.lineWidth = 1.4;
        const n = 1 + Math.floor(dmg * 3);
        for (let i = 0; i < n; i += 1) {
          const sx = (hash(seed + i * 11) - 0.5) * spec.w * 0.6;
          ctx.beginPath();
          ctx.moveTo(sx, -spec.h / 2 + 2);
          let px = sx;
          let py = -spec.h / 2 + 2;
          for (let k = 0; k < 3; k += 1) {
            px += (hash(seed + i * 7 + k) - 0.5) * spec.w * 0.4;
            py += spec.h / 3;
            ctx.lineTo(px, py);
          }
          ctx.stroke();
        }
      }
      ctx.restore();
    }
  }

  function drawCastleDecor(castle, camX, camY, now) {
    for (const d of castle.decor) {
      const x = castle.level.x + d.x - camX;
      const y = GROUND_Y + d.y - camY;
      if (x < -200 || x > W + 200) continue;
      if (d.type === 'pennant') {
        ctx.strokeStyle = '#6a543a';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y - d.h);
        ctx.stroke();
        const wave = Math.sin(now * 3 + d.x) * 4;
        ctx.fillStyle = d.colour;
        ctx.beginPath();
        ctx.moveTo(x + 1, y - d.h);
        ctx.quadraticCurveTo(x + 26 + wave, y - d.h + 8, x + 52, y - d.h + 18 + wave * 0.4);
        ctx.quadraticCurveTo(x + 26 + wave, y - d.h + 22, x + 1, y - d.h + 30);
        ctx.closePath();
        ctx.fill();
      } else if (d.type === 'banner') {
        const wave = Math.sin(now * 2.4 + d.x) * 2;
        ctx.fillStyle = d.colour;
        ctx.beginPath();
        ctx.moveTo(x - d.w / 2, y - d.h / 2);
        ctx.quadraticCurveTo(x + wave, y, x - d.w / 2, y + d.h / 2);
        ctx.lineTo(x + d.w / 2, y + d.h / 2 - 8);
        ctx.lineTo(x + d.w / 2, y - d.h / 2);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.55)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + 2, y + d.h / 2 - 4);
        ctx.lineTo(x + 2, y - d.h / 2 + 4);
        ctx.stroke();
        ctx.fillStyle = '#f2d8a8';
        ctx.beginPath();
        ctx.arc(x + 2, y, 5, 0, 6.2832);
        ctx.fill();
      } else if (d.type === 'bow') {
        ctx.strokeStyle = d.colour;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(x, y, d.r, -1.15, 1.15);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.8)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(-1.15) * d.r, y + Math.sin(-1.15) * d.r);
        ctx.lineTo(x + Math.cos(1.15) * d.r, y + Math.sin(1.15) * d.r);
        ctx.stroke();
      } else if (d.type === 'plaque') {
        ctx.fillStyle = '#3a2f24';
        rr(ctx, x - d.w / 2, y - d.h / 2, d.w, d.h, 3);
        ctx.fill();
        text(ctx, d.text, x, y + 5, { font: '700 12px "DejaVu Sans", sans-serif', fill: '#e8d6b0', align: 'center' });
      } else if (d.type === 'crate') {
        ctx.fillStyle = '#b98a52';
        rr(ctx, x - d.s / 2, y - d.s, d.s, d.s, 3);
        ctx.fill();
        ctx.strokeStyle = '#7d5527';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x - d.s / 2, y - d.s);
        ctx.lineTo(x + d.s / 2, y);
        ctx.stroke();
      } else if (d.type === 'barrel') {
        ctx.fillStyle = '#a9713c';
        rr(ctx, x - d.r, y - d.r * 2, d.r * 2, d.r * 2, 6);
        ctx.fill();
        ctx.strokeStyle = '#6d4a24';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(x - d.r, y - d.r * 1.5);
        ctx.lineTo(x + d.r, y - d.r * 1.5);
        ctx.moveTo(x - d.r, y - d.r * 0.6);
        ctx.lineTo(x + d.r, y - d.r * 0.6);
        ctx.stroke();
      } else if (d.type === 'gate') {
        ctx.fillStyle = '#4a3722';
        rr(ctx, x - d.w / 2, y - d.h, d.w, d.h, 4);
        ctx.fill();
        ctx.strokeStyle = '#2f2315';
        ctx.lineWidth = 2;
        for (let i = 1; i < 4; i += 1) {
          ctx.beginPath();
          ctx.moveTo(x - d.w / 2, y - d.h + (d.h / 4) * i);
          ctx.lineTo(x + d.w / 2, y - d.h + (d.h / 4) * i);
          ctx.stroke();
        }
      }
    }
  }

  /** The objective plate hanging over the target: the goal, stated where the player is looking. */
  function drawObjectivePlate(castle, camX, camY, progress) {
    const x = clamp(castle.anchor.x - camX, 190, W - 190);
    const y = clamp(castle.anchor.y - camY - 92, 150, GROUND_SCREEN - 180);
    const w = 250;
    const h = 62;
    ctx.save();
    ctx.translate(x, y);
    // hanger
    ctx.strokeStyle = 'rgba(40,34,26,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-70, -6);
    ctx.lineTo(-60, -22);
    ctx.moveTo(70, -6);
    ctx.lineTo(60, -22);
    ctx.stroke();
    ctx.fillStyle = 'rgba(24,34,50,0.9)';
    rr(ctx, -w / 2, 0, w, h, 8);
    ctx.fill();
    ctx.strokeStyle = ORANGE;
    ctx.lineWidth = 3;
    rr(ctx, -w / 2, 0, w, h, 8);
    ctx.stroke();
    text(ctx, castle.level.objective, -w / 2 + 14, 20, { font: '800 15px "DejaVu Sans", sans-serif', fill: '#ffd79a' });
    const pct = Math.round(progress * 100);
    // label and value share the top row; the bar gets the full plate width below them so the
    // percentage never sits on top of the bar at 100%
    text(ctx, 'BREACH', -w / 2 + 14, 41, { font: '700 11px "DejaVu Sans", sans-serif', fill: '#9fb3c8' });
    text(ctx, `${pct}%`, w / 2 - 14, 41, { font: '800 19px "DejaVu Sans Mono", monospace', fill: pct >= 60 ? '#8ee08a' : '#ffffff', align: 'right' });
    const bw = w - 28;
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    rr(ctx, -w / 2 + 14, 49, bw, 7, 3.5);
    ctx.fill();
    ctx.fillStyle = pct >= 60 ? '#6fc46a' : ORANGE;
    rr(ctx, -w / 2 + 14, 49, Math.max(4, bw * progress), 7, 3.5);
    ctx.fill();
    ctx.restore();
  }

  // ------------------------------------------------------------ machine

  function drawMachine(machine, camX, camY, now) {
    if (!machine.chassis) return;
    const ch = machine.chassis;

    // wheels first, behind the plate
    for (const w of machine.wheels) {
      const b = w.body;
      const x = b.position.x - camX;
      const y = b.position.y - camY;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(b.angle);
      // tyre — bigger, thicker
      const g = ctx.createRadialGradient(-8, -8, 4, 0, 0, 35);
      g.addColorStop(0, '#6b7582');
      g.addColorStop(1, '#1e2530');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 33, 0, 6.2832);
      ctx.fill();
      // tread — thicker with track texture
      ctx.strokeStyle = '#0e141c';
      ctx.lineWidth = 5;
      for (let i = 0; i < 14; i += 1) {
        const a = (i / 14) * 6.2832;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 26, Math.sin(a) * 26);
        ctx.lineTo(Math.cos(a) * 33, Math.sin(a) * 33);
        ctx.stroke();
      }
      // steel spikes on wheel rim
      ctx.fillStyle = '#4a5560';
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * 6.2832;
        ctx.save();
        ctx.rotate(a);
        ctx.beginPath();
        ctx.moveTo(22, -3);
        ctx.lineTo(32, 0);
        ctx.lineTo(22, 3);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      // rim + spokes
      ctx.fillStyle = '#d8a13c';
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, 6.2832);
      ctx.fill();
      ctx.strokeStyle = '#b98524';
      ctx.lineWidth = 3;
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * 6.2832;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * 20, Math.sin(a) * 20);
        ctx.stroke();
      }
      ctx.fillStyle = '#6b4a14';
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, 6.2832);
      ctx.fill();
      ctx.restore();
    }

    // chassis: draw each compound part as a plank or a plate
    for (const part of ch.parts) {
      const b = part;
      const spec = { w: b.bounds.max.x - b.bounds.min.x, h: b.bounds.max.y - b.bounds.min.y };
      const x = b.position.x - camX;
      const y = b.position.y - camY;
      if (x < -200 || x > W + 200) continue;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(b.angle);
      const w = spec.w;
      const h = spec.h;
      const role = b.label;
      if (role === 'ram' || role === 'ram-mount') {
        const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
        g.addColorStop(0, '#93a3b6');
        g.addColorStop(0.5, '#6c7d92');
        g.addColorStop(1, '#40505f');
        ctx.fillStyle = g;
        rr(ctx, -w / 2, -h / 2, w, h, 5);
        ctx.fill();
        ctx.strokeStyle = '#2c3742';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        for (let i = 0; i < 3; i += 1) {
          ctx.beginPath();
          ctx.arc(-w / 2 + 10 + i * 12, -h / 2 + 8, 2.2, 0, 6.2832);
          ctx.fill();
        }
      } else if (role === 'steel') {
        ctx.fillStyle = '#7c8ea4';
        rr(ctx, -w / 2, -h / 2, w, h, 3);
        ctx.fill();
        ctx.strokeStyle = '#46545f';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.4)';
        for (let i = 0; i < 4; i += 1) {
          ctx.beginPath();
          ctx.arc(-w / 2 + 8 + i * (w / 5), 0, 2, 0, 6.2832);
          ctx.fill();
        }
      } else if (role === 'timber') {
        drawTimber(ctx, w, h);
      } else if (role === 'cab') {
        const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
        g.addColorStop(0, '#c98a4b');
        g.addColorStop(1, '#8e5a2c');
        ctx.fillStyle = g;
        rr(ctx, -w / 2, -h / 2, w, h, 4);
        ctx.fill();
        ctx.strokeStyle = '#6d431f';
        ctx.lineWidth = 2;
        ctx.stroke();
        // window
        ctx.fillStyle = 'rgba(180,224,240,0.9)';
        rr(ctx, -w / 2 + 8, -h / 2 + 7, w * 0.42, h * 0.44, 3);
        ctx.fill();
        ctx.strokeStyle = '#5b3d1e';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else if (role === 'tail') {
        ctx.fillStyle = '#5d6875';
        rr(ctx, -w / 2, -h / 2, w, h, 3);
        ctx.fill();
        ctx.strokeStyle = '#333c46';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (role === 'mast') {
        ctx.fillStyle = '#8a6a44';
        rr(ctx, -w / 2, -h / 2, w, h, 2);
        ctx.fill();
        ctx.strokeStyle = '#5c4426';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      } else {
        // base plate
        const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
        g.addColorStop(0, '#c08a4e');
        g.addColorStop(0.35, '#a9743c');
        g.addColorStop(1, '#7c5228');
        ctx.fillStyle = g;
        rr(ctx, -w / 2, -h / 2, w, h, 5);
        ctx.fill();
        ctx.strokeStyle = '#5e3d1c';
        ctx.lineWidth = 2.4;
        ctx.stroke();
        // deck planks
        ctx.strokeStyle = 'rgba(80,52,22,0.5)';
        ctx.lineWidth = 1.4;
        for (let i = 1; i < 5; i += 1) {
          const px = -w / 2 + (w / 5) * i;
          ctx.beginPath();
          ctx.moveTo(px, -h / 2 + 3);
          ctx.lineTo(px, h / 2 - 3);
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        rr(ctx, -w / 2 + 3, -h / 2 + 3, w - 6, 3, 1.5);
        ctx.fill();
        // rivets
        ctx.fillStyle = '#5e3d1c';
        for (let i = 0; i < 6; i += 1) {
          ctx.beginPath();
          ctx.arc(-w / 2 + 12 + i * (w - 24) / 5, 0, 2.4, 0, 6.2832);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // arms
    for (const arm of machine.arms) {
      const b = arm.body;
      const parts = b.parts.slice(1);
      for (let i = 0; i < parts.length; i += 1) {
        const p = parts[i];
        const x = p.position.x - camX;
        const y = p.position.y - camY;
        const w = p.bounds.max.x - p.bounds.min.x;
        const h = p.bounds.max.y - p.bounds.min.y;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(p.angle);
        if (i === parts.length - 1) {
          // head
          if (arm.kind === 'catapult') {
            ctx.fillStyle = '#7c8ea4';
            rr(ctx, -w / 2, -h / 2, w, h, 4);
            ctx.fill();
            ctx.strokeStyle = '#42505c';
            ctx.lineWidth = 2;
            ctx.stroke();
            // cup
            ctx.fillStyle = '#5d6c7c';
            ctx.beginPath();
            ctx.arc(0, -h * 0.2, w * 0.6, Math.PI, 0);
            ctx.lineTo(w * 0.6, h * 0.1);
            ctx.lineTo(-w * 0.6, h * 0.1);
            ctx.closePath();
            ctx.fill();
          } else {
            const g = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
            g.addColorStop(0, '#8d99a8');
            g.addColorStop(0.5, '#5f6c7c');
            g.addColorStop(1, '#3c4653');
            ctx.fillStyle = g;
            rr(ctx, -w / 2, -h / 2, w, h, 6);
            ctx.fill();
            ctx.strokeStyle = '#2b333d';
            ctx.lineWidth = 2.5;
            ctx.stroke();
            // spikes on the striking face
            ctx.fillStyle = '#b9c4d0';
            ctx.beginPath();
            for (let s = 0; s < 3; s += 1) {
              const sy = -h / 2 + 8 + s * (h - 16) / 2;
              ctx.moveTo(-w / 2, sy);
              ctx.lineTo(-w / 2 - 9, sy + 4);
              ctx.lineTo(-w / 2, sy + 8);
            }
            ctx.fill();
          }
        } else {
          drawTimber(ctx, w, h, '#a9743c', '#6d4a24');
        }
        ctx.restore();
      }
      // pivot bolt
      const px = arm.body.parts[0].position.x - camX;
      const py = arm.body.parts[0].position.y - camY;
      ctx.fillStyle = '#e8b344';
      ctx.beginPath();
      ctx.arc(px, py, 5, 0, 6.2832);
      ctx.fill();
      ctx.strokeStyle = '#7a5a12';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    // loads on the deck
    for (const load of machine.loads) {
      if (!load.body) continue;
      const b = load.body;
      const x = b.position.x - camX;
      const y = b.position.y - camY;
      const w = b.bounds.max.x - b.bounds.min.x;
      const h = b.bounds.max.y - b.bounds.min.y;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(b.angle);
      if (load.part.id === 'boulder') {
        const g = ctx.createRadialGradient(-w * 0.2, -h * 0.2, 2, 0, 0, w * 0.6);
        g.addColorStop(0, '#c3bbad');
        g.addColorStop(1, '#8c8579');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, w / 2, 0, 6.2832);
        ctx.fill();
        ctx.strokeStyle = '#6b665c';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = 'rgba(90,86,78,0.5)';
        for (let i = 0; i < 5; i += 1) {
          ctx.beginPath();
          ctx.arc((hash(i + 3) - 0.5) * w * 0.6, (hash(i + 9) - 0.5) * h * 0.6, 1.6 + hash(i) * 2, 0, 6.2832);
          ctx.fill();
        }
      } else {
        ctx.fillStyle = '#c8453b';
        rr(ctx, -w / 2, -h / 2, w, h, 4);
        ctx.fill();
        ctx.strokeStyle = '#7d2620';
        ctx.lineWidth = 2;
        ctx.stroke();
        // hazard stripe
        ctx.fillStyle = '#f0d49a';
        ctx.fillRect(-w / 2, -h * 0.12, w, h * 0.24);
        // fuse
        ctx.strokeStyle = '#3a3a3a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -h / 2);
        ctx.quadraticCurveTo(8, -h / 2 - 10, 2, -h / 2 - 16);
        ctx.stroke();
        if (load.lit) {
          ctx.fillStyle = '#ffd35e';
          ctx.beginPath();
          ctx.arc(2, -h / 2 - 17, 3.4 + Math.sin(now * 30) * 1.2, 0, 6.2832);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // ── SANGAR additions: cannon barrel, spikes, muzzle glow, war paint ──
    const cx = ch.position.x - camX;
    const cy = ch.position.y - camY;
    const ca = ch.angle;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ca);

    // cannon barrel extending forward from the nose — longer, darker, brighter muzzle
    ctx.save();
    ctx.translate(90, -8);
    ctx.fillStyle = '#0e141c';
    rr(ctx, -6, -10, 96, 20, 5);
    ctx.fill();
    const bg = ctx.createLinearGradient(0, -10, 0, 10);
    bg.addColorStop(0, '#6b7c90');
    bg.addColorStop(0.35, '#4a586b');
    bg.addColorStop(1, '#1e2a38');
    ctx.fillStyle = bg;
    rr(ctx, -4, -8, 92, 16, 4);
    ctx.fill();
    ctx.strokeStyle = '#0a121a';
    ctx.lineWidth = 2;
    ctx.stroke();
    // barrel bands
    ctx.fillStyle = '#2a3848';
    for (let b = 0; b < 5; b += 1) ctx.fillRect(12 + b * 16, -8, 6, 16);
    // muzzle brake
    ctx.fillStyle = '#222a35';
    rr(ctx, 86, -12, 10, 24, 3);
    ctx.fill();
    // muzzle glow — bright
    const mg = ctx.createRadialGradient(92, 0, 0, 92, 0, 22);
    mg.addColorStop(0, 'rgba(255,200,60,0.98)');
    mg.addColorStop(0.35, 'rgba(255,120,20,0.7)');
    mg.addColorStop(1, 'rgba(200,30,0,0)');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(92, 0, 22, 0, 6.2832);
    ctx.fill();
    ctx.fillStyle = '#fff8c0';
    ctx.beginPath();
    ctx.arc(92, 0, 7, 0, 6.2832);
    ctx.fill();
    ctx.restore();

    // spikes along top of chassis — taller, more
    ctx.fillStyle = '#1a2230';
    for (let s = 0; s < 7; s += 1) {
      ctx.save();
      ctx.translate(-60 + s * 26, -22);
      ctx.beginPath();
      ctx.moveTo(-6, 0);
      ctx.lineTo(0, -18);
      ctx.lineTo(6, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // armour plates on cab sides — larger
    ctx.fillStyle = '#2a3a4a';
    ctx.fillRect(-42, -56, 14, 32);
    ctx.fillRect(-28, -50, 8, 24);
    ctx.fillStyle = '#6a8aa0';
    for (let r = 0; r < 4; r += 1) {
      ctx.beginPath();
      ctx.arc(-35, -50 + r * 8, 2, 0, 6.2832);
      ctx.fill();
    }

    // war-paint chevrons — bolder
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = '#b83020';
    const drawChevron = (ox, oy) => {
      ctx.save();
      ctx.translate(ox, oy);
      ctx.beginPath();
      ctx.moveTo(-28, -6); ctx.lineTo(0, -18); ctx.lineTo(28, -6);
      ctx.lineTo(18, -6); ctx.lineTo(0, 4); ctx.lineTo(-18, -6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };
    drawChevron(-20, -16);
    drawChevron(10, -16);
    ctx.restore();

    ctx.restore();
  }

  function drawTimber(ctx, w, h, fill = '#c08a4e', edge = '#7d5527') {
    const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
    g.addColorStop(0, '#d79a58');
    g.addColorStop(0.5, fill);
    g.addColorStop(1, edge);
    ctx.fillStyle = g;
    rr(ctx, -w / 2, -h / 2, w, h, 3);
    ctx.fill();
    ctx.strokeStyle = edge;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(110,72,32,0.45)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 3; i += 1) {
      const y = -h / 2 + (h / 4) * (i + 1);
      ctx.beginPath();
      ctx.moveTo(-w / 2 + 4, y);
      ctx.lineTo(w / 2 - 4, y + Math.sin(i) * 1.2);
      ctx.stroke();
    }
  }

  // ------------------------------------------------------------ effects

  function drawEffects(fx, camX, camY) {
    if (!fx) return;
    // smoke behind everything else
    for (const s of (Array.isArray(fx.smokePuffs) ? fx.smokePuffs : []) || []) {
      const k = s.life / s.max;
      ctx.fillStyle = `rgba(110,112,116,${(1 - k) * s.grey})`;
      ctx.beginPath();
      ctx.arc(s.x - camX, s.y - camY, s.r, 0, 6.2832);
      ctx.fill();
    }
    for (const p of fx.dust || []) {
      const k = p.life / p.max;
      ctx.fillStyle = p.colour.replace(/[\d.]+\)$/, `${(1 - k) * 0.8})`);
      ctx.beginPath();
      ctx.arc(p.x - camX, p.y - camY, p.r * (0.7 + k * 0.8), 0, 6.2832);
      ctx.fill();
    }
    for (const r of fx.rings || []) {
      const k = r.life / r.max;
      ctx.strokeStyle = r.colour.replace(/[\d.]+\)$/, `${(1 - k) * 0.9})`);
      ctx.lineWidth = r.width * (1 - k) + 1;
      ctx.beginPath();
      ctx.arc(r.x - camX, r.y - camY, r.r, 0, 6.2832);
      ctx.stroke();
    }
    for (const d of fx.debris || []) {
      const k = d.life / d.max;
      ctx.save();
      ctx.translate(d.x - camX, d.y - camY);
      ctx.rotate(d.rot);
      ctx.fillStyle = d.colour;
      ctx.globalAlpha = clamp(1 - k, 0, 1);
      ctx.fillRect(-d.w / 2, -d.h / 2, d.w, d.h);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    for (const s of fx.sparks || []) {
      const k = s.life / s.max;
      ctx.strokeStyle = `rgba(255,${200 + Math.floor(40 * (1 - k))},120,${1 - k})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(s.x - camX, s.y - camY);
      ctx.lineTo(s.x - camX - s.vx * 0.02, s.y - camY - s.vy * 0.02);
      ctx.stroke();
    }
    // fireballs first, so impact text stays on top
    for (const fb of fx.fireballs || []) {
      const k = fb.life / fb.max;
      const sx = fb.x - camX;
      const sy = fb.y - camY;
      ctx.save();
      ctx.globalAlpha = clamp(1 - k, 0, 1);
      const grd = ctx.createRadialGradient(sx, sy, 0, sx, sy, fb.r * 1.5);
      grd.addColorStop(0, '#fffbe8');
      grd.addColorStop(0.22, '#ffe27a');
      grd.addColorStop(0.52, '#ff9a1a');
      grd.addColorStop(0.78, 'rgba(240,70,10,0.78)');
      grd.addColorStop(1, 'rgba(160,30,0,0)');
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.arc(sx, sy, fb.r * (1 + k * 1.5), 0, 6.2832);
      ctx.fill();
      ctx.fillStyle = `rgba(255,255,230,${(1 - k) * 0.95})`;
      ctx.beginPath();
      ctx.arc(sx, sy, fb.r * 0.34, 0, 6.2832);
      ctx.fill();
      // ragged flame lobes
      ctx.fillStyle = `rgba(255,160,40,${(1 - k) * 0.55})`;
      for (let i = 0; i < 7; i += 1) {
        const a = (i / 7) * 6.2832 + 0.4;
        const rr2 = fb.r * (0.55 + 0.35 * Math.sin(i * 2.1));
        ctx.beginPath();
        ctx.arc(sx + Math.cos(a) * rr2, sy + Math.sin(a) * rr2, fb.r * 0.3, 0, 6.2832);
        ctx.fill();
      }
      ctx.restore();
    }
    for (const l of fx.labels || []) {
      const k = l.life / l.max;
      const alpha = k < 0.12 ? k / 0.12 : 1 - Math.max(0, k - 0.55) / 0.45;
      // keep pop-up text inside the viewport, clear of the top/bottom HUD. Effects are drawn in
      // world space, so clamp the world coordinate directly against the camera-relative window.
      const lx = clamp(l.x, activeCam.x + 170, activeCam.x + W - 170);
      const ly = clamp(l.y, activeCam.y + 150, activeCam.y + GROUND_SCREEN - 90);
      ctx.save();
      if (l.pop) {
        const rays = 12;
        const outer = l.size * 2.35 * (1 - k * 0.35);
        ctx.globalAlpha = clamp(alpha * 0.6, 0, 1);
        ctx.fillStyle = l.colour;
        for (let r = 0; r < rays; r += 1) {
          const a = (r / rays) * Math.PI * 2 + k * 0.5;
          ctx.save();
          ctx.translate(lx, ly);
          ctx.rotate(a);
          ctx.beginPath();
          ctx.moveTo(0, l.size * 0.35);
          ctx.lineTo(outer * 0.16, outer);
          ctx.lineTo(0, outer * 0.72);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        const grd = ctx.createRadialGradient(lx, ly, 0, lx, ly, l.size * 1.9);
        grd.addColorStop(0, `rgba(255,248,200,${alpha * 0.6})`);
        grd.addColorStop(1, 'rgba(255,190,60,0)');
        ctx.globalAlpha = clamp(alpha * 0.42, 0, 1);
        ctx.fillStyle = grd;
        ctx.beginPath();
        ctx.arc(lx, ly, l.size * 1.9, 0, 6.2832);
        ctx.fill();
      }
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.translate(lx, ly);
      const pop = l.pop;
      const scale = pop
        ? (k < 0.18 ? (0.2 + 1.05 * (k / 0.18)) : 1.25 - 0.25 * Math.min(1, (k - 0.18) / 0.28))
        : 1 + Math.sin(Math.min(1, k * 4) * Math.PI * 0.5) * 0.06;
      ctx.scale(scale, scale);
      ctx.font = `${l.weight} ${l.size}px ${l.font}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = pop ? 11 : 7;
      ctx.strokeStyle = pop ? 'rgba(46,22,4,0.92)' : 'rgba(20,26,38,0.85)';
      ctx.strokeText(l.str, 0, 0);
      ctx.fillStyle = l.colour;
      ctx.fillText(l.str, 0, 0);
      // top highlight for chunky readable text
      if (pop) {
        ctx.globalAlpha = clamp(alpha * 0.5, 0, 1);
        ctx.fillStyle = '#fff7d0';
        ctx.fillText(l.str, 0, -2);
      }
      ctx.restore();
    }
  }

  // ------------------------------------------------------------ HUD

  function drawTopBar(view) {
    const { player, level } = view;
    ctx.fillStyle = 'rgba(253,246,230,0.97)';
    ctx.fillRect(0, 0, W, HUD_TOP);
    ctx.fillStyle = 'rgba(184,164,128,0.55)';
    ctx.fillRect(0, HUD_TOP - 3, W, 3);
    // brand mark
    ctx.fillStyle = ORANGE;
    rr(ctx, 18, 13, 42, 42, 10);
    ctx.fill();
    ctx.fillStyle = '#fff';
    text(ctx, 'SW', 39, 41, { font: '800 19px "DejaVu Sans", sans-serif', align: 'center' });
    text(ctx, 'SIEGEWORKS', 72, 34, { font: '800 22px "DejaVu Sans", sans-serif', fill: INK, spacing: 1.5 });
    text(ctx, '2D SIEGE SANDBOX · BUILD', 72, 52, { font: '600 10.5px "DejaVu Sans", sans-serif', fill: '#87919c', spacing: 0.8 });
    // NOTE: the mode hint used to sit at y=78, below the top bar (HUD_TOP=68) — inside the
    // objective strip, which paints over it, so it never showed. It is gone; the same
    // controls hint already shows bottom-right next to DETONATE in every shot.

    // level tabs
    const tabs = view.tabs;
    let tx = 290;
    for (const tab of tabs) {
      const w = measure(ctx, tab.label, '700 11px "DejaVu Sans", sans-serif') + 22;
      const active = tab.active;
      ctx.fillStyle = active ? ORANGE : 'rgba(210,198,172,0.45)';
      rr(ctx, tx, 15, w, 26, 6);
      ctx.fill();
      text(ctx, tab.label, tx + 11, 32, { font: '700 11px "DejaVu Sans", sans-serif', fill: active ? '#fff' : '#6d7681' });
      // stars under the active tab
      if (active) {
        const stars = tab.stars;
        for (let i = 0; i < 3; i += 1) {
          star(tx + 13 + i * 13, 51, 5, i < stars ? '#e8a020' : 'rgba(160,150,130,0.5)');
        }
      }
      tx += w + 8;
    }

    // right telemetry
    let rx = W - 18;
    const chip = (label, value, colour = INK, valueFont = '800 17px "DejaVu Sans Mono", monospace') => {
      const vw = measure(ctx, value, valueFont);
      const lw = measure(ctx, label, '700 9.5px "DejaVu Sans", sans-serif');
      const w = Math.max(vw, lw) + 26;
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      rr(ctx, rx - w, 12, w, 44, 7);
      ctx.fill();
      ctx.strokeStyle = 'rgba(180,164,132,0.7)';
      ctx.lineWidth = 1.2;
      rr(ctx, rx - w, 12, w, 44, 7);
      ctx.stroke();
      text(ctx, label, rx - w / 2, 27, { font: '700 9.5px "DejaVu Sans", sans-serif', fill: '#8a9099', align: 'center', spacing: 0.9 });
      text(ctx, value, rx - w / 2, 47, { font: valueFont, fill: colour, align: 'center' });
      rx -= w + 8;
    };
    chip('SCORE', Math.round(player.score).toLocaleString('en-US'), INK);
    chip('TIME', formatTime(player.time), player.time > (level.limit || 999) ? RED : INK);
    chip('PARTS / PAR', `${player.partCount} / ${level.par || '—'}`, player.partCount <= (level.par || 99) ? GREEN : ORANGE);
    chip('BUILD', player.mode === 'build' ? 'EDIT' : 'LIVE', player.mode === 'build' ? TEAL : ORANGE);
  }

  function drawObjectiveStrip(view) {
    const { player, level, progress } = view;
    const y = HUD_TOP;
    ctx.fillStyle = 'rgba(24,38,58,0.93)';
    ctx.fillRect(0, y, W, HUD_OBJ);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(0, y + 1, W, 1);

    text(ctx, 'OBJECTIVE', 18, y + 17, { font: '800 9.5px "DejaVu Sans", sans-serif', fill: '#7f96ad', spacing: 1.2 });
    text(ctx, level.objective, 18, y + 36, { font: '800 19px "DejaVu Sans", sans-serif', fill: '#ffd79a', spacing: 0.6 });

    // progress block: number first, then bar with ticks
    const px = 250;
    const pct = Math.round(progress * 100);
    const breached = progress >= level.target;
    const label = breached ? `${level.name.toUpperCase()} BREACHED` : `${level.name.toUpperCase()}`;
    text(ctx, label, px, y + 17, { font: '700 10.5px "DejaVu Sans", sans-serif', fill: '#9fb6cb', spacing: 0.8 });
    const bw = 250;
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    rr(ctx, px, y + 22, bw, 15, 4);
    ctx.fill();
    const g = ctx.createLinearGradient(px, 0, px + bw, 0);
    g.addColorStop(0, breached ? '#6fc46a' : ORANGE);
    g.addColorStop(1, breached ? '#a8e59a' : '#ffc46b');
    ctx.fillStyle = g;
    rr(ctx, px, y + 22, Math.max(6, bw * progress), 15, 4);
    ctx.fill();
    // target tick
    const tx = px + bw * level.target;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(tx, y + 19);
    ctx.lineTo(tx, y + 40);
    ctx.stroke();
    text(ctx, `${pct}%`, px + bw + 10, y + 36, { font: '800 18px "DejaVu Sans Mono", monospace', fill: breached ? '#9fe08f' : '#fff' });

    // impact readout straight from the Matter.js contact data of this run — the chip is
    // only drawn when a machine strike actually landed; a staging with no strike (build
    // mode, some result runs) shows no chip at all, never an empty "— kN" readout
    const kn = player.peakImpact || player.lastImpact || 0;
    if (kn > 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      rr(ctx, 640, y + 8, 168, 30, 6);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,214,120,0.45)';
      ctx.lineWidth = 1.2;
      rr(ctx, 640, y + 8, 168, 30, 6);
      ctx.stroke();
      text(ctx, 'PEAK IMPACT', 650, y + 21, { font: '700 8.5px "DejaVu Sans", sans-serif', fill: '#9fb6cb', spacing: 1 });
      text(ctx, `${kn.toFixed(1)} kN`, 650, y + 35, { font: '800 15px "DejaVu Sans Mono", monospace', fill: '#ffd166' });
    }

    // right: budget, stress
    let rx = W - 18;
    const meter = (label, value, max, colour, suffix = '') => {
      const w = 128;
      ctx.fillStyle = 'rgba(255,255,255,0.1)';
      rr(ctx, rx - w, y + 22, w, 10, 3);
      ctx.fill();
      ctx.fillStyle = colour;
      rr(ctx, rx - w, y + 22, Math.max(3, w * clamp(value / max, 0, 1)), 10, 3);
      ctx.fill();
      text(ctx, label, rx - w, y + 16, { font: '700 9.5px "DejaVu Sans", sans-serif', fill: '#9fb6cb', spacing: 0.9 });
      text(ctx, `${Math.round(value)}${suffix}`, rx, y + 16, { font: '800 11px "DejaVu Sans Mono", monospace', fill: '#fff', align: 'right' });
      rx -= w + 22;
    };
    meter('STRESS', player.stress * 100, 100, player.stress > 0.75 ? RED : player.stress > 0.4 ? '#e8a020' : '#6fc46a', '%');
    meter('BUDGET', player.cost, level.budget, player.cost > level.budget * 0.9 ? '#e8a020' : '#7fc4e8', '');
    text(ctx, `$${Math.round(player.cost)} / $${level.budget}`, W - 18, y + 41, { font: '600 10px "DejaVu Sans", sans-serif', fill: '#9fb6cb', align: 'right' });

    // mode hint is shown in the header; the goal bar below stays clean
  }

  function drawHotbar(view) {
    const { player, level } = view;
    const top = H - HUD_BOTTOM;
    ctx.fillStyle = 'rgba(253,246,230,0.97)';
    ctx.fillRect(0, top, W, HUD_BOTTOM);
    ctx.fillStyle = 'rgba(184,164,128,0.55)';
    ctx.fillRect(0, top, W, 3);

    text(ctx, 'PARTS', 18, top + 19, { font: '800 9.5px "DejaVu Sans", sans-serif', fill: '#8a9099', spacing: 1.2 });
    text(ctx, `$${Math.round(player.cost)} / $${level.budget}`, 18, top + 38, { font: '800 15px "DejaVu Sans Mono", monospace', fill: player.cost > level.budget ? RED : INK });
    // budget bar
    ctx.fillStyle = 'rgba(190,176,148,0.5)';
    rr(ctx, 18, top + 46, 118, 8, 4);
    ctx.fill();
    ctx.fillStyle = player.cost > level.budget ? RED : ORANGE;
    rr(ctx, 18, top + 46, Math.max(4, 118 * clamp(player.cost / level.budget, 0, 1)), 8, 4);
    ctx.fill();
    text(ctx, 'UNDO [Z]', 18, top + 72, { font: '700 10px "DejaVu Sans", sans-serif', fill: '#5c6773' });
    text(ctx, 'CLEAR [C]', 18, top + 88, { font: '700 10px "DejaVu Sans", sans-serif', fill: '#5c6773' });
    text(ctx, 'HELP [?]', 18, top + 104, { font: '700 10px "DejaVu Sans", sans-serif', fill: '#5c6773' });

    const cardW = 118;
    const cardH = 84;
    let x = 152;
    for (const part of PART_CATALOG) {
      const y = top + 14;
      const selected = player.selected === part.id;
      const count = player.stock[part.id] ?? 0;
      const afford = player.cost + part.price <= level.budget;
      ctx.fillStyle = selected ? '#fff2d8' : 'rgba(255,255,255,0.6)';
      rr(ctx, x, y, cardW, cardH, 8);
      ctx.fill();
      ctx.strokeStyle = selected ? ORANGE : 'rgba(180,164,132,0.65)';
      ctx.lineWidth = selected ? 3 : 1.3;
      rr(ctx, x, y, cardW, cardH, 8);
      ctx.stroke();
      // key badge
      ctx.fillStyle = selected ? ORANGE : '#c9bda6';
      rr(ctx, x + 7, y + 7, 18, 18, 4);
      ctx.fill();
      text(ctx, part.key, x + 16, y + 21, { font: '800 11px "DejaVu Sans Mono", monospace', fill: '#fff', align: 'center' });
      // price pill
      text(ctx, `$${part.price}`, x + cardW - 8, y + 21, { font: '800 13px "DejaVu Sans Mono", monospace', fill: afford ? '#2f7d4f' : '#b04a3a', align: 'right' });
      drawPartIcon(ctx, part.id, x + 34, y + 46, 1);
      text(ctx, part.name, x + 56, y + 44, { font: '700 10.5px "DejaVu Sans", sans-serif', fill: INK });
      text(ctx, `${count} ON RIG`, x + 56, y + 58, { font: '700 9px "DejaVu Sans", sans-serif', fill: count > 0 ? TEAL : '#a8a093' });
      // blurb, tiny
      text(ctx, part.blurb.length > 34 ? `${part.blurb.slice(0, 33)}…` : part.blurb, x + 8, y + 76, { font: '500 8px "DejaVu Sans", sans-serif', fill: '#8a9099' });
      x += cardW + 6;
    }

    // run controls at the far right
    const bx = W - 132;
    const runLabel = player.mode === 'build' ? 'RUN [SPACE]' : 'STOP [SPACE]';
    ctx.fillStyle = player.mode === 'build' ? ORANGE : RED;
    rr(ctx, bx, top + 14, 114, 38, 8);
    ctx.fill();
    text(ctx, runLabel, bx + 57, top + 38, { font: '800 14px "DejaVu Sans", sans-serif', fill: '#fff', align: 'center' });
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    rr(ctx, bx, top + 58, 114, 26, 6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(180,164,132,0.7)';
    ctx.lineWidth = 1.2;
    rr(ctx, bx, top + 58, 114, 26, 6);
    ctx.stroke();
    text(ctx, 'DETONATE [X]', bx + 57, top + 75, { font: '800 10px "DejaVu Sans", sans-serif', fill: '#8a5a2b', align: 'center' });
    text(ctx, `A/D DRIVE · W/S ARM`, bx + 57, top + 100, { font: '700 8.5px "DejaVu Sans", sans-serif', fill: '#8a9099', align: 'center' });
    text(ctx, `SHIFT = BOOST`, bx + 57, top + 112, { font: '700 8.5px "DejaVu Sans", sans-serif', fill: '#8a9099', align: 'center' });
  }

  function drawPartIcon(ctx, id, x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    if (id === 'wheel') {
      ctx.fillStyle = '#2b343f';
      ctx.beginPath();
      ctx.arc(0, 0, 15, 0, 6.2832);
      ctx.fill();
      ctx.fillStyle = '#e3b04b';
      ctx.beginPath();
      ctx.arc(0, 0, 6, 0, 6.2832);
      ctx.fill();
      ctx.strokeStyle = '#e3b04b';
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i += 1) {
        const a = (i / 4) * 6.2832;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * 12, Math.sin(a) * 12);
        ctx.stroke();
      }
    } else if (id === 'ram') {
      ctx.fillStyle = '#6e7f94';
      ctx.beginPath();
      ctx.moveTo(-16, -10);
      ctx.lineTo(10, -10);
      ctx.lineTo(18, 0);
      ctx.lineTo(10, 10);
      ctx.lineTo(-16, 10);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#3d4a58';
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (id === 'boulder') {
      const g = ctx.createRadialGradient(-4, -4, 2, 0, 0, 15);
      g.addColorStop(0, '#c3bbad');
      g.addColorStop(1, '#8c8579');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, 6.2832);
      ctx.fill();
      ctx.strokeStyle = '#6b665c';
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (id === 'charge') {
      ctx.fillStyle = '#c8453b';
      rr(ctx, -10, -13, 20, 26, 3);
      ctx.fill();
      ctx.fillStyle = '#f0d49a';
      ctx.fillRect(-10, -3, 20, 6);
      ctx.strokeStyle = '#7d2620';
      ctx.lineWidth = 1.6;
      rr(ctx, -10, -13, 20, 26, 3);
      ctx.stroke();
    } else if (id === 'hammer' || id === 'catapult') {
      ctx.strokeStyle = id === 'hammer' ? '#a9743c' : '#b98a52';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(-8, 15);
      ctx.lineTo(-6, -10);
      ctx.stroke();
      if (id === 'hammer') {
        ctx.fillStyle = '#5f6c7c';
        rr(ctx, -16, -19, 26, 16, 3);
        ctx.fill();
        ctx.strokeStyle = '#2b333d';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else {
        ctx.fillStyle = '#7c8ea4';
        ctx.beginPath();
        ctx.arc(2, -13, 8, 0, Math.PI, true);
        ctx.fill();
      }
    } else {
      // timber / steel beam
      ctx.save();
      ctx.rotate(-0.35);
      const g = ctx.createLinearGradient(0, -8, 0, 8);
      g.addColorStop(0, id === 'steel' ? '#93a3b6' : '#d79a58');
      g.addColorStop(1, id === 'steel' ? '#54626f' : '#8e5a2c');
      ctx.fillStyle = g;
      rr(ctx, -16, -7, 32, 14, 3);
      ctx.fill();
      ctx.strokeStyle = id === 'steel' ? '#3d4a58' : '#6d431f';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  function star(x, y, r, colour) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const ang = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr2 = i % 2 === 0 ? r : r * 0.45;
      ctx.lineTo(x + Math.cos(ang) * rr2, y + Math.sin(ang) * rr2);
    }
    ctx.closePath();
    ctx.fill();
  }

  /** Build-mode affordances: socket rings, the ghost of the part about to be bolted on. */
  function drawSockets(machine, camX, camY, selected, hovered) {
    if (!machine.chassis) return;
    for (const socket of SOCKETS) {
      const accepting = selected && PART_BY_ID.get(selected)?.kind !== undefined && socket.accepts.includes(selected);
      const occupied = machine.build[socket.id];
      const p = machine.localToWorld(socket);
      const x = p.x - camX;
      const y = p.y - camY;
      const isHover = hovered === socket.id;
      ctx.save();
      ctx.globalAlpha = accepting ? 0.95 : 0.4;
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = occupied ? '#2f7d4f' : accepting ? ORANGE : '#8894a2';
      ctx.lineWidth = isHover ? 3 : 2;
      ctx.beginPath();
      ctx.arc(x, y, 15, 0, 6.2832);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = occupied ? 'rgba(47,125,79,0.18)' : accepting ? 'rgba(232,128,47,0.16)' : 'rgba(136,148,162,0.1)';
      ctx.beginPath();
      ctx.arc(x, y, 15, 0, 6.2832);
      ctx.fill();
      ctx.fillStyle = occupied ? '#2f7d4f' : '#5c6773';
      text(ctx, socket.label, x, y - 22, { font: '700 8px "DejaVu Sans", sans-serif', fill: ctx.fillStyle, align: 'center', spacing: 0.5 });
      ctx.restore();
    }
  }

  /** The distance-and-heading readout a builder needs: a ruler to the target, on the ground. */
  function drawRangeGuide(machine, castle, camX, camY) {
    if (!machine.chassis) return;
    const a = machine.chassis.position;
    const b = { x: castle.level.x, y: GROUND_Y };
    const x1 = a.x - camX;
    const x2 = b.x - camX;
    const y = GROUND_SCREEN + 26;
    ctx.save();
    ctx.setLineDash([7, 6]);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x1, y);
    ctx.lineTo(x2, y);
    ctx.stroke();
    ctx.setLineDash([]);
    for (const [x, dir] of [[x1, -1], [x2, 1]]) {
      ctx.beginPath();
      ctx.moveTo(x, y - 7);
      ctx.lineTo(x + 7 * dir, y);
      ctx.lineTo(x, y + 7);
      ctx.stroke();
    }
    const mid = (x1 + x2) / 2;
    const metres = Math.abs(b.x - a.x) / 24;
    const label = `${metres.toFixed(1)} m`;
    const w = measure(ctx, label, '800 12px "DejaVu Sans Mono", monospace') + 16;
    ctx.fillStyle = 'rgba(24,38,58,0.85)';
    rr(ctx, mid - w / 2, y - 11, w, 22, 5);
    ctx.fill();
    text(ctx, label, mid, y + 4, { font: '800 12px "DejaVu Sans Mono", monospace', fill: '#fff', align: 'center' });
    ctx.restore();
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  // ------------------------------------------------------------ frame

  let activeCam = { x: 0, y: 0 };

  function draw(view) {
    const { level, machine, castle, player, fx, cam, now } = view;
    activeCam = cam;
    const t = now / 1000;
    ctx.save();
    drawSky(level, t, cam.x);
    drawGround(level, cam.x, player.mode);

    // world layer
    ctx.save();
    ctx.translate(-cam.x, -cam.y);
    drawCastleDecor(castle, 0, 0, t);
    drawBricks(castle, 0, 0, t);
    drawMachine(machine, 0, 0, t);
    drawEffects(fx, 0, 0);
    // rubble is drawn as part of the world so it scrolls with it
    for (const r of castle.rubble) {
      const size = r.circleRadius ?? 6;
      ctx.save();
      ctx.translate(r.position.x, r.position.y);
      ctx.rotate(r.angle);
      ctx.globalAlpha = clamp(r.plugin.life, 0, 1);
      ctx.fillStyle = r.plugin.mat === 'timber' ? '#a9743c' : '#9b9182';
      ctx.beginPath();
      ctx.moveTo(-size, -size * 0.6);
      ctx.lineTo(size * 0.4, -size);
      ctx.lineTo(size, size * 0.3);
      ctx.lineTo(-size * 0.3, size);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(70,62,50,0.5)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();

    // forward haze so the horizon glows and the HUD sits on light
    const fg = ctx.createLinearGradient(0, 470, 0, GROUND_SCREEN + 30);
    fg.addColorStop(0, 'rgba(255,252,240,0)');
    fg.addColorStop(1, 'rgba(255,252,240,0.28)');
    ctx.fillStyle = fg;
    ctx.fillRect(0, 470, W, GROUND_SCREEN - 440);

    if (player.mode === 'build') {
      drawSockets(machine, cam.x, cam.y, player.selected, player.hoveredSocket);
      drawRangeGuide(machine, castle, cam.x, cam.y);
    }
    drawObjectivePlate(castle, cam.x, cam.y, view.progress);
    drawTopBar(view);
    drawObjectiveStrip(view);
    drawHotbar(view);

    // modal overlays: results card, help
    if (view.overlay) drawOverlay(view);
    ctx.restore();
  }

  function drawOverlay(view) {
    const o = view.overlay;
    ctx.fillStyle = 'rgba(18,26,38,0.55)';
    ctx.fillRect(0, HUD_TOP + HUD_OBJ, W, H - HUD_TOP - HUD_OBJ - HUD_BOTTOM);
    const w = 520;
    const h = o.kind === 'help' ? 340 : 300;
    const x = (W - w) / 2;
    const y = HUD_TOP + HUD_OBJ + (H - HUD_TOP - HUD_OBJ - HUD_BOTTOM - h) / 2;
    ctx.fillStyle = 'rgba(253,246,230,0.98)';
    rr(ctx, x, y, w, h, 14);
    ctx.fill();
    ctx.strokeStyle = o.kind === 'win' ? '#6fc46a' : o.kind === 'fail' ? RED : ORANGE;
    ctx.lineWidth = 4;
    rr(ctx, x, y, w, h, 14);
    ctx.stroke();

    if (o.kind === 'help') {
      text(ctx, 'HOW TO SIEGE', x + 26, y + 44, { font: '800 22px "DejaVu Sans", sans-serif', fill: INK, spacing: 1 });
      const lines = [
        ['1 / 2 / 3 …', 'pick a part, click a socket ring on the rig to bolt it on'],
        ['Z / C', 'undo the last part / clear the rig'],
        ['SPACE', 'run the machine (or stop the run and go back to building)'],
        ['A / D', 'drive left and right · SHIFT for a burst of speed'],
        ['W / S', 'swing the hammer arm or cock the catapult'],
        ['X', 'detonate a Blast Charge on the rig'],
        ['R', 'reset the level and keep your build'],
        ['TAB', 'switch to the next challenge'],
      ];
      let ly = y + 76;
      for (const [k, v] of lines) {
        ctx.fillStyle = 'rgba(232,128,47,0.14)';
        rr(ctx, x + 26, ly - 15, 92, 22, 5);
        ctx.fill();
        text(ctx, k, x + 72, ly, { font: '800 11px "DejaVu Sans Mono", monospace', fill: ORANGE_DARK, align: 'center' });
        text(ctx, v, x + 130, ly, { font: '600 12px "DejaVu Sans", sans-serif', fill: '#40505f' });
        ly += 29;
      }
      text(ctx, 'esc to close', x + w / 2, y + h - 18, { font: '600 11px "DejaVu Sans", sans-serif', fill: '#8a9099', align: 'center' });
      return;
    }

    const win = o.kind === 'win';
    text(ctx, win ? `${o.level.name.toUpperCase()} BREACHED` : 'RUN ENDED — NOT BREACHED', x + 26, y + 42, {
      font: '800 20px "DejaVu Sans", sans-serif', fill: win ? '#2f7d4f' : '#a8402f', spacing: 0.6,
    });
    // stars
    for (let i = 0; i < 3; i += 1) {
      star(x + w - 44 - i * 34, y + 38, 13, i < o.stars ? '#e8a020' : 'rgba(160,150,130,0.35)');
    }
    // score rows
    const rows = [
      ['DAMAGE', `${Math.round(o.damage * 100)}%`, `${o.damagePoints} pts`],
      ['PARTS vs PAR', `${o.parts} / ${o.par}`, o.parPoints >= 0 ? `+${o.parPoints} pts` : `${o.parPoints} pts`],
      ['TIME', formatTime(o.time), `${o.timePoints} pts`],
      ['BONUS', o.bonusLabel, `${o.bonusPoints} pts`],
    ];
    let ly = y + 84;
    for (const [k, v, p] of rows) {
      text(ctx, k, x + 26, ly, { font: '700 11px "DejaVu Sans", sans-serif', fill: '#8a9099', spacing: 0.8 });
      text(ctx, v, x + 190, ly, { font: '800 14px "DejaVu Sans Mono", monospace', fill: INK });
      text(ctx, p, x + w - 26, ly, { font: '700 12px "DejaVu Sans Mono", monospace', fill: '#2f7d4f', align: 'right' });
      ly += 26;
    }
    ctx.fillStyle = 'rgba(184,164,128,0.5)';
    ctx.fillRect(x + 26, ly - 12, w - 52, 1.5);
    text(ctx, 'SCORE', x + 26, ly + 20, { font: '800 13px "DejaVu Sans", sans-serif', fill: INK, spacing: 1 });
    text(ctx, Math.round(o.score).toLocaleString('en-US'), x + w - 26, ly + 24, { font: '800 30px "DejaVu Sans Mono", monospace', fill: ORANGE_DARK, align: 'right' });
    text(ctx, o.footer, x + 26, ly + 48, { font: '600 11px "DejaVu Sans", sans-serif', fill: '#5c6773' });
    text(ctx, win ? 'ENTER — next challenge   ·   B — back to build' : 'B — back to build   ·   R — try again', x + w / 2, y + h - 16, {
      font: '700 11px "DejaVu Sans", sans-serif', fill: '#8a9099', align: 'center',
    });
  }

  resize();
  window.addEventListener('resize', resize);

  return { draw, resize, W, H, GROUND_SCREEN, HUD_TOP, HUD_OBJ, HUD_BOTTOM, ctx, drawPartIcon };
}
