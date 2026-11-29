// SIEGEWORKS entrypoint (Node 22, standard library only).
// Packs this repo's game/ (plain static ES modules + vendored matter.min.js) and the four real
// browser-rendered screenshots into MAKEFUN_OUTPUT_DIR, then writes dossier.json with the kit's
// vendored buildDossier. Run locally with:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// The vendored buildDossier and the cap numbers below are the scorer's contract; do not edit either.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { closeSync, lstatSync, openSync, readdirSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import {
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(`SIEGEWORKS packed into ${out} with dossier.json`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(refusalReport(out, err));
  process.exitCode = 1;
}

// Report every cap violation, not only the first one buildDossier stops at.
function refusalReport(dir: string, err: Error): string {
  const found: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');
  const isDir = (p: string): boolean => {
    try { return lstatSync(p).isDirectory(); } catch { return false; }
  };
  const walk = (p: string, shown: string) => {
    try { return readdirSync(p, { withFileTypes: true }); }
    catch { found.push(`dossier: ${shown} cannot be read`); return []; }
  };

  const tree = join(dir, 'game');
  if (!isDir(tree)) found.push('dossier: game/ is missing');
  else {
    let entries = 0;
    let bytes = 0;
    const long: string[] = [];
    const stack = [''];
    while (stack.length > 0) {
      const rel = stack.pop()!;
      for (const e of walk(rel === '' ? tree : join(tree, rel), `game/${rel}`)) {
        const path = rel === '' ? e.name : `${rel}/${e.name}`;
        if (Buffer.byteLength(path) > caps.game_path_max_bytes) long.push(path);
        entries += 1;
        const st = lstatSync(join(tree, path));
        if (st.isDirectory()) stack.push(path);
        else if (st.isFile()) bytes += st.size;
      }
    }
    if (entries > caps.game_max_files) {
      found.push(`dossier cap: game/ has ${n(entries)} entries (max ${n(caps.game_max_files)})`);
    }
    if (bytes > caps.game_max_bytes) {
      found.push(`dossier cap: game/ files are ${n(bytes)} bytes (max ${n(caps.game_max_bytes)})`);
    }
    if (long.length > 0) found.push(`dossier cap: ${n(long.length)} path(s) over ${n(caps.game_path_max_bytes)} bytes`);
    const index = join(tree, 'index.html');
    if (!existsSync(index)) found.push('dossier: game/index.html is missing');
    else if (lstatSync(index).size > INDEX_HTML_MAX_BYTES) {
      found.push(`dossier cap: game/index.html exceeds ${n(INDEX_HTML_MAX_BYTES)} bytes`);
    }
  }

  const shots = join(dir, 'screenshots');
  if (!isDir(shots)) found.push('dossier: screenshots/ is missing');
  else {
    const names = walk(shots, 'screenshots/')
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (names.length === 0) found.push('dossier: screenshots/ has no image');
    if (names.length > Math.min(caps.screenshots.max, DOSSIER_MAX_IMAGES)) {
      found.push(`dossier cap: ${n(names.length)} screenshots (max ${n(caps.screenshots.max)})`);
    }
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of names) {
      const p = join(shots, name);
      if (lstatSync(p).size > Math.min(caps.screenshots.max_bytes, DOSSIER_MAX_BYTES)) {
        found.push(`dossier cap: screenshots/${name} is over ${n(caps.screenshots.max_bytes)} bytes`);
      }
      const head = Buffer.alloc(8);
      const fd = openSync(p, 'r');
      try { readSync(fd, head, 0, 8, 0); } finally { closeSync(fd); }
      if (!head.equals(png) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
        found.push(`dossier: screenshots/${name} is neither PNG nor JPEG`);
      }
    }
  }
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refused (${n(found.length)} reason(s)):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at: ${err.message})`,
  ].join('\n');
}
