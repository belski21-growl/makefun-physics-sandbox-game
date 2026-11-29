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

if (shot) {
  // Staging runs the same build/drive/impact code as a play session; then the frame is painted
  // directly, so a screenshot never depends on requestAnimationFrame being scheduled by a browser.
  try {
    game.stageShot(shot);
    paintFrame(1000);
    paintFrame(1016);
    window.__shotReady = true;
    document.title = `SIEGEWORKS ready ${shot}`;
    const pre = document.createElement('pre');
    pre.id = 'capture';
    pre.textContent = canvas.toDataURL('image/jpeg', 0.92);
    document.body.appendChild(pre);
  } catch (e) {
    throw e;
  }
} else {
  game.boot();
}
