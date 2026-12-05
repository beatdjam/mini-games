# 野1の死守と援軍（SB-2361）

区画 `field1` が確保されたフレーム（出来事 `sectorSecured`、`sector: 'field1'`）に、1回の出撃で1回だけ起きる（チェックポイントから戻して再び起きたら、もう一度起きてよい）。

field1 のふつうの反撃は出さず（`counterLeft` を 0 にし、`sectorCounter` も出さない）、`HOLD_TUNE.holdSec` のあいだ `HOLD_TUNE.every` ごとに歩兵型の敵を1体ずつ出す（`grunt`、`HOLD_TUNE.assaultShare` の割合で `assault`。波の名前 `hold`。`TRICKLE_TUNE.maxAlive` を上限にし、達したら待つ）。

出す点は、`field1.holdZ` の陸側 `HOLD_TUNE.frontBack` から `HOLD_TUNE.frontDepth` の前の帯と、マップの左右の端から `HOLD_TUNE.sideInset` 内側の `HOLD_TUNE.sideWidth` の帯を、前・左・右の順に交互に選び、`counterPointAhead` と同じ規則（`pointAhead`）で自機の背中側・要塞の壁の向こう・要塞の両脇に出さない。

`lastStand.left` が残るあいだ戦線の湧き続けは `paused` と同じく止める。始まりに無線 `m1.hold-start`（ja「援軍が来るまで持ちこたえろ！」／en「Hold out until the relief comes!」、重さ `high`）を積み、残りが `HOLD_TUNE.almostSec` になったら `m1.hold-almost`（ja「あと少しだ！」／en「Just a little longer!」、`high`）を積む。死守のあいだ HUD の目的の行は `obj.hold`（ja「持ちこたえろ（援軍まで 0:32）」／en「Hold out (relief in 0:32)」）で、残り秒を数える。

残り秒が尽きたフレームに、予備兵力から `HOLD_TUNE.reliefWave` の波を出し、`lastStand.surge` が残る `HOLD_TUNE.surgeSec` のあいだ歩兵の歩く速さと味方機の走る速さに `HOLD_TUNE.surgeMul` を掛け、無線 `m1.relief`（ja「援軍到着！押し返せ！」／en「Relief has arrived! Push them back!」、`high`）と見出し `m1.breach`（「突破」）を出す。

field1 はそのフレームにふつうの安定の流れで `stable` になり、前線は `field2` へ進む（残っている敵は消さない）。

`lastStand`（`left`・`every`・`surge`・`at`・`almost`・`started`・`spawned`）を `GameModel` に持ち、`started` で再び起きないようにする。`stepSectors` は `holding` のあいだ field1 を安定にしない。中断に保存するので `SUSPEND_VERSION`（src/logic/suspend.ts）を上げる。

値は `HOLD_TUNE`（src/data/sectors.ts。すべて仮）。

| 名前 | 値 | 単位・意味 |
| ---- | -- | ---------- |
| `holdSec` | 35 | 秒。持ちこたえる長さ |
| `every` | 0.45 | 秒。死守の波の間隔 |
| `assaultShare` | 0.25 | 割合。`assault` の割合 |
| `frontBack` | 12 | m。`field1.holdZ` の陸側から前の帯まで |
| `frontDepth` | 10 | m。前の帯の奥行き |
| `frontSpread` | 60 | m。前の帯の x の広がりの半分 |
| `sideInset` | 6 | m。マップの左右の端から内側 |
| `sideWidth` | 14 | m。左右の端の帯の幅 |
| `reliefWave` | 24 | 人。予備兵力から出す援軍（足りなければ残りだけ） |
| `surgeSec` | 8 | 秒。歩兵と味方機が速く走る長さ |
| `surgeMul` | 1.8 | 倍。そのあいだの速さ |
| `almostSec` | 15 | 秒。「あと少しだ！」を出す残り |

連続して出す上限は `TRICKLE_TUNE.maxAlive`。
