ダンジョンの値は `DUNGEONS` in `src/data/dungeons.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `DUNGEONS.forest.level` | 5 | レベル; 森のダンジョンのレベル（報酬と救助の値段） |
| `DUNGEONS.forest.floorLevels` | 3 / 3 / 4 / 5 / 6 | レベル; 森の1階から順の敵のレベル |
| `DUNGEONS.forest.openLeague` | `novice` | 森を開くリーグ |
| `DUNGEONS.cave.level` | 10 | レベル; 洞窟の湖のダンジョンのレベル（報酬と救助の値段） |
| `DUNGEONS.cave.floorLevels` | 8 / 8 / 9 / 10 / 10 / 11 | レベル; 洞窟の湖の1階から順の敵のレベル |
| `DUNGEONS.cave.openLeague` | `horde` | 洞窟の湖を開くリーグ |
| `DUNGEONS.catacomb.level` | 15 | レベル; 地下墓地のダンジョンのレベル（報酬と救助の値段） |
| `DUNGEONS.catacomb.floorLevels` | 13 / 13 / 14 / 14 / 15 / 15 / 16 | レベル; 地下墓地の1階から順の敵のレベル |
| `DUNGEONS.catacomb.openLeague` | `crypt` | 地下墓地を開くリーグ |

ダンジョンの戦場は `BATTLE_DUNGEON_BACKDROPS` in `src/data/view.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `BATTLE_DUNGEON_BACKDROPS.forest` | `forest` | 森の札と潜行の戦場 |
| `BATTLE_DUNGEON_BACKDROPS.cave` | `cave` | 洞窟の湖の札と潜行の戦場 |
| `BATTLE_DUNGEON_BACKDROPS.catacomb` | `crypt` | 地下墓地の札と潜行の戦場 |

森の階の並びは `DUNGEONS.forest.floors` in `src/data/dungeons.ts`。1階から順に、空・強風・強風・護衛・主の間。

洞窟の湖の階の並びは `DUNGEONS.cave.floors`。1階から順に、空・空・強風・待ち伏せ・墓所・混成。

地下墓地の階の並びは `DUNGEONS.catacomb.floors`。1階から順に、空・強風・空・強風・空・空・墓所。

闘技場の値は `ARENA_BASE`・`ARENA_WIN_TUNE` in `src/data/arena.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `ARENA_BASE.slots` | 2 | 作戦の枠; 1人が最初に持てるルールの数 |
| `ARENA_WIN_TUNE.firstWinMoneyPerEnemyLevel` | 2 | お金; 試合に初めて勝ったとき、敵のレベル1あたりに入るお金 |
| `PARTY_TUNE.seats` | 3 | 人; 見習いリーグの制覇前に出せる仲間の数 |
| `TEMPERAMENTS.cautious.bonusSlots` | 1 | 作戦の枠; 慎重の仲間が作戦の一覧に足す数 |
| `TEMPERAMENTS.brave.bonusSlots` | 0 | 作戦の枠; 勇敢の仲間が作戦の一覧に足す数 |

並びと席の値は `FORMATION_TUNE`・`SEAT_TUNE` in `src/data/roster.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `SEAT_TUNE.seats` | 6 | 席; 並びに置ける席の数 |
| `SEAT_TUNE.frontSeats` | 3 | 席; そのうち前列になる席の数 |
| `SEAT_TUNE.columns` | 3 | 列; 席の図の列数 |
| `FORMATION_TUNE.frontMin` | 1 | 人; 前列に置く仲間の数の下限 |
| `FORMATION_TUNE.frontMaxBySeats` | 3人なら2、4人なら3 | 人; 出せる人数ごとの、前列に置ける仲間の数の上限 |
