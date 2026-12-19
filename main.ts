import { copyFileSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyDirectoryDeterministic(srcDir: string, dstDir: string): void {
  mkdirSync(dstDir, { recursive: true });
  const entries = readdirSync(srcDir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const entry of entries) {
    const srcPath = join(srcDir, entry.name);
    const dstPath = join(dstDir, entry.name);
    if (entry.isDirectory()) {
      copyDirectoryDeterministic(srcPath, dstPath);
    } else if (entry.isFile()) {
      copyFileSync(srcPath, dstPath);
    }
  }
}

function packageSubmission(): void {
  const entryDir = dirname(fileURLToPath(import.meta.url));
  const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR || '/output');
  mkdirSync(outDir, { recursive: true });

  const dstGame = join(outDir, 'game');
  const dstShots = join(outDir, 'screenshots');
  rmSync(dstGame, { recursive: true, force: true });
  rmSync(dstShots, { recursive: true, force: true });

  copyDirectoryDeterministic(join(entryDir, 'game'), dstGame);
  copyDirectoryDeterministic(join(entryDir, 'screenshots'), dstShots);

  const dossierBytes = buildDossier(outDir, DossierCaps);
  writeFileSync(join(outDir, 'dossier.json'), dossierBytes);
}

packageSubmission();
