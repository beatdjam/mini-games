# 迫撃砲の砲撃と地雷

迫撃砲の陣地は壊せない背景の脅威で、遊ぶ人が壊しに行く対象にはしない（SB-190）。値はどれも仮。定義は `src/data/hazards.ts`、動きは `src/logic/hazards.ts` と `src/logic/game.ts` の `stepHazards`、見た目は `src/view/hazards.ts`。

## 砲撃

- 砲撃: 表 `BARRAGES`（`Record<BarrageKind, BarrageDef>`）で決まる。種類は `mortar`（迫撃砲）・`shelling`（要塞の手前の砲撃）・`battery`（沿岸砲台の副砲。「ボス（沿岸砲台）」）。
- 始まる: 台本の `spawn` で、波の名前が `M1_WAVE_BARRAGE`（`beach-mortar` が `mortar`、`shelling` が `shelling`、`battery` が `battery`）にあれば `startBarrage` が `game.barrages` に足す。同じ波では1回だけ。
- 始まったら止まらない（迫撃砲の陣地は壊せないため、台本で止める仕組みは持たない。副砲も主砲が倒れたあとも続き、弾薬庫を壊して出撃が終わるまで止まらない）。`shelling` は隊長機の問いの `spawn shelling` で、寄る道と寄らない道の両方で始まる。
- 流れ（`stepBarrage`）: 機体の足元の z が `minZ` 以上 `maxZ` 以下の間だけ `wait` を数える（`inReach`。限りのない側は `-Infinity`・`Infinity`）。
- `slow`（`flag` と `mul`）を持つ砲撃は、台本のその印が立っている間、`wait` を `dt / mul` ずつ数える（間隔が `mul` 倍になる）。`stepHazards` が `game.script.flags` を見て渡す。
- 0 になるたびに着弾予告 `ShellState` を `game.shells` に足し、出来事 `shellWarn`（`x`・`z`・`radius`）を出す。届かない間は数えない（届く所に戻ってから `interval` 後が最初の予告）。
- 狙い: 機体の位置から、向きは 0〜2π、距離は 0〜`aimJitter` の一様な乱数でずらした所。乱数の列は `stream('mortar')`。
- 落ちる: `shells` の `left` が `dt` ずつ減り、0 になった予告が落ちて `shellLand`（`x`・`y`・`z`・`hit`）を出す。`y` は落ちた所の面の高さ（`blastFaceHeight`）。機体の足元が半径 `radius` の円の中なら `hit` が true で、`damageMech` と同じ道で装甲が `damage` 減る（`damaged` の向きは機体から落ちた所へ）。

| 名前                          | 値                | 単位・意味                                     |
| ----------------------------- | ----------------- | ---------------------------------------------- |
| `BARRAGES.mortar.interval`    | 4                 | s。予告から次の予告まで（届く間だけ数える）    |
| `BARRAGES.mortar.warn`        | 2.5               | s。予告から着弾まで                            |
| `BARRAGES.mortar.radius`      | 7                 | m。爆発の半径                                  |
| `BARRAGES.mortar.damage`      | 25                | 当たったときに減る装甲                         |
| `BARRAGES.mortar.aimJitter`   | 12                | m。狙いのずれの最大                            |
| `BARRAGES.mortar.minZ`        | 30                | m。砲撃が届くのはこの z より海側               |
| `BARRAGES.mortar.maxZ`        | Infinity          | m。上限なし                                    |
| `BARRAGES.shelling.interval`  | 5                 | s。予告から次の予告まで                        |
| `BARRAGES.shelling.warn`      | 2.5               | s。予告から着弾まで                            |
| `BARRAGES.shelling.radius`    | 7                 | m。爆発の半径                                  |
| `BARRAGES.shelling.damage`    | 25                | 当たったときに減る装甲                         |
| `BARRAGES.shelling.aimJitter` | 10                | m。狙いのずれの最大                            |
| `BARRAGES.shelling.minZ`      | -68               | m。届くのはこの z より奥（要塞の海側の面）     |
| `BARRAGES.shelling.maxZ`      | -20               | m。届くのはこの z より海側（選択の区画の手前） |
| `BARRAGES.shelling.slow`      | `depot-down` ×1.6 | 弾薬庫を壊すと間隔が1.6倍                      |
| `BARRAGES.battery.minZ`       | −Infinity         | m。砲撃が届くのはこの z より奥                 |
| `BARRAGES.battery.maxZ`       | −135              | m。届くのは要塞の先の野だけ（z ≤ −135）        |

## 狙う迫撃砲

- 仕組み（`AIMED_MORTAR`）: 台本の `spawn` の波の名前が `M1_WAVE_AIMED`（`beach-mortar`）にあれば `startAimed` が `game.aimed`（`anchor`・`still`）を作る。同じ波では1回だけ（`game.aimed` があれば何もしない）。`BARRAGES.mortar` の砲撃も同時に続き、`beach-mortar` は両方を始める。
- 区間: 機体の足元の z が `minZ` 以上 `maxZ` 以下の間（`inReach` と同じ向きで、+z が海）。`minZ` はトーチカ線の手前。`aimedInReach` が判定する。
- 同じ所にいる（`stepAimed`）: 機体の x・z が `anchor` から `stillRadius` 以内にいる時間を `still` に足す。`anchor` を出たら `anchor` を機体の位置にし、`still` を 0 に戻す。高さは見ない（跳んでいても x・z が同じなら数える）。
- 予告: `still` が `stillSec` に達したら 0 に戻し、そのときの機体の x・z を狙う `ShellState`（`radius`・`warn`・`left = warn`・`damage`）を `game.shells` に足し、出来事 `shellWarn` を出す。乱数は使わず（`stream('mortar')` を消費しない）、その場所を狙う。
- 遮蔽: 見ない。物の後ろでも来る。着弾の円から出れば当たらない。
- 着弾: `stepShells` と `stepHazards` の道。`shellLand` を出し、円の中なら `damageMech`（向きは機体から着弾点へ）。
- カットシーン: カットシーンの間は `still` を数えない。もう出た予告は落ちる。
- HUD・見た目・音: `warning`（円の中にいる間 `'shell'`）・`sb-shells` の輪・`shellWarn`/`shellLand` の音がそのまま効く。
- 保存: `aimed` をチェックポイントと中断に保存する。`shells` は持ち越さないので、戻すと予告中の弾は消えて `still` だけが残る（戻ってすぐに撃たれる場合がある）。

| 名前                     | 値  | 単位・意味           |
| ------------------------ | --- | -------------------- |
| `AIMED_MORTAR.stillSec`  | 5   | s。同じ所にいる時間  |
| `AIMED_MORTAR.stillRadius` | 3   | m。同じ所と見る半径  |
| `AIMED_MORTAR.warn`      | 2.5 | s。予告から着弾まで  |
| `AIMED_MORTAR.radius`    | 6   | m。爆発の半径        |
| `AIMED_MORTAR.damage`    | 20  | 当たったときに減る装甲 |
| `AIMED_MORTAR.minZ`      | -10 | m。届くのはこの z より海側 |
| `AIMED_MORTAR.maxZ`      | Infinity | m。上限なし     |

## 地雷（`MINE_TUNE`）

- 置き場所は `MapDef.mines`（`MinePlace` の一覧、省略できる）。省略した地図は地雷なしで、簡易エディタの地図は地雷を持たない。`newGame` が `game.mines`（`x`・`z`・`hp`）にする。
- 踏む: 機体の足元から `stepRadius` 以内で爆発する（跳んでいても高さは見ない）。
- 撃つ: 機体の弾は、地雷の箱（`size` の幅・高さ・奥行き）に当たると止まり、`hp` が威力の分だけ減る。0 で爆発する。
- 弾が止まる順は、目標・敵・地雷・物・地面のうち、飛ぶ道の上でいちばん近いもの（敵の弾は地雷を素通りする）。当たりの出来事 `hit` は、地面と同じく目標・物・敵・機体のどれも空。
- 爆発（`blowUp`）: 地雷が `game.mines` から消え、出来事 `mineBlast`（`x`・`y`・`z`・`hit`）を出す。`y` は地雷の下の面の高さ（`blastFaceHeight`）。機体の足元が `blastRadius` 以内なら `hit` が true で、装甲が `damage` 減る。

| 名前                   | 値      | 単位・意味                     |
| ---------------------- | ------- | ------------------------------ |
| `MINE_TUNE.stepRadius`  | 1.8     | m。踏んで爆発する距離          |
| `MINE_TUNE.blastRadius` | 4       | m。爆発で装甲が減る距離        |
| `MINE_TUNE.damage`      | 30      | 爆発で減る装甲                 |
| `MINE_TUNE.hp`          | 10      | 機体の弾に対する体力           |
| `MINE_TUNE.size`        | 1×0.3×1 | m。弾の当たる箱（幅・高さ・奥行き） |

## チェックポイント

- `shells` は持ち越さない（`retryFromCheckpoint` で空にする。`bullets` と同じ）。`barrages` と `mines` はコピーで、壊した地雷は戻らない。

## 見た目（`src/view/hazards.ts`）

- 着弾予告の輪: 落ちる所の面の輪を `InstancedMesh`（名前 `sb-shells`）1つで描く。高さは `blastFaceHeight` に `SHELL_RING_LIFT` を足した所。輪の半径は爆発の半径のまま、落ちるまでの間に `SHELL_WARN_COLOR` から `SHELL_LAND_COLOR` へ明るくなる。
- 地雷: 地面の円盤を `InstancedMesh`（名前 `sb-mines`）1つで描く。爆発したものは描かない。
- 落ちた・爆発したときは、その場に爆発（`spawnBoom('large', ...)` in `src/view/boom.ts`、11章「爆発」）を出し、揺れは爆発の表の距離の値で決める（近いほど強い）。
- 面の高さは `blastFaceHeight`（`src/logic/game.ts`）が、機体の半径で足元の面を読み、`BLAST_FACE_TUNE.maxHeight` を上限にして取る。閃光・煙・砂柱はその高さに `BLAST_LIFT`（`src/data/boom.ts`）を足した所に出す（`shellLand`・`mineBlast` は `large`）。戦場の層の着弾も同じ面の高さに閃光と破片を出す。
- 描く回数は輪1・地雷1に爆発の最大5つが加わる。`clearPlay` が片付ける。

| 名前                        | 値   | 単位・意味                     |
| --------------------------- | ---- | ------------------------------ |
| `SHELL_RING_LIFT`           | 0.06 | m。輪を面から上げる            |
| `BLAST_FACE_TUNE.maxHeight` | 6.5  | m。面の高さの上限              |
| `sb-shells` の最大          | 16   | 個。同時に描く着弾予告の輪     |
| `sb-mines` の最大           | 64   | 個。同時に描く地雷             |

## HUD の警告

- `hudModel` の `warning` は、機体がどれかの着弾予告の円の中にいる間 `'shell'`、ほかは null。
