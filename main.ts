// Lantern Deep II — The Sunken Vault: submission entry point (Node 22,
// standard library only). The game itself is the static site in game/
// (index.html plus ES modules, fully offline). This program hands the entry
// in: it mirrors game/ and screenshots/ into the output directory and asks
// the vendored make.fun library to summarise them as dossier.json, which is
// what the judge reads.
//
// Locally:  node serve.ts            -> play at http://localhost:8080
// Dossier:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// In the grader, MAKEFUN_OUTPUT_DIR is unset and /output is used instead.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const entryDir = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps: dossier text budget, at most 4 screenshots of 256 KiB,
// and sane limits on the game tree so a stray node_modules cannot sneak in.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function stageEntry(): void {
  mkdirSync(outputDir, { recursive: true });
  cpSync(join(entryDir, 'game'), join(outputDir, 'game'), { recursive: true });
  mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
  const shotsDir = join(entryDir, 'screenshots');
  if (existsSync(shotsDir)) {
    cpSync(shotsDir, join(outputDir, 'screenshots'), { recursive: true });
  }
}

function writeDossier(): number {
  const dossier = buildDossier(outputDir, caps);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  return Buffer.byteLength(dossier);
}

try {
  stageEntry();
  const bytes = writeDossier();
  console.log(`dossier.json (${bytes} bytes) written to ${outputDir}`);
} catch (err) {
  if (err instanceof DossierError) {
    // The grader hides our output, so a local run is where refusals surface:
    // name the broken rule plainly and fail loudly.
    console.error(`main.ts: entry refused, no dossier written: ${err.message}`);
    console.error(
      `caps: <=${caps.screenshots?.max ?? DOSSIER_MAX_IMAGES} screenshots, ` +
      `<=${caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES} bytes each, ` +
      `game/ <=${caps.game_max_files} files, index.html <=${INDEX_HTML_MAX_BYTES} bytes, ` +
      `paths <=${caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES} bytes`,
    );
    process.exitCode = 1;
  } else {
    throw err;
  }
}
