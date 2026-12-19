## 7. 闘技場

- 闘技場は決まった順の試合を勝ち抜く本筋の遊び。試合・敵の並び・報酬は `ARENA_MATCHES` in `src/data/arena.ts`、進行は `src/logic/arena.ts`。
  - 試合はテーマ別のリーグに分かれ、リーグの中で順に開く（8章）。
  - 試合の数と並びは `ARENA_MATCHES` で決まる。勝つと次の試合が開き、開いた試合と勝った試合は何度でも戦い直せる。
  - 敵のレベルはリーグごとの `ARENA_ENEMY_LEVELS` で決める。リーグの最初の試合が `start`、次の試合ごとに `step` を足し、`max` で止める。
  - 試合ごとの上書き `ARENA_MATCH_ENEMY_LEVELS` がある試合は、その値を敵のレベルにする。
  - 仲間はそれぞれ自分のレベルで戦う（10章）。
  - 前半は新しい作戦で解ける相手、後半は作戦を組み合わせないと解けない相手にする。
- 条件は仲間が最初から持つ。作戦の一覧の条件は、名簿の仲間が持つ条件の合わせになる。定義は `COMMON_CONDITIONS`・`CLASS_CONDITIONS` in `src/data/roster.ts`、キャラの条件の候補は `MEMBER_CONDITION_POOL` in `src/data/memberPool.ts`、合わせ方は `arenaParts`（9章）。
  - 全員が共通の4つを持ち、職業とキャラがそれぞれ条件を足す（10章）。
  - 行動は全員が `attack`・`guard`・`moveFront`・`moveBack` を持ち、1人 `ARENA_BASE.slots` 作戦の枠。職業の技は熟練で覚える（10章）。
  - 剣士は最初から `selfHpBelow` と `guard` を組んで、HP が減ったら守るを選べる。
  - 組む欄には、その仲間が持つ条件と行動だけを出し、`memberRuleAllowed` が許さない組は保存から読み直しても落とす。
- 試合と制覇の報酬は、作戦の枠・席・仲間と、試合に初めて勝ったときのお金。条件と行動は報酬にしない。報酬が空の試合があってよい。定義は `ARENA_MATCHES`・`ARENA_WIN_TUNE` in `src/data/arena.ts`。
  - 試合に初めて勝つと、その試合の敵のレベルに `ARENA_WIN_TUNE.firstWinMoneyPerEnemyLevel` を掛けたお金が `GuildProgress.money` に入る。勝ち直しでは入らない。リーグの制覇の報酬は変えない。
  - 見習いリーグの試合の報酬はなく、2つ目以降のリーグが持つ作戦の枠と席は、その前のリーグの制覇で必ずもらう（8章）。
  - 報酬の各作戦は、使い方の例 `example` を1つ持つ。例の条件と行動は、その時点の仲間が持つ物だけを指し、組める組にする。
  - 報酬を受け取ったときは、制覇・仲間が加わる・技や作戦の枠が開く音を順に鳴らす（15章）。勝利は勝利のジングルだけを鳴らす。
- 試合は `startArenaBattle` で始め、`finishArenaMatch` で勝ち負けと次の試合・報酬・リーグの制覇を決める。
  - 戦闘は `BattleOptions.enemies`（試合の並び）、`BattleOptions.party`（出る仲間）、`BattleOptions.levels`・`BattleOptions.growth`（仲間ごとのレベルと伸び方）、`BattleOptions.enemyLevel`（試合の敵のレベル）、`BattleOptions.slotLimit`（仲間のうち一番多い作戦の枠）、`BattleOptions.masteryRanks`（出る仲間の熟練の段）を使う。
- 進み具合はギルドの保存に残す（11章）。

### 試合と報酬

| # | 試合 `id` | 前 | 後 |
| --- | --- | --- | --- |
| 1 | `yard` | 兵3 | なし |
| 2 | `sky` | 兵1・ゴーレム1 | 鳥2 |
| 3 | `healers` | ゴーレム1 | 鳥1・祈祷師2 |
| 4 | `swarm` | 狼4 | 鳥2 |
| 5 | `horde` | 狼4 | 祈祷師3 |
| 6 | `gale` | 亡霊1・嵐1 | 狙撃手1・鳥1 |
| 7 | `wall` | ゴーレム1・狼3 | なし |
| 8 | `crypt` | 亡霊1・アンデッド1 | 祈祷師1 |
| 9 | `cryptDeep` | 亡霊1・アンデッド1 | 鳥2・祈祷師1 |
| 10 | `stormDeep` | ゴーレム1・嵐1・狼1 | 祈祷師2 |
| 11 | `mixedDeep` | 大男1・狼1 | 鳥2・祈祷師1 |
| 12 | `last` | 亡霊1・ゴーレム1 | 鳥2・祈祷師1 |
| 13 | `wornDown` | 嵐1・ゴーレム1・亡霊1 | 祈祷師1・鳥1 |
| 14 | `wingWall` | 鳥2 | ゴーレム1・祈祷師1 |
| 15 | `flood` | ゴーレム1・狼3 | 祈祷師3 |
