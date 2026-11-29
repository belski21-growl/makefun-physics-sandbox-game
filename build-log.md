# SIEGEWORKS build log

## Milestones
- Step 0: viewed all 15 reference images once each; recorded specifics in `refs-seen-build.md`.
- Read `docs/BRIEF-BUILD.md`, `docs/IDE.md`, `docs/top10-analysis.md`, `docs/REFERENCES.md`, and `starter/` before code.
- Vendored `matter-js` 0.20.0 as `game/vendor/matter.min.js` (no CDN used at runtime).
- Built game modules: `index.html`, `main.js`, `game.js`, `render.js`, `physics.js`, `castle.js`, `siege-machine.js`, `parts.js`, `levels.js`, `audio.js`.
- Wrote fresh `main.ts` entrypoint against the kit contract (not a copy of `starter/main.ts`) and an OSI MIT `LICENSE`.
- Captured four real browser-rendered screenshots (Chromium headless, canvas `toDataURL('image/jpeg', 0.92)`, 1280x720, each under 256 KiB), first is cover.
- Packed with `MAKEFUN_OUTPUT_DIR=out node main.ts`; dossier.json created (120,444-byte `text`, 4 images), all caps pass.

## Play-test (Chromium headless, real game code, keyboard via DOM events)
Probe loaded `?playtest=1`, exposed `window.__siege`, issued `Space` and `KeyD`, then exercised staged scenes:
- boot: `mode=build parts=4 x=464`
- after Space: `mode=drive` (build -> drive confirmed)
- after driving: `x=834 damage=42%` (machine advanced 370 px, tower took damage)
- after attack: `damage=68%` (objective progresses)
- toolbar: `mode=build selected=catapult hovered=deckR` (build/undo socket interaction confirmed)
No console exceptions during play-test. The probe file was removed from the shipped game after testing.

## Problems found and fixed
- Pivot mount used `Constraint.pointB` with the body's centroid offset, which made the arm explode under load; moved the body centroid to the hinge and used `pointB: {x:0,y:0}`.
- `damageFor()` produced NaN for static bodies (Infinity mass); guarded non-finite mass to 0.
- An effect-array rename left `drawEffects()` iterating an undefined `fx.smoke`; renamed to `smokePuffs` and added defensive defaults.
- `cam.y = 0` drew the world below the HUD; set to `GROUND_Y - GROUND_SCREEN` (184).
- `drawBricks()` culled blocks using raw world positions while the canvas was translated by the camera, so the tower was invisible (0 bricks drawn); now culls in camera space and passes `cam.x/cam.y`.
- Cover framing: staged the rig inside impact range and framed the camera on the tower, giving a tower visibly larger than the machine, 43% breach, debris in air, sunlit sky, priced hotbar, score and timer.
- Removed all debug overlays/logs from shipped game files.

## Verification
- `node --check` on all shipped JS modules passed.
- Fresh capture after cleanup + repack: 4 screenshots 1280x720, sizes 137-157 KiB; `dossier.json` regenerated with 120,444-byte text, 4 images.
- No external HTTP/CDN references in shipped game files.
