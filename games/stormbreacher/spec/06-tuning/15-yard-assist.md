# 中庭の囲まれと援護

要塞の中庭（z −122..−74）に入ると、三方の扉から量産機が出て機体を囲む。生き残った味方機 `cover-b1`〜`cover-b3` は海側の門の内側へ移り、台本の `assist` が決まった秒ごとに1機ずつ敵を倒す。当たり判定は無く、機体の当たり・体力・敵の狙いは変えない（D-19・段階4の3の範囲は変えない）。

定義は `YARD_TUNE` in src/data/fortress.ts、`AssistState`・`newAssist`・`stepAssist` in src/logic/assist.ts、`stepAssist`・出来事 `assistFire` in src/logic/game.ts、曳光と砂煙は `drawPlay` in src/view/play.ts。

## 波

- `fortress-yard` の cue が `yard-1`（左右の扉と中庭の真ん中から3）を出し、`YARD_TUNE.waveGapSec` 後に `yard-drop` が `yard-2`（中庭の奥から2）、`cleared yard-1` の `yard-gate` が `yard-3`（海側の門の脇から2）を出す。
- 場所は `m1b-hand.ts` の `spawns`、種類は `M1_WAVE_ENEMY`。
- `yard-2` は壁の上からではなく中庭の奥の地面から出る（L1 に通路は無い）。落ちてくる途中（`y > 0`）の敵は `assist` が選ばない。

## 旗と中ボス（SB-2318）

- `cleared yard-1/2/3` で `yard-1-clear`・`yard-2-clear`・`yard-3-clear` を立て、`flag yard-3-clear` に `when` で3つを付けた `yard-clear` が `radio m1.yard-clear` を出す。
- 中ボスはそのあと、区画 `yard` の確保を聞く `yard-secured`（動作なし）から `WARDEN_INTRO.warnDelay` 後に `warden-warn`（`wardenWarn`・無線 `m1.warden-warn`）、さらに `warnSec` 後に `warden-out`（無線 `m1.warden`・`spawn warden`・味方機の `yard-front-*`）で出る。
- 区画の無い出撃では `game.ts` が3つの旗から `sectorSecured yard` を渡す。

## `assist` の動き（SB-1840）

- `{ kind: 'assist', waves }` の action と `ScriptOut`。台本は狙う波だけを持ち、撃つ間隔と状態はゲームが持つ（`GameModel.assist`）。
- `applyScriptOut` が状態を置き、ゲームの `stepAssist` が `YARD_TUNE.gate`（海側の門の上）から、指定した波の `hp > 0` かつ `y <= 0` の敵のうち一番近いものを、`assistEvery`（`depot-down` が立っていれば `assistEveryDepot`）ごとに1機選ぶ。
- 当たり判定は無く、その敵の `hp` を0にするだけ。同じフレームに `assistFire`（曳光）の出来事を先に、`enemyDown` を後に出す。
- チェックポイント・中断に `assist` と `left` が入る。

## 味方機（SB-2046）

- 新しい機体は出さない。`fortress-yard` の cue の `allyMove` が3機を `yard-cover`（門の内側、z −76〜−75）へ移す。
- 集積所を壊しても通り過ぎても、3機とも生きている。倒れている味方機への `allyMove` は何もしない。

## 見た目

`assistFire` で `Battle.tracer` の1本を門の上（高さ `gateY`）から敵へ、倒れた所に砂煙（`assistDust` 倍）を出す。`MAX_TRACERS` を超える分は描かない。音は `enemyGun`。

## 値

`YARD_TUNE` in src/data/fortress.ts。

| 名前                | 値       | 単位・意味                            |
| ------------------- | -------- | ------------------------------------- |
| `gate`              | (0, −68) | m。援護の曳光が出る所（海側の門の上） |
| `gateY`             | 3        | m。その高さ                           |
| `assistEvery`       | 12       | s。寄らなかったときの1機から次まで    |
| `assistEveryDepot`  | 8        | s。弾薬庫を壊したときの間隔           |
| `assistTracerSpeed` | 80       | m/s。曳光の速さ                       |
| `assistDust`        | 1        | 倒れた敵の砂煙の倍率                  |
| `waveGapSec`        | 6        | s。`yard-1` から `yard-2` まで        |
