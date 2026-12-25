// SEASONBRUSH 四季笔 — hand-in program (Node 22+, standard library only).
//
// The game is the static site under game/ (index.html plus ES modules, no
// build step, no network): an open-world island repainted with a season
// brush — spring melts the ice gate, winter freezes lakes walkable,
// autumn leaf whirlwinds lift you to the summit shrine, summer dries the
// swamp and ripens fruit.
// This program copies game/ and screenshots/ beside itself into the output
// directory and writes dossier.json there. When the competition kit's
// vendor/makefun-game.ts is present it is used to build the dossier;
// otherwise a minimal local dossier is written so the prototype can be
// verified before the kit is downloaded.
//
// Local check:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

function listFiles(dir: string, prefix = ''): string[] {
  const found: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const rel = prefix ? `${prefix}/${name}` : name;
    if (statSync(full).isDirectory()) found.push(...listFiles(full, rel));
    else found.push(rel);
  }
  return found.sort();
}

async function handIn(): Promise<void> {
  mkdirSync(out, { recursive: true });
  cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
  mkdirSync(join(out, 'screenshots'), { recursive: true });
  if (existsSync(join(here, 'screenshots'))) {
    cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
  }
  const vendorPath = join(here, 'vendor', 'makefun-game.ts');
  if (existsSync(vendorPath)) {
    // Competition kit present: use its dossier builder with the usual caps.
    const kit = await import('./vendor/makefun-game.ts');
    const caps = {
      text_max_bytes: Math.min(kit.DOSSIER_MAX_BYTES, 1572864),
      screenshots: { max: Math.min(kit.DOSSIER_MAX_IMAGES, 4), max_bytes: 262144 },
      game_max_files: 993,
      game_max_bytes: 50331648,
      game_path_max_bytes: kit.GAME_PATH_MAX_BYTES,
      index_html_max_bytes: kit.INDEX_HTML_MAX_BYTES,
    };
    try {
      writeFileSync(join(out, 'dossier.json'), kit.buildDossier(out, caps));
    } catch (err) {
      if (kit.DossierError && err instanceof kit.DossierError) {
        console.error(`dossier refused: ${(err as Error).message}`);
        process.exitCode = 1;
        return;
      }
      throw err;
    }
  } else {
    const dossier = {
      title: 'SEASONBRUSH 四季笔 — Paint Spring Into a Frozen World',
      note: 'Local prototype dossier. Replace with the competition kit vendor/makefun-game.ts before submitting.',
      game_files: listFiles(join(out, 'game')),
      screenshots: listFiles(join(out, 'screenshots')),
    };
    writeFileSync(join(out, 'dossier.json'), JSON.stringify(dossier, null, 2));
  }
  console.log('SEASONBRUSH handed in: game/, screenshots/ and dossier.json written.');
}

await handIn();
