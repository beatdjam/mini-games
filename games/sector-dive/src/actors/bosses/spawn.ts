// Which boss appears: the boss files by kind, and the start of a boss fight.
import { setMusic } from '@engine/audio/index.ts';
import { persist, save } from '../../core/save.ts';
import { recordBossSeen } from '../../core/progress.ts';
import { level } from '../../world/level.ts';
import { run } from '../player.ts';
import { spawnWatcher } from './watcher.ts';
import { spawnCrusher } from './crusher.ts';
import { spawnCore } from './core.ts';
import { spawnPhantom } from './phantom.ts';
import { spawnTrinity } from './trinity.ts';
import { spawnBastion } from './bastion.ts';

const BOSS_SPAWNERS: Record<string, () => void> = {
  watcher: spawnWatcher,
  crusher: spawnCrusher,
  core: spawnCore,
  phantom: spawnPhantom,
  trinity: spawnTrinity,
  bastion: spawnBastion,
};
// candidates per sector are listed in BIOMES[].bosses; each boss lives in src/actors/bosses/<name>.ts
export function spawnBoss(kind: string) {
  if (!run.practice && !save.bossSeen[kind]) {
    recordBossSeen(kind);
    persist();
  } // practice doesn't count as an encounter
  BOSS_SPAWNERS[kind]!();
  setMusic(level.biome.code, true); // boss arrangement of this sector's theme
}
