// PEBBLEWAKE entry program for make.fun best-curling-game-20261228-2125.
// Packages game/ and screenshots/ into MAKEFUN_OUTPUT_DIR (or /output inside
// the grader sandbox) and emits the deterministic dossier.json via the vendored
// makefun-game helper.

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DossierError,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const REPO_ROOT = dirname(fileURLToPath(import.meta.url));
const OUTPUT_ROOT = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const COMPETITION_CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function measureGameTree(gamePath: string): { files: number; bytes: number } {
  let files = 0;
  let bytes = 0;
  const pending = [gamePath];
  while (pending.length > 0) {
    const current = pending.pop()!;
    const entries = readdirSync(current, { withFileTypes: true }).sort((a, b) =>
      a.name.localeCompare(b.name),
    );
    for (const entry of entries) {
      const fullPath = join(current, entry.name);
      const stat = lstatSync(fullPath);
      if (stat.isDirectory()) {
        pending.push(fullPath);
      } else if (stat.isFile()) {
        files += 1;
        bytes += stat.size;
      }
    }
  }
  return { files, bytes };
}

function packageEntry(): void {
  const sourceGameDir = join(REPO_ROOT, 'game');
  const sourceShotsDir = join(REPO_ROOT, 'screenshots');

  if (!existsSync(sourceGameDir)) {
    console.error('PEBBLEWAKE packaging failed: missing game/ directory.');
    process.exitCode = 1;
    return;
  }

  mkdirSync(OUTPUT_ROOT, { recursive: true });
  const targetGameDir = join(OUTPUT_ROOT, 'game');
  const targetShotsDir = join(OUTPUT_ROOT, 'screenshots');

  cpSync(sourceGameDir, targetGameDir, { recursive: true });
  mkdirSync(targetShotsDir, { recursive: true });
  if (existsSync(sourceShotsDir)) {
    cpSync(sourceShotsDir, targetShotsDir, { recursive: true });
  }

  const treeStats = measureGameTree(targetGameDir);
  if (treeStats.bytes > COMPETITION_CAPS.game_max_bytes!) {
    console.error(
      `PEBBLEWAKE packaging failed: game/ is ${treeStats.bytes} bytes (max ${COMPETITION_CAPS.game_max_bytes}).`,
    );
    process.exitCode = 1;
    return;
  }

  try {
    const dossierBytes = buildDossier(OUTPUT_ROOT, COMPETITION_CAPS);
    const dossierPath = join(OUTPUT_ROOT, 'dossier.json');
    writeFileSync(dossierPath, dossierBytes);
    console.log(
      `PEBBLEWAKE packaged: ${treeStats.files} game files (${treeStats.bytes} B), dossier ${dossierBytes.byteLength} B -> ${dossierPath}`,
    );
  } catch (error) {
    if (error instanceof DossierError) {
      console.error(`PEBBLEWAKE dossier refused: ${error.message}`);
      process.exitCode = 1;
      return;
    }
    throw error;
  }
}

packageEntry();
