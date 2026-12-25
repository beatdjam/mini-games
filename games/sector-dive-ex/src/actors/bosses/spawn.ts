import type { BossKind } from '../../data/types.ts';
import { spawnWatcher } from './watcher.ts';
import { spawnCrusher } from './crusher.ts';
import { spawnCore } from './core.ts';
import { spawnPhantom } from './phantom.ts';
import { spawnTrinity } from './trinity.ts';
import { spawnBastion } from './bastion.ts';
import { spawnHoist } from './hoist.ts';
import { spawnSurgeon } from './surgeon.ts';
import { spawnTitan } from './titan.ts';
import { setHintDue } from './common.ts';
import { run } from '../player.ts';
import { save, persist } from '../../core/save.ts';
import { recordBossSeen } from '../../core/progress.ts';
import { setMusic } from '@engine/audio/index.ts';
import { level } from '../../world/levelState.ts';

// Sends a boss in: every boss's own spawner, by its kind

const BOSS_SPAWNERS: Record<BossKind, () => void> = {
  watcher: spawnWatcher,
  crusher: spawnCrusher,
  core: spawnCore,
  phantom: spawnPhantom,
  trinity: spawnTrinity,
  bastion: spawnBastion,
  hoist: spawnHoist,
  surgeon: spawnSurgeon,
  titan: spawnTitan,
};
// candidates per sector are listed in BIOMES[].bosses; each boss lives in src/actors/bosses/<name>.ts
export function spawnBoss(kind: BossKind) {
  const practice = run.kind === 'practice';
  setHintDue(practice || !save.bossSeen[kind]);
  if (!practice && !save.bossSeen[kind]) {
    recordBossSeen(kind);
    persist();
  } // practice doesn't count as an encounter
  BOSS_SPAWNERS[kind]();
  setMusic(level.biome.code, true); // boss arrangement of this sector's theme
}
