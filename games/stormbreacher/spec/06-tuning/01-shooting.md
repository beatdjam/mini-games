# 射撃

## 武器の表

武器は表 `data/weapons.ts` の `WEAPONS`（`Record<WeaponId, WeaponDef>`）に置く。熱は持たない。主砲は弾数なしで撃ち放題にする。

- `WeaponDef` の `unlimited: true` の武器は、弾を減らさずに撃てる。`ammo` の値は残す（中断セーブとチェックポイントの形を変えないため、`SUSPEND_VERSION`（src/logic/suspend.ts）は上げない）。

| 武器                                | `damage` | `range` | `speed` | `interval` | `ammo` | `unlimited` |
| ----------------------------------- | -------- | ------- | ------- | ---------- | ------ | ----------- |
| メイン `autocannon`（連射の機関砲） | 10       | 120 m   | 400 m/s | 0.125 s    | 400    | true        |
| サブ `heavyGun`（単発で重い砲）     | 60       | 180 m   | 250 m/s | 1.2 s      | 12     | -           |

## M1 の組み合わせ

M1 は組み替え無しの1組（`M1_LOADOUT`）で、出撃ごとに `ammo` の弾を積み、撃ち切ると撃てない。ただし `unlimited` の武器（主砲の `autocannon`）は弾を減らさず、撃ち放題。

- 撃つ間隔は `logic/weapons.ts` の `stepWeapon` が決め、`wait` の残りを次のフレームへ持ち越すので、フレームの長さで連射の速さは変わらない。

## 本体の射撃

本体の射撃は、速さのある弾を飛ばす（`shoot`・`flyBullet` in `src/logic/game.ts`）。

- 撃つ: 1発ごとに、弾の出る所（`muzzleOf` in `src/logic/game.ts`。機体の中心から右へ `muzzleSide`・前へ `muzzleForward`、高さは足元から `chestHeight`）から `spreadDir(fcs.shotDir, spreadFor(fcs.shotDist, FCS_QUARTER), stream('shots'))` の向きへ弾 `Bullet` を出す。
  - `Bullet` は `weapon`・位置・向き `dx dy dz`（長さ1）・射程の残り `left` を持つ（`frame` も `aimAt` も無い入力は、散らしも `FCS_TUNE.soft` で測る）。
  - 散らしは照準の点までの距離で小さくなる（`spreadFor`）。出来事 `shot`（位置・向き・`weapon`）を残す。
- 狙い: `step` は、入力の `aim`（画面の狙いの線。無いときは胸から `aimAt` へ、無ければ機体の向きへ水平な線）と、生きている目標（`fcsTargets`。id は `game.targets` の番号、中心は箱の真ん中）で `stepFcs(game.fcs, 'soft', FCS_QUARTER, …)` を回す。
  - `frame` も `aimAt` も無い入力は `FCS_TUNE.soft` を使う。吸着の円錐（`FCS_QUARTER.cone`）の中の目標へ狙いが寄り、その目標の id が `game.aimTarget` になる（無ければ null）。
  - 爆薬でしか壊せない目標（`TARGET_CHARGE_ONLY` in `src/data/props.ts` が true の `pillbox`）は `fcsTargets` が `lockable: false` で渡し、`circleTargets` が候補にも円の中の目標（`inCone`）にも入れない。
    - そのため、トーチカだけが円の中にいても `aimTarget` は null で、ロック枠も体力のバーも出ない。弾はそのまま当たる（手で照準を合わせて撃てば制圧は効く）。
  - 旗で開くシャッターの奥にいる目標（起動の前の要塞の機関砲。`armoured`）も同じく `lockable: false` で、シャッターが開くと候補に戻る。
  - 照準の点（`manualDir`）と、陰になる相手を隠す壁には、トーチカも数える。
  - 本体と広場は、線ではなくカーソルが指す地面の点 `aimAt`（`aimPointOf` in `src/view/play.ts`）を渡す。
    - `aimPointOf` は画面の座標から、揺れを足す前の `view.quarter.pose` と、最後に描いた画角（`view.quarter.fov`。ブースト中は `feel` の分だけ広い）・画面の縦横比で、機体の足元の高さ `mech.y` の水平面との交点として出す。
    - `step` はそこから胸への水平な線を作り、機体もその点へ向く。
- 近距離の狙い: `soft` が寄せている相手が `FCS_QUARTER.nearRange` 以内なら、`FCS_QUARTER.pull` の寄せを待たず、弾の出る所から相手の箱へ入る点へ直接向ける。
  - 入る点は、弾の出る所から見た箱の一番近い点から、中心へ 1/4 進んだ所（`insideAim` in `src/logic/fcs.ts`）。近くで機体を回しながら撃っても、銃口が的を置いていかない。
  - 散らしも距離で小さくなり、`spreadFor` が 0m で `nearSpread` 倍、`nearRange` で `spread` そのものにする。
- 照準の点: ソフトロックが寄せている相手がいないとき、弾は照準の点へ向かう。照準の点は、照準の線（本体と広場では胸から `aimAt` への水平な線）が最初に当たる点。
  - 当たる先は、物の箱（`game.propBoxes`）・壊れていない目標の箱・生きている敵の箱・地面（y = 0。本体と広場の水平な線は地面に当たらない）。`FCS_QUARTER.range` の内に当たらなければ、線を `range` 延ばした点。
  - 線の上で、弾の出る所より手前の当たりは数えない。
  - 弾は照準の線より右の腕の先から出るので、照準の点へ向けないと近くの壁で照準から横にそれる。
  - `manualDir` in `src/logic/fcs.ts`。`fcs.ts` はゲームの表を読まないため、物と敵と地面を `stepFcs` の引数 `world`（`FcsWorld`）で受ける。`world` が無いときは的の箱だけを見る。
  - 寄せている間は、寄せた向きのまま。
- 進む: 1フレームに min(`speed` × dt, `left`) m 進む。
  - その区間で、生きている目標の箱・物の箱（坂は面に沿った段の箱。`rectBoxes`）・地面（y = 0。下向きの弾だけ）のうち一番手前で止まる。
  - 止まった所で出来事 `hit` を残して弾を外す。
  - `hit` は位置・`weapon`・`target`（目標の id か null）・`prop`（`map.props` の添字か null）・`enemy`・`mech`・`deflected`（トーチカの正面に弾かれたか。ほかは false）を持つ。地面は `target` `prop` `enemy` が null で `mech` は false。
  - 止まらなければ `left` を減らし、0 以下で黙って消える。
- 当たったあと: 目標は体力が減って 0 で `destroyed` を残して台本に渡す（`damageTarget` in `src/logic/game.ts` が、弾と爆薬の共通の道）。
  - トーチカは弾では体力が減らず、`suppressPillbox` が銃眼を `PILLBOX_TUNE.suppressSec` 黙らせるだけ（6章「トーチカ」）。
  - ほかの目標は弾の威力だけ減る。爆破点の爆薬は装甲の倍率を掛けず `PILLBOX_BLAST.damage` をそのまま与える。
  - 物は `damageProp` が体力を減らす。
  - 撃ったフレームの弾も同じフレームで進み、途中で壊れた目標や物には、あとの弾は当たらない。
- 表示: 飛んでいる弾は `src/view/gunfire.ts` が、カメラへ向けた細長い板（`InstancedMesh` 1つ、最大 `GUNFIRE_CAP.tracers` 本。超えた弾は飛ぶが描かない）で、頭を明るく尾を暗くした光る帯として毎フレーム描く。
  - 長さは `GUNFIRE_TUNE.tracer.length`、太さは `tracer.width`、尾の明るさは `tracer.tail`。機体の弾は `GUNFIRE_COLOR.mechTracer`、敵の弾は `enemyTracer`。
  - `shot` で撃った手応え（`fire`）を出し、撃った武器の銃口（`muzzleOf`）に大きさの違う炎（`GUNFIRE_TUNE.flash` の `autocannon` と `heavyGun`）を `flash` の `life`（5〜6 コマ）の間だけ出す。
  - `hit` の起きた所に `HIT_DUST` = 3 の砂ぼこりを、その `x` `z` の面の高さ（`blastFaceHeight`）に出し（`deflected` は火花。6章「トーチカ」）、火花と小さな煙（`spawnImpact`。目標・敵・機体なら金属の火花を多めに）を出す。
- 物と壊れる物: 弾は物で止まり、物の向こうの目標には当たらない。壊せる物（`breakable`）は体力が 0 で壊れ、当たりと弾の箱から外れる。ほかの物は壊れない。
- 弾は4種類で、型 `Bullet = MechBullet | EnemyBullet | BatteryBullet | PillboxBullet`。`weapon` を持つのが機体の弾、`enemy` を持つのが敵の弾、`gun`（撃った主砲の目標 id）を持つのが砲台の弾、`pillbox`（撃ったトーチカの目標 id）を持つのがトーチカの弾。
  - `isEnemyBullet`・`isBatteryBullet`・`isPillboxBullet` で絞り、敵の弾・砲台の弾・トーチカの弾をまとめて `isHostileBullet` で絞る。
  - 速さと威力は `bulletSpec` が `WEAPONS`・`ENEMIES`・`GUN_TUNE`・`PILLBOX_TUNE` の表から引く。
  - 機体の弾: 物・生きている目標・生きている敵・地面のうち一番手前で止まる。敵の箱は x z が ± `radius`、y が 0〜`height`。敵に当たると体力が減り、0 で出来事 `enemyDown`（`id`・`x`・`y`・`z`）を残す。`hit` の `enemy` は敵の id。
  - 敵の弾・砲台の弾・トーチカの弾（`isHostileBullet`。以下は「敵の弾」と呼ぶ）: 物・機体・壊れていない目標・地面のうち一番手前で止まる。機体の箱は x z が ± `MECH_TUNE.radius`、y が足元から `MECH_TUNE.height`。目標は壁として弾を止めるだけで体力は減らない（トーチカの奥の敵がトーチカ越しに撃たないため）。敵には当たらず、物を壊さない。`hit` の `weapon` は null、機体に当たると `mech` が true。
  - トーチカの弾: 型 `PillboxBullet`（`pillbox` に撃ったトーチカの id）。速さ `PILLBOX_TUNE.bulletSpeed`、威力 `PILLBOX_TUNE.damage`、飛ぶ距離 `PILLBOX_TUNE.range`。扱いは敵の弾と同じ（機体・物・壊れていない目標・地面で止まり、機体に当たると装甲が減って `damaged` を出す）。
  - 機体に当たる（`damageMech`）: 装甲が弾の威力だけ減り、出来事 `damaged`（`amount`・`fromX`・`fromZ`。`fromX` `fromZ` は機体から見た、弾が来た側の地面の単位ベクトル）を残す。装甲が 0 になると `downed` を1回残し、`GameModel.downed` が true になる。
- 見た目: 敵の弾・砲台の弾・トーチカの弾も、機体の弾と同じ帯（`src/view/gunfire.ts`）を `GUNFIRE_COLOR.enemyTracer` で描く。
  - 敵・トーチカ・砲台は撃ったことを出来事にしないので、見た目は飛んでいる弾を初めて見たフレームを「撃った瞬間」とし、弾の位置からその弾の速さ × dt だけ戻した所（銃口）を `GUNFIRE_TUNE.flash.enemy` の大きさで光らせる。
  - `damaged` で `feelDamage`（`FEEL_TUNE.damageShake`）の揺れを足す。`enemyDown` は `destroyed` と同じに「倒した」手応え（ヒットストップ）を出す。

射撃の見た目の値は `src/data/gunfire.ts` の `GUNFIRE_TUNE`（仮）と、上限の `GUNFIRE_CAP`、火花を散らす種の `GUNFIRE_SEED`。色は `src/data/colors.ts` の `GUNFIRE_COLOR`。

- 同じ種類は1つの `InstancedMesh` にまとめ、毎フレーム新しい mesh・geometry・material は作らない。あふれた粒は一番古い所を使い回す。

| 名前                                                   | 値                  | 単位・意味                                        |
| ------------------------------------------------------ | ------------------- | ------------------------------------------------- |
| `tracer.length`                                        | 8                   | m。帯の長さ                                       |
| `tracer.width`                                         | 0.4                 | m。帯の頭の太さ                                   |
| `tracer.tail`                                          | 0.35                | 頭を1とした尾の明るさ                             |
| `flash.autocannon.size` / `life`                       | 1 / 0.08            | m / s。機関砲の銃口炎                             |
| `flash.heavyGun.size` / `life`                         | 1.6 / 0.1           | m / s。重い砲の銃口炎                             |
| `flash.enemy.size` / `life`                            | 2 / 0.16            | m / s。敵・トーチカ・砲台の銃口炎                 |
| `impact.surfaceSparks` / `metalSparks`                 | 16 / 22             | 個。地面・物 / 目標・敵・機体に当たったときの火花 |
| `impact.sparkSpeed` / `sparkLife` / `sparkSize`        | 9 / 0.35 / 0.25     | m/s / s / m。火花                                 |
| `impact.smokeSize` / `smokeLife`                       | 1.5 / 1.2           | m / s。着弾の煙                                   |
| `GUNFIRE_CAP.tracers` / `flashes` / `sparks` / `smoke` | 128 / 24 / 160 / 48 | 同時に描く上限                                    |
