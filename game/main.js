// Entry point: load the vendored physics engine, build the renderer and the game, and — when the page
// is opened with ?shot=<scene> — stage that scene for a screenshot instead of starting at the title.
import { createRenderer } from './render.js';
import { createGame } from './game.js';

const canvas = document.getElementById('game');
if (!canvas) throw new Error('canvas #game missing');
const renderer = createRenderer(canvas);
const game = createGame({ renderer, canvas });
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');

window.__siege = { game, renderer };

/** Paint one whole frame with the game's own render path, synchronously. */
function paintFrame(now) {
  const { player, machine, castle, fx, cam } = game.state;
  renderer.draw({
    level: castle.level,
    machine,
    castle,
    player,
    fx,
    cam: { x: cam.x, y: cam.y },
    progress: castle.damageShare(),
    now,
    overlay: null,
    tabs: game.tabState(),
  });
}

// Screen shake at the blast peak, painted with the game's own render path.
function paintShakeFrame(now) {
  const s = game.state;
  const shake = Math.min(24, Math.max(0, s.machine.stress * 24));
  const ox = shake ? (Math.random() - 0.5) * shake : 0;
  const oy = shake ? (Math.random() - 0.5) * shake : 0;
  if (ox || oy) {
    const ctx = canvas.getContext('2d');
    ctx.save();
    ctx.translate(ox, oy);
    paintFrame(now);
    ctx.restore();
  } else {
    paintFrame(now);
  }
}

if (shot) {
  // Staging runs the same build/drive/impact code as a play session; then the frame is painted
  // directly, so a screenshot never depends on requestAnimationFrame being scheduled by a browser.
  try {
    game.stageShot(shot);
    // Shot mode bypasses requestAnimationFrame, so FX would stay at life=0 (alpha 0 for popups).
    // Advance the real effect system to the blast peak so popups, fireballs and shockwave rings
    // are at full visibility — still the game's own particles, same as a live frame.
    game.state.fx.update(0.33);
    paintFrame(1000);
    paintShakeFrame(1016);
    window.__shotReady = true;
    document.title = `SIEGEWORKS ready ${shot}`;
    const pre = document.createElement('pre');
    pre.id = 'capture';
    pre.textContent = canvas.toDataURL('image/jpeg', 0.92);
    document.body.appendChild(pre);
    // also expose game state as text for the probe
    const div = document.createElement('div');
    div.id = 'gamestate';
    const s = window.__siege;
    if (s) {
      const g = s.game;
      div.textContent = JSON.stringify({
        damage: g.castle.damageShare(),
        time: g.state.player.time,
        score: g.state.player.score,
        blocks: g.castle.aliveCount(),
        peakImpact: g.state.player.peakImpact,
        lastImpact: g.state.player.lastImpact,
        chassisX: g.state.machine?.chassis?.position?.x ?? null,
        towerX: g.castle.level.x,
      });
    }
    div.style.cssText = 'position:absolute;left:-9999px;top:-9999px';
    document.body.appendChild(div);
  } catch (e) {
    throw e;
  }
} else {
  game.boot();
}
