# 殴り

弾を使わない近接の一撃。M1 では弾を補給しないので、撃ち切っても詰まないようにする。

- 値は `MELEE_TUNE`（`src/data/melee.ts`。すべて仮）に置き、`#view-map` の調整パネルで触れる。当たる種類ごとの倍率は同じファイルの `MELEE_DAMAGE_MUL`。
- 定義と当たりを取るのは `logic/melee.ts`、ゲームへの組み込みは `src/logic/game.ts` の `step`・`meleeStrike`。

| 名前            | 値   | 単位・意味                                                                    |
| --------------- | ---- | ----------------------------------------------------------------------------- |
| `damage`        | 40   | 1発の威力。種類ごとの倍率を掛ける                                             |
| `range`         | 6    | m。扇の半径。物と目標は中心ではなく当たりの箱の最近点から測る                 |
| `halfArcDeg`    | 40   | 度。機体の前から左右へこの角度までが扇                                        |
| `interval`      | 0.8  | s。次の一撃までの待ち                                                         |
| `windupSec`     | 0.12 | s。腕を振りかぶる時間                                                         |
| `swingSec`      | 0.2  | s。腕を振り抜く時間                                                           |
| `returnSec`     | 0.18 | s。振り抜いたあと腕が戻る時間                                                 |
| `hitShare`      | 0.45 | 振り抜きのどこで当たるか（0 が振り抜きの始め、1 が終わり）                    |
| `lungeSec`      | 0.25 | s。踏み込みにかける時間                                                       |
| `lungeDistance` | 5    | m。何かに当たったときの踏み込み（最大）                                       |
| `missDistance`  | 1.5  | m。空振りの短い踏み込み                                                       |
| `hitStop`       | 0.08 | s。当たったときのヒットストップ                                               |
| `hitShake`      | 0.35 | m。当たったときのカメラの揺れ                                                 |
| `contactGap`    | 0.05 | m。当たりの点を相手の面から機体側へずらす量（火花が面の中に埋もれないように） |
| `sparkCount`    | 8    | 個。当たったときの火花                                                        |
| `sparkSpeed`    | 5    | m/s。火花の速さ                                                               |
| `sparkLife`     | 0.18 | s。火花の寿命                                                                 |
| `sparkGravity`  | -4   | m/s²。火花の落下                                                              |

| 当たる種類                 | `MELEE_DAMAGE_MUL` | 体力           | 一撃の数（仮）                       |
| -------------------------- | ------------------ | -------------- | ------------------------------------ |
| 突撃 `assault`             | 1                  | 20             | 1                                    |
| 射撃 `grunt`               | 1                  | 40             | 1                                    |
| 重装 `heavy`               | 0.6                | 120            | 5                                    |
| 機銃座 `emplacement`       | 0.375              | 140            | 10                                   |
| 中ボス `warden`            | 0.0625             | 400            | 160                                  |
| トーチカ `pillbox`         | 0                  | 100            | 壊せない（制圧だけ。壊せるのは爆薬） |
| 集積所 `depot`             | 0.15625            | 60             | 10                                   |
| 砲台の主砲 `gun`           | 0.0625             | 200            | 80                                   |
| 要塞の機関砲 `fortressGun` | 0.0625             | 300            | 120                                  |
| 火薬庫 `magazine`          | 0                  | 80             | 壊せない（壊せるのは爆薬）           |
| 地雷 `mine`                | 0.625              | 10             | 1（殴った機体はその爆風を受けない）  |
| 壊せる物 `prop`            | 0.15625            | 物の `PROP_HP` | 物による                             |

- 入力と時刻: `GameInput.melee`（キー Q。タッチは `#btnMelee`）。押している間、`game.melee.wait` を毎フレーム `span`（節目の溜めの間は `dt × slow.scale`）だけ減らし、0 以下で `beginMelee` が一撃を始める。
  - 一撃は振りかぶり（`windupSec`）→ 振り抜き（`swingSec`）→ 戻り（`returnSec`）の順に進み、当たりは振り抜きの途中、`windupSec + swingSec * hitShare`（`meleeHitSec()`）のフレーム。
  - 押しっぱなしでも `interval` より速くは出ない。F の長押しで爆薬を仕掛けている間は殴らない（`step` が `held` から `melee` も外す）。
- 当たる相手: 機体の前の扇（`range` 以内、`halfArcDeg` 以内）にいて、生きている敵（量産機の3種・機銃座・中ボス）・生きている目標（`pillbox`・`depot`・`gun`・`magazine`）・残っている地雷・壊せる物のうち一番近いもの。
  - 距離と扇の向きは、物と目標では中心ではなく当たりの箱の最近点（機体に近い面）で見るので、大きな目標にも面の前から届く。
  - 機体の胸から当たりの点までの線が物か立っている目標に遮られている相手には当たらず、隠れている守備兵（`post` があり `holdOut` でない敵）は候補から外れる。
  - `MELEE_DAMAGE_MUL` の倍率を掛けたダメージを、弾と同じ関数（`damageEnemy`・`damageTarget`・`damageMine`・`damageProp`）で与えるので、0 になったときの `enemyDown`・`destroyed`・`mineBlast`・`propDestroyed` と台本への知らせは弾と同じ流れ。
  - トーチカは弾と同じで体力を減らさず、砲口を `suppressPillbox` で制圧するだけ（初めて当たったときの無線も弾と同じ。壊せるのは爆薬だけ）。弾薬庫も弾と同じで体力を減らさない（壊せるのは爆破点の爆薬だけ）。
  - 中ボスは殴りの倍率が `MELEE_DAMAGE_MUL.warden` で、正面・背中の装甲の倍率は殴りには掛けない。目標の正面の決まりはこのとおり。
- 踏み込み: 一撃が当たったフレームに `game.melee.lunge` を作り、機体の向きへ `lungeDistance`（空振りは `missDistance`）だけ `lungeSec` かけて進む。
  - `stepMeleeLunge` が 1/120 秒より細かい刻みで動かし、`pushOutCircle` で物と目標の四角から押し出すので、薄い壁を抜けない。踏み込みも `span` で進む。
  - マップの端は `step` の機体と同じく `stepBounds`（艇のランプの幅だけ前の縁を越える）と半径を残して止める。
- 出来事 `melee`（`hit`・位置・`enemy`・`target`・`prop`）: 当たったら当たった物の近い面、空振りなら機体の前の空間の位置。`enemy` は敵の id、`target` は目標の id、`prop` は壊せる物の `map.props` での番号。
  - `src/view/play.ts` が当たりの位置に火花（`MELEE_SPARK_COLOR`）を出し、`feelMelee` が揺れとヒットストップ（`MELEE_TUNE.hitStop`）を足す。音は `src/view/sound.ts` が `hit` で `meleeHit`、空振りで `meleeMiss` を鳴らす。
- モーション: 一撃の時計は `game.melee.blow.t`（`meleeBlowSec()` まで残す）。`view/mechDrive.ts` が `MotionInput.meleeT` に渡し、`view/mechMotion.ts` が同じ時計から振りかぶり・振り抜き・戻りを作る。
  - 出撃の機体は試作（`buildProtoMech`）なので、`view/mechProtoModel.ts` の `poseProto` が動かす。
  - 大砲を持つ右腕は狙いを保ち、空いた左腕（`shoulderL`・`elbowL`）を引き（`punchBack`）、振り抜きで前へ突き出し（`punchReach`）、胴を振りかぶりで逆へひねって振り抜きで戻し（`punchTwist`）、前へ傾け（`punchLean`）、当たりで沈める（`punchDip`、`dipDepth` に着地の沈みと足す）。すべて仮の値。
  - 箱の案の機体（`view/mechModel.ts`）は出撃で使われないので、殴りの腕は持たない。`#view-mech` の「殴る」（キー Q）で試作の腕の動きを見られる。
- 状態: `game.melee`（`wait`・`lunge`・`blow`）はチェックポイントと中断に残す。チェックポイントからのやり直し（`retryFromCheckpoint`）では `newMelee()` に戻すので、待ちと踏み込みと途中の一撃は持ち越さない。
