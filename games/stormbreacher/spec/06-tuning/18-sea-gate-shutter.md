# 海側の門のシャッター

SB-2300。要塞の海側の門（x 0、幅 12m）は、海側の壁の上の機関砲 `fortress-gun` を倒すまでシャッターで閉じる。区画 `gate` は機関砲を倒すまで確保にならないので、閉じた門が中庭への抜け道を塞ぐ。機関砲が倒れると板が巻き上がり、待っていた歩兵と味方機と一緒に中庭へなだれ込む。値はどれも仮で、`GATE_SHUTTER`（`src/data/fortress.ts`）に置く。

| 名前        | 値                                     | 単位・意味                          |
| ----------- | -------------------------------------- | ----------------------------------- |
| `x`         | 0                                      | m。門の中心                         |
| `z`         | `FORTRESS_TUNE.seaWallZ`（-71）        | m。壁の厚みの中の門の中心           |
| `w`         | `FORTRESS_TUNE.seaGate`（12）          | m。板の幅（門の幅）                 |
| `h`         | `FORTRESS_TUNE.wallH`（12）            | m。板の高さ（壁の高さ）             |
| `d`         | 1.5                                    | m。板の厚さ（仮。壁の 6m より薄い） |
| `opensWhen` | `['fortress-gun']`                     | この目標が全部倒れたら開く          |
| `openSec`   | `FORTRESS_SHUTTER_TUNE.openSec`（0.9） | s。巻き上がる秒数（巣の板と同じ値） |

- 閉じている間: `game.rects` に門をふさぐ矩形（幅・厚さ・高さ、`top` は壁の高さ）が入り、自機・敵・歩兵を壁と同じに止める。弾は `flyBullet` が同じ大きさの箱で止める（自機の弾も敵の弾も。中庭の敵が閉じた門越しに撃てない）。`syncGate` in `src/logic/game.ts` が機関砲の体力から開閉を決め、全部倒れたフレームに矩形を `rects` から抜いて出来事 `gateOpen` を1回出す。`stepNav` は矩形の数が変わると敵の経路の格子を作り直すので、開くと敵も門を通れる。門はマップの物ではないので `mapCheck` の歩行判定は今までどおり（開いた後の道は既存の門の開口と同じ）。
- 台本: cue `gate-open`（trigger `destroyed fortress-gun`）が無線 `m1.gate-open`（ja「門が開いた！なだれ込め！」、en「The gate is open! Pour in!」）と、味方機3機の `allyMove`（`yard-run-1`〜`yard-run-3`）を出す。`fortress-gate` の cue からは `allyMove` を外した（味方機は当たりを持たず、閉じたシャッターを素通りしてしまうため）。`fortress-gate` の cp2・目的・無線・`fortress-drop` はそのまま。
- 見た目: 門の幅・壁の高さの板を `shutterPlateGeometry`・`shutterHousingGeometry`（`src/view/shutterModel.ts`）で作り、`World.gate` に置く。閉じている間は門に立ち、開くと `rollPlate` が巣の板と同じ秒数で巻き上げる。新しいモデルは作らない。
- 要塞の爆破・中断: 開いたかどうかは `fortress-gun` の体力から決まり、追加の状態を持たない。`fortressBlast` は機関砲を壊すので、そのときも開く（先に倒れていればもう開いている）。中断・チェックポイントは `rects` をそのまま持ち、`restoreSuspend`・`retryFromCheckpoint` が `syncGate` で体力から作り直す。門の矩形が無い古い保存は、機関砲が立っていれば閉じた矩形を足す。`SUSPEND_VERSION` は上げない。
- 歩兵: `CROWD_GATES` の門は今の形のまま。区画 `gate` を確保するまで歩兵は海側で待つので、閉じたシャッターへ向かう経路は無い。
- テスト: `test/integration/fortress.test.ts`（門の矩形・自機の通行・`gateOpen`・敵の経路の作り直し・爆破・中断）、`test/integration/allies.test.ts`（門の区域だけでは味方機が動かず、機関砲を倒すと `yard-run` へ）、`test/integration/m1.test.ts`（cue `gate-open`）、`test/integration/script-game.test.ts`（台本の通し）。

