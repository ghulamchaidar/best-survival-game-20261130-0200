// Cinder Atoll — the entry program. One job: hand the game in. It copies
// game/ and screenshots/ from this repository into the output directory
// (MAKEFUN_OUTPUT_DIR outside the grader, /output inside it) and writes
// /output/dossier.json with buildDossier from vendor/makefun-game.ts, so
// the dossier is exactly the one the bounty's scorer rebuilds. Node 22,
// standard library only; nothing is installed before it runs.
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR || '/output');

const gameSrc = join(here, 'game');
const shotsSrc = join(here, 'screenshots');

function fail(message) {
  console.error(`main.ts: ${message}`);
  process.exit(1);
}

if (!existsSync(gameSrc)) fail(`no game/ directory beside main.ts (${gameSrc})`);
if (!existsSync(shotsSrc)) fail(`no screenshots/ directory beside main.ts (${shotsSrc})`);

mkdirSync(outDir, { recursive: true });

// Clear the previous run's output first, so a stale file can never make
// two runs differ.
for (const name of ['game', 'screenshots', 'dossier.json']) {
  rmSync(join(outDir, name), { recursive: true, force: true });
}
cpSync(gameSrc, join(outDir, 'game'), { recursive: true });
cpSync(shotsSrc, join(outDir, 'screenshots'), { recursive: true });

try {
  const dossier = buildDossier(outDir, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  });
  writeFileSync(join(outDir, 'dossier.json'), dossier);
} catch (error) {
  // A refusal names its cap and its cause; print all of it, then fail.
  if (error instanceof DossierError) {
    console.error('main.ts: buildDossier refused the entry:');
    console.error(`  message: ${error.message}`);
    if (error.limit) console.error(`  limit: ${error.limit}`);
    if (error.cause) console.error(`  cause: ${String(error.cause)}`);
  } else {
    console.error(`main.ts: buildDossier failed: ${error instanceof Error ? error.message : String(error)}`);
  }
  process.exit(1);
}

console.log(`main.ts: wrote ${outDir}/dossier.json`);
