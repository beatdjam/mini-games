# 爆破点と爆薬

ハリネズミの線の海側に爆破点を置き、そこへ来た遊ぶ人が F を長押しして爆薬を仕掛け、離れて爆破する（SB-1500・SB-1510）。2本の線は切れ目が無く、爆破点のどれかを爆破すると線に「穴の半幅 × 半奥行き」の四角い穴が開く。値はどれも仮で、`#view-breach` の調整パネルで決める。

定義は `CHARGE_TUNE` in src/data/charge.ts、動きは `nearBlast`・`stepCharge`・`stepBlasts`・`blastPropIndexes`・`openBreach`・`newBlasts` in src/logic/blasts.ts（`GameModel` を import しない純粋な関数）。本体とのつなぎは `step` in src/logic/game.ts、見た目は `buildBlastView`・`drawBlasts`・`removeBlastView` in src/view/blasts.ts、色は `BLAST_POINT_COLOR`・`CHARGE_COLOR` in src/data/colors.ts。乱数は使わない。

## 値

| 名前            | 値  | 単位・意味                                                       |
| --------------- | --- | ---------------------------------------------------------------- |
| `holdSec`       | 1.5 | s。F を押し続けて爆薬が付くまで                                  |
| `reach`         | 5   | m。機体の中心から爆破点まで。これ以内で F を押すと長押しが始まる |
| `fuse`          | 3   | s。仕掛けてから爆破まで                                          |
| `blastRadius`   | 9   | m。この中の機体が爆風で装甲を削られる                            |
| `damage`        | 40  | 爆風で減る装甲（仮）                                             |
| `holeHalfWidth` | 4   | m。爆破で開く穴の、点の x からの半幅                             |
| `holeHalfDepth` | 10  | m。同じく線の中心 z からの半奥行き                               |

点ごとに変えられる値:

| 名前                          | 値  | 単位・意味                  |
| ----------------------------- | --- | --------------------------- |
| `magazine-charge` の `holdSec` | 9   | s。この点の仕掛けの長さ     |
| `fort-bomb` の `fuse`          | 3   | s。この点の導火線           |

## 爆破点

- `MapDef.blasts`（省略できる）に `BlastPlace`（`id`・`line`・`x`・`z`・`target?`・`fuse?`・`holdSec?`・`keepHold?`・`after?`）を並べる。`line` はその防御線の中心の z（線に属さない点は null。トーチカ用と要塞用）、`x`・`z` は地面の位置（m）。
- `fuse?` はその点の導火線（秒、省略は `CHARGE_TUNE.fuse`）。`holdSec?` はその点の仕掛けの長さ（秒、省略は `CHARGE_TUNE.holdSec`）。`keepHold?` は離れても進みを残す点（弾薬庫の点）。
- `after?` は、その出来事が台本に届くまで仕掛けられない点につける（`'wardenDown'` だけ。要塞の `fort-bomb` が付ける）。仕掛けられない間は、`targetStands` が false を返すので、輪も光も「使う」の表示も出ない。
- `+z` が海で、点は線の最も海側の列の海側の面から 2m 前（ハリネズミの大きさ 3m×scale から計算する）。
- 手書きの `M1B_HAND` は2本の線に2か所ずつ、計4か所（`l1-a`・`l1-b`・`l2-a`・`l2-b`。x は線1 −55・40、線2 −10・50）。線2の近い点 `l2-a` は機銃座の射線の真ん中、遠い点 `l2-b` は残骸の陰で射線の外れ。
- `newGame` が `newBlasts(map)` で `game.blasts`（`BlastState`: `id`・`line`・`x`・`z`・`fuse`・`holdSec`・`keepHold`・`blasted`）にする。
- テストは `test/unit/mapCheck.test.ts`。

## トーチカの爆破点（SB-1540）

- `line` が null で、`target` に壊すトーチカの id を持つ点。線の穴は開かない（`blastPropIndexes` は何も返さない）。
- 爆薬が切れると `step` が `blastTarget` で id を引き、その目標が生きていれば `damageTarget(game, target, PILLBOX_BLAST.damage)` を呼ぶ（同じフレームに `destroyed` と台本への `destroyed`）。
- `nearBlast` は、`target` の目標が無いか `hp <= 0` の点を候補から外す。見た目は線の点と同じ輪で、目標が壊れている点は描かない。

## 仕掛ける

- `GameInput.use`（F。省略できる）を押している間は、`stepMech` と `stepWeapon` へ `fire: false`・`sub: false` を渡すので撃たない。`stepCharge` は、`use` が真・機体が `grounded` かつ `y === 0`・`nearBlast` がある間だけ `plant.hold` を `dt` ずつ増やす。
- 点の `holdSec` に達すると `game.charges` に `{ blast, left: near.fuse, total: near.fuse }` を足し、出来事 `planted`（`id`・`x`・`z`）を残す。
- `use` を離す・空中・`reach` の外・候補が消えると `hold` は 0 に戻る。ただし `keepHold` の点（弾薬庫）は、そのときの進みを `GameModel.plantHolds[id]` に残し、戻って `use` を押すと続きから数える（別の点に移ったときも残す）。撃たれたこと（`damaged`）では戻さない。
- `game.plant` は長押しの途中（`blast`・`hold`）で、`plantHolds` とともにチェックポイントと中断に残る。爆破済みの点は `nearBlast` が返さないので、仕掛け直せない。
- テストは `test/integration/blasts.test.ts`。

## 爆発と穴

- `stepBlasts` が各 `left` を `dt` ずつ減らし、0 以下になった爆薬を `charges` から抜いて、その爆破点と `hit`（機体の足元が `blastRadius` 以内か）を返す。
- `step` はまだ `blasted` でない点なら、`blastPropIndexes(map, blast)` の返す `map.props` の添字の物を `rects`・`propBoxes`・`propRefs` から抜く（箱の番号の大きい順に `splice`。階段・坂は1つの四角に箱を積むので、四角の番号は `rectIndexOfBox` と同じ考え方で先に引く）。
- `blastPropIndexes` は `kind === 'hedgehog'` で `|x - blast.x| <= holeHalfWidth` かつ `|z - blast.line| <= holeHalfDepth` の物の添字を返す。線に属さない点（`line` が null）は何も抜かない。抜いた物について `propDestroyed` は出さない。
- 出来事 `blast`（`id`・`x`・`z`・`hit`）を残し、`blasted` を true にし、`hit` なら `damageMech(game, CHARGE_TUNE.damage, x - mech.x, z - mech.z)` を呼ぶ（`damaged` の向きは機体から爆破点へ）。
- `map` 自体は閉じた線のままで、`openBreach(map, ids)` はテストと確認用に穴を開けた写しを返す。
- テストは `test/unit/blasts.test.ts`。

## 見た目

- 爆破点の地面の輪 `sb-blast-points`、仕掛けた爆薬の箱 `sb-charges`、爆風の範囲の輪 `sb-charge-warns` を、`InstancedMesh` 3つで描く。
- `sb-blast-points` は爆破済みでなく、仕掛けていない点だけ出す。カットシーンの間は出さない。最大は `MAX_BLAST_RINGS` = 12。
- `sb-charges` は導火線の残りに合わせて点滅する。
- `sb-charge-warns` は半径 `CHARGE_TUNE.blastRadius` で、迫撃砲の予告の輪と同じ赤い細い帯（`SHELL_WARN_COLOR` → `SHELL_LAND_COLOR`）にする。導火線の残り（`left / total`）が減るほど点滅を速く、明るくする。傷を与えない要塞の `fort-bomb` には出さない。
- 輪は仕掛けの進みを示す。進みが 0 なら普通の大きさ、進むほど 0.55 倍まで縮む。`keepHold` の点は離れていても `plantHolds` の進みで縮んだ輪が残る。
- 1フレームに新しい mesh・geometry・material は作らない。`clearPlay` が片付ける。
- 爆破で開いた物は、`syncWorld`（`src/view/world.ts`）が `game.blasts` の `blasted` を見て、その爆破点の物の copy を `breakPropSlot` で低く暗い姿にする（中断・チェックポイントから戻ったときも、開いた線で描く）。
- 出来事 `planted` は小さな砂ぼこり、`blast` は爆発（`spawnBoom('large', ...)` と揺れ・白み）にする。線を開く `breach` の閃光の半径も `CHARGE_TUNE.blastRadius` に合わせ、見えている所と当たる所をそろえる。
- テストは `test/e2e/props.test.ts`。

## 爆破点の光の目印（SB-2022）

- 柱 `sb-blast-pillars` と菱形 `sb-blast-diamonds` を、`blastMarks`（`src/logic/blastMarks.ts`）が選んだ点にだけ出す。値は仮で `MARKER_TUNE` in `src/data/marker.ts`。

| 名前               | 値                | 単位・意味                               |
| ------------------ | ----------------- | ---------------------------------------- |
| `pillarHeight`     | 3.5               | m。柱の高さ                              |
| `pillarBaseRadius` | 0.22              | m。柱の根元の半径（上はその半分）        |
| `diamondSize`      | 0.8               | m。菱形の真ん中から角まで                |
| `diamondLift`      | 6                 | m。菱形の真ん中の地面からの高さ          |
| `brightness`       | 0.55              | 点の色をどの割合で出すか                 |
| `fadeStart`        | 15                | m。この距離から光を小さくする            |
| `fadeEnd`          | `CHARGE_TUNE.reach` | m。この距離で光を消す                    |

- 出す条件: (1) カットシーンの間は地面の輪も光も出さない。
- (2) トーチカの点は、そのトーチカが一度でも撃たれてから（`PillboxState.shot`。`suppressPillbox` が立てる）。中断に保存し、形を変えたら `SUSPEND_VERSION`（src/logic/suspend.ts）を上げる。
- 線の点はトーチカの撃ちが無いので最初から出す。同じ線の別の点がもう爆破されていれば、その線の点は出さない。
- (3) 機体が `fadeStart` より近づくと光を小さくしていき、`fadeEnd` の中では消す（地面の輪と「F 長押し」の促しだけが残る）。
- レーダーのトーチカの爆破点の印も、撃たれてからにする。
- 出し方は3つで、URL の `?marker=` と `#view-breach` の調整パネル（`MARKER_TUNE.mode`）で切り替える。
  - `dim` は条件を満たす点すべてに控えめな光。
  - `map` は画面の中に光を出さず小さな地図の印だけ。
  - `next`（既定、仮）は光を1つだけ（撃たれて立っているトーチカのうち機体に近いほうの、近い点。線の点を含め一番近いもの）で、トーチカが壊れると次へ移る。
- `shots/marker-tone.shots.ts` が3つの出し方を同じ場所から撮る。

## 音と HUD

- 音: 出来事 `planted` は `charge`、`blast` は `explosionLarge`（10章）。
- HUD: 6章の `HUD_TUNE` の `use`・`charge`。テストは `test/integration/hud.test.ts`。

## 確認用の入口 `#view-breach`

- 手書きマップの線1を `buildWorld` で描き、機体を (40, 150) に置く。
- 右上の調整パネルが `CHARGE_TUNE` と `FORT_BLAST_TUNE`（要塞の爆薬の導火線）を書き換え、「仕掛ける」「爆破」「戻す」「この線を爆破で開く」「閉じた線に戻す」と、`FORT_BLAST_TUNE` の「要塞に仕掛ける」「導火線を進める」「爆発」でその場で試せる。
- `window.sbBreachReport()` が機体・爆破点・爆薬・崩れた物の数・`fortressDown`・`?stats` の数字を JSON の文字列で返す。
