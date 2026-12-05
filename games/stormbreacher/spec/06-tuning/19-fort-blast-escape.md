# 要塞の爆破と脱出

中ボスの `wardenDown` のあと、要塞の陸側の壁（`fort-bomb`）に自機が爆薬を仕掛けられる。3 秒の短い導火線が HUD に出て、0 で要塞が爆発して陸側の壁が崩れ、野へ出る道が開く。中にいる自機・歩兵・味方機は傷を受けず、逃げる動きも要らない。爆発で壁が低い残骸になり、海側の壁の上の機関砲も壊れ、カットシーンのあと目標が「超重砲を止めろ」に変わって cp3 が立つ。値はどれも仮で、`#view-breach` の調整パネルで決める。

定義は `FORT_BLAST_TUNE` in src/data/fortress.ts、仕掛けと導火線は既存の `stepCharge`・`stepBlasts`（6章「爆破点と爆薬」）、爆破の処理と壁の崩れは `fortressBlast` in src/logic/game.ts、描き方は `syncWorld` in src/view/world.ts と `drawPlay` in src/view/play.ts、台本は `fortress-bomb`・`fortress-down`（8章）。

| 名前      | 値  | 単位・意味                                           |
| --------- | --- | ---------------------------------------------------- |
| `fuseSec` | 3   | s。仕掛けてから爆発まで（`fort-bomb` の `fuse`。仮） |

## 仕掛ける（SB-1860）

- 爆破点は `MapDef.blasts` の `fort-bomb`（`line: null`・x 0・z −119.5（陸側の壁の中庭側の面 z −122 から 2.5m 手前。壁と扉の厚みの外に立てる）・`fuse: FORT_BLAST_TUNE.fuseSec`・`after: 'wardenDown'`）。中ボスが倒れて台本が `wardenDown` を受けるまでは仕掛けられない。
- 長押しは 1500 の `CHARGE_TUNE.holdSec`（1.5 秒）を使い、HUD の「使う」も同じ。`BlastPlace.fuse` を省略した点は `CHARGE_TUNE.fuse`（3 秒）。
- `newBlasts` は `BlastState.fuse` に写し、`stepCharge` は `ChargeState` に `left` と `total` を同じ値で積む。3 秒の導火線は HUD の `hud.charge`（「爆破まで」＋残り秒と棒）に出る。カットシーンの間は `stepBlasts` を数えない。

## 陸側の扉

- 陸側の門（x 0, z −125、幅 12m）に `fortWall` を1枚置き、`collapse: true` を付ける。`wardenDown` では開かず、爆発で外れる。爆発のあとは自機・歩兵・味方機とも、崩れた陸側の門から野へ出る。
- 陸側の壁と左右の壁（既存の `fortWall` 14枚）にも `collapse: true` を付け、`breakable` は付けない（弾では壊れない）。海側の壁（z −71）の6枚は `collapse` を付けず、爆発のあとも立つ（機関砲が載っている）。

## 爆発（SB-2307）

`stepBlasts` が `fort-bomb` の `blast` を返したフレームで、`fortressBlast` が次を行う。

- (1) 要塞の範囲（|x| ≤ 36、z −128〜−74）の `collapse` の物の添字を `game.brokenProps` に集め、`rects`・`propBoxes`・`propRefs` から箱の番号の大きい順に抜く（二重に入れない）。海側の壁（z −71）は範囲の外なので残る（`collapse` も付けていない）。
- (2) `fortress-gun` を 0 にし、`damaged` と同じ道で `destroyed` を出す（`damageTarget`）。
- (3) `sendToScript({ kind: 'fortressDown' })` を必ず送る（機関砲を先に壊していても送る）。
- `openBlastHole` は `line: null` なので何も開かない。出来事 `blast`（`hit` は 9m の値で、この点では使わない）は1回だけ出る。自機・歩兵・味方機のどれにもダメージを与えない。

## 壁の崩れ

- `GameModel.brokenProps`（`map.props` の添字）が正で、`syncWorld` が `world.broken` と合わせて一度だけ `breakPropSlot` で低く暗い残骸にする（`propDestroyed` は出さない。砂煙と音を大量に出さないため）。
- `view/outdoor.ts` の `slots` は `breakable` と `collapse` の物に作る。チェックポイントや中断から戻した、すでに崩れた壁も最初のフレームから低い。

## 台本（8章）

- `wardenDown` で `fortress-bomb`（目標 `bomb-fortress`・無線 `m1.bomb-armed`）、`fortressDown` で `fortress-down`（旗 `fortress-down`・カットシーン `fortress-blast`・`checkpoint cp3`・目標 `silence-battery`・`spawn battery`）。
- `fortress-out` は無線 `m1.get-out` だけ。cp3 のコピーは `cutscene` を null にして保存し、戻しても `fortress-blast` を再生しない。

## カットシーン `fortress-blast`

10 秒（8章「カットシーンの演出」）。

- カメラのキーはすべて `rel: true`（機体の x・z からの差）。0 秒は海側の門の外から要塞、3 秒は奥の砲座、4 秒で海（機体の z から +178 = z 120）へ切り、4.02 秒で同じ姿勢を保って飛びにしない。
- 7 秒は海の艇（z 180・184）を見て、10 秒は機体の後ろの三人称の姿勢（x +2.15・y 4.4・z +8.6、look は x +2.15・y 2.9・z 0）。本体は見下ろしなので、最後のキーと本体カメラの 0.5m 比較はしない（`landing` のテストだけ）。
- 出来事は 0.2〜2.8 秒に壁の数か所の `burst`、2.5 秒に海の艇の `sink`、6 秒に仮の超重砲の `burst`（x 0, z −265）と海の `sink`。文は `cutscene.blast.fall`・`cutscene.blast.gun`。

## 見た目

- `drawPlay` は `game.script.fortressDown` の立ち上がりで、要塞の壁の数か所に `blast('large', ...)` を出す（1回だけ。すでに崩れた状態で始めた出撃は出さない）。`wardenDown` の扉の爆発は出さない（扉は爆発まで残る）。

## 超重砲

- 超重砲の模型は作らない。カットシーンの `burst` と海の `sink` で表し、L8 が模型に差し替える。
