# Guild of Lanterns

試作。描画なし。

ガンビットを組んでオートの戦闘を見守るゲームの、戦闘の中身だけの試作。ページ・描画・手で組む画面はまだない。値はすべて仮で、`src/data/` に名前を付けて置く。

## 1. 戦闘の形

- 固定の刻みで時間を進め、味方か敵のどちらかが全滅するまで回す。上限の時間を過ぎて両方が生きていれば引き分けにする。定義は `runBattle` in `src/logic/battle.ts`。
  - 各キャラは行動ゲージを持ち、速さに比例して溜まる。`BATTLE_TUNE.gaugeMax` に達したら行動を1つして、ゲージを 0 に戻す。
  - 刻みは `BATTLE_TUNE.dt`、上限は `BATTLE_TUNE.maxSec`。
  - 同じ種・同じ設定なら、勝敗・時間・残り HP は同じになる。乱数は `src/logic/battle.ts` の `battle` 列だけから引き、種は engine の `createStreams` に渡す。
- 位置は前列・後列の2つだけ。
  - 近接は、相手の前列が生きている間は後列に届かない。
  - 遠距離と魔法は列に関係なく届く。
  - 剣士は飛んでいる敵に届かない。
- 味方は `PARTY` の4人で、遭遇が変わっても同じ。レベルは全員に同じだけ掛かる。
- 1回の戦闘は `BATTLE_TUNE.maxSec` で必ず終わる。時間切れは引き分けとして数える。

## 2. 職業

- 3つの職業は `CLASSES` in `src/data/classes.ts`。攻撃の種類は、剣士が近接、弓使いが遠距離、魔法使いが魔法。
  - 剣士は前列で近接攻撃する。飛んでいる敵には届かない。
  - 弓使いは後列から遠距離で攻撃する。飛んでいる敵への物理攻撃は `BATTLE_TUNE.archerFlyingMul` 倍になる。
  - 魔法使いは後列から魔法で攻撃する。範囲攻撃は MP を使い、ゲージが遅い。
- レベルの伸びは `BATTLE_TUNE.levelHp`・`levelAtk`・`levelDef`・`levelSpeed`・`levelMp`。レベル1を基準に、レベルが1上がるごとに足す。

| 職業 | 攻撃 | HP | 攻撃 | 防御 | 速さ | MP |
| --- | --- | --- | --- | --- | --- | --- |
| 剣士 `swordsman` | 近接 | 110 | 20 | 6 | 12 | 0 |
| 弓使い `archer` | 遠距離 | 80 | 19 | 4 | 11 | 0 |
| 魔法使い `mage` | 魔法 | 70 | 24 | 3 | 7 | 30 |

`PARTY` は剣士2人を前列、弓使いと魔法使いを後列に置く。

## 3. 敵の性質

- 敵の種類は `ENEMIES` in `src/data/enemies.ts`。性質（`traits`）は、ガンビットの条件が探す目印になる。
  - 飛ぶ `flying`: 剣士の近接が届かない。
  - 回復役 `healer`: ほかの敵が傷つくと、攻撃の代わりにその敵を回復する。回復する割合は `BATTLE_TUNE.healRatio`、回復を始める残り HP の割合は `BATTLE_TUNE.healerHpRatio`。
  - 硬い `tough`: 物理攻撃の傷が `BATTLE_TUNE.toughPhysicalMul` 倍になる。魔法攻撃は `BATTLE_TUNE.toughMagicMul` 倍。
  - 群れ `horde`: 弱い敵が数を多く並ぶ。範囲攻撃が複数に当たる。
- 物理攻撃の傷は、攻撃側の攻撃に `BATTLE_TUNE.physicalAtkMul` を掛け、相手の防御に `BATTLE_TUNE.physicalDefMul` を掛けて引く。
- 魔法攻撃の傷は、攻撃側の攻撃に `BATTLE_TUNE.magicAtkMul` を掛け、相手の防御に `BATTLE_TUNE.magicDefMul` を掛けて引く。
- どちらの傷も `BATTLE_TUNE.damageVarianceMin`〜`damageVarianceMax` の幅で振れ、最低 1 になる。

| 敵 | 性質 | 攻撃 | HP | 攻撃 | 防御 | 速さ |
| --- | --- | --- | --- | --- | --- | --- |
| 兵 `grunt` | なし | 近接 | 75 | 18 | 5 | 9 |
| 狼 `wolf` | 群れ | 近接 | 45 | 14 | 3 | 13 |
| 鳥 `harpy` | 飛ぶ | 近接 | 65 | 17 | 4 | 12 |
| 祈祷師 `shaman` | 回復役 | 魔法 | 70 | 12 | 4 | 8 |
| ゴーレム `golem` | 硬い | 近接 | 190 | 26 | 16 | 6 |
| 大男 `brute` | 硬い | 近接 | 260 | 32 | 9 | 7 |

## 4. 遭遇

- 遭遇は `ENCOUNTERS` in `src/data/encounters.ts` の6種類。敵の並びは前列・後列で決める。
- 遭遇ごとに、狙う順や位置で結果が変わる組み合わせにする。

| 遭遇 | 前列 | 後列 |
| --- | --- | --- |
| `field` | 兵4・狼2 | なし |
| `sky` | ゴーレム1 | 鳥2 |
| `pack` | 狼6 | 祈祷師2 |
| `guard` | ゴーレム1・兵2 | 祈祷師1 |
| `mixed` | ゴーレム1・狼2 | 鳥2・祈祷師1 |
| `brute` | 大男1・狼2 | 鳥2 |

## 5. ガンビット

- 1人ごとに、条件と行動の組を上から並べた表を持つ。上から見て最初に当てはまった行動を使う。定義は `GAMBITS` in `src/data/gambits.ts`、読む仕組みは `chooseAction` in `src/logic/gambit.ts`。
  - どの条件も当てはまらないときは、いちばん近い敵を攻撃する。
  - 条件と行動は表に足せる。行動の対象がいないときは、その行動をせずに終わる。
- いちばん近い敵は、生きている前列の敵を先に選ぶ。前列が空なら後列から選ぶ。
- 条件の HP の割合は `GAMBIT_TUNE` の値を使う。

| 条件 | 成り立つとき |
| --- | --- |
| 敵がいる `enemyExists` | 生きている敵が1体以上いる |
| 飛んでいる敵がいる `flyingExists` | 生きている飛ぶ敵がいる |
| 回復役の敵がいる `healerExists` | 生きている回復役の敵がいる |
| 硬い敵がいる `toughExists` | 生きている硬い敵がいる |
| 群れ `hordeExists` | 生きている敵が `BATTLE_TUNE.hordeCount` 体以上いる |
| 味方の HP が n% 以下 `allyHpBelow` | 生きている味方の誰かが、最大 HP の `GAMBIT_TUNE.lowAllyHpPct`% 以下 |
| 自分の HP が n% 以下 `selfHpBelow` | 自分が最大 HP の `GAMBIT_TUNE.lowSelfHpPct`% 以下 |

| 行動 | すること |
| --- | --- |
| いちばん近い敵を攻撃 `attackNearest` | 近い敵に1回攻撃する |
| 飛んでいる敵を攻撃 `attackFlying` | 飛ぶ敵に1回攻撃する |
| 回復役を攻撃 `attackHealer` | 回復役の敵に1回攻撃する |
| HP がいちばん低い敵を攻撃 `attackLowestHp` | 残り HP が最も低い、届く敵に1回攻撃する |
| 範囲攻撃 `aoe` | 魔法使いが MP を `BATTLE_TUNE.aoeMpCost` 使い、生きている敵すべてに `BATTLE_TUNE.aoeMul` の傷を与える。MP が足りなければ近い敵を攻撃する |
| 前列へ出る `moveFront` | 自分の列を前列にする |
| 後列へ下がる `moveBack` | 自分の列を後列にする |
| 守る `guard` | 次の自分の行動まで、受ける傷を `BATTLE_TUNE.guardTakenMul` 倍にする |

### 比べる組

| 組 | 職業 | 条件 → 行動 |
| --- | --- | --- |
| 何も考えない `naive` | 全員 | 敵がいる → いちばん近い敵を攻撃 |
| 飛ぶ敵を狙う `flying` | 弓使い | 飛んでいる敵がいる → 飛んでいる敵を攻撃 |
| | 弓使い（続き） | 敵がいる → いちばん近い敵を攻撃 |
| | 剣士・魔法使い | 何も考えない組と同じ |
| よく考えた `smart` | 剣士 | 自分の HP が低い → 守る／硬い敵がいる → HP がいちばん低い敵を攻撃／敵がいる → いちばん近い敵を攻撃 |
| | 弓使い | 飛んでいる敵がいる → 飛んでいる敵を攻撃／回復役がいる → 回復役を攻撃／自分の HP が低い → 後列へ下がる／敵がいる → いちばん近い敵を攻撃 |
| | 魔法使い | 群れ → 範囲攻撃／回復役がいる → 回復役を攻撃／硬い敵がいる → いちばん近い敵を攻撃／味方の HP が低い → 守る／敵がいる → いちばん近い敵を攻撃 |

## 6. 比べる道具

- `src/dev/compare.ts` が、遭遇ごとに同じ種を何百回か回し、勝率と平均の残り HP を出す。
  - 組は `naive`・`flying`・`smart`。レベル1で回す。
  - `naive` はレベル +1 と +2 でも回し、組を変えた差とレベルを上げた差を並べる。
  - 結果は Markdown の表にする。

## 7. 値

定義場所は `src/data/tune.ts`。すべて仮。

| 名前 | 値 | 単位・意味 |
| --- | --- | --- |
| `BATTLE_TUNE.dt` | 0.1 | s; 1刻みの時間 |
| `BATTLE_TUNE.maxSec` | 90 | s; 戦闘の上限。過ぎたら引き分け |
| `BATTLE_TUNE.gaugeMax` | 30 | 行動ゲージの満タン |
| `BATTLE_TUNE.gaugePerSpeed` | 1 | 速さ1あたり、1秒に溜まるゲージ |
| `BATTLE_TUNE.physicalAtkMul` | 1 | 物理攻撃の攻撃側の倍率 |
| `BATTLE_TUNE.physicalDefMul` | 1 | 物理攻撃の防御側の倍率 |
| `BATTLE_TUNE.magicAtkMul` | 1.2 | 魔法攻撃の攻撃側の倍率 |
| `BATTLE_TUNE.magicDefMul` | 0.5 | 魔法攻撃の防御側の倍率 |
| `BATTLE_TUNE.toughPhysicalMul` | 0.25 | 硬い敵が受ける物理攻撃の倍率 |
| `BATTLE_TUNE.toughMagicMul` | 1 | 硬い敵が受ける魔法攻撃の倍率 |
| `BATTLE_TUNE.archerFlyingMul` | 1.8 | 弓使いが飛ぶ敵に与える物理攻撃の倍率 |
| `BATTLE_TUNE.aoeMul` | 0.65 | 範囲攻撃の、敵1体あたりの倍率 |
| `BATTLE_TUNE.aoeMpCost` | 10 | 範囲攻撃の MP |
| `BATTLE_TUNE.guardTakenMul` | 0.4 | 守っている間に受ける傷の倍率 |
| `BATTLE_TUNE.healerHpRatio` | 0.7 | 回復役が回復を始める、相手の残り HP の割合 |
| `BATTLE_TUNE.healRatio` | 0.5 | 回復役が与える、相手の最大 HP に対する割合 |
| `BATTLE_TUNE.hordeCount` | 3 | 群れの条件が成り立つ敵の数 |
| `BATTLE_TUNE.levelHp` | 3 | レベル1つあたりの HP |
| `BATTLE_TUNE.levelAtk` | 0.25 | レベル1つあたりの攻撃 |
| `BATTLE_TUNE.levelDef` | 0.1 | レベル1つあたりの防御 |
| `BATTLE_TUNE.levelSpeed` | 0.05 | レベル1つあたりの速さ |
| `BATTLE_TUNE.levelMp` | 2 | レベル1つあたりの MP |
| `BATTLE_TUNE.damageVarianceMin` | 0.75 | 傷の振れの下限 |
| `BATTLE_TUNE.damageVarianceMax` | 1.25 | 傷の振れの上限 |
| `GAMBIT_TUNE.lowSelfHpPct` | 30 | %; 自分の HP が低いと見る割合 |
| `GAMBIT_TUNE.lowAllyHpPct` | 30 | %; 味方の HP が低いと見る割合 |
