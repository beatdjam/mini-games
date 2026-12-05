# 6. 調整の値

`src/data/tune.ts` の `FIELD_TUNE`。

| 名前          | 値  | 単位・意味                                             |
| ------------- | --- | ------------------------------------------------------ |
| `groundSize`  | 400 | m。地面の一辺                                          |
| `fogNear`     | 60  | m。霧の始まり                                          |
| `fogFar`      | 160 | m。霧の終わり                                          |
| `viewFar`     | 200 | m。カメラの描画距離（霧の終わりより遠い）              |
| `camDist`     | 8.5 | m。箱からの水平距離（起動時と `#view-field` のカメラ） |
| `camHeight`   | 3   | m。箱の中ほどからの高さ                                |
| `touchMaxFps` | 60  | コマ/秒。スマホで描く上限                              |

`src/data/looks.ts` の `BASE_LIGHTS` はシーンの光の元の強さ。`hemi` 1.9（半球の強さ）・`sun` 1.25（太陽の強さ）・`sky` 0xe6f7ff・`ground` 0x4c4942（半球の上の色と下の色）・`sunAt` [42, 30, 22]（太陽の位置。横から当てて箱の面ごとに陰影を付ける）。合計の元は engine の半球 1.0・太陽 0.45 と `src/view/field.ts` の半球 0.9・太陽 0.8。上を向いた面の光は 1 を超えるため、`src/data/looks.ts` の `TONE.exposure`（0.85）を露出にして `ACESFilmicToneMapping` を掛け、砂や白波が白に飛ばないようにする（`applyToneBase` in `src/view/look.ts`。engine のレンダラーは共有なので STORMBREACHER の側で設定する）。

機体そのものの大きさは `MECH_TUNE`（D-24: 高さ 4m）。下の `MOVE_TUNE`・`QUARTER_TUNE` はこの高さを基準に書く。

| 名前            | 値   | 単位・意味                                                                                                                                                 |
| --------------- | ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `height`        | 4    | m。機体の高さ                                                                                                                                              |
| `radius`        | 1    | m。地面での当たり半径。機体と物の当たりと通り道の検査が使う                                                                                                |
| `chestHeight`   | 2.5  | m。撃つ弾が出る、足元からの高さ。FCS の「胸」もこの高さ。敵が狙う機体の胸もこの高さ                                                                        |
| `muzzleSide`    | 0.9  | m。弾の出る所（武器を持つ右腕の先）の、機体の中心から右への距離。見た目の右腕（`data/mech.ts` の腕の `mount`）と大きくずれず、半径（`radius`）の内に収める |
| `muzzleForward` | 0.4  | m。弾の出る所の、機体の中心から前への距離                                                                                                                  |
| `armor`         | 200  | 機体が倒れるまでに受けるダメージ（仮）。0 になると `downed`                                                                                                |
| `fadeDist`      | 3.5  | m。カメラと機体の胸（足元から `chestHeight`）の距離がこれより近いとき、機体を半透明にする                                                                  |
| `fadeOpacity`   | 0.35 | 半透明のときの不透明度。遠ざかると 1 に戻る                                                                                                                |

半透明は、壁で寄ったカメラに画面を埋められないための決まり。`setProtoOpacity`（`src/view/mechProtoModel.ts`。炎の材質は自分の不透明度に同じ割合をかける）が機体の材質の `transparent` と `opacity` を切り替えるだけなので、描く回数は変わらない。毎フレーム、カメラを置いたあとに距離を測る（`drawPlay`）。

出撃・導入のカットシーン・艇の甲板の自機は、試作の模型（`buildProtoMech` in `src/view/mechProtoModel.ts`、表は `src/data/mechProto.ts`、SB-1473）で描く。骨と `SkinnedMesh` で、材質ごとに1回描く。動きは `src/view/mechDrive.ts` が `animateProtoMech` に渡す（入力と数は `mechMotion.ts` のまま）。敵の歩兵と味方機も同じ試作の部品から作る: 敵は `bakeProtoMech` で焼いた形（6章「敵」）、味方は `buildAllyMech` in `src/view/allies.ts` が `allySniper`・`allyScout` を着せた形（6章「台本の味方の機体」）。キットは `PROTO_KITS` の名前（`player`・`ally`・`sniper`・`scout`・`enemy`・`enemyRifle`・`enemyGunner`・`enemyHeavy`・`boss`）で、`ProtoKit.scale` はボスのように高さを掛けて大きくする口、`handL` は空いた手を爪に替える口（SB-2084）。色は `PROTO_PALETTES` の行で、自機は白＋黄・青緑、狙撃は暗いオリーブ＋紺＋橙、偵察は暗い青灰＋白＋黄、敵は暗い灰＋赤。味方の印は型の色ではなく、肩の帯と番号の青緑 `PROTO_MARK_COLOR` で表す（SB-2082）。立ちの姿勢は `PROTO_TUNE.pose` の `hip` 0.5・`knee` 0.85（1471 では 0.48・1.05。仮）。影と環境の光は既定で入れない。`?shadow=1`・`?env=1` を付けたときだけ `src/view/protoStage.ts`（太陽・縁の光・環境）を自機に追わせて入れる。`#view-mech` は試作の機体をキット（`?kit=<名前>`）と脚の動き（`?pattern=a|e|f|b|d`）で切り替えて見る入口で、姿勢・材質・色の調整パネルと、歩き・ブースト・撃つ・殴るの実演を持つ。
出撃の値は `LANDING_TUNE`（SB-120）。艇の寸法は `CRAFT_TUNE`（`src/data/craft.ts`）。

| 名前         | 値  | 単位・意味                                                                                      |
| ------------ | --- | ----------------------------------------------------------------------------------------------- |
| `startDepth` | 2   | m。機体が甲板に立つ位置の、ランプの蝶番からの奥行き。艇の船尾の壁がカメラに当たらない上限は 2.5 |

| 名前               | 値                                     | 単位・意味                                                                                 |
| ------------------ | -------------------------------------- | ------------------------------------------------------------------------------------------ |
| `gap`              | 5                                      | m。艇の船体が始まる位置の、マップの手前の端からの距離                                      |
| `width`            | 7                                      | m。船体の幅                                                                                |
| `length`           | 12                                     | m。船体の長さ（z 方向）                                                                    |
| `hullTop`          | 1.7                                    | m。船体の上面。ランプの蝶番の高さ                                                          |
| `deckTop`          | 1.8                                    | m。甲板の歩ける面の高さ                                                                    |
| `deckWidth`        | 5.8                                    | m。甲板の幅                                                                                |
| `wallHeight`       | 1.6                                    | m。船体の上の両脇の壁の高さ                                                                |
| `wallThickness`    | 0.5                                    | m。両脇の壁と船尾の壁の厚さ                                                                |
| `sternHeightExtra` | 1.4                                    | m。船尾の壁の、両脇の壁からの高さ                                                          |
| `wheelhouse`       | `{ w: 3, h: 2.6, d: 3, fromStern: 3 }` | m。操舵室の幅・高さ・奥行きと、船尾からの距離                                              |
| `sideGap`          | 5                                      | m。プレイヤーの艇と両隣の艇の船体の間の水面。中心の間は `width + sideGap` = 12m（SB-1967） |
| `rampLength`       | 5                                      | m。ランプの板の長さ                                                                        |
| `rampTilt`         | 0.35                                   | rad。ランプの先を蝶番から下ろす角度                                                        |

HUD の値は `HUD_TUNE`（SB-160）。値は仮。

| 名前                                         | 値   | 単位・意味                                                                                                                                                        |
| -------------------------------------------- | ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `radarRange`                                 | 200  | m。レーダーの見える距離。これより遠い目標は描かない                                                                                                               |
| `PLAY_HUD_PLACES`                            | —    | `src/view/hud.ts` の HUD の固定の部品（目標・任意の印・無線・敵の体力・中ボスのゲージ・見出し・警告・指示・使う・殴る・レーダー・ロック枠）の位置。寸法は 1280x720 向けの px で仮 |
| `HUD_RING_TUNE`                              | 下表 | 照準のマークの寸法（SB-2155・2157・2158・2159）。`reticle` はカーソルの照準のマーク、弧とバー（px）                                                               |
| `HUD_RING_TUNE.reticle.radius`               | 12   | px。照準の中心の点のまわりの小さな円の半径                                                                                                                        |
| `HUD_RING_TUNE.reticle.thickness`            | 1.4  | px。円の線の太さ                                                                                                                                                  |
| `HUD_RING_TUNE.reticle.dotRadius`            | 2.2  | px。中心の点の半径                                                                                                                                                |
| `HUD_RING_TUNE.reticle.gap`                  | 12   | px。照準の円から弧まで、弧からバーまでの同じ距離                                                                                                                  |
| `HUD_RING_TUNE.reticle.stroke`               | 3    | px。弧とバーに共通の線の太さ                                                                                                                                      |
| `HUD_RING_TUNE.reticle.shadow`               | 1    | px。弧とバーの両側に付ける暗い縁の太さ                                                                                                                            |
| `HUD_RING_TUNE.reticle.arc.radius`           | 26   | px。左右の弧の中心線の半径（円の半径＋gap＋stroke/2）                                                                                                             |
| `HUD_RING_TUNE.reticle.arc.openDeg`          | 96   | 度。満タンのときに弧が開く角度（弧の長さは約44px）                                                                                                                |
| `HUD_RING_TUNE.reticle.arc.armorOpacity`     | 0.7  | 装甲のゲージの普段の不透明度（0-1）                                                                                                                               |
| `HUD_RING_TUNE.reticle.arc.boostFullOpacity` | 0.22 | ブーストが満タンの間の不透明度（0-1）                                                                                                                             |
| `HUD_RING_TUNE.reticle.arc.boostLowOpacity`  | 0.85 | ブーストが減っている間の不透明度（0-1）                                                                                                                           |
| `HUD_RING_TUNE.reticle.bar.width`            | 44   | px。横バーの幅（満タンの弧の長さに揃える）                                                                                                                        |
| `HUD_RING_TUNE.reticle.bar.segmentGap`       | 1    | px。サブのこまとこまの間（バーも弧も）                                                                                                                            |
| `HUD_RING_TUNE.reticle.bar.maxSegments`      | 16   | こま。満タンの弾がこれより多いときは、こまではなく割合の長さにする                                                                                                |
| `HUD_RING_TUNE.reticle.armorMid`             | 0.6  | 装甲の色が high から mid に変わる境目（この値は mid）                                                                                                             |
| `HUD_RING_TUNE.reticle.armorLow`             | 0.28 | 装甲の色が mid から low に変わる境目（この値は low）                                                                                                              |
| `HUD_RING_TUNE.reticle.glowSec`              | 0.35 | s。被弾のあと装甲のゲージが光っている長さ                                                                                                                         |
| `HUD_RING_TUNE.reticle.ammo.warnShare`       | 0.25 | 残りの割合がこれ以下ならゲージの色を変える（ちょうども含む）                                                                                                      |
| `HUD_RING_TUNE.reticle.ammo.blinkHz`         | 1    | 回/s。弾切れのゲージが赤く明滅する速さ                                                                                                                            |
| `HUD_RING_TUNE.reticle.ammo.blinkMin`        | 0.5  | 0〜1。明滅で一番暗くなるときの明るさ（消えない）                                                                                                                  |

`GAUGE_TUNE`（SB-2270、SB-2281、仮）は戦線ゲージの値。色は `HUD_COLOR.gaugeEnemy`・`gaugeSecured`・`gaugeStable`（暗い赤灰・琥珀・明るいシアン。明るさでも区別できる）と、区画の境目の `gaugeBoundary`（塗りより少し明るい）。

| 名前                           | 値  | 単位・意味                                                                                                               |
| ------------------------------ | --- | ------------------------------------------------------------------------------------------------------------------------ |
| `GAUGE_TUNE.height`            | 150 | px。戦線ゲージの高さ（`baseHeight` のとき）。タッチのブーストボタン（1280x720 で y 378〜）の上で、下のポップも収まる高さ |
| `GAUGE_TUNE.baseHeight`        | 720 | px。上の高さを書いた画面の高さ。ゲージの高さは `window.innerHeight` に比例させる                                         |
| `GAUGE_TUNE.warnGap`           | 30  | m。戦線からこれだけ内陸へ出ると自機の印の色が変わり始める                                                                |
| `GAUGE_TUNE.isolatedGap`       | 57  | m。戦線からこれだけ内陸へ出ると孤立（援護射撃の `SUPPORT_TUNE.range`。色が赤）                                           |
| `GAUGE_TUNE.edgeOverhang`      | 4   | px。戦線の横線と区画の境目が、ゲージの左右からはみ出す長さ                                                               |
| `GAUGE_TUNE.frontThickness`    | 3   | px。戦線の横線の太さ（縮尺によらず一定）                                                                                 |
| `GAUGE_TUNE.boundaryThickness` | 1   | px。区画の境目の横線の太さ                                                                                               |
| `GAUGE_TUNE.mechSize`          | 6   | px。自機の菱形の一辺（縮尺によらず一定）                                                                                 |

`BOSS_BAR_TUNE`（SB-2342、仮）は中ボスのゲージの寸法。色は塗りが `HUD_COLOR.warn`、名前が `HUD_COLOR.text`、区切りが `HUD_COLOR.text`。

| 名前                     | 値  | 単位・意味                                                                |
| ------------------------ | --- | ------------------------------------------------------------------------- |
| `BOSS_BAR_TUNE.width`    | 420 | px。ゲージの幅（1280x720 のとき。画面の上の真ん中に置く）                 |
| `BOSS_BAR_TUNE.height`   | 10  | px。ゲージの高さ                                                          |
| `BOSS_BAR_TUNE.top`      | 24  | px。画面の上からの位置。左上の一時停止・右上の全画面のボタンと重ならない |
| `BOSS_BAR_TUNE.nameGap`  | 8   | px。名前の右端とゲージの左端の間                                          |
| `BOSS_BAR_TUNE.markWidth` | 1   | px。段階の区切りの縦線の太さ                                              |

`HELD_GROUND_TUNE`（SB-2322、仮）は地面に描く味方の土地と前線の線の値。色は `HELD_GROUND_COLOR.held`（戦線ゲージの確保した区画と同じ琥珀の系統）と `front`（ゲージの前線と同じシアンの系統）。

| 名前 | 値 | 単位・意味 |
|------|----|------------|
| `HELD_GROUND_TUNE.opacity` | 0.14 | 0〜1。確保した区画の帯の塗りの濃さ |
| `HELD_GROUND_TUNE.lift` | 0.03 | m。塗りの板を地面から浮かせる高さ。地面とちらつかないため |
| `HELD_GROUND_TUNE.frontWidth` | 0.6 | m。前線の線の z 方向の幅 |
| `HELD_GROUND_TUNE.frontOpacity` | 0.8 | 0〜1。前線の線の濃さ |
| `HELD_GROUND_TUNE.frontLift` | 0.04 | m。前線の線を地面から浮かせる高さ |
| `HELD_GROUND_TUNE.frontLerp` | 8 | m/s。前線の線が待ち線へ寄る速さ |
| `HELD_GROUND_TUNE.fillSec` | 0.8 | s。確保した区画の塗りが海側から陸側へ広がる秒 |

戦線ゲージの下端の左（ゲージの左から 8px、行の下端をゲージの下端にそろえる）に、生きている歩兵と予備兵力を「歩兵 12 / 予備 18」の形で出す（SB-2320。ゲージの下はポップとタッチのブーストボタンの間が狭いので、そこへは置かない）。前線の区画の `need` に足りないときは歩兵の数を赤くし、「確保にあと3人」を添える（数えるのは確保と同じ、待ち線へ歩く兵。確保待ちの区画では持ち場に着いた兵を除き、掃討中は生きている兵すべて。`frontNeed` in src/logic/sectors.ts）。値は `HudModel.infantry`（`src/logic/hud.ts`）、描くのは `src/view/hud.ts`。歩兵の戦死のポップは、今までどおりゲージの下端の 6px 下に出る。

`ISOLATION_TUNE`（SB-2315、仮）は孤立が遊びに効く値。どれも仮で、遊んで決める。

| 名前 | 値 | 単位・意味 |
|------|----|------------|
| `ISOLATION_TUNE.warnShareMul` | 0.5 | 0〜1。`warn` のとき、敵の弾が歩兵・味方機へ行く割合（`INFANTRY_TUNE.targetShare`・`ALLY_HIT_TUNE.allyShare`）に掛ける。残りが自機へ寄る |
| `ISOLATION_TUNE.fireMul` | 0.7 | `isolated` のとき、敵の撃つ間隔に掛ける（0.7 で間隔が 0.7 倍。短いほど速い） |
| `ISOLATION_TUNE.mortarEvery` | 4 | 秒。`isolated` のとき、止まっていなくても狙い撃ちの迫撃砲が自機の足元へ予告を出す間隔（予告から着弾までは `AIMED_MORTAR.warn` の 2.5 秒） |

`FEEDBACK_TUNE`（SB-2272、仮）は歩兵の被弾・戦死の知らせの値。色は `FEEDBACK_COLOR.mark`（琥珀）・`markHit`（赤）・`spark`（橙）。

| 名前           | 値   | 単位・意味                                                           |
| -------------- | ---- | -------------------------------------------------------------------- |
| `maxMarks`     | 24   | 個。一度に出す印の上限（カメラに近い順）                             |
| `markSize`     | 1.2  | m。印（下向きの三角）の幅と高さ。既定の見下ろしカメラで約24px        |
| `markLift`     | 0.4  | m。印の先を歩兵の頭の上に置く高さ                                    |
| `markRedShare` | 0.5  | 体力の割合。これ以下で印が赤、満タンで琥珀                           |
| `sparkHeight`  | 1.6  | m。被弾の火花を出す高さ（足元から。兵の頭の高さ）                    |
| `sparkSize`    | 2.5  | 火花の粒の大きさ（エンジンの既定の粒に掛ける。`burst` の最後の引数） |
| `sparkGap`     | 0.4  | s。同じ兵の火花を続けて出さない間隔                                  |
| `sparkCount`   | 3    | 個。1回の被弾の火花の数                                              |
| `sparkSpeed`   | 4    | m/s。火花が飛ぶ速さ                                                  |
| `sparkLife`    | 0.35 | s。火花の寿命                                                        |
| `sparkGravity` | 6    | m/s²。火花が落ちる速さ                                               |
| `downRadioGap` | 15   | s。同じ区画で歩兵の戦死の無線を続けて出さない間隔                    |
| `popSec`       | 2.5  | s。戦死のポップが消えるまでの秒（続けて死ぬたびに延びる）            |
| `popGap`       | 6    | px。戦線ゲージの下端からポップまでの距離                             |
| `allyPopSec`   | 3.5  | s。味方機の撃破のポップが消えるまでの秒（その間の歩兵の損耗は後で出す） |

`use`（「使う」。`hud.use`）は爆破点の `CHARGE_TUNE.reach` 以内にいるとき、画面の中央から `--ring` だけ上の真ん中（`top: calc(50% - var(--ring) - 80px)`。着弾予告の警告の上）に1つだけ出し、長押しの進み（`plant.hold / CHARGE_TUNE.holdSec`）を細い棒で表す。仕掛けたあとは同じ場所に導火線（`charge`。`hud.charge` と残り秒）と棒を出す。弾数の2段（`50% + ring + 36px`）とは重ねない。値は `HudModel.use`・`HudModel.charge`（`src/logic/hud.ts`）、描くのは `src/view/hud.ts`。

## 射撃

武器は表 `data/weapons.ts` の `WEAPONS`（`Record<WeaponId, WeaponDef>`）に置く。値はどれも仮で、SB-140 の2枚目と遊んで詰める。熱は持たない（2026-11-12 の決定）。主砲は弾数なしで撃ち放題にする（D-55、2026-12-04）: `WeaponDef` の `unlimited: true` の武器は、弾を減らさずに撃てる。`ammo` の値は残す（中断セーブとチェックポイントの形を変えないため、`SUSPEND_VERSION` は上げない）。

| 武器                                | `damage` | `range` | `speed` | `interval` | `ammo` | `unlimited` |
| ----------------------------------- | -------- | ------- | ------- | ---------- | ------ | ----------- |
| メイン `autocannon`（連射の機関砲） | 10       | 120 m   | 400 m/s | 0.125 s    | 400    | true        |
| サブ `heavyGun`（単発で重い砲）     | 60       | 180 m   | 250 m/s | 1.2 s      | 12     | -           |

M1 は組み替え無しの1組（`M1_LOADOUT`）で、出撃ごとに `ammo` の弾を積み、撃ち切ると撃てない。ただし `unlimited` の武器（主砲の `autocannon`）は弾を減らさず、撃ち放題（D-55）。撃つ間隔は `logic/weapons.ts` の `stepWeapon` が決め、`wait` の残りを次のフレームへ持ち越すので、フレームの長さで連射の速さは変わらない。

本体の射撃は、速さのある弾を飛ばす（`shoot`・`flyBullet` in `src/logic/game.ts`）。

- 撃つ: 1発ごとに、弾の出る所（`muzzleOf` in `src/logic/game.ts`。機体の中心から右へ `muzzleSide`・前へ `muzzleForward`、高さは足元から `chestHeight`）から `spreadDir(fcs.shotDir, spreadFor(fcs.shotDist, FCS_QUARTER), stream('shots'))` の向きへ弾 `Bullet`（`weapon`・位置・向き `dx dy dz`（長さ1）・射程の残り `left`）を出す（`frame` も `aimAt` も無い入力は、散らしも `FCS_TUNE.soft` で測る）。散らしは照準の点までの距離で小さくなる（`spreadFor`）。出来事 `shot`（位置・向き・`weapon`）を残す
- 狙い: `step` は、入力の `aim`（画面の狙いの線。無いときは胸から `aimAt` へ、無ければ機体の向きへ水平な線）と、生きている目標（`fcsTargets`。id は `game.targets` の番号、中心は箱の真ん中）で `stepFcs(game.fcs, 'soft', FCS_QUARTER, …)` を回す（`frame` も `aimAt` も無い入力は `FCS_TUNE.soft`）。吸着の円錐（`FCS_QUARTER.cone`）の中の目標へ狙いが寄り、その目標の id が `game.aimTarget` になる（無ければ null）。爆薬でしか壊せない目標（`TARGET_CHARGE_ONLY` in `src/data/props.ts` が true の `pillbox`）は `fcsTargets` が `lockable: false` で渡し、`circleTargets` が候補にも円の中の目標（`inCone`）にも入れない（SB-2043）。そのため、トーチカだけが円の中にいても `aimTarget` は null で、ロック枠も体力のバーも出ない。旗で開くシャッターの奥にいる目標（起動の前の要塞の機関砲。`armoured`）も同じく `lockable: false` で、シャッターが開くと候補に戻る（SB-2051）。弾はそのまま当たる（手で照準を合わせて撃てば制圧は効く）。照準の点（`manualDir`）と、陰になる相手を隠す壁には、これまでどおりトーチカも数える。本体と広場は、線ではなくカーソルが指す地面の点 `aimAt`（`aimPointOf` in `src/view/play.ts`。画面の座標から、揺れを足す前の `view.quarter.pose` と、最後に描いた画角（`view.quarter.fov`。ブースト中は `feel` の分だけ広い）・画面の縦横比で、機体の足元の高さ `mech.y` の水平面との交点として出す）を渡す。`step` はそこから胸への水平な線を作り、機体もその点へ向く
- 近距離の狙い: `soft` が寄せている相手が `FCS_QUARTER.nearRange`（12m）以内なら、`FCS_QUARTER.pull`（720度/秒）の寄せを待たず、弾の出る所から相手の箱へ入る点（弾の出る所から見た箱の一番近い点から、中心へ 1/4 進んだ所。`insideAim` in `src/logic/fcs.ts`）へ直接向ける。近くで機体を回しながら撃っても、銃口が的を置いていかない。散らしも距離で小さくなり、`spreadFor` が 0m で `nearSpread` 倍、`nearRange` で `spread` そのものにする
- 照準の点: ソフトロックが寄せている相手がいないとき、弾は照準の点へ向かう。照準の点は、照準の線（本体と広場では胸から `aimAt` への水平な線）が、物の箱（`game.propBoxes`）・壊れていない目標の箱・生きている敵の箱・地面（y = 0。本体と広場の水平な線は地面に当たらない）のうち最初に当たる点で、`FCS_QUARTER.range`（45m）の内に当たらなければ、線を `range` 延ばした点。線の上で、弾の出る所より手前の当たりは数えない。弾は照準の線より右の腕の先から出るので、照準の点へ向けないと近くの壁で照準から横にそれる。`manualDir` in `src/logic/fcs.ts`（`fcs.ts` はゲームの表を読まないため、物と敵と地面は `stepFcs` の引数 `world`（`FcsWorld`）で受ける。`world` が無いときは的の箱だけを見る）。寄せている間は、寄せた向きのまま
- 進む: 1フレームに min(`speed` × dt, `left`) m 進む。その区間で、生きている目標の箱・物の箱（坂は面に沿った段の箱。`rectBoxes`）・地面（y = 0。下向きの弾だけ）のうち一番手前で止まる。止まった所で出来事 `hit`（位置・`weapon`・`target`（目標の id か null）・`prop`（`map.props` の添字か null）・`enemy`・`mech`・`deflected`（トーチカの正面に弾かれたか。ほかは false）。地面は `target` `prop` `enemy` が null で `mech` は false）を残して弾を外す。止まらなければ `left` を減らし、0 以下で黙って消える
- 当たったあと: 目標は体力が減って 0 で `destroyed` を残して台本に渡す（`damageTarget` in `src/logic/game.ts` が、弾と爆薬の共通の道）。トーチカは弾では体力が減らず、`suppressPillbox` が銃眼を `PILLBOX_TUNE.suppressSec` 黙らせるだけ（SB-2015。6章「トーチカ」）。ほかの目標は弾の威力だけ減る。爆破点の爆薬は装甲の倍率を掛けず `PILLBOX_BLAST.damage` をそのまま与える。物は `damageProp` が体力を減らす。撃ったフレームの弾も同じフレームで進み、途中で壊れた目標や物には、あとの弾は当たらない
- 表示: 飛んでいる弾は `src/view/gunfire.ts` が、カメラへ向けた細長い板（`InstancedMesh` 1つ、最大 `GUNFIRE_CAP.tracers` = 128 本。超えた弾は飛ぶが描かない）で、頭を明るく尾を暗くした光る帯として毎フレーム描く。長さは `GUNFIRE_TUNE.tracer.length` = 8m、太さは `tracer.width`、尾の明るさは `tracer.tail`。機体の弾は `GUNFIRE_COLOR.mechTracer`、敵の弾は `enemyTracer`。`shot` で撃った手応え（`fire`）を出し、撃った武器の銃口（`muzzleOf`）に大きさの違う炎（`GUNFIRE_TUNE.flash` の `autocannon` と `heavyGun`）を 0.08〜0.1 秒（5〜6 コマ）出す。`hit` の起きた所に `HIT_DUST` = 3 の砂ぼこりを、その `x` `z` の面の高さ（`blastFaceHeight`）に出し（`deflected` は火花。6章「トーチカ」）、火花と小さな煙（`spawnImpact`。目標・敵・機体なら金属の火花を多めに）を出す
- 物と壊れる物: 弾は物で止まり、物の向こうの目標には当たらない。壊せる物（`breakable`）は体力が 0 で壊れ、当たりと弾の箱から外れる。ほかの物は壊れない
- 弾は4種類で、型 `Bullet = MechBullet | EnemyBullet | BatteryBullet | PillboxBullet`（`weapon` を持つのが機体の弾、`enemy` を持つのが敵の弾、`gun`（撃った主砲の目標 id）を持つのが砲台の弾、`pillbox`（撃ったトーチカの目標 id）を持つのがトーチカの弾。`isEnemyBullet`・`isBatteryBullet`・`isPillboxBullet` で絞り、敵の弾・砲台の弾・トーチカの弾をまとめて `isHostileBullet` で絞る）。速さと威力は `bulletSpec` が `WEAPONS`・`ENEMIES`・`GUN_TUNE`・`PILLBOX_TUNE` の表から引く
  - 機体の弾: 物・生きている目標・生きている敵・地面のうち一番手前で止まる。敵の箱は x z が ± `radius`、y が 0〜`height`。敵に当たると体力が減り、0 で出来事 `enemyDown`（`id`・`x`・`y`・`z`）を残す。`hit` の `enemy` は敵の id
  - 敵の弾・砲台の弾・トーチカの弾（`isHostileBullet`。以下は「敵の弾」と呼ぶ）: 物・機体・壊れていない目標・地面のうち一番手前で止まる。機体の箱は x z が ± `MECH_TUNE.radius`、y が足元から `MECH_TUNE.height`。目標は壁として弾を止めるだけで体力は減らない（トーチカの奥の敵がトーチカ越しに撃たないため）。敵には当たらず、物を壊さない。`hit` の `weapon` は null、機体に当たると `mech` が true
  - トーチカの弾: 型 `PillboxBullet`（`pillbox` に撃ったトーチカの id）。速さ `PILLBOX_TUNE.bulletSpeed`、威力 `PILLBOX_TUNE.damage`、飛ぶ距離 `PILLBOX_TUNE.range`。扱いは敵の弾と同じ（機体・物・壊れていない目標・地面で止まり、機体に当たると装甲が減って `damaged` を出す）
  - 機体に当たる（`damageMech`）: 装甲が弾の威力だけ減り、出来事 `damaged`（`amount`・`fromX`・`fromZ`。`fromX` `fromZ` は機体から見た、弾が来た側の地面の単位ベクトル）を残す。装甲が 0 になると `downed` を1回残し、`GameModel.downed` が true になる
- 見た目: 敵の弾・砲台の弾・トーチカの弾も、機体の弾と同じ帯（`src/view/gunfire.ts`）を `GUNFIRE_COLOR.enemyTracer` で描く。敵・トーチカ・砲台は撃ったことを出来事にしないので、見た目は飛んでいる弾を初めて見たフレームを「撃った瞬間」とし、弾の位置からその弾の速さ × dt だけ戻した所（銃口）を `GUNFIRE_TUNE.flash.enemy` の大きさで光らせる。`damaged` で `feelDamage`（`FEEL_TUNE.damageShake`）の揺れを足す。`enemyDown` は `destroyed` と同じに「倒した」手応え（ヒットストップ）を出す

射撃の見た目の値は `src/data/gunfire.ts` の `GUNFIRE_TUNE`（仮）と、上限の `GUNFIRE_CAP`、火花を散らす種の `GUNFIRE_SEED`。色は `src/data/colors.ts` の `GUNFIRE_COLOR`。同じ種類は1つの `InstancedMesh` にまとめ、毎フレーム新しい mesh・geometry・material は作らない。あふれた粒は一番古い所を使い回す。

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

## 殴り

弾を使わない近接の一撃（2026-11-13 の決定: M1 では弾を補給しないので、撃ち切っても詰まないように）。値は `MELEE_TUNE`（`src/data/melee.ts`。すべて仮）に置き、`#view-map` の調整パネルで触れる。当たる種類ごとの倍率は同じファイルの `MELEE_DAMAGE_MUL`。定義と当たりを取るのは `logic/melee.ts`、ゲームへの組み込みは `src/logic/game.ts` の `step`・`meleeStrike`。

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
| 火薬庫 `magazine`          | 0                  | 80             | 壊せない（壊せるのは爆薬。SB-2306）  |
| 地雷 `mine`                | 0.625              | 10             | 1（殴った機体はその爆風を受けない）  |
| 壊せる物 `prop`            | 0.15625            | 物の `PROP_HP` | 物による                             |

- 入力と時刻: `GameInput.melee`（キー Q。タッチは `#btnMelee`）。押している間、`game.melee.wait` を毎フレーム `span`（節目の溜めの間は `dt × slow.scale`）だけ減らし、0 以下で `beginMelee` が一撃を始める。一撃は振りかぶり（`windupSec`）→ 振り抜き（`swingSec`）→ 戻り（`returnSec`）の順に進み、当たりは振り抜きの途中、`windupSec + swingSec * hitShare`（`meleeHitSec()`）のフレーム。押しっぱなしでも `interval` より速くは出ない。F の長押しで爆薬を仕掛けている間は殴らない（`step` が `held` から `melee` も外す）
- 当たる相手: 機体の前の扇（`range` 以内、`halfArcDeg` 以内）にいて、生きている敵（量産機の3種・機銃座・中ボス）・生きている目標（`pillbox`・`depot`・`gun`・`magazine`）・残っている地雷・壊せる物のうち一番近いもの。距離と扇の向きは、物と目標では中心ではなく当たりの箱の最近点（機体に近い面）で見るので、大きな目標にも面の前から届く。機体の胸から当たりの点までの線が物か立っている目標に遮られている相手には当たらず、隠れている守備兵（`post` があり `holdOut` でない敵）は候補から外れる。`MELEE_DAMAGE_MUL` の倍率を掛けたダメージを、弾と同じ関数（`damageEnemy`・`damageTarget`・`damageMine`・`damageProp`）で与えるので、0 になったときの `enemyDown`・`destroyed`・`mineBlast`・`propDestroyed` と台本への知らせは弾と同じ流れ。トーチカは弾と同じで体力を減らさず、砲口を `suppressPillbox` で制圧するだけ（初めて当たったときの無線も弾と同じ。壊せるのは爆薬だけ、SB-2015）。弾薬庫も弾と同じで体力を減らさない（壊せるのは爆破点の爆薬だけ、SB-2306）。中ボスは殴りの倍率が `MELEE_DAMAGE_MUL.warden`（0.0625、仮）で、正面・背中の装甲の倍率は殴りには掛けない。目標の正面の決まりはこのとおり
- 踏み込み: 一撃が当たったフレームに `game.melee.lunge` を作り、機体の向きへ `lungeDistance`（空振りは `missDistance`）だけ `lungeSec` かけて進む。`stepMeleeLunge` が 1/120 秒より細かい刻みで動かし、`pushOutCircle` で物と目標の四角から押し出すので、薄い壁を抜けない。踏み込みも `span` で進む。マップの端は `step` の機体と同じく `stepBounds`（艇のランプの幅だけ前の縁を越える）と半径を残して止める
- 出来事 `melee`（`hit`・位置・`enemy`・`target`・`prop`）: 当たったら当たった物の近い面、空振りなら機体の前の空間の位置。`enemy` は敵の id、`target` は目標の id、`prop` は壊せる物の `map.props` での番号。`src/view/play.ts` が当たりの位置に火花（`MELEE_SPARK_COLOR`）を出し、`feelMelee` が揺れとヒットストップ（`MELEE_TUNE.hitStop`）を足す。音は `src/view/sound.ts` が `hit` で `meleeHit`、空振りで `meleeMiss` を鳴らす
- モーション: 一撃の時計は `game.melee.blow.t`（`meleeBlowSec()` まで残す）。`view/mechDrive.ts` が `MotionInput.meleeT` に渡し、`view/mechMotion.ts` が同じ時計から振りかぶり・振り抜き・戻りを作る。出撃の機体は試作（`buildProtoMech`）なので、`view/mechProtoModel.ts` の `poseProto` が動かす。大砲を持つ右腕は狙いを保ち、空いた左腕（`shoulderL`・`elbowL`）を引き（`punchBack`）、振り抜きで前へ突き出し（`punchReach`）、胴を振りかぶりで逆へひねって振り抜きで戻し（`punchTwist`）、前へ傾け（`punchLean`）、当たりで沈める（`punchDip`、`dipDepth` に着地の沈みと足す）。すべて仮の値。箱の案の機体（`view/mechModel.ts`）は出撃で使われないので、殴りの腕は持たない。`#view-mech` の「殴る」（キー Q）で試作の腕の動きを見られる
- 状態: `game.melee`（`wait`・`lunge`・`blow`）はチェックポイントと中断に残す。チェックポイントからのやり直し（`retryFromCheckpoint`）では `newMelee()` に戻すので、待ちと踏み込みと途中の一撃は持ち越さない

## 機体の動き

機体の動きの出発点は `MOVE_TUNE`（SB-025）。速さは m/s、加速は m/s²。

| 名前         | 値    | 単位・意味                                                                                   |
| ------------ | ----- | -------------------------------------------------------------------------------------------- |
| `walk`       | 8     | m/s。歩く速さ                                                                                |
| `stepHeight` | 0.75  | m。跳ばずに歩いて乗れる段差の高さ（仮。SB-120 の低い障害物で決め直す）                       |
| `accel`      | 40    | m/s²。歩きの加速                                                                             |
| `decel`      | 90    | m/s²。入力が無いときの減速                                                                   |
| `jump`       | 10    | m/s。ジャンプの初速（最高点は約 2.5m）。本体の操作からは出せない（D-50）。ロジックにだけ残す |
| `gravity`    | 20    | m/s²。空中の落下                                                                             |
| `airControl` | 0.4   | 空中で歩きの加速が効く割合（0〜1）                                                           |
| `boost`      | 25    | m/s。ブーストの速さ                                                                          |
| `boostAccel` | 80    | m/s²。ブーストの加速                                                                         |
| `boostDrain` | 0.3   | ゲージ/秒。ブーストで減るゲージ                                                              |
| `boostRegen` | 0.35  | ゲージ/秒。地上でキーを離したときに戻るゲージ                                                |
| `boostLift`  | 0     | m/s²。空中でブーストしたときの上向きの加速（0 なら落ちながら進む）                           |
| `hoverFall`  | 1.5   | m/s。滞空中に落ちる速さの上限。入力には滞空も無い（D-50）                                    |
| `hoverDrain` | 0.3   | ゲージ/秒。滞空で減るゲージ。入力には滞空も無い（D-50）                                      |
| `landStop`   | 0.12  | s。着地の硬直。この間は歩けない                                                              |
| `turn`       | 2.6   | rad/s。キーで向きを変える速さ                                                                |
| `faceRate`   | 30    | rad/s。指した点の方へ向き直る速さ（60fps で1コマ 0.5 rad、真後ろへ約6コマ）                  |
| `maxStep`    | 1/120 | s。1フレームを分ける刻みの最大                                                               |

脚の種類ごとの動きの値（SB-130 の3枚目。値は全部仮）。脚の部品は動きの種類 `gait`（`GaitKind` = `biped`・`reverse`・`multi`）を持ち、種類ごとに `MOVE_TUNE` の変える項目だけを `LEG_MOVE_TUNE` の上書きで持つ。機体の組から実際の値を作るのは `moveTuneOf`（`MOVE_TUNE` に脚の上書きを重ねる。純粋）で、`step` in `src/logic/game.ts` が `M1_MECH` から作った値を `stepMech` に渡す。定義場所は `GaitKind`・`PartDef.gait` in `src/data/mech.ts`、`LEG_MOVE_TUNE` in `src/data/tune.ts`、`moveTuneOf` in `src/logic/mechTune.ts`。

| 種類      | 脚の部品                           | 上書き                                                                   |
| --------- | ---------------------------------- | ------------------------------------------------------------------------ |
| `biped`   | `stoutLegs`・`midLegs`・`longLegs` | なし（`MOVE_TUNE` のまま）                                               |
| `reverse` | `reverseLegs`                      | `walk` 8.5・`accel` 44・`jump` 10.4・`boostDrain` 0.25・`stepHeight` 0.6 |
| `multi`   | `quadLegs`                         | `walk` 6.2・`jump` 7.05・`stepHeight` 0.6                                |

- `biped` は重ための2脚で標準。M1 の機体はこれ
- `reverse` は軽量の逆関節で、速く、高く跳び、ブーストが長い。段差には弱い
- `multi` は多脚で、遅く、低く跳ぶ
- 多脚の「揺れが少なく狙いがぶれにくい」は、揺れの値（`FEEL_TUNE`）の脚ごとの上書きが無いので、動きに出ていない

機体の動き（見た目だけ。当たりと `stepMech` の値は変えない。SB-130 の3枚目）は、機体の速さ・接地・ブーストと出来事から、骨の角度を毎フレーム書き直す。定義場所は `MotionState`・`stepMotion`・`legAngle`・`leanAngle`・`recoilBack`・`dipDepth`・`flameLength`（状態と、状態から角度や長さを出す純粋な関数）in `src/view/mechMotion.ts`、`animateProtoMech`・`buildProtoMech` in `src/view/mechProtoModel.ts`（骨を動かす）、`drawMechMotion` in `src/view/mechDrive.ts`（`GameModel` から速さ・接地・ブースト・着地・撃った出来事を読んで渡す。`drawPlay` が呼ぶ）、`MOTION_TUNE` in `src/data/tune.ts`、`GAIT_LOOK`・`PartDef.exhaust` in `src/data/mech.ts`、`MECH_FLAME_COLOR` in `src/data/colors.ts`。

- 歩く: 脚が股関節のまわりを前後に振れる。振りの位相は進んだ距離で進み（1周期の距離は `GAIT_LOOK` の `stride` × 機体の高さ）、振れ幅は速さに比例して `MOTION_TUNE.walkSpeed` で最大（`swing`）になる。左右は逆位相。`multi` は対角の脚が組になる。止まると（`idleSpeed` 以下、空中、ブースト中）振れ幅が `walkRate` で 0 に戻る
- ブースト: 体が股関節を軸に `MOTION_TUNE.lean` だけ前に傾き、背中の部品の後ろ（`PartDef.exhaust`）に噴射の箱が長さ `flameLength` まで伸びる。色は `MECH_FLAME_COLOR`。噴射の箱は `frame` の色の `InstancedMesh` の末尾に置き、ブーストの間だけ `count` に入れるので、描く回数は変わらず、止まっているときの箱と三角形の数も変わらない。色は箱ごとの色（`instanceColor`）で、材質の色との比で表す
- ジャンプ・空中: 空中にいる間、脚が `GAIT_LOOK` の `bend` だけ後ろへ曲がる。着地の出来事で、落ちる速さに応じて体が最大 `landDip`（機体の高さの割合）沈み、`landTime` で戻る
- 射撃: 主武器が撃つたびに、腕と主武器が `recoilBack` だけ後ろへ引かれ、`recoilTime` で戻る。サブ武器は引かない
- 脚の動き方は `GAIT_LOOK`（`stride`・`swing`・`bend`。値は仮）が種類ごとに持つ。体と脚の動きの数は `MOTION_TUNE`

| 名前          | 値    | 単位・意味                               |
| ------------- | ----- | ---------------------------------------- |
| `walkSpeed`   | 6     | m/s。脚の振りが最大になる速さ            |
| `idleSpeed`   | 0.3   | m/s。これ以下では脚は止まる              |
| `walkRate`    | 6     | 1/s。振りが増減する速さ                  |
| `airRate`     | 12    | 1/s。脚が曲がる・戻る速さ                |
| `boostRate`   | 8     | 1/s。傾きと噴射が出入りする速さ          |
| `lean`        | 0.2   | rad。ブーストで前に傾く角度              |
| `flameLength` | 0.22  | 噴射の長さ（機体の高さの割合）           |
| `flameSize`   | 0.035 | 噴射の太さ（同）                         |
| `flameShow`   | 0.02  | ブーストの割合がこれを超えると噴射を描く |
| `recoilBack`  | 0.06  | 撃った腕が引かれる距離（同）             |
| `recoilTime`  | 0.16  | s。腕が戻る時間                          |
| `landDip`     | 0.05  | 着地で沈む深さ（同）                     |
| `landSpeed`   | 10    | m/s。この落ちる速さで最大に沈む          |
| `landTime`    | 0.2   | s。沈んだ体が戻る時間                    |

## カメラ・手応え・FCS

本体（`src/view/play.ts`）と広場（`#view-arena`）のカメラは、固定方位の見下ろし（クォータービュー）で、`QUARTER_TUNE`（D-50）を使う。本体の値は `?q.<項目>=<値>`（例 `?q.height=30`）で URL から上書きできる（数値でない値、範囲外の値、知らない項目は無視する。`fov` は 1〜179、`height`・`back`・`lag`・`zoomRange`・`zoomLag` は 0 以上、`zoomScale` は 1 以上だけを使う）。高さ 6m 以上の物（防波堤・要塞の壁・バンカー）は透かさないので、画面の下側にある高い壁の裏で機体が隠れることがある（既知の制限。屋内のカットアウェイと一緒にあとで直す）。

| 名前         | 値   | 単位・意味                                                                         |
| ------------ | ---- | ---------------------------------------------------------------------------------- |
| `azimuth`    | π/4  | rad。画面の上が指す向き（機体の yaw と同じ約束。前進方向の -z が画面の右上に来る） |
| `height`     | 25   | m。注視点からカメラまでの高さ（俯角は約 51 度）                                    |
| `back`       | 20   | m。注視点からカメラまでの水平距離（画面の下の方向へ）                              |
| `lead`       | 3.75 | m。注視点を機体から画面の上の方向へずらす距離                                      |
| `lookHeight` | 1.2  | m。注視点の、機体の足元からの高さ                                                  |
| `fov`        | 58   | 度。縦の画角                                                                       |
| `lag`        | 0.23 | s。追従の時定数（フレーム数ではなく秒で書くので、fps で速さが変わらない）          |
| `zoomScale`  | 1.4  | 倍。大きい敵が近い間、`height` と `back` をこの比まで伸ばす（注視点は変えない）    |
| `zoomRange`  | 90   | m。大きい敵が機体からこの距離以内に生きていれば引く                                |
| `zoomLag`    | 0.6  | s。引く・戻すの時定数。0 で遅れなし                                                |

大きい敵で引く（SB-2160）: 中ボス（`warden`）、沿岸砲台の主砲（`gun`）と要塞の機関砲（`fortressGun`）が `zoomRange` 以内に生きている間、`src/logic/quarterZoom.ts` の `wantsWide` が引き、`stepZoom` が `zoomScale` へ `zoomLag` で寄せる（倒れた敵・目標は数えない。眠っている敵も距離が近ければ数える）。距離は、敵は中心の水平距離、目標は箱（`Aabb`）の地面での最近点までの水平距離で測る。引くのは `height` と `back` を同じ比で伸ばすだけで（`zoomedTune`）、`fov`・`lead`・`lookHeight` は変えないので、注視点はそのままでカメラだけが遠ざかる。現在の比は `view.quarter.zoom`（1〜`zoomScale`）に見た目として持ち、`GameModel` には入れない。カットシーン中は引かない（`zoom` を 1 に戻し、カットシーンの姿勢をそのまま使う）。カットシーンが終わると 1 から `zoomLag` で寄せる。照準（`aimPointOf`）は描いた姿勢 `view.quarter.pose` から地面の点を出すので、引いた姿勢でもカーソルと地面は合う。広場（`#view-arena`）も `drawPlay` を通るので同じく引くが、広場の敵は量産機だけなので、ふだんは引かない。浜の機銃座（`emplacement`）は数えない（上陸から6基が立っていて、前半ずっと引いたままになるため）。

高さが `FADE_TUNE.wallHeight`（6m）未満の物は壁にしない（SB-2048）。

- 壁と透かす物（SB-2048）: 物の高さ（`PROP_SIZE` の `h` に物の `scale` を掛けたもの）が `FADE_TUNE.wallHeight`（6m）以上なら壁で（seawall 6m・bunker 6m・stairs・ramp・cliff・fortWall 12m、目標の pillbox 6m・depot 6m・gun 8m・magazine 8m・fortressGun 10m、上陸の艇。トーチカ（pillbox・bunker）はちょうど 6m なので壁のまま）、`FADE_TUNE.wallHeight` 未満の物（hedgehog 3m・block 4m・wreck 5m・lowWall 0.85m）は壁にせず、透かす。大きい壁まで透かすと壁の向こうの敵が見えて遮蔽の意味が無くなるので、透かすのは低い物だけ。分けるのは `buildWorld`（`src/view/world.ts`）で、`lowRects`（`src/view/fade.ts`）が決める。`FADE_TUNE.wallHeight` を 0 にすると全部が壁に戻る
- 低い物の透かし（SB-2048）: `fadeStep`（`src/view/fade.ts`）が毎フレーム、画面のカメラの位置から機体の胸（足元から `MECH_TUNE.height / 2`）への線を見て、その線が低い物の箱を（x・z に `FADE_TUNE.fadePad` 広げて）通る物、またはカメラがその箱の中に入った物を、`FADE_TUNE.fadeIn` 秒で不透明度 `FADE_TUNE.fadeOpacity` まで下げる。線から外れたら `FADE_TUNE.fadeOut` 秒で戻る。カメラの距離・位置は低い物では変わらない。描き方は、透かす間だけその物のコピーを、同じ種類の透明な双子の InstancedMesh（種類ごとに 1 つ、12 コピー分。コピーごとの不透明度を頂点属性 `instanceFade` で持つ）へ移し、元のコピーは大きさ 0 にする。透かしている種類だけ 1 draw 増え、透かす物の数では増えない。透かしの前に壊れた物は元のコピーへ戻してから壊す。機体自身の半透明（`MECH_TUNE.fadeDist`、`setProtoOpacity`）とは別の仕組みで、材質も別

手応えの基準・照準の円・カットシーンの画角は `FOV_TUNE`（SB-2196）。

| 名前       | 値  | 単位・意味                       |
| ---------- | --- | -------------------------------- |
| `feel`     | 72  | 度。手応えの基準の画角           |
| `ring`     | 72  | 度。照準の円の大きさを決める画角 |
| `cutscene` | 72  | 度。カットシーンの画角           |

低い物の透かしは `FADE_TUNE`（SB-2196）。

| 名前          | 値   | 単位・意味                                                                                             |
| ------------- | ---- | ------------------------------------------------------------------------------------------------------ |
| `wallHeight`  | 6    | m。この高さ以上の物を壁にする。未満は壁にせず、カメラと機体の間に入ると透かす。0 で全部が壁（SB-2048） |
| `fadeOpacity` | 0.35 | 0〜1。透かした物の不透明度                                                                             |
| `fadeIn`      | 0.12 | s。物が間に入ってから `fadeOpacity` まで透けるまでの時間                                               |
| `fadeOut`     | 0.25 | s。間から外れてから元の濃さに戻るまでの時間                                                            |
| `fadePad`     | 0.5  | m。カメラから機体への線が、物の箱の横をこれだけ外れて通っても透かす（x・z）                            |

手応えの演出の出発点は `FEEL_TUNE`（SB-025）。

| 名前          | 値    | 単位・意味                                                    |
| ------------- | ----- | ------------------------------------------------------------- |
| `boostFov`    | 10    | 度。ブースト中に広げる画角                                    |
| `fovRate`     | 8     | 1/s。画角が目標に寄る速さ                                     |
| `landShake`   | 0.35  | m。落ちる速さ 10m/s の着地の揺れ                              |
| `fireShake`   | 0.06  | m。撃ったときの揺れ                                           |
| `damageShake` | 0.2   | m。機体が弾を受けたときの揺れ                                 |
| `shakeDecay`  | 10    | 1/s。揺れが収まる速さ                                         |
| `hitStop`     | 0.025 | s。敵を倒したときに機体を止める時間（連射の命中では止めない） |
| `dust`        | 1     | 砂煙の量の倍率（0 で出さない）                                |
| `fireRate`    | 8     | 発/秒。撃ち続けたときの1秒の数                                |

照準装置（FCS）の出発点は `FCS_TUNE`（SB-060）。角度は度、距離は m、速さは度/秒、時間は秒。

| 名前          | manual | soft | hard | 単位・意味                                                                                                                                                                                         |
| ------------- | ------ | ---- | ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `cone`        | 0      | 10   | 12   | 度。吸着の円錐の半径（半角）。`soft`・`hard` が使い、`manual` は使わない                                                                                                                           |
| `range`       | 200    | 200  | 180  | m。的の中心が胸からこの距離までのものを狙える                                                                                                                                                      |
| `spread`      | 0.5    | 0.8  | 1.5  | 度。撃った弾が向きからずれる円錐の半径                                                                                                                                                             |
| `nearRange`   | 15     | 20   | 15   | m。この距離より近い的は、寄せを待たず直接狙い、散らしも `nearSpread` から `spread` へ戻す                                                                                                          |
| `nearSpread`  | 0.25   | 0.25 | 0.5  | 倍。0m での散らしの `spread` に対する割合（`nearRange` で 1 倍）                                                                                                                                   |
| `pull`        | 0      | 25   | 0    | 度/秒。`soft` が的へ狙いを引き寄せる速さ。ほかの型は 0                                                                                                                                             |
| `lockTime`    | 0      | 0    | 0.35 | 秒。`hard` が円の中の的を捕まえるまで入れ続ける時間。ほかの型は 0                                                                                                                                  |
| `trackRate`   | 0      | 0    | 90   | 度/秒。`hard` が捕まえた的へ銃口を向ける速さ。ほかの型は 0                                                                                                                                         |
| `breakCone`   | 0      | 0    | 20   | 度。`hard` が捕まえた的を外す、照準の線からの角度。ほかの型は 0                                                                                                                                    |
| `flat`        | —      | —    | —    | true のとき、円錐の角度と届く距離を水平（x・z）だけで測る（SB-2120）。`FCS_TUNE` のどれも使わない                                                                                                  |
| `FCS_QUARTER` | —      | —    | —    | 本体と広場が PC の `aimAt`・タッチの入力で使う値の組。`flat: true`・`cone` 20・`range` 45・`spread` 0.8・`nearRange` 12・`nearSpread` 0.25・`pull` 720・`lockTime` 0・`trackRate` 0・`breakCone` 0 |

本体と広場（`#view-arena`）は見下ろしの入力のとき `FCS_QUARTER` を `soft` として使う。見下ろしの入力は、移動の基準の向き `frame` か、指した地面の点 `aimAt` のどちらかを持つもの（PC の `aimAt`、タッチの `frame` と `aimAt`）。`FCS_QUARTER` は `FCS_TUNE` に入れない（`FcsKind` を広げないため）。`frame` も `aimAt` も無い入力（ボット・テスト・開発用の入口）は `FCS_TUNE.soft` を使う。

タッチの右のドラッグの狙いは `src/data/touch.ts` の `TOUCH_TUNE`（仮）。

| 名前          | 値  | 単位・意味                                                                                                                                |
| ------------- | --- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `aimReach`    | 20  | m。右のドラッグの狙う点を、機体の足元からドラッグの画面の向きへ置く距離。`FCS_QUARTER.range`（45）の中、`FCS_QUARTER.nearRange`（12）の外 |
| `aimDeadzone` | 16  | px。これ以下のドラッグは右を触っていない扱いにする                                                                                        |

- テスト: `test/unit/touchAim.test.ts`（画面の向きと地面の向きの変換・死域・`aimReach` の距離・右を触っていない間は向きを保つこと・スティックだけで歩いても照準が回らないこと）、`test/integration/touchTwinStick.test.ts`（スティックの上の移動・`aimAt` と `frame` の `FCS_QUARTER`・`frame` も `aimAt` も無い `FCS_TUNE.soft`）、`test/unit/input.test.ts`（スティックの閾値）、`test/e2e/touch.test.ts`（右のドラッグの始点からの差・スティックは出ない・視点のドラッグ）

## 上陸戦の迫力（FX）

上陸戦の迫力の出発点は `FX_TUNE`（SB-045）。段階 2（中）の値で、`FX_STAGES` が段階 0（切る）・1（弱）・3（強）の上書きを持つ。色は `0xRRGGBB`。本体の出撃は `LOOKS` の M1 の行（`FX_TUNE`）で、`pixel`・`saturate`・`contrast`・`sepia`・`haze`・`fogColor`・`skyColor`・`light`・`sun`・`groundColor` の10項目を使う。戦場の層（歩兵ドロイド・砲撃・煙・曳光弾・飛行機・砲弾穴）は本体にも `FX_TUNE` の値（段階 2）で出る（下の「戦場の層」）。`#view-fx` は `FX_TUNE`（歩兵ドロイド 300・5 秒・分隊なし）を使う。本体の歩兵ドロイドの波は `PLAY_BATTLE_TUNE` を使う（下の「戦場の層」）。

| 名前              | 値       | 単位・意味                                                                                                        |
| ----------------- | -------- | ----------------------------------------------------------------------------------------------------------------- |
| `pixel`           | 0.4      | 描く解像度の倍率（1 で等倍、0.25 で 1/4。引き伸ばしは `image-rendering: pixelated`）                              |
| `saturate`        | 0.61     | canvas に掛ける CSS の `saturate`                                                                                 |
| `contrast`        | 1.01     | 同じ `contrast`                                                                                                   |
| `sepia`           | 0.16     | 同じ `sepia`                                                                                                      |
| `haze`            | 0.25     | 霧の近い側を手前に寄せる割合（0 で `#view-map` と同じ見た目）                                                     |
| `fogColor`        | 0x9aa9b0 | 霧の色                                                                                                            |
| `skyColor`        | 0x93a3ac | 空（背景）の色                                                                                                    |
| `light`           | 0.6      | シーンの全部の光の強さに掛ける倍率（1 で今のまま）                                                                |
| `sun`             | 1        | 太陽（`DirectionalLight`）だけにさらに掛ける倍率（1 で今のまま）                                                  |
| `groundColor`     | 0x7a6a4f | 地面の色（`0xRRGGBB`。海沿いは濡れて暗い）                                                                        |
| `shellEvery`      | 10       | s。何秒に1発落ちるか（0 で無し）                                                                                  |
| `shellNear`       | 17       | m。機体からこの距離より内側には落とさない                                                                         |
| `shellFar`        | 70       | m。機体からこの距離までの輪の中に落とす                                                                           |
| `shellShake`      | 0.14     | m。10m で落ちたときの揺れ（距離で減らす）。機体の近くの爆発の揺れと合わせて `FEEL_TUNE.shakeMax` を超えない       |
| `smokeLife`       | 5.5      | s。砲撃の煙が残る時間                                                                                             |
| `smokeCubes`      | 10       | 個。1発で出る煙の塊の数                                                                                           |
| `smokeMax`        | 270      | 個。同時に出せる煙の塊の上限                                                                                      |
| `wreckSmoke`      | 3        | 本。マップの残骸から立ち続ける煙の柱の数（出撃の `PLAY_BATTLE_TUNE` は 0。残骸の柱は 1440 の空気が立てる）        |
| `smokeColor`      | 0xb0aaa0 | 出たばかりの煙の色                                                                                                |
| `smokeDark`       | 0x3f3d3a | 消える直前の煙の色                                                                                                |
| `craters`         | 90       | 個。最初からマップに散らす砲弾穴の数（0 で無し）                                                                  |
| `craterMin`       | 2.5      | m。砲弾穴の半径の最小                                                                                             |
| `craterMax`       | 8        | m。砲弾穴の半径の最大                                                                                             |
| `craterWater`     | 0.2      | 水が溜まっている穴の割合（0〜1）                                                                                  |
| `shellCrater`     | 1        | 砲撃が落ちた所に新しい穴を残すか（0 か 1）                                                                        |
| `craterCap`       | 50       | 個。砲撃で増やす穴の上限。超えたら古いものから消す                                                                |
| `tracers`         | 15       | 本/秒。画面を横切る曳光弾の数（0 で無し）                                                                         |
| `tracerSpeed`     | 80       | m/s。曳光弾の速さ                                                                                                 |
| `allies`          | 300      | 体。1波に出す味方の体数（0 で無し）。`#view-fx` の既定                                                            |
| `allyWaves`       | 5        | s。何秒ごとに次の波を出すか（0 で次の波を出さない）                                                               |
| `allySpeed`       | 2        | m/s。味方の進む速さ                                                                                               |
| `allyDeathRate`   | 0.1      | 1体が1秒に倒れる確率（0 で1体も倒れない）                                                                         |
| `allyCatchGap`    | 40       | m。機体の後ろ（海側）にこれより離れた味方が歩く速さを上げ始める距離（SB-2044。本体は `BATTLE_TUNE` が 15。SB-2333 で 40 から縮めた。群れの中で味方を待つ時間が長かったため）    |
| `allyCatchMul`    | 1        | 倍。`allyCatchGap` の2倍離れたときの歩く速さの倍率（1 で速めない。`#view-fx` は追う機体が無いので 1。本体は 4。SB-2333 で 2.5 から上げた） |
| `allySpawnBehind` | 0        | m。機体がこの線の先へ進んだあと、新しい波を海の縁ではなく機体のこれだけ後ろに出す（0 で海の縁。本体は 60）        |
| `squads`          | 0        | 隊。1波のうち機銃座へ歩く分隊の数（0 で分隊にしない）                                                             |
| `squad`           | 0        | 体。1分隊の体数（0 で分隊にしない）                                                                               |
| `squadFallShare`  | 0        | 分隊のうち、機銃座から `squadFallRadius` 以内で倒れる割合（0〜1、0 で1体も倒れない）                              |
| `squadFallRadius` | 0        | m。機銃座からこの距離に入った分隊が倒れる（0 で1体も倒れない）                                                    |
| `shellFallRadius` | 0        | m。着弾からこの距離にいる歩兵ドロイドが倒れうる（0 で1体も倒れない）                                              |
| `shellFallShare`  | 0        | 半径 `shellFallRadius` の中の歩兵ドロイドが倒れる確率（0〜1、0 で1体も倒れない）                                  |
| `planes`          | 8        | 機。同時に飛ぶ飛行機の数（0 で無し）                                                                              |
| `planeHeight`     | 80       | m。飛行機の高さ                                                                                                   |
| `planeSpeed`      | 30       | m/s。飛行機の速さ                                                                                                 |

本体の出撃の戦場の層は `PLAY_BATTLE_TUNE`（`FX_TUNE` に `BATTLE_TUNE` の戦場の値だけを重ねたもの）。`BATTLE_TUNE.allyDeathRate` と `BATTLE_TUNE.squadFallShare` は 0 で、本体では理由のない死と分隊の台本の死は起きない（SB-2271。分隊は機銃座へ歩き、機銃座の射撃が倒す）。`#view-fx` は `FX_TUNE` のまま。

歩兵の体力と、敵が歩兵を狙う値は `INFANTRY_TUNE`（SB-2271、仮）。

| 名前                     | 値  | 単位・意味                                                              |
| ------------------------ | --- | ----------------------------------------------------------------------- |
| `hp`                     | 28  | 歩兵1体の体力（仮）                                                     |
| `targetShare`            | 0.6 | 敵の1発が機体ではなく歩兵へ行く割合（仮）                               |
| `postedMul`              | 0.2 | 陣取った・待ち線で待つ兵が受けるダメージの倍率（仮）                    |
| `shellDamage`            | 34  | 歩いている兵が砲撃で受けるダメージ（仮。1発で倒れる）                   |
| `shellDamageProne`       | 17  | 陣取った・待ち線で待つ兵が砲撃で受けるダメージ（仮。2発で倒れる）       |
| `hitChance`              | 0.5 | 歩兵へ向けた1発が当たる確率（仮）                                       |
| `sweepRadius`            | 3   | m。機銃座の1発が、選んだ兵のまわりで薙ぐ半径（仮）                      |
| `shotDamage.grunt`       | 7   | 仮。歩いている兵を4発で倒す                                             |
| `shotDamage.assault`     | 5   | 仮                                                                      |
| `shotDamage.heavy`       | 28  | 仮。歩いている兵を1発で倒す                                             |
| `shotDamage.emplacement` | 5   | 仮                                                                      |
| `targetedSec`            | 1.5 | s。最後に狙われてから「狙われている」と見る長さ（仮。票2272の印が読む） |

要塞の壁と門の値は `CROWD_WALL_TUNE`（SB-2284、仮）。門は `CROWD_GATES`（`FORTRESS_TUNE.seaWallZ` の z に、`FORTRESS_TUNE.seaGate` の幅の海の門1つ）。

| 名前         | 値  | 単位・意味                                            |
| ------------ | --- | ----------------------------------------------------- |
| `gateMargin` | 2   | m。門の海側の面から、門に並ぶ点までの海側の距離（仮） |
| `wallRadius` | 0.6 | m。歩兵が要塞の壁に寄れる最短の距離（仮）             |

## 敵

敵は `src/data/enemies.ts` の表 `ENEMIES`（`Record<EnemyKind, EnemyDef>`）に置く。値はどれも仮。種類は4つ: `grunt`（射撃。量産機）、`assault`（突撃。速くて柔く、近くまで詰めて撃つ）、`heavy`（重装。遅くて硬く、遠くから間隔の長い重い1発）、`emplacement`（機銃座。動かず、機体への向きを扇に掃射する）。

| 項目           | `grunt`（射撃） | `assault`（突撃） | `heavy`（重装） | `emplacement`（機銃座） | 単位・意味                                                                                                    |
| -------------- | --------------- | ----------------- | --------------- | ----------------------- | ------------------------------------------------------------------------------------------------------------- |
| `hp`           | 20              | 20                | 120             | 140                     | 体力                                                                                                          |
| `height`       | 3               | 2.4               | 3.5             | 2.2                     | m。高さ。重装は射撃より高く自機 4m より低い                                                                   |
| `radius`       | 0.75            | 0.6               | 0.75            | 1.4                     | m。当たりの半径（箱は `radius` の2倍四方で、高さは `height`）                                                 |
| `speed`        | 3.5             | 6.5               | 2.2             | 0                       | m/s。歩く速さ。突撃は自機の歩き 8 に近い。機銃座は動かない                                                    |
| `notice`       | 120             | 120               | 120             | Infinity                | m。この距離に機体が入ると起きる。機銃座は `notice` では起きず、台本の `wake` で起きる（置いた時は眠っている） |
| `stopDist`     | 25              | 4                 | 35              | 0                       | m。ここまで近づき、機体への線が通っていれば歩くのをやめる（線が通らない間は止まらない）                       |
| `fireRange`    | 80              | 30                | 100             | 180                     | m。機体がこの中にいると撃つ。弾の射程もこれ                                                                   |
| `fireInterval` | 1.5             | 1                 | 3.5             | 2.4                     | s。撃つ間隔。掃射を持つ種類では最初の掃射までの待ち                                                           |
| `damage`       | 4               | 3                 | 12              | 3                       | 1発が減らす機体の装甲                                                                                         |
| `bulletSpeed`  | 150             | 150               | 130             | 170                     | m/s。弾の速さ                                                                                                 |
| `spread`       | 3               | 5                 | 2               | 3                       | 度。撃つ向きのずれ                                                                                            |
| `static`       | —               | —                 | —               | true                    | 省略できる。真なら歩かず、落ちず、ほかの敵に押されない。それでも撃つ                                          |
| `burst`        | —               | —                 | —               | あり                    | 省略できる。持つと1発ではなく掃射                                                                             |

- `hp` の内訳: `grunt` 20 は機関砲2発・砲1発、`assault` 20 は機関砲2発、`heavy` 120 は機関砲12発・砲2発、`emplacement` 140 は機関砲14発・砲3発で倒れる
- `burst`（`emplacement`）: `shots` 6・`arcDeg` 36・`interval` 0.16・`rest` 2.4。`shots` 発を `interval` 秒ごとに、機体への向きを `-arcDeg/2` から `+arcDeg/2` まで等分に回して撃ち、`rest` 秒待つ

`ENEMY_CHEST` = 0.7 は、敵が撃つ高さの、高さに対する割合。

波ごとの配分（`M1_WAVE_ENEMY`。種類は `map.spawns[波]` の順に並べる）:

| 波               | 出る数 | 種類（`map.spawns` の順）                                |
| ---------------- | ------ | -------------------------------------------------------- |
| `b-squad`        | 6      | `heavy`・`assault`・`grunt`・`grunt`・`assault`・`grunt` |
| `b-emplacements` | 6      | `emplacement`×6                                          |
| `depot-guard`    | 4      | `grunt`・`grunt`・`grunt`・`emplacement`                 |
| `seawall-drop`   | 6      | `assault`・`grunt`・`heavy`・`grunt`・`assault`・`grunt` |

M1 の台本（`M1.waves`）が出す波は `b-squad`・`b-emplacements`・`depot-guard` と、敵の居ない砲撃だけの波 `shelling`（SB-1820）で、敵の数は 6・6・4。`seawall-drop` は表と `M1B_HAND` の `spawns` に場所が無く、どの cue も出さない（防波堤の上から降りる仕組みの例として表に残す）。このほかに守備の2波 `line1-hold`・`pillbox-hold` が `beach` cue で5体ずつ出る（SB-2015。下の「持ち場」）。`b-emplacements` は `beach` cue（導入が終わる時）が `dormant` で6基とも置き、`ashore`（機体が艇を降りた）で一番手前の1基（`b-emplacements-1`、x −30・z 147）だけを `wake` し、`pillboxes` cue（B に入る）で残りを `wake` する（SB-1975）。置かれた時から見えていて撃って壊せるが、起きるまで `notice` では起きず撃たない。最初の掃射は起きてから `fireInterval`（2.4 秒、`burst.rest` と同じ値）を待ってからで、撃つのは射程の中に機体がいて線が通る基だけ。前の線のハリネズミが間にある基は機体が近づくまで撃たない。

敵の動き（`stepEnemy` in `src/logic/enemies.ts`。`EnemyState` は `id`・`wave`・`kind`・`x`・`z`・`y`・`vy`・`yaw`・`hp`・`awake`・`dormant`・`wait`・`burstLeft`・`fallback`・`fallbackHold`・`post`・`fallbackPost`・`holdOut`・`holdLeft`）:

- 出る: 台本の `spawn` で、波の名前が `M1_WAVE_ENEMY`（`src/data/enemies.ts`。波の名前ごとに `map.spawns[波]` の場所の順に並べた種類の配列）にあれば、i 番目の場所に i 番目の種類の敵を1体ずつ出す（`spawnWave` in `src/logic/game.ts`）。配列の長さが `map.spawns[波]` の場所の数と違う波は出さない。高さ `y` は `M1_WAVE_DROP`（`src/data/enemies.ts`。`seawall-drop` が防波堤の高さ `PROP_SIZE.seawall.h` = 6m。表に無い波は地面の 0）。id は `<波>-<番号>`（番号は1から）。場所が無ければ出さない。`spawn` に `dormant: true` を付けると眠ったまま置き、台本の `wake` まで `notice` では起きない。`beach-mortar`（迫撃砲）と `battery`（ボス）は表に入れず、出さない。出たとき出来事 `spawned`（`wave`・`count`）を残す
- 起こす: 台本の `wake` は、波の名前なら生きているその波の敵を全部、敵の id ならその1体を起こす（`wakeEnemies` in `src/logic/game.ts`）。倒れている敵は起こさない。起きた敵は `dormant` を下ろす
- 寝る: 起きる前は動かず撃たない。機体が地面での距離で `notice` に入ると起き、一度起きたら寝ない。`dormant` の敵は `notice` に入っても起きず、`wake` だけが起こす
- 降りる: `y` が 0 より大きい敵（表では `seawall-drop`。M1 の台本は今出さない）は、起きる前でも落ちる（`fall` in `src/logic/enemies.ts`）。毎フレーム `vy` を `DROP_GRAVITY`（20 m/s²）で下へ増やして `y` を動かし、同時に海（+z）へ `DROP_PUSH`（10 m/s）で跳ぶ（防波堤の海側の面 z −65 から離れて降りるため）。落ちている間は壁を無視し、撃たず、歩かない。`y` が 0 以下になったら地面に着き、`pushOutCircle` で壁の外へ押し出す。`enemyBox` の y は足元 `y` から `y` + `height`（機体の弾は落ちている敵にも当たる）。`src/view/enemies.ts` は `y` の分だけ上に描く
- 歩く: 起きると機体へ向く（`yaw`）。`static: true` の種類（機銃座）は歩かず、落ちず、押されない。それでも向きと撃つ判定は同じ。`stopDist` は種類ごとに違い（突撃 4m・射撃 25m・重装 35m・機銃座 0m）、`stopDist` の外では歩き、`stopDist` の中でも機体への線（撃つときと同じ判定）が通らない間は歩き続ける。線が通っていて `stopDist` 以内なら止まって撃つ。線が通って `stopDist` の外なら、`stopDist` を越えて進まない。歩く先は `navTarget`（下の「敵の道」）が返す点で、道が引けないときは機体そのもの。1フレームの歩幅は `speed` × dt で、歩く先を越えない。物の四角（`game.rects`）からは `pushOutCircle` で押し出されるので、壁に当たると壁に沿って滑る。マップの範囲（`bounds`）の中に `radius` 分だけ入った所から出ない
- 持ち場（SB-2015）: `line1-hold`・`pillbox-hold` の敵は `post`（`DEFENDER_POSTS` in `src/data/defenders.ts` の添字）を持ち、`stepHolder` が動かす。持ち場は隠れる点と身を出す点の2つで、`holdLeft` の間ずっと隠れ、`DEFENDER_TUNE.peekSec` の間だけ身を出し、線が通れば `DEFENDER_TUNE.fireInterval` ごとに1発撃つ。歩く敵のように機体へ寄らず、`notice` でも持ち場を離れない（`keepApart` も呼ばないので、持ち場から押されない）。身を出している間だけ撃ち、隠れている間は撃たない。`awake` は `notice` で立つが、立たなくても持ち場から動かない
- 崩れる（SB-2015）: 節目の `payoff` が `applyPayoff` から `routeDefenders` を呼ぶ。`breach` は `line1` の持ち場を、`bunker1` は `firstRout` の付いた（トーチカ1基目の周りの）`pillbox` の持ち場を、`bunker` は残りの `pillbox` の持ち場を、`post.next` の点へ走らせる（`fallback` と `fallbackPost`）。走る間は機体に背を向け、撃たない（歩く敵の `fallback` と同じ `stepEnemy` の道）。持ち場の敵の走りは `run` で、自分の線のハリネズミには押し出されず（敵の通る切れ目を使う扱い）、マップの外にだけ出ない。着くと `holdAt` がその点の持ち場に変え、隠れる/身を出すをやり直す。`next` が null の最後の線はそこで持ち続ける
  | 名前（`DEFENDER_TUNE`） | 値 | 単位・意味 |
  |------|----|------------|
  | `hideSec` | 2.6 | s。持ち場で隠れている長さ |
  | `peekSec` | 3 | s。身を出している長さ |
  | `stepSpeed` | 4.5 | m/s。隠れる点と身を出す点を行き来する速さ |
  | `arrive` | 0.5 | m。持ち場の点に着いたと見る距離 |
  | `firstWait` | 1.2 | s。身を出してから最初の1発まで |
  | `fireInterval` | 2.8 | s。身を出している間の1発から次まで |

- 離れる: 生きていて地面にいる他の敵が `SEPARATION_DIST`（2.5m）より近いと、その敵から遠ざかる向きに、近いほど強く押される（0 の距離で `SEPARATION_SPEED` = 3 m/s、`SEPARATION_DIST` で 0）。歩いていても止まっていても押される。全く同じ所の2体は id の順で左右に分かれる。押したあとも壁の外へ押し出す（`keepApart` in `src/logic/enemies.ts`）。機銃座は押されず、ほかの敵を押しもしない
- 撃つ: 機体が `fireRange` の中にいて、胸（高さの `ENEMY_CHEST`）から機体の胸への線が物の箱（`game.propBoxes`）と壊れていない目標の箱に遮られないとき（この判定はそのフレームの歩く前の位置で1回だけ行い、止まるかどうかの判定と撃つ判定に使う）、`wait` が 0 になるたびに1発撃ち、`wait` を `fireInterval` に戻す。起きた直後は `fireInterval` 待ってから。向きは `spreadDir(…, spread, stream('enemies'))` で散らす。自機への線が通らないときも、`fireRange` の中で `pickAlly`（`src/logic/allyHit.ts`）が選ぶ、物と目標の箱に遮られていない一番近い立っている味方機がいれば、`wait` が 0 になるたびにその味方機を撃つ（SB-2308）。歩く先は今までどおり自機で、狙いだけが味方機へ向く。味方機への弾は自機への弾にせず、`allyHit.ts` の `allyHitChance` と `allyShotDamage` で当たりと体力を決める（自機への線が通るときは今までどおりで、歩兵・味方機への振り分けもそのまま）。味方機もいなければ撃たずに待つ（歩き続けて線の通る所を探す）。`burst` を持つ種類（機銃座）は今までどおり自機への線が通るときだけ掃射する。持ち場の守り（`stepHolder`）も同じで、身を出している間に自機への線が通らなければ味方機を狙う
- 掃射: `burst` を持つ種類（機銃座）は、`wait` が 0 になるたびに `burstLeft` を1減らし、`index = shots - burstLeft - 1` から `-arcDeg/2 + arcDeg × index / (shots - 1)` 度だけ機体への水平の向きを回して撃つ（`spread` の散らしはその上に重ねる）。1発ごとに `wait` を `burst.interval` にし、最後の1発のあと `burstLeft` を `shots` に戻して `wait` を `burst.rest` にする。掃射の途中で線が通らなくなったら、その掃射をやめて `burstLeft` を `shots` に戻し、`burst.rest` 待つ（`stepPillbox` と同じ考え）。乱数は `stream('emplacements')` から引き、歩く敵の `enemies` の列を動かさない。`burst` を持たない種類は1発ずつ撃つ
- 敵の道（`src/logic/nav.ts`。何も import しない純粋なファイルで、検査の格子と同じ考え方）: 壁を回り込む道を、2m 四方の格子（`CELL`）と機体までの歩数で引く
  - 格子（`buildNavGrid`）: マップの範囲を 2m 四方に切り、中心が `game.rects` のどの四角からも「半径 + `NAV_MARGIN`（0.25m）」より近い格子を塞ぐ。半径は歩く敵の種類のうち最大の `radius`（`NAV_RADIUS` in `src/logic/game.ts`。0.75m で、塞ぐ距離は検査の機体と同じ 1m。動かない機銃座は入らない）。階段・坂・目標の四角も敵には壁（敵は登らないため）。壊した物は `game.rects` から抜けるので、`rectCount` が変わったら格子を作り直す。目標は `game.rects` から抜けないので、壊れたときに `game.nav.grid` を捨て、次の歩く敵のフレームで作り直す（`damageTarget` in `src/logic/game.ts`）
  - 歩数（`buildNavField`）: 機体のいる格子（塞がれていれば `NAV_GOAL_REACH` = 5 格子以内でいちばん近い空き）を 0 として、4方向の幅優先で各格子の歩数を数える。たどり着けない格子は `FAR`（65535）
  - 歩く先（`navTarget`）: 敵から機体への直線が塞がれた格子を通らなければ機体そのもの。通るなら、敵のいる格子から歩数の少ない隣（8方向。斜めは両側が空いているときだけ。同じ歩数なら機体に近いほう）を `NAV_LOOKAHEAD`（6）格子まで先へたどり、敵から直線で行ける最も遠い格子の中心を返す（角でだけ曲がる）。敵が壁沿いで塞がれた格子の中にいるときは、まわりでいちばん歩数の少ない格子から始める。機体が囲われていて歩数がつかないときは null（まっすぐ歩く）。直線の判定は `NAV_SAMPLE`（1m）ごとの点で、始まりの格子は数えない
  - 作り直し（`stepNav`）: `game.nav`（`NavState`）が持つ。生きていて `speed > 0` の敵がいるフレームだけ呼ぶ（機銃座だけが残ったら作らない）。格子は最初と `rectCount` が変わったとき、歩数は格子を作ったときと、機体が別の格子に移ったとき（前の作り直しから `NAV_REBUILD_GAP` = 0.25 秒以上たっていれば）に作り直す。M1 の手書きマップ（四角 603 個）で、歩数の作り直しは1回 約 0.3 ms、格子は約 3 ms（壊せる物が壊れたときだけ）
  - 保存: `nav` は四角から作り直せるので、チェックポイント（`snapshotOf`・`GameSnapshot`）にも中断（`suspendOf`・`SuspendedGame`）にも入れず、戻したときは `newNav()`
- 倒れる: 体力 0 の敵は `game.enemies` に残るが、動かず、撃たず、弾も当たらない。FCS の対象にもならない。出来事 `enemyDown`（`id`・`x`・`y`・`z`）を出し、`y` は倒れた所の面の高さ（`blastFaceHeight`）と敵の足元の高いほう（落ちている途中なら足元）。爆発はその高さに `BLAST_LIFT.small` を足した所に出る
- 波が終わる: 波の敵が全部倒れると、`checkWaves` が台本に `cleared`（`wave`）を渡す。台本が覚えるので1回だけ。敵を出さなかった波には渡さない
- FCS: 生きている敵も `fcsTargets` に入る。`aimTarget` は目標か敵の id
- 見えない相手には寄らない: 胸から相手の箱の中心への線が、物の箱か壊れていない目標の箱（相手自身の箱は除く）に先に当たる相手は、生きていても `fcsTargets` で生きていない扱いにする（トーチカの陰の敵にソフトロックとロック枠が寄らないため。`inSight` in `src/logic/game.ts`）
- 見た目: `src/view/enemies.ts` が種類ごとの `InstancedMesh`（名前 `sb-enemy-<kind>`、最大 256 体）で描く。歩兵は `src/view/mechProtoBake.ts` の `bakeProtoMech` が `src/data/enemyLooks.ts` の `ENEMY_KITS` のキットを立ち姿で焼いた形で、近距離用（`sb-enemy-<kind>`）と簡易用（`sb-enemy-<kind>-far`）の2つを作る。1体は塗装と発光の2グループなので2ドロー。兵は `ENEMY_DETAIL_DISTANCE`（grunt 45m・assault 40m・heavy 55m）の境目を ±3m の幅で切り替えるので、境目を行き来しても形がちらつかない。簡易形は板を面取りの無い箱にし、丸の分割を減らし、ピストンとボルトを省いた形（1体 2,500 三角形以下）で、頭の3つ目・肩のポッド・武器の輪郭は残す。カメラの後ろと霧（`MAP_FOG.far`）の外の兵はインスタンスに書かないので、描く数と三角形に入らない。形で役割が分かる: 射撃（`grunt`）は小柄で3つ目と小銃、突撃（`assault`）は両肩の4連ポッドとガトリング、重装（`heavy`）は広い胸と左肩の6連ポッド・小銃。機銃座（`emplacement`）は砂袋・銃・盾・射手の部品で描く（6章「敵」の上の節）。色は `PROTO_PALETTES.enemy`（暗い灰＋赤）を形に焼き、倒れた敵は高さを 0.35 倍にして `ENEMY_DOWN_TINT` を掛ける。持ち場で隠れている敵は高さを 0.55 倍にして、遮蔽の陰にしゃがんだ姿で描く（身を出すと元の高さ）。HUD の敵の名前は `target.<kind>`、レーダーの印は赤い点。弾の線は機体のものと敵のもので別々に `MAX_BULLET_LINES` = 96 本までで、6基が同時に掃射しても1基6発（36本）なので足りる（`test/integration/enemies.test.ts` が開放された野原で測る）
- 保存: 敵は `kind` の文字列ごと保存するので、種類を増やしても読める。機銃座の `burstLeft`（掃射の残り）は `EnemyState` の項目なのでチェックポイントと中断に入り、その版を 6 に上げた（5章）。持ち場の `post`・走る先 `fallbackPost`・隠れ/身を出す残りも `EnemyState` の項目なので同じに入り、`SUSPEND_VERSION` を 17 に上げた（SB-2015。5章）。野1の死守の `lastStand` は `GameModel` の項目なので同じに入り、52 に上げた（SB-2361）

## 中ボス（重装指揮機）

SB-1850、SB-2318、SB-2340、SB-2360。中庭の3つの波を片付けただけでは出ず、歩兵が区画 `yard` を確保してから出る。確保の `WARDEN_INTRO.warnDelay`（1.5 秒）後に陸側の門の上の灯りが回り始め、警報が鳴り、無線「門の向こうに大物だ！」（`m1.warden-warn`、重さ `high`）が流れる。`WARDEN_INTRO.warnSec`（2.5 秒）のあと陸側の門の内側から中ボス「重装指揮機」が出る。出るときから自機を向き、歩兵の援護や味方機の弾が当たると、その味方が自機より近ければそちらへ向きを変える（攻撃の狙いは自機のまま）。正面は装甲板で硬い。背中はふだん横と同じで、突進が壁か遮蔽で止まってよろけている間（`exposed`）だけ放熱板が開いて2倍になる。自機が背中側の近くに `vent.after` 秒居続けると、放熱板が赤く光る `vent.telegraph` 秒の予兆のあと、背中側の扇へ排熱の爆風を1回放つ（段階 `vent`）。体力の割合で段階が3つあり、段階1は三連射と突進、段階2は三連射と肩の迫撃砲（入ったフレームに突撃型2機を1回呼ぶ）、段階3は正面の装甲が剥がれて `stage3.frontMul` になり、歩きと旋回が速くなり、突進を `stage3.chargeChain` 回続ける。突進を壁か遮蔽で止めると2秒よろけて背中を出す。倒れると3秒煙を上げて爆発し、出来事 `wardenDown` を1回だけ出す（扉は L7 が開ける。この票では開けない）。出ている間は画面の上に名前と段階の区切りが入った体力ゲージを出し、倒れて `dying` の間は 0 のゲージを残して `wardenDown` で消す（SB-2342。6章「HUD」）。段階が上がったフレームには出来事 `wardenStage`（`id`・`stage`・`x`・`z`）を1回出し、排熱が吹いたフレームには、当たっても外れても出来事 `wardenVent`（`id`・背中の放熱板の `x`・`z`）を出す（避けたことが見て分かるため）。値はどれも仮。定義は `src/data/enemies.ts` の `ENEMIES.warden`（体力・高さ・半径・`navRadius`・歩き・射程・一撃の威力・弾速）と `src/data/warden.ts` の `WARDEN_TUNE`（段階・予兆・隙・突進・迫撃砲・排熱・装甲・味方への反応・倒れ方）・`WARDEN_INTRO`（予告）・`WARDEN_STAGE_FX`（段階が変わるときの演出）、動きは `src/logic/warden.ts` の `stepWarden` と `wardenDamageMul`、`src/logic/game.ts` の `stepEnemies`・`flyBullet`・`stepSupport`・`stepAllyFire`、見た目は `src/view/enemies.ts` の3つの箱と `src/view/play.ts` の赤い帯・爆風・煙・陸側の門の上の灯り・段階が変わるときの爆発、`src/view/wardenStage.ts` の肩の煙と装甲板のかけら。

| 名前（`WARDEN_TUNE`）                             | 値           | 単位・意味                                                                      |
| ------------------------------------------------- | ------------ | ------------------------------------------------------------------------------- |
| `turnRate`                                        | 1.2          | rad/s。機体へ向く速さ。遅いので横へ回り込める                                   |
| `walkOutSec`                                      | 3            | s。門を出てから最初の攻撃まで、撃たない                                         |
| `allyAggroSec`                                    | 2            | s。味方の弾が当たってから、その味方のほうを向いている秒数（仮。SB-2318）        |
| `allyDamageMul`                                   | 0.05         | 味方の弾のダメージに掛ける倍率（正面 0.25 などと掛け合わせる。仮。SB-2318）      |
| `allyRefHp`                                       | 400          | 味方の弾は的の最大体力の割合で削るが、中ボスにはこの体力の割合で当てる（中ボスの体力を上げても味方の弾が強くならないため。仮） |
| `stage2At`                                        | 0.6          | 体力のこの割合以下で段階2（肩の迫撃砲と、突撃型2機の呼び出し）                 |
| `stage3At`                                        | 0.3          | 体力のこの割合以下で段階3（正面の装甲が剥がれ、速くなる）                       |
| `stage3.frontMul`                                 | 0.6          | 段階3の正面に当たったときのダメージの倍率（横・背中は `sideMul`・`backMul`）    |
| `stage3.speedMul` / `stage3.turnMul`              | 1.4 / 1.5    | 段階3の歩きと旋回の速さに掛ける倍率                                             |
| `stage3.chargeChain`                              | 2            | 段階3で、間を空けずに続けて走る突進の回数（2回目もしゃがみを入れる）           |
| `burst.shots` / `burst.interval`                  | 3 / 0.18     | 三連射の弾数と、1発から次まで（s）                                              |
| `burstTelegraph`                                  | 0.6          | s。三連射の前に肩の灯が光る                                                     |
| `burstRest`                                       | 1.5          | s。三連射のあと止まる                                                           |
| `charge.telegraph`                                | 0.8          | s。突進の前にしゃがみ、進む道へ赤い帯を出す                                     |
| `charge.distance` / `charge.speed`                | 25 / 16      | m と m/s。突進の距離と速さ                                                      |
| `charge.damage` / `charge.push`                   | 25 / 3       | 装甲と m。突進が機体に触れたときに1回だけ、装甲を減らし、走る道の横へ押しのける |
| `charge.stagger`                                  | 2            | s。突進が壁か遮蔽で止まったときのよろけ。`exposed` の間は背中が開く             |
| `mortar.count` / `mortar.radius`                  | 3 / 5        | 肩の迫撃砲の弾数と、1発の爆風（m）                                              |
| `mortar.warn` / `mortar.damage` / `mortar.spread` | 2.5 / 20 / 8 | s・装甲・m。予告、威力、機体のまわりへの散らし                                  |
| `mortarEvery`                                     | 7            | s。段階1の突進、段階2の迫撃砲の間隔                                             |
| `vent.range` / `vent.after`                       | 10 / 1.5     | m と s。背中側のこの距離に居続けると排熱が始まる                                |
| `vent.telegraph` / `vent.rest`                    | 0.7 / 1.5    | s。排熱の予兆と、排熱のあと三連射に戻るまでの休み                              |
| `vent.halfAngle` / `vent.damage` / `vent.push`     | 70 / 30 / 6  | 度・装甲・m。背中から放つ扇の半角、当たった自機の傷、離れる向きへの押し         |
| `frontMul` / `sideMul` / `backMul`                | 0.25 / 1 / 2 | 正面・横・背中に当たったときのダメージの倍率。`exposed` 中は全部 `backMul`      |
| `dieSec`                                          | 3            | s。倒れてから爆発まで                                                           |

`ENEMIES.warden` は `hp` 1500・`height` 6・`radius` 2.5・`navRadius` 0.75・`speed` 4・`notice` 120・`stopDist` 12・`fireRange` 90・`fireInterval` 2.6・`damage` 6・`bulletSpeed` 150・`spread` 2。三連射の1発の威力は `ENEMIES.warden.damage` だけに置き、`WARDEN_TUNE` には置かない。`navRadius` は敵の道の格子を塞ぐ半径で、当たり半径 2.5 ではなく 0.75 を使う（`NAV_RADIUS` が広がらず、既存3種の道が変わらない）。

`WARDEN_INTRO`（`src/data/warden.ts`、すべて仮）は予告の値: `warnDelay` 1.5 秒（確保から予告まで）・`warnSec` 2.5 秒（予告の長さ）・`sirenEvery` 0.9 秒（警報の間隔）・`beaconTurnRate` 3.2 rad/s（門の上の灯りの回る速さ）。台本の `yard-secured`（`sectorSecured yard`・動作なし）から `after warnDelay` で `warden-warn`（`wardenWarn`・無線 `m1.warden-warn`）、そこから `after warnSec` で `warden-out`（無線 `m1.warden`・`spawn warden`・味方機の `yard-front-*`）が立つ。区画の無い出撃（広場やボットの通し）では、`game.ts` が中庭の3つの旗が揃ったときに `sectorSecured yard` を台本へ渡す。

段階が変わったフレームの演出は `WARDEN_STAGE_FX`（`src/data/warden.ts`、すべて仮）で決める。`slowSec` 0.35 秒・`slowScale` 0.25 の短いスローを `game.slow` に立てる（より強いスローが走っていれば残す。確保の `applySecure` と同じ扱い）。中ボスの位置に `blast`（`small`。`wardenDown` の `large` より小さい）を出し、その距離の揺れだけを足す（自機の近くの大きな爆発のような白い画面フラッシュは出さない）。段階2では肩の迫撃砲が開く合図に、両肩から `shoulderSmoke` の煙を一度出す（爆発と同じ煙のプールを使う。高さ `shoulderLift`・横 `shoulderSide`）。段階3では正面の装甲が剥がれ、`fragment` の板 `count` 枚（6）が体の `lift` の高さから `speed`・`up`・`gravity` で弧を描いて飛び、`life` 秒か地面に着いたところで消える（view だけ。1つの `InstancedMesh` で、走っていなければ描かない）。無線は段階2が `m1.warden-stage2`「肩の砲が開いた、迫撃砲が来るぞ！」、段階3が `m1.warden-stage3`「装甲が剥がれた、今だ！」で、重さはどちらも `high`。ja・en 両方にある。

- 段階: `WardenPhase` は `walkout`・`burst`・`charge`・`stagger`・`mortar`・`vent`・`dying`。`WardenStage` は 1・2・3 で、体力の割合が `stage2At` 以下で 2、`stage3At` 以下で 3 になる（毎フレーム体力から出し、`WardenState.stage` に持って上がる一方）。`WardenState` は `phase`・`stage`・`timer`・`burstLeft`・`chargeLeft`・`chainLeft`・`exposed`・`mortarT`・`ventT`・`rammed`・`called`・`dying`（SB-2318 で `allyT`・`allyX`・`allyZ`、SB-2360 で `ventT`）を持つ。段階が上がったフレームに `stepWarden` の結果へ `stageUp`（2 か 3）を返す（下がることは無い）。`walkout` は `walkOutSec` 歩いて近づき、撃たない。`burst` は `burstTelegraph` ののち `burst.shots` 発を `burst.interval` ごとに撃ち、`burstRest` 休む。休みのあと、`ventT` が `vent.after` 以上なら排熱、そうでなければ `mortarT` が 0 のとき段階1・3は突進、段階2は迫撃砲を始め、`mortarT` が残っていれば三連射に戻る
- 出る: `spawnWave` が中ボスを置くとき、向き `yaw` を自機のほう（`atan2(enemy.x - mech.x, enemy.z - mech.z)`）にする。`stepEnemies` は `walkout` の最初のフレームから自機のほうを向いたまま出てくる
- 味方への反応（SB-2318）: `stepSupport`（歩兵の援護）と `stepAllyFire`（味方機の弾）が中ボスに当たると、`game.ts` が `allyT` を `allyAggroSec` にし、撃った兵／味方機の地面の位置を `allyX`・`allyZ` に残す。`stepWarden` は毎フレーム `allyT` を減らし、`allyT > 0` かつその味方が自機より近いときは `turnToward` の向き先を味方にする（`walkout`・`burst`・`mortar`）。突進のしゃがみは自機へ向き、突進・三連射・迫撃砲の狙いは自機のまま
- 突進: `charge.telegraph` しゃがんで機体へ向き、`charge.speed` で前へ `charge.distance` まで走る。1フレームで `pushOutCircle` の前後を見て、進んだ距離が歩幅の半分未満なら壁か遮蔽で止まったとみなし、`charge.stagger` 秒 `stagger` にして `exposed` を同じ秒にし、連続の突進もそこで終える。`exposed` の間は向きを変えず、撃たない。走っている間に機体の円と中ボスの円（`radius` 2.5 + 機体の半径）が触れたら、その突進で1回だけ（`rammed`）`stepWarden` が `ram`（走る向き）を返し、`stepEnemies` の `ramMech` が `charge.damage` を `damageMech` で引き（出来事 `damaged`）、機体を走る道に直角な向きの、機体のいる側へ `charge.push` m 押して壁と遮蔽の外へ出す（カットシーン中は押さない）。突進はそのまま走り続ける。段階3では、1回走り終えたら間を空けずに `charge.telegraph` のしゃがみからもう1回走り、`stage3.chargeChain` 回で終わる（`chainLeft` が残りの回数）
- 迫撃砲: `mortar` は `burstTelegraph` ののち `mortar.count` 発の `ShellState` を返す。各弾は機体のまわり `mortar.spread` 以内に落ち、`mortar.warn` 秒の予告の輪を `src/view/hazards.ts` の `drawHazards` がそのまま描く。型は増やさない
- 排熱（SB-2360）: 自機が中ボスの背中側（自機への向きと中ボスの前 `-sin yaw, -cos yaw` の内積が `-BACK_DOT` 以下）で `vent.range` 以内に居る間、`ventT` を毎フレーム `dt` だけ増やす。背中側でない・`vent.range` より遠い・`exposed > 0` のフレームは 0 に戻す。`ventT` が `vent.after` 以上になったあと、次に行動を選ぶとき（`burstRest` が明けたとき）に、突進・迫撃砲より先に `vent` を選ぶ。三連射・突進・迫撃砲・よろけの途中では割り込まない。`vent` は `vent.telegraph` 秒の予兆のあと、背中を向いた半角 `vent.halfAngle` 度・距離 `vent.range` の扇の中に居る自機へ1回だけ、`vent.damage` の装甲と、中ボスから離れる向きへ `vent.push` m の押しを与える（歩兵・味方機には与えない）。扇の外・遠くに居れば爆風は外れる。そのあと `vent.rest` 秒休み、三連射に戻る。吹いたフレームに `stepWarden` は `vent`（扇の中に居て当たるか `hit` と、中ボスから自機への地面の向き）を返し、`stepEnemies` の `ventMech` が出来事 `wardenVent` を出す。`hit` のときだけ `damageMech` で装甲を引き（出来事 `damaged`）、突進の押しと同じく壁と遮蔽の外へ出す（カットシーン中は押さない）。見た目は、予兆の間は背中の放熱板が突進の赤い帯と同じ `SHELL_LAND_COLOR` で光り、当たったフレームは `src/view/play.ts` が小さい爆風を出す
- 突撃型の呼び出し: 段階2に入ったフレームに `M1_WAVE_ENEMY['warden-adds'] = ['assault', 'assault']` と `map.spawns['warden-adds']`（中庭の左右の扉 x −22・22, z −95）で2機を1回だけ出す（`spawnWave` と同じ形。`called` で1回にする）
- 装甲: `wardenDamageMul(yaw, dx, dz, exposed, stage)`。`exposed` なら `backMul`。そうでなければ弾の水平の向きと中ボスの前（`-sin yaw, -cos yaw`）の内積が −0.5 以下なら正面（`stage` 3 は `stage3.frontMul`、それ以外は `frontMul`）、それ以外（横と背中）は `sideMul`（背中が2倍になるのは `exposed` の間だけ。SB-2360）。`flyBullet` が敵に当たったとき、`warden` だけこの倍率を掛けて `damageEnemy` に渡す（他の敵と目標の扱いは変えない）。歩兵の援護と味方機の弾も `warden` には同じ向き・段階の倍率を掛け、さらに `allyDamageMul` を掛ける（撃った側から中ボスへの向きで、正面 0.25 × 0.05。段階3の正面は 0.6 × 0.05。歩兵12人だけで正面から撃つと倒すのに約40秒かかる値で、味方は正面を引きつけるだけにして、倒すのは自機にする。SB-2318）
- 倒れる: 体力 0 で `dying` を `dieSec` から数え、煙を出しながら低い姿になり、`dieSec` 後に `wardenDown`（`id`・`x`・`z`）を1回だけ出す。`enemyDown` は体力 0 のフレームに従来どおり出るが、`warden` のとき `drawPlay` はその場の小爆発を描かず、煙と `wardenDown` の大爆発に任せる。音は `enemyDown` が `explosionSmall`（体力 0 の一撃）、`wardenDown` が `explosionLarge`（3秒後の大爆発）。殴りは `MELEE_DAMAGE_MUL.warden`（0.0625、仮）でほとんど効かず、正面・背中の倍率は掛けない。`enemyBox` は倒れている3秒の間も残るが、`hp` 0 なので弾も FCS も当たらない
- 乱数: `stepWarden` の散らしと迫撃砲の落ちる所は既存の `stream('enemies')` から引く。新しい `StreamName` は足さない
- 保存: `EnemyState.warden` はチェックポイントと中断に入る。SB-2340 で `SUSPEND_VERSION` を 50 に上げ、SB-2360 で `ventT` を足して 52 にした（51 は野1の潰走、50 は段階と連続の突進、49 は予備兵力、48 は歩兵の掃討の深さ、47 は味方への反応）。戻したとき（`retryFromCheckpoint`・`restoreSuspend`）は、飛んでいた弾と予告の弾が消えるので、`restartWarden` が途中の三連射・突進・よろけ・迫撃砲・排熱を捨て、`burstRest` 休んでから選び直す形（`phase` `burst`・`burstLeft` 0・`chargeLeft` 0・`chainLeft` 0・`exposed` 0・`ventT` 0・`mortarT` は `mortarEvery`・`allyT` 0）にする。体力・`stage`・`walkout`・倒れている途中・突撃型を呼んだか（`called`）はそのまま。予告の残り時間は `GameModel` に持たず台本の `fired` の時刻と `script.time` から決まるので、中断をまたいでも `warnSec` の残りで中ボスが出る（灯りは画面を作り直すと消える）
- テスト: `test/unit/warden.test.ts`（予兆の秒・段階3の正面の倍率・背中に居続けると排熱に入り扇の中の自機に1回だけ当たる・横/遠く/よろけ中は排熱しない・排熱から戻すと `ventT` が 0・味方のほうへ向く・段階2の迫撃砲・段階が上がるフレームの `stageUp`・段階2の突撃型の呼び出しが1回・段階3の連続の突進・3秒と `down` 1回・同じ種で同じ結果・三連射の威力が `ENEMIES.warden.damage` だけ・戻すと段階が残る）、`test/integration/warden.test.ts`（3波だけでは出ない・確保して `warnDelay`+`warnSec` 後に出る・出るとき自機を向く・味方が撃つと近ければそちらを向き、気を引く時間が切れると自機へ戻る・正面からの味方の弾は 0.25×`allyDamageMul`・歩兵だけでは25秒で倒れない・同じ弾数で正面・横・背中の残り体力が違う（よろけ中は背中が2倍）・突進を壁で止めると `charge.stagger` 秒背中が出る・突進が機体に触れて装甲を引き横へ押すのは1回・`wardenDown` が1回・段階が上がるフレームのスローと無線（SB-2341））、`test/e2e/wardenStage.test.ts`（段階3の板が場面に出て数秒で消える）、`test/integration/checkpoint.test.ts`・`suspend.test.ts`（戻すと段階の頭から）、`test/unit/enemies.test.ts`（`NAV_RADIUS` が 0.75 のまま）、`test/integration/m1Run.test.ts`（横へ回り込みながら中ボスを倒して先へ進む）。`test/integration/wardenFight.test.ts`（SB-2340）は、中庭で中ボスと自機だけにして、まわりを回りながら撃つボットが倒すまでの秒（30〜120秒）を見る。自機の装甲は毎フレーム戻し、受けた傷は数えて出すだけ（2026-12-04 は 51.8 秒・764。背中をよろけ中だけに絞る前は 47.8 秒・632。ボットは遮蔽も味方も使わないので、遊ぶ人より大きい）。ボットの通し `m1Run` は流れを見るもので、中ボスは段階2 を通したところでテストが倒す

## トーチカ

トーチカは B トーチカ線の的で、近づくと撃ってくる。射程の中で銃眼から機体への線が通ると、予兆のあとに数発撃ち、間を空ける。値はどれも仮。定義は `src/data/pillbox.ts` の `PILLBOX_TUNE`、動きは `src/logic/pillbox.ts` と `src/logic/game.ts` の `stepPillboxes`、見た目は `src/view/play.ts` の予兆の光。

| 名前           | 値  | 単位・意味                                                                      |
| -------------- | --- | ------------------------------------------------------------------------------- |
| `range`        | 110 | m。箱の中心から機体の足元までの水平距離がこれ以内なら撃つ。弾の飛ぶ距離でもある |
| `firstWait`    | 0.8 | s。射程に入って射線が通ってから、最初の予兆までの待ち                           |
| `warn`         | 0.8 | s。撃つ前の予兆の長さ                                                           |
| `burst`        | 3   | 1回の攻撃で撃つ数                                                               |
| `shotInterval` | 0.2 | s。連射の中の1発から次まで                                                      |
| `interval`     | 3.2 | s。連射が終わってから次の予兆まで                                               |
| `damage`       | 4   | 1発が減らす機体の装甲                                                           |
| `bulletSpeed`  | 180 | m/s。弾の速さ                                                                   |
| `spread`       | 3   | 度。狙いからのずれ                                                              |
| `muzzle`       | 0.5 | 撃つ高さ。箱の高さに対する割合                                                  |
| `muzzleGap`    | 0.5 | m。箱の外へ出た所からさらに前へ出る距離                                         |
| `suppressSec`  | 4   | s。弾が当たったトーチカの銃眼が黙る長さ（SB-2015。体力は減らない）              |

装甲は `src/data/pillbox.ts` の `PILLBOX_ARMOR`（仮）で決まる。角度は地面の上で、弾が来た側から見た正面との角。SB-2015 から弾は体力を減らさないので、この倍率は正面に当たった火花の見た目だけに残る。

| 名前       | 値   | 単位・意味                                                           |
| ---------- | ---- | -------------------------------------------------------------------- |
| `frontMul` | 0.25 | 正面に当たったと見るときの倍率（SB-2015 からは火花の判定だけに使う） |
| `sideMul`  | 1    | 横・後ろに当たったと見るときの倍率                                   |
| `frontArc` | 45   | 度。正面とみなす角の半分。来た側が正面の向きとの角でこれ以内なら正面 |

壊れたときの沈み方は `PILLBOX_BREAK`（仮）で決まる。

| 名前   | 値  | 単位・意味                          |
| ------ | --- | ----------------------------------- |
| `sec`  | 2.5 | s。爆発から、沈み切って傾き切るまで |
| `sink` | 1.6 | m。最後に砂へ沈む深さ               |
| `lean` | 0.2 | rad。最後に陸側（-z）へ傾く角       |

- 撃つ条件（`stepPillbox`）: 生きている（`hp > 0`）トーチカの箱の中心から機体の足元までの水平距離が `range` 以内で、銃眼から機体の胸（`mech.y + MECH_TUNE.chestHeight`）への線が、物の箱（`game.propBoxes`）・ほかの壊れていない目標の箱・自分の箱に遮られないこと。自分の箱も遮る物に数えるので、真横・後ろに回ると撃てない。銃眼は `pillboxMuzzle` が返す、箱の正面（`pillboxFront`。`{ x: sin yaw, z: cos yaw }`）の外へ `muzzleGap` 出た所、高さ `box.maxY × muzzle`
- 流れ: 射線が通る間だけ `wait` を数え、0 になったフレームに予兆を `warn` 秒出して出来事 `pillboxWarn`（`target`・銃眼の `x` `y` `z`）を残す。予兆が終わると `burst` 発を `shotInterval` ごとに撃ち、最後の1発のあと `interval` 待つ。連射の途中で射線が通らなくなったら、その連射をやめて `interval` 待つ。弾は `PillboxBullet`（`pillbox` に撃ったトーチカの id、`left` は `range`）で、機体・物・壊れていない目標・地面で止まる（敵の弾と同じ）
- 制圧（SB-2015）: 機体の弾がトーチカに当たると、体力は 0 も減らず、`suppressPillbox` が `suppress` を `suppressSec` にし、その場で予兆と連射を止める（`warn`・`shots`・`shotWait` を 0、`wait` を `interval`）。`stepPillbox` は `suppress` の残りを数える間、何も見ず・予兆も撃ちもせずに返す。残りが 0 になると、`interval` 待ってからまた予兆を出す。同じ間に当てると `suppress` は長いほうを残す。弾では壊れず、爆破点の爆薬だけが壊す
- 乱数: 散らしは `stream('pillboxes')` から引く（`spreadDir`）
- 装甲（`pillboxDamageMul` in `src/logic/pillbox.ts`）: 弾の水平の向き `(dx, dz)` の逆（トーチカから撃った側へ向かう向き）と `pillboxFront` の正面との角を出す。角が `frontArc` 以内なら `frontMul`、そうでなければ `sideMul`。水平の長さが 0 のときは `sideMul`。`flyBullet` はこの倍率を `hit.deflected`（正面に当たった火花を出すか）にだけ使い、体力は減らさない。どこに当たっても `suppressPillbox` を呼ぶ
- 爆破点（SB-1540）: トーチカ2基の横と後ろに1点ずつ、計4点を `map.blasts` に置く（`line` は null、`target` に壊すトーチカの id）。F を長押しして仕掛け、離れて導火線が切れると、爆薬が `PILLBOX_BLAST.damage` をそのトーチカに与える。値は `TARGET_HP.pillbox` より大きいので1回で壊れ、爆薬は装甲の外にあるので `PILLBOX_ARMOR` の倍率は掛けない。SB-2015 からトーチカを壊せるのはこの爆薬だけで、機関砲も重い砲も壊さない。定義は `PILLBOX_BLAST` in src/data/pillbox.ts、点は `M1B_HAND.blasts` in src/data/maps/m1b-hand.ts、与え方は `damageTarget` in src/logic/game.ts
- 壊れた見た目（SB-1550）: 体力が 0 になったトーチカは、`PILLBOX_BREAK.sec` 秒かけて砂へ `sink` m 沈み、陸側（-z）へ `lean` rad 傾く（`mesh.position.y` と `mesh.rotation.x`。`rotation.y` の yaw はそのまま）。高さは `WRECK_SCALE_Y`（0.35）まで下がって色は `WRECK_COLOR` になり、なめらかに出入りする（`k = t²(3-2t)`）。沈みの経過は `World.breaks`（目標 id → 壊れてからの秒）に view だけが持ち、`GameModel`・中断・チェックポイントには入れない（`SUSPEND_VERSION` を上げない）。壊れた瞬間は出来事 `destroyed` を見た `drawPlay` が `World.breaks` に 0 を入れ、最初のフレームから沈み始める。チェックポイントや中断から戻した、すでに壊れているトーチカは `World.breaks` に id が無いので、最初から沈み切った姿で描く。爆発・黒煙・揺れは演出の鎖の `blast('large', ...)` と `planSounds` が出すものをそのまま使い、音は足さない。2基目が沈むと台本の `cp1` が無線 `m1.pillboxes-down` と旗 `pillboxes-down` を出す（8章）。定義は `PILLBOX_BREAK` in src/data/pillbox.ts、描き方は `syncWorld` in src/view/world.ts、出来事の受けは `drawPlay` in src/view/play.ts、トーチカ以外の目標はその場で低く暗くする
- カットシーンの間: `stepPillboxes` は何も数えず、予兆も撃ちもしない（`stepHazards`・`stepAllies` と同じ）
- 見た目: `src/view/play.ts` が予兆の光を `THREE.InstancedMesh` 1つ（名前 `sb-pillbox-warn`、最大 8、加算合成、`depthWrite: false`、色 `PILLBOX_WARN_COLOR`）で、目標の group に足して描く。毎フレーム `game.pillboxes` の `warn` から、`warn` が 0 より大きいトーチカの銃眼に光を出す（出来事 `pillboxWarn` は使わない）。壊れた（`hp` 0）トーチカは描かない。残り時間に合わせて少し縮め、0 で消える。`MAX_PILLBOX_WARNS`（8）を超えた分は描かない。大きさと縮み方は `play.ts` 頭の `const`
- 制圧の見た目（SB-2015）: `suppress` が 0 より大きいトーチカの銃眼に、灰色の煙の球を `THREE.InstancedMesh` 1つ（名前 `sb-pillbox-smoke`、最大 8、半透明、`depthWrite: false`、色 `PILLBOX_SMOKE_COLOR`）で描く。予兆の光は `suppress` の間 0 なので出ない（銃口の光が止まる）。残りの時間に合わせて少し縮める。数と大きさの `const` は `play.ts` 頭
- 弾かれた見た目: `hit.deflected` が true の当たりは、砂ぼこりの代わりに `PILLBOX_DEFLECT_COLOR` の小さく明るい火花を `burst` で当たった位置（`event.x`・`event.y`・`event.z`）に出す。数・速さ・寿命・重力は `play.ts` 頭の `const`。false の当たりは `spawnDust`
- 保存: `pillboxes` は `GameModel` の項目としてチェックポイントと中断に入る。`suppress` もその項目なので一緒に入る。チェックポイントから戻すと `wait` はコピーのまま、`warn`・`shots`・`shotWait`・`suppress` は 0 に戻る（飛んでいる弾は消えるので、途中の予兆と連射、制圧も切れる）。`retryFromCheckpoint` in `src/logic/game.ts`
- テスト: `test/unit/pillbox.test.ts`（射程・射線・自分の箱・予兆と連射の間隔・銃眼が箱の外・同じ種で同じ弾）と `test/integration/pillbox.test.ts`（物の後ろでは出ず、射線が通ると `pillboxWarn` の `warn` 秒後に `PillboxBullet` が出る。弾は体力を減らさず `suppressSec` の間だけ黙り、そのあとまた予兆を出す。カットシーンの間は止まる）、`test/integration/game.test.ts`（弾はトーチカを壊さず制圧だけ。正面と横のどちらでも同じ）、`test/integration/pillboxBlast.test.ts`（横の爆破点で仕掛けて爆破すると体力が 0 になり、同じフレームに `destroyed` が1回と台本への `destroyed` が出る。壊れたトーチカの点は `nearBlast` が返さない）、`test/e2e/pillboxBreak.test.ts`（爆薬で壊れた直後はまだ沈んでおらず、`PILLBOX_BREAK.sec` の後に沈み切って傾き切る。戻したトーチカは沈み直さない。2基目で無線 `m1.pillboxes-down`・旗 `pillboxes-down`・`checkpoint cp1`）

## 爆破点と爆薬

SB-1500・SB-1510。ハリネズミの線の海側に爆破点を置き、そこへ来た遊ぶ人が F を長押しして爆薬を仕掛け、離れて爆破する。2本の線は切れ目が無く、爆破点のどれかを爆破すると線に「穴の半幅 × 半奥行き」の四角い穴が開く。値はどれも仮で、`#view-breach` の調整パネルで決める。定義は `CHARGE_TUNE` in src/data/charge.ts、動きは `nearBlast`・`stepCharge`・`stepBlasts`・`blastPropIndexes`・`openBreach`・`newBlasts` in src/logic/blasts.ts（`GameModel` を import しない純粋な関数）、本体とのつなぎは `step` in src/logic/game.ts、見た目は `buildBlastView`・`drawBlasts`・`removeBlastView` in src/view/blasts.ts、色は `BLAST_POINT_COLOR`・`CHARGE_COLOR` in src/data/colors.ts。乱数は使わない。

| 名前            | 値  | 単位・意味                                                       |
| --------------- | --- | ---------------------------------------------------------------- |
| `holdSec`       | 1.5 | s。F を押し続けて爆薬が付くまで                                  |
| `reach`         | 5   | m。機体の中心から爆破点まで。これ以内で F を押すと長押しが始まる |
| `fuse`          | 3   | s。仕掛けてから爆破まで                                          |
| `blastRadius`   | 9   | m。この中の機体が爆風で装甲を削られる                            |
| `damage`        | 40  | 爆風で減る装甲（仮）                                             |
| `holeHalfWidth` | 4   | m。爆破で開く穴の、点の x からの半幅                             |
| `holeHalfDepth` | 10  | m。同じく線の中心 z からの半奥行き                               |

- 爆破点: `MapDef.blasts`（省略できる）に `BlastPlace`（`id`・`line`・`x`・`z`・`target?`・`fuse?`・`holdSec?`・`keepHold?`・`after?`）を並べる。`line` はその防御線の中心の z（線に属さない点は null。トーチカ用と要塞用）、`x`・`z` は地面の位置（m）。`fuse?` はその点の導火線（秒。省略は `CHARGE_TUNE.fuse`。要塞の `fort-bomb` が 3 秒）。`after?` は、その出来事が台本に届くまで仕掛けられない点につける（今は `'wardenDown'` だけ。要塞の `fort-bomb` が付ける）。仕掛けられない間は、`targetStands` が false を返すので、輪も光も「使う」の表示も出ない。`+z` が海で、点は線の最も海側の列の海側の面から 2m 前（ハリネズミの大きさ 3m×scale から計算する）。手書きの `M1B_HAND` は2本の線に2か所ずつ、計4か所（`l1-a`・`l1-b`・`l2-a`・`l2-b`。x は線1 −55・40、線2 −10・50）。線2の近い点 `l2-a` は機銃座の射線の真ん中、遠い点 `l2-b` は残骸の陰で射線の外れ（SB-2020）。`holdSec?` はその点の仕掛けの長さ（秒。省略は `CHARGE_TUNE.holdSec`。弾薬庫の `magazine-charge` が9秒）、`keepHold?` は離れても進みを残す点（弾薬庫の点。SB-2306）。`newGame` が `newBlasts(map)` で `game.blasts`（`BlastState`: `id`・`line`・`x`・`z`・`fuse`・`holdSec`・`keepHold`・`blasted`）にする
- トーチカの爆破点（SB-1540）: `line` が null で、`target` に壊すトーチカの id を持つ点。線の穴は開かない（`blastPropIndexes` は何も返さない）。爆薬が切れると `step` が `blastTarget` で id を引き、その目標が生きていれば `damageTarget(game, target, PILLBOX_BLAST.damage)` を呼ぶ（同じフレームに `destroyed` と台本への `destroyed`）。`nearBlast` は、`target` の目標が無いか `hp <= 0` の点を候補から外す。見た目は線の点と同じ輪で、目標が壊れている点は描かない
- 仕掛ける: `GameInput.use`（F。省略できる）を押している間は、`stepMech` と `stepWeapon` へ `fire: false`・`sub: false` を渡すので撃たない。`stepCharge` は、`use` が真・機体が `grounded` かつ `y === 0`・`nearBlast` がある間だけ `plant.hold` を `dt` ずつ増やす。点の `holdSec`（省略は `CHARGE_TUNE.holdSec`・1.5秒、`magazine-charge` は9秒）に達すると `game.charges` に `{ blast, left: near.fuse, total: near.fuse }` を足し、出来事 `planted`（`id`・`x`・`z`）を残す。`use` を離す・空中・`reach` の外・候補が消えると `hold` は 0 に戻る。ただし `keepHold` の点（弾薬庫）は、そのときの進みを `GameModel.plantHolds[id]` に残し、戻って use を押すと続きから数える（別の点に移ったときも残す）。撃たれたこと（`damaged`）では戻さない。`game.plant` は長押しの途中（`blast`・`hold`）で、`plantHolds` とともにチェックポイントと中断に残る。爆破済みの点は `nearBlast` が返さないので、仕掛け直せない
- 爆発と穴: `stepBlasts` が各 `left` を `dt` ずつ減らし、0 以下になった爆薬を `charges` から抜いて、その爆破点と `hit`（機体の足元が `blastRadius` 以内か）を返す。`step` はまだ `blasted` でない点なら、`blastPropIndexes(map, blast)` の返す `map.props` の添字の物を `rects`・`propBoxes`・`propRefs` から抜く（箱の番号の大きい順に `splice`。階段・坂は1つの四角に箱を積むので、四角の番号は `rectIndexOfBox` と同じ考え方で先に引く）。`blastPropIndexes` は `kind === 'hedgehog'` で `|x - blast.x| <= holeHalfWidth` かつ `|z - blast.line| <= holeHalfDepth` の物の添字を返す。線に属さない点（`line` が null）は何も抜かない。抜いた物について `propDestroyed` は出さない。出来事 `blast`（`id`・`x`・`z`・`hit`）を残し、`blasted` を true にし、`hit` なら `damageMech(game, CHARGE_TUNE.damage, x - mech.x, z - mech.z)` を呼ぶ（`damaged` の向きは機体から爆破点へ）。`map` 自体は閉じた線のままで、`openBreach(map, ids)` はテストと確認用に穴を開けた写しを返す
- 見た目: `sb-blast-points`（爆破点の地面の輪。爆破済みでなく、仕掛けていない点だけ。カットシーンの間は出さない。最大 `MAX_BLAST_RINGS` = 12）と `sb-charges`（仕掛けた爆薬の小さな箱。導火線の残りに合わせて点滅する）と `sb-charge-warns`（仕掛けた爆薬の、爆風が届く範囲の地面の輪）の `InstancedMesh` 3つ。警告の輪は半径 `CHARGE_TUNE.blastRadius` で、迫撃砲の予告の輪と同じ赤い細い帯（`SHELL_WARN_COLOR` → `SHELL_LAND_COLOR`）にし、導火線の残り（`left / total`）が減るほど点滅を速く、明るくする。傷を与えない要塞の `fort-bomb` には出さない（SB-1860）。輪は仕掛けの進みを示す: 進みが 0 なら普通の大きさ、進むほど 0.55 倍まで縮み、`keepHold` の点は離れていても `plantHolds` の進みで縮んだ輪が残る（SB-2306）。1フレームに新しい mesh・geometry・material は作らない。`clearPlay` が片付ける。爆破で開いた物は、`syncWorld`（`src/view/world.ts`）が `game.blasts` の `blasted` を見て、その爆破点の物の copy を `breakPropSlot` で低く暗い姿にする（中断・チェックポイントから戻ったときも、開いた線で描く）。出来事 `planted` は小さな砂ぼこり、`blast` は爆発（`spawnBoom('large', ...)` と揺れ・白み。線を開く `breach` は閃光の半径も `CHARGE_TUNE.blastRadius` に合わせ、見えている所と当たる所をそろえる）にする
- 爆破点の光の目印（SB-2022。値は仮で `MARKER_TUNE` in `src/data/marker.ts`）: 柱 `sb-blast-pillars` と菱形 `sb-blast-diamonds` を、`blastMarks`（`src/logic/blastMarks.ts`）が選んだ点にだけ出す。SB-2017 の半分ほどに下げた（柱の高さ 7→3.5m、根元の半径 0.45→0.22m、菱形 1.5→0.8m・高さ 10→6m、明るさ 0.55）。出す条件は、(1) カットシーンの間は地面の輪も光も出さない、(2) トーチカの点は、そのトーチカが一度でも撃たれてから（`PillboxState.shot`。`suppressPillbox` が立てる。中断に保存、`SUSPEND_VERSION` 20）。線の点はトーチカの撃ちが無いので最初から出す。同じ線の別の点がもう爆破されていれば、その線の点は出さない、(3) 機体が `fadeStart`（15m）より近づくと光を小さくしていき、`fadeEnd`（使う距離 `CHARGE_TUNE.reach` = 5m）の中では消す（地面の輪と「F 長押し」の促しだけが残る）。レーダーのトーチカの爆破点の印も、撃たれてからにする。出し方は3つで、URL の `?marker=` と `#view-breach` の調整パネル（`MARKER_TUNE.mode`）で切り替える。既定は `next`（仮）: `dim` は条件を満たす点すべてに控えめな光、`map` は画面の中に光を出さず小さな地図の印だけ、`next` は光を1つだけ（撃たれて立っているトーチカのうち機体に近いほうの、近い点。線の点を含め一番近いもの）で、トーチカが壊れると次へ移る。`shots/marker-tone.shots.ts` が3つの出し方と SB-2017 の見た目を同じ場所から撮る
- 音: 出来事 `planted` は `charge`、`blast` は `explosionLarge`（10章）
- HUD: 6章の `HUD_TUNE` の `use`・`charge`
- 確認用の入口 `#view-breach`: 手書きマップの線1を `buildWorld` で描き、機体を (40, 150) に置く。右上の調整パネルが `CHARGE_TUNE` と `FORT_BLAST_TUNE`（要塞の爆薬の導火線）を書き換え、「仕掛ける」「爆破」「戻す」「この線を爆破で開く」「閉じた線に戻す」と、`FORT_BLAST_TUNE` の「要塞に仕掛ける」「導火線を進める」「爆発」でその場で試せる。`window.sbBreachReport()` が機体・爆破点・爆薬・崩れた物の数・`fortressDown`・`?stats` の数字を JSON の文字列で返す
- テスト: `test/unit/blasts.test.ts`（届く距離・地上だけ・撃たれても戻らない・`holdSec` で仕掛かる・点ごとの長い `holdSec` と `keepHold` で続きから数える・`fuse` で爆発・`hit`・`blastPropIndexes` の穴の四角・`openBreach`・同じ入力で同じ結果）と `test/integration/blasts.test.ts`（線1の手前で仕掛けて爆発、近いと装甲が減り遠いと減らない、撃たれても長押しが続く、`rects`・`propBoxes`・`propRefs` から同じ物が抜けて穴を通れる、爆破済みの点に仕掛け直せない、チェックポイントとやり直しで爆薬・長押し・開いた線が残る）、`test/unit/mapCheck.test.ts`（`blasts: []` の写しは `no-path`）、`test/integration/hud.test.ts`（`use`・`charge`）、`test/e2e/touch.test.ts`（`#btnUse` の長押し）、`test/e2e/props.test.ts`（爆破のあと線のハリネズミの copy が低くなる）

## 迫撃砲の砲撃と地雷

SB-190 の3枚目。迫撃砲の陣地は壊せない背景の脅威で、遊ぶ人が壊しに行く対象にはしない。値はどれも仮。定義は `src/data/hazards.ts`、動きは `src/logic/hazards.ts` と `src/logic/game.ts` の `stepHazards`、見た目は `src/view/hazards.ts`。

- 砲撃（表 `BARRAGES`: `Record<BarrageKind, BarrageDef>`。種類は `mortar`（迫撃砲）・`shelling`（要塞の手前の砲撃。SB-1820）・`battery`（沿岸砲台の副砲。「ボス（沿岸砲台）」））
  - 始まる: 台本の `spawn` で、波の名前が `M1_WAVE_BARRAGE`（`beach-mortar` が `mortar`、`shelling` が `shelling`、`battery` が `battery`）にあれば `startBarrage` が `game.barrages` に足す。同じ波では1回だけ。始まったら止まらない（迫撃砲の陣地は壊せないため、台本で止める仕組みは持たない。副砲も主砲が倒れたあとも続き、弾薬庫を壊して出撃が終わるまで止まらない）。`shelling` は隊長機の問いの `spawn shelling` で、寄る道と寄らない道の両方で始まる
  - 流れ（`stepBarrage`）: 機体の足元の z が `minZ` 以上 `maxZ` 以下の間だけ `wait` を数える（`inReach`。限りのない側は `-Infinity`・`Infinity`）。`slow`（`flag` と `mul`）を持つ砲撃は、台本のその印が立っている間、`wait` を `dt / mul` ずつ数える（間隔が `mul` 倍になる。`stepHazards` が `game.script.flags` を見て渡す）。0 になるたびに着弾予告 `ShellState` を `game.shells` に足し、出来事 `shellWarn`（`x`・`z`・`radius`）を出す。届かない間は数えない（届く所に戻ってから `interval` 後が最初の予告）
  - 狙い: 機体の位置から、向きは 0〜2π、距離は 0〜`aimJitter` の一様な乱数でずらした所。乱数の列は `stream('mortar')`
  - 落ちる: `shells` の `left` が `dt` ずつ減り、0 になった予告が落ちて `shellLand`（`x`・`y`・`z`・`hit`）を出す。`y` は落ちた所の面の高さ（`blastFaceHeight`）。機体の足元が半径 `radius` の円の中なら `hit` が true で、`damageMech` と同じ道で装甲が `damage` 減る（`damaged` の向きは機体から落ちた所へ）
- 狙う迫撃砲（`AIMED_MORTAR`）
  - 始まる: 台本の `spawn` の波の名前が `M1_WAVE_AIMED`（`beach-mortar`）にあれば `startAimed` が `game.aimed`（`anchor`・`still`）を作る。同じ波では1回だけ（`game.aimed` があれば何もしない）。`BARRAGES.mortar` の砲撃も同時に続き、`beach-mortar` は両方を始める
  - 区間: 機体の足元の z が `minZ` 以上 `maxZ` 以下の間（既存の `inReach` と同じ向き。+z が海）。`minZ` はトーチカ線の手前。`aimedInReach` が判定する
  - 同じ所にいる（`stepAimed`）: 機体の x・z が `anchor` から `stillRadius` 以内にいる時間を `still` に足す。`anchor` を出たら `anchor` を機体の位置にし、`still` を 0 に戻す。高さは見ない（跳んでいても x・z が同じなら数える）
  - 予告: `still` が `stillSec` に達したら 0 に戻し、そのときの機体の x・z を狙う `ShellState`（`radius`・`warn`・`left = warn`・`damage`）を `game.shells` に足し、出来事 `shellWarn` を出す。乱数は使わず（`stream('mortar')` を消費しない）、その場所を狙う
  - 遮蔽: 見ない。物の後ろでも来る。着弾の円から出れば当たらない
  - 着弾: 既存の `stepShells` と `stepHazards` の道。`shellLand` を出し、円の中なら `damageMech`（向きは機体から着弾点へ）
  - カットシーン: カットシーンの間は `still` を数えない。もう出た予告は落ちる
  - HUD・見た目・音: 既存の `warning`（円の中にいる間 `'shell'`）・`sb-shells` の輪・`shellWarn`/`shellLand` の音がそのまま効く
  - 保存: `aimed` をチェックポイントと中断に保存する。`shells` は持ち越さないので、戻すと予告中の弾は消えて `still` だけが残る（戻ってすぐに撃たれる場合がある）
- 地雷（`MINE_TUNE`）
  - 置き場所は `MapDef.mines`（`MinePlace` の一覧。省略できる）。省略した地図は地雷なしで、簡易エディタの地図は地雷を持たない。`newGame` が `game.mines`（`x`・`z`・`hp`）にする
  - 踏む: 機体の足元から `stepRadius` 以内で爆発する（跳んでいても高さは見ない）
  - 撃つ: 機体の弾は、地雷の箱（`size` の幅・高さ・奥行き）に当たると止まり、`hp` が威力の分だけ減る。0 で爆発する。弾が止まる順は、目標・敵・地雷・物・地面のうち、飛ぶ道の上でいちばん近いもの（敵の弾は地雷を素通りする）。当たりの出来事 `hit` は、地面と同じく目標・物・敵・機体のどれも空
  - 爆発（`blowUp`）: 地雷が `game.mines` から消え、出来事 `mineBlast`（`x`・`y`・`z`・`hit`）を出す。`y` は地雷の下の面の高さ（`blastFaceHeight`）。機体の足元が `blastRadius` 以内なら `hit` が true で、装甲が `damage` 減る
- チェックポイント: `shells` は持ち越さない（`retryFromCheckpoint` で空にする。`bullets` と同じ）。`barrages` と `mines` はコピーで、壊した地雷は戻らない
- 見た目（`src/view/hazards.ts`）
  - 着弾予告の輪: 落ちる所の面の輪を `InstancedMesh`（名前 `sb-shells`、最大 16）1つで描く。高さは `blastFaceHeight` に `SHELL_RING_LIFT`（0.06m）を足した所。輪の半径は爆発の半径のまま、落ちるまでの間に `SHELL_WARN_COLOR` から `SHELL_LAND_COLOR` へ明るくなる
  - 地雷: 地面の円盤を `InstancedMesh`（名前 `sb-mines`、最大 64）1つで描く。爆発したものは描かない
  - 落ちた・爆発したときは、その場に爆発（`spawnBoom('large', ...)` in `src/view/boom.ts`、下の「爆発」）を出し、揺れは爆発の表の距離の値で決める（近いほど強い）。面の高さは `blastFaceHeight`（`src/logic/game.ts`。機体の半径で足元の面を読み、`BLAST_FACE_TUNE.maxHeight` = 6.5m を上限にする）で取り、閃光・煙・砂柱はその高さに `BLAST_LIFT`（`src/data/boom.ts`）を足した所に出す（`shellLand`・`mineBlast` は `large`）。戦場の層の着弾も同じ面の高さに閃光と破片を出す。描く回数は輪1・地雷1に爆発の最大5つが加わる。`clearPlay` が片付ける
- HUD の警告: `hudModel` の `warning` は、機体がどれかの着弾予告の円の中にいる間 `'shell'`、ほかは null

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
| `AIMED_MORTAR.stillSec`       | 5                 | s。同じ所にいる時間                            |
| `AIMED_MORTAR.stillRadius`    | 3                 | m。同じ所と見る半径                            |
| `AIMED_MORTAR.warn`           | 2.5               | s。予告から着弾まで                            |
| `AIMED_MORTAR.radius`         | 6                 | m。爆発の半径                                  |
| `AIMED_MORTAR.damage`         | 20                | 当たったときに減る装甲                         |
| `AIMED_MORTAR.minZ`           | -10               | m。届くのはこの z より海側                     |
| `AIMED_MORTAR.maxZ`           | Infinity          | m。上限なし                                    |
| `MINE_TUNE.stepRadius`        | 1.8               | m。踏んで爆発する距離                          |
| `MINE_TUNE.blastRadius`       | 4                 | m。爆発で装甲が減る距離                        |
| `MINE_TUNE.damage`            | 30                | 爆発で減る装甲                                 |
| `MINE_TUNE.hp`                | 10                | 機体の弾に対する体力                           |
| `MINE_TUNE.size`              | 1×0.3×1           | m。弾の当たる箱（幅・高さ・奥行き）            |

## 爆発

SB-1340。敵や物が壊れたとき・目標・地雷・迫撃砲の着弾・艇の爆破・海に落ちた砲弾を、火球 → 黒い煙の柱 → 破片 → 砂柱（海の上では水柱）で出す。見た目だけで、当たり・体力・音は変えない。定義場所は `BoomKind`・`BOOM_DEFS`・`BOOM_CAP`・`BOOM_LOOK`・`BOOM_SHAKE`・`boomShakeAt` in `src/data/boom.ts`（表）、`spawnBoom`・`drawBooms`・`buildBooms`・`clearBooms`・`removeBooms`・`boomCounts`・`freeSlot` in `src/view/boom.ts`（描く）、`feelBoom` in `src/view/feel.ts`（揺れ）。色は `BOOM_COLOR` in `src/data/colors.ts`。

- 種類: `small`（敵・物が壊れる）・`large`（目標・地雷・迫撃砲の着弾・カットシーンの着弾）・`craft`（艇の爆破・沈む艇）・`water`（海に落ちた着弾。本体の着弾とカットシーンの着弾の両方で、z がマップの `maxZ` より先ならこれを使う）。表の行は火球（`radius`・`life`・`color`）、煙の柱（`count`・`rise`・`spread`・`size`・`grow`・`life`・`color`・`fade`）、破片（`count`・`speed`・`gravity`・`life`・`size`・`color`）、柱（`height`・`radius`・`life`・`color`）、揺れ（`shake`）を持つ。煙の寿命は 6〜12 秒。値はどれも仮で、`#view-boom` で決める。粒ごとのばらつき・火球が縮み始める割合・破片の跳ね返り・柱が残る割合は種類に依らないので `BOOM_LOOK` に置く
- 上限: 粒は種類ごとに1つの `InstancedMesh`（火球・煙・破片・砂柱・水柱の5つ。名前は `sb-boom-fire` など）。上限は `BOOM_CAP`（火球 20・煙 520・破片 560・柱 36＋36）。空いている枠を先に使い（`freeSlot`）、全部埋まっているときだけ古いものから使い回す。出ていない種類は描かないので、爆発で増える描く回数は最大5
- 煙: 半透明（不透明度 0.42）で `depthWrite: false`。色は黒から灰へ変わる。煙は `SMOKE_EMIT`（1.6 秒）の間に少しずつ地面を離れ、柱になって上がる。火球と閃光（`sb-boom-fire`）だけ `toneMapped: false` にして表の色をそのまま出し、煙・破片・柱はページのトーンマッピングを通す（ACES を通すと火球が暗くくすむため）
- 柱: `spawnBoom` の z が海（マップの `maxZ` より先）なら水柱、そうでなければ砂柱。`water` はいつでも水柱。水柱の根元は渡された高さではなく、海面（`SEA_LEVEL` in `src/view/shore.ts`）に置く
- 揺れ: `boomShakeAt(kind, distance)` が `BOOM_SHAKE.near`（10m）で行の `shake`、`BOOM_SHAKE.far`（90m）で 0 になる（距離の2乗で弱まる）。本体は機体から、カットシーンはそのカメラからの距離で `feelBoom` に足す。カットシーンのカメラにも同じ揺れを足す
- つなぐ所（`drawPlay`）: `destroyed` は目標の箱の真ん中で `large`、`enemyDown` と `propDestroyed` はその場所で `small`、`shellLand` と `mineBlast` はその場所で、z が海なら `water`、そうでなければ `large`。`hit` は砂ぼこりを、`x` `z` の面の高さ（`blastFaceHeight`）に出す。敵や壁の側面に当たっても、砂ぼこりは空中に出ず、平地では元の地面の 0.6m のまま。味方機の `allyDown` は `by` が `mortar` なら `shellBurst` と砂煙（`BLAST_DUST`）、`gun` なら砂煙（`HIT_DUST`）だけ。戦場の層の砲撃は `shellBurst` で出す
- カットシーン（`drawCutscene`）: `burst` は着弾点が海なら `water`、陸なら `large`、`sink` は艇の中ほどで `craft`。ランプの砂ぼこりは `spawnDust`
- 確認用の入口 `#view-boom`: 浜と海の境を固定カメラで見て、爆発の見た目と揺れを試す。種類 `small`・`large`・`craft`・`water` のボタン（とキー 1〜4）でその種類を選んで出し、右上の調整パネル（`BOOM_DEFS.<種類>` の行）で「大きさ（火球の半径）」「煙の数」「煙の寿命」「揺れ」をその場で書き換える（保存しない。「値をコピー」で `BOOM_DEFS.large.fire.radius: 6.4` の形になる）。今の値を文字で出し、`window.sbBoomReport()` が同じ値と粒の数・描く回数・三角形を JSON の文字列で返す。土の上は砂柱、海の上は水柱

## 戦場の層

本体の出撃と `#view-fx` が同じ層を出す。歩兵ドロイド・砲撃・煙・曳光弾・飛行機・砲弾穴で、歩兵の援護射撃は敵の体力と動き・射撃に効き（下の「歩兵の援護射撃」。SB-2240）、本体では敵の射撃の一部が歩兵の体力を削って倒す（下の「歩兵の体力と敵の射撃」。SB-2271）。それ以外は見た目だけで、機体にも弾にも当たらない。`#view-fx` は歩兵の体力も敵の歩兵への射撃も持たず、歩兵は今までどおり着弾と分隊で即死する。本体では状態を `GameModel`（`battle`・`sectors`・`battleTune`）が持ち、`step` が回し、view は描くだけ。`#view-fx` は `buildBattle` が自分で状態を持つ。値は `FX_TUNE`（段階 2）で、本体は `PLAY_BATTLE_TUNE`（`FX_TUNE` に `BATTLE_TUNE` の戦場の値だけを重ねたもの。`BATTLE_TUNE.allies` 20体・`BATTLE_TUNE.allyWaves` 10 秒おき・`BATTLE_TUNE.allySpeed` 3.5m/s・`BATTLE_TUNE.squads` 2 隊・`BATTLE_TUNE.squad` 5体・`BATTLE_TUNE.squadFallShare` 0（分隊は機銃座の射撃で倒れる）・`squadFallRadius` 10m・`shellFallRadius` 10m・`BATTLE_TUNE.shellFallShare` 0.5。機銃座と着弾で倒れる）を、`#view-fx` は `FX_TUNE`（歩兵ドロイド 300・5 秒・2m/s・分隊なし）を使う。`BATTLE_TUNE`・`PLAY_BATTLE_TUNE` の定義場所は `src/data/tune.ts`（`FX_TUNE` の隣）。層の定義場所は `buildBattle` in src/view/battle/index.ts（描く。外から `BattleState` を受け取ったときは状態を持たず、`draw` で描くだけ）、`newBattle`・`stepBattle` in src/logic/battle.ts（進行）、`spawnWave`・`stepCrowd`・`fallNear`・`hurtNear` in src/logic/crowd.ts、`pickInfantry`・`fireAtInfantry` in src/logic/infantryFire.ts（SB-2271）、`stepPlane` in src/logic/planes.ts、`scatterCraters` in src/logic/craters.ts。機銃座の場所は `M1_NEST_WAVE`（`b-emplacements`）の `map.spawns` から取る。

- 進行は `logic/battle.ts`（three も DOM も読まない）。`BattleState` は歩兵ドロイド `crowd` と次の砲撃までの秒 `shellT`。`newBattle(rng, bounds, tune, holdZ = null, nests = [])` が `crowd.holdZ` と `crowd.nests`（機銃座の場所）を入れ、`stepBattle(state, rng, dt, tune, at, held = false, infantry = null, walls = [])` が歩兵ドロイドを進め（`stepCrowd(crowd, rng, dt, tune, held, at.z, walls)`）、`shellT` が 0 になったら砲撃を1発落とす（`at` は機体の位置）。砲撃の場所は `at` から `shellNear`〜`shellFar` m の輪の中で、引く乱数は距離、角度の順。揺れは `shellShake * 10 / max(10, 距離)`。最初の1発は `shellEvery` の半分の秒、あとは `shellEvery` ごと。歩兵ドロイドは同時に `MAX_SOLDIERS`（1200）まで
- 歩兵ドロイドの追い付き（SB-2044）: 待ち線を離れて歩くドロイドは、機体より海側へ `allyCatchGap`（15m）以上遅れると `catchUp` in src/logic/crowd.ts が `allySpeed` に 1〜`allyCatchMul`（4）の倍率を掛ける（`allyCatchGap` の2倍の遅れで最大。機体の前や横なら1）。機体の z は `stepBattle` の `at` から `stepCrowd` へ渡り、`Crowd.leaderZ` に残る。新しい波（`spawnWave`）は、機体が海の縁から `allySpawnBehind`（60m）以上進んだあとは、海の縁ではなく機体の `allySpawnBehind` 後ろから出す。浜と線1のうちは今まで通り海の縁。`BATTLE_TUNE` の3つの値が `PLAY_BATTLE_TUNE` に入り、`#view-squad` の調整パネルで触れる
- 歩兵ドロイドの分隊（SB-1610）: 本体の波は 20体で、そのうち `BATTLE_TUNE.squads`（2）隊 × `squad`（5）体が分隊として来る。`spawnWave` は分隊ごとに `crowd.nests` の機銃座を先頭から順に1つ選び、その x のまわり `SQUAD_NEST_SPREAD`（3m）に寄せて海側から出し、隊のドロイドを `SQUAD_GAP_X`・`SQUAD_GAP_Z` の楔（横3・後ろ2）に置く。残りの10体は幅いっぱいに散らばる。分隊のうち `squadFallShare` の体は `fallAt` にその機銃座の場所を持ち、`stepCrowd` が `squadFallRadius`（10m）に入った所で倒す（`alive = false`・`fallen++`・`fell` に足す）。本体の `BATTLE_TUNE.squadFallShare` は 0 なので台本で倒れる兵はいない（SB-2271。`#view-fx` の `FX_TUNE` も 0）。分隊は機銃座へ歩き、機銃座の射撃が体力を削って倒す（下の「歩兵の体力と敵の射撃」）。`squads` か `squad` が 0 なら分隊を作らず、すべてが幅いっぱいに散らばる
- 着弾の近くの歩兵（SB-1610、SB-2271 で体力に）: 砲撃が落ちたフレーム、`stepBattle` が `shellFallRadius`（10m）の中の生きている歩兵ドロイドに `shellFallShare`（0.5）の確率で当たりを付け、`fell` に足す。乱数は砲撃の距離・角度の後に引くので、着弾の場所を動かさない。本体では当たりが体力を削り（`INFANTRY_TUNE.shellDamage` 34、陣取った・待ち線で待つ兵は `shellDamageProne` 17）、0 で倒れる（純粋な `hurtNear` in src/logic/crowd.ts。`stepBattle` には `INFANTRY_TUNE` を渡し、倒れた兵は `shellFell` で返す）。本体ではさらに `stepBattleLayer` が、機体を狙う迫撃砲・地雷の爆発（`shellLand`・`mineBlast` の出来事）でも `hurtNear` を呼び、その近くの歩兵の体力を同じ値で削る。`#view-fx` は `INFANTRY_TUNE` を渡さず、`fallNear` の即死のまま（`squads`・`squad`・`squadFallShare`・`squadFallRadius`・`shellFallRadius`・`shellFallShare` がすべて 0 なので、分隊も着弾の倒れも起きない）
- 歩兵ドロイドの待ちと区画（s3-3、SB-2020、SB-2210 で区画に）: 本体の歩兵ドロイドの待ち線は、戦線の区画で決まる（6章「戦場の層」の `M1_SECTORS`）。区画は手前から `beach`（待ち線 132）・`line1`（80）・`line2`（30。SB-2044 で 60 から。トーチカ線の手前の味方機の投稿のすぐ海側）・`pillboxes`（-6。トーチカの箱 z -19〜-11 の海側 5m）・`cband`（-47）・`gate`（-60）・`yard`（-85）・`plug`（-96）・`field1`（-150）・`field2`（-200）・`magazine`（-232。SB-2280 でトーチカ線の先の7区画を足した）で、前線の区画（手前から見て最初の `stable` でない区画）がまだ `idle` の間は、歩兵の待ち線がその区画へ少しずつ前へ出る（SB-2319）。深さは `SectorsState.sweptZ` に区画ごとに持ち、自機の `SWEEP_TUNE.behind` 10m 海側まで、区画の中に生きて起きている敵がいればいちばん海側の敵の `SWEEP_TUNE.gap` 18m 海側で止まる（敵のいない区画では自機の海側まで）。陸側へは進むだけで戻さず、区画の `holdZ` より陸側へは出ない。次の前線の区画はその海側の端（要塞の壁に掛かる区画は壁の海側の面）から始める。区画を掃討したフレームに `Crowd.holdZ` がその区画の値へ動き（ただしその値が、まだ開いていない防御線より内陸なら、その線の z ＋ `lineMargin` 6m の海側で待つ。`sectorHold` が台本の爆破 `script.blasts` と `map.blasts` の `line` から決める）、`holdT` が 0 に戻る。爆破で線が開くと待ち線が区画の値へ動き、待っていた歩兵が穴から流れ込む。`holdZ` では区画が確保されるまで待つ（`sectorHold` の `held`。`magazine` が確保されると偽になり、奥へ歩く）。`Crowd.holdZ` は待つ z（null なら待たない）。`stepCrowd` の `held` が真で `holdZ` が null でないとき、生きている歩兵ドロイドの z は `holdZ` より小さくならず（`lineZ` の判定より前に戻すので `through` を増やさない）、新しい波も出さない（待つ間に `MAX_SOLDIERS` へ近づかないため）。待つ間は `allyDeathRate` の抽選をせず、待ち線に着いたドロイドは `waited` を立てて、`held` が偽になった後もその抽選で倒れない（敵の射撃・着弾・分隊の機銃では倒れる）。本体の `BATTLE_TUNE.allyDeathRate` は 0 なので（SB-2271）、歩いている間もこの抽選では倒れない（`#view-fx` は `FX_TUNE` の 0.1 のまま）。待ち線で待つ間に減るのは、実際の砲撃・地雷・爆発・敵の射撃に巻き込まれたときだけ（`hurtNear` と機銃。SB-2262 で本体の `PLAY_BATTLE_TUNE` の `holdLossRate`・`holdLossRamp`・`holdLossMax` を 0 にしたので、待つだけでは倒れない。SB-2020 の仕組みは `#view-fx` 用に `FX_TUNE` に残る）。上陸の開幕の「浜で味方が倒れる」演出（艇・沈没のカットシーン・波の中の倒れ方）は台本のカットシーン側で、この待ち線の損耗とは別に残る。待っているドロイドはその場で横揺れも歩きもせず、向きは陸（yaw 0）にする。`held` が偽で、待っていないドロイドは `lineZ` まで歩き、本体では `allyDeathRate` 0 なので抽選では倒れない。`spawnWave` は `lineZ` だけを毎回設定し、`holdZ` は変えない。`stepBattleLayer` in src/logic/game.ts が `stepSectors` を回し、`sectorHold` の待ち線と `held` を `stepBattle(game.battle, stream('crowd'), dt, game.battleTune, game.mech, hold.held, INFANTRY_TUNE, walls)` へ渡す（`walls` は下の「要塞の壁と門」。広場では渡さない）。待つ間も、生きている歩兵が0人になったら `SECTOR_TUNE.refill` 体の波を予備兵力から `spawnCrowd` で出す（海の縁、または自機の `allySpawnBehind` 後ろ。足りなければ残りだけ、0 なら出さない。`holdT` は 0 に戻す。SB-2320）。予備兵力が 0 の間は、それとは別に `RESERVE_TUNE.trickleSec` ごとに1体が海側から歩いて上がってくる。区画はチェックポイント・中断に入り、復帰のときは `sectorHold` の待ち線で群れを作り直す。`#view-fx` は `buildBattle` に `holdZ` を渡さず（null）、`held` も渡さないので待たない
- 確保した区画に陣取る（SB-2262）: 区画を確保したフレームに、その区画の待ち線に着いた歩兵（`arrivedSoldiers`。すでに持ち場にいる兵は除く）それぞれへ持ち場 `Soldier.post` を割り当てる。点は純粋な `sectorPosts` in src/logic/sectors.ts が選び、区画の中の遮蔽物（`rects` のブロック・ハリネズミ・低い壁・残骸などと、`props` のクレーター）の海側（敵は陸側から来るので、遮蔽物の陰になる側）の面から `POST_COVER_GAP` 1.5m 海側の点を x の順に区画の幅へ均して優先し、足りない分は区画の待ち線にマップの幅いっぱい（左右 `POST_EDGE` 3m 内側）へ等間隔に並べる。要塞の中の区画（`yard`・`plug`）は `postRange`（x -26〜26）を持ち、どちらの点もその中に収める（壁の外の点には海側の門から歩いて着けない）。点は区画とマップの z の範囲（海へ出ない）に収め、ブロックなどの `rects` から `POST_CLEAR` 0.8m 以上離れた所だけを使う（待ち線上の点が塞がっていれば x にずらす）。兵と点はどちらも x の順に組み、歩く兵が交差しない。兵は `stepCrowd` が `allySpeed` でその点へ歩き、着くと止まって向きを陸（yaw 0）にし、`view/battle` は待ち線と同じしゃがみ（`ready`）で描く。次の区画を掃討したフレームに `releasePosts` が持ち場の歩兵の `SECTOR_TUNE.postStayShare`（0.5）を残し、残りを待ち線へ進ませる。`arrivedSoldiers` は持ち場の兵も着いた兵として数えるので、援護射撃は持ち場の兵も使う。確保の判定（`sectorSecured`）は前の区画に残った持ち場の兵を数えず、待ち線へ歩く兵（`post` が null）だけで、その区画の `need` 体が待ち線に着いたかを見る（割合ではなく決まった数。歩く兵がいなければそのまま確保。SB-2320）。`releasePosts` は少なくとも1体を進ませる。歩兵は中断に保存しないので `SUSPEND_VERSION` は上げない
- 要塞の壁と門（SB-2284）: 本体の歩兵は要塞の壁を素通りしない。`stepBattle` の最後の引数 `walls`（`readonly GroundRect[]`、既定は空）に `game.rects` から選んだ壁を渡し、`stepCrowd(crowd, rng, dt, tune, held, leaderZ, walls)` が歩くときに見る。壁にするのは要塞の箱の物だけ（`kind` が `fortWall` の物の矩形。`crowdWalls` in src/logic/game.ts が `game.rects` と `game.propRefs` を突き合わせて選ぶ）で、中庭の遮蔽・ハリネズミ・防波堤・防波堤の坂は壁にしない（陣取る兵は今までどおり `standable` が避けるだけ）。歩兵は壁の矩形に `CROWD_WALL_TUNE.wallRadius` 0.6m 以内に入れない（入る移動は移動前の位置へ戻し、x か z の片方だけで滑り、どちらも駄目ならそのフレームは動かない）。進む先（待ち線か持ち場）が壁より陸側で、まだ壁の海側にいる兵は、`CROWD_GATES`（海の門。x 0、`FORTRESS_TUNE.seaGate` 12m 幅）の手前（海側の面から `gateMargin` 2m 海側）へ x を寄せてから門をまっすぐ通り、そのあと本来の待ち線・持ち場へ向かう。門より海側で歩く先も海側なら今までどおり。陣取る兵（`post`）も同じ経路と守りを使う。陸の門は戸が `collapse` で爆破まで閉じているので `CROWD_GATES` に入れない。爆破で戸・陸側の壁・左右の壁が `game.rects` から消えてから、その場所を通れる（海側の壁は残る）。壁の矩形は毎フレーム `game.rects` から選び直すので、爆破で消えた壁は次のフレームから無い。壁が空（広場 `sectors: false` と `#view-fx`。どちらも `stepBattle` に `walls` を渡さない）なら、動きも乱数の順も今までと同じ。`Soldier` に項目は足さず、歩兵は中断に保存しないので `SUSPEND_VERSION` も上げない。値は `CROWD_WALL_TUNE`（仮）、門は `CROWD_GATES`（どちらも src/data/fortress.ts）
- 歩兵の体力と敵の射撃（SB-2271）: 歩兵は `Soldier.hp` 28（`INFANTRY_TUNE.hp`）を持ち、`spawnWave` が分隊と散らばりの両方でその値で作る。体力が 0 以下になった兵は今までの倒れ方（`alive = false`・`deadT = 0`・`crowd.fallen++`）で倒れる。敵のうち `stepEnemy` を通る歩く敵（湧き続け・反撃・波の `grunt`/`assault`/`heavy`）、持ち場の守り兵（`stepHolder`）、機銃座（`emplacement`）は、撃つたびに `stream('infantryFire')` で `INFANTRY_TUNE.targetShare` 0.6 を引き、歩兵を狙う発は弾にせず `infantryFire.ts` の `fireAtInfantry` で当てる（届く兵がいない発は今までどおり機体の弾になる）。中ボス `warden`・トーチカ・砲台・要塞の機関砲は今までどおり機体だけを狙う。狙う兵は、その敵の `fireRange` 内で `game.propBoxes` に遮られていない生きている兵のうち、前進中を先に、無ければ陣取った兵から（陣取った兵は `post` があるか、`waited` で今 `crowd.holdZ` の待ち線に立っている兵。待ち線を離れて歩き出した兵は `waited` が残っていても前進中の扱い。`isPosted`）一番近い者。`hitChance` 0.5 で当たり、当たると `shotDamage[敵の種類]`（`grunt` 7・`assault` 5・`heavy` 28・`emplacement` 5）だけ体力を削る。陣取った・待ち線で待つ兵は `postedMul` 0.2 倍。機銃座の1発は選んだ兵の `sweepRadius` 3m の中の生きている兵にも、遮蔽物に遮られていなければ同じ判定をする。狙われた兵は `Soldier.targetedT` に `targetedSec` 1.5秒を入れ（`stepCrowd` が毎フレーム減らす。次の票2272の印が読む）、狙われ始め・当たり・倒れは出来事 `infantryTargeted`・`infantryHit`・`battleFell`（`by: 'fire' | 'shell' | 'other'`、`by` は任意）に残す。本体の `BATTLE_TUNE.allyDeathRate` と `squadFallShare` は 0 にし、理由のない死と台本の死をやめた。歩兵は中断に保存しない（`Soldier` は `GameModel.battle` にあり、`restoreSuspend` が区画から作り直す）ので `SUSPEND_VERSION` は上げず、`EnemyState` にも項目を足さない。`game.sectors` が null の広場では歩兵を狙わない。
- 歩兵の被弾と戦死の知らせ（SB-2272）: 狙われている歩兵（`Soldier.targetedT > 0`）の頭上の 0.4m に、下向きの三角（▼）の印を出す。見下ろしでは足元が群れや遮蔽物と重なるので、印は空間の頭の上に出し、煙と同じくカメラを向けた板（`camera.quaternion`）にする。色は体力が満タンなら琥珀 `FEEDBACK_COLOR.mark`、当たって減ると `FEEDBACK_TUNE.markRedShare` 0.5 以下で赤 `FEEDBACK_COLOR.markHit` へ直線で寄る（点滅しない）。出すのは狙われた兵だけで、画面でカメラに近い順に `FEEDBACK_TUNE.maxMarks` 24 個まで。大きさは `FEEDBACK_TUNE.markSize` 1.2m（既定の見下ろしカメラで約24px）。最初に当たったフレーム（`infantryHit`）は兵の頭の高さ `sparkHeight` 1.6m にオレンジの粒 `sparkCount` 3つを、既定の `sparkSize` 2.5 倍の大きさで `burst` で出し、同じ兵は `sparkGap` 0.4 秒以内に続けて出さない。倒れた兵（`battleFell` の `by` が `fire` か `shell`）は、`Crowd.manDownAt` の区画ごとの時刻を見て `downRadioGap` 15 秒に1回だけ無線 `m1.man-down`（ja「歩兵がやられた！」／en「Man down!」）を `queueRadio` する（死んだ z で区画を決め、区画の外は最後の区画にまとめる。`by: 'other'` は出さない）。同じ秒に続けて倒れた分も、画面の右端の戦線ゲージの下 6px に「歩兵 戦死 ×N」（`hud.infantryFall`。色は琥珀 `HUD_COLOR.amber`）として `popSec` 2.5 秒（新しく死ぬたびに延び、数が増える）出し、間引かれた死も数に入れる。ポップの残り秒と数は view（`PlayHud.pop`）だけが持ち、`GameModel` にも中断にも入れない。カットシーンの間と広場（`game.sectors === null`）は出さない。`#view-fx` は歩兵が狙われないので印もポップも出ない。値は `FEEDBACK_TUNE`（仮）、色は `FEEDBACK_COLOR`、色と大きさと火花の間隔は純粋な `src/view/battleMarks.ts`、印と火花は `src/view/battle/index.ts`、無線の間引きは `queueManDownRadio` in src/logic/game.ts、ポップは `src/view/hud.ts`（`stepFallPop`）が `src/view/play.ts` の数えた `battleFell` から受ける
- 歩兵の援護射撃（SB-2240）: 待ち線に着いた歩兵だけが撃つ（走っている兵は撃たない）。待ち線が無い（`sectorHold` の `held` が偽）ときは撃たない。撃つ兵は `min(着いた兵, SUPPORT_TUNE.shooters 12)` 人で、強さの係数は `f = clamp(着いた兵 / factorPer 12, minFactor 0.35, maxFactor 1.15)`。1秒あたり `n × f / ((intervalMin 1.1 + intervalMax 1.7) / 2)` 発を、残り時間 `GameModel.supportT` に溜めて撃つ。1発ごとに着いた兵から1人を `stream('support')` で選び（歩兵の波・砲撃の乱数列 `crowd` を動かさない）、その兵から `range` 57m 以内の、生きていて `awake` で `dormant` でない一番近い敵を狙う（中ボス `warden` は眠らないので `awake` でなくても狙う。持ち場の守り兵は `holdOut` のときだけ。隠れている守り兵と眠っている機銃座、トーチカ `game.targets` は狙わない）。当たると `ENEMIES[kind].hp × (damageBase 0.07 + damagePer 0.17 × f)` の体力を `damageEnemy` で減らし（倒れたら今までどおり `enemyDown`）、`suppressSec` 2.6秒の制圧を置く。制圧の間は敵の撃つ間隔が `suppressFire` 2.5倍に伸び（`enemy.wait` を `1/2.5` の速さで数える）、歩く速さが `suppressMove` 0.55倍になる。機銃座も `stepEnemy` を通るので射撃が鈍り、持ち場の守り兵は `stepHolder` の待ちと歩きが鈍る。中ボス `warden` には向きの倍率（正面 0.25 など）と `allyDamageMul` を掛け、`allyT` に撃った兵の位置を残して中ボスの向きを引きつける（SB-2318）。曳光は出来事 `supportFire`（兵の位置 `from` と敵の胸 `to`）で、`src/view/play.ts` が `Battle.tracer` で兵の胸 1.2m から描く。計算は `SUPPORT_TUNE` と `src/logic/support.ts` の純粋な `stepSupport` が持ち、`game.ts` の `stepBattleLayer` が `stepBattle` のあとに呼ぶ（カットシーン中・`downed`・クリア後は呼ばない）。音は `src/view/sound.ts` が同じ出来事で `supportFire`（小さい小銃。兵の位置から。`SOUND_FRAME_LIMIT` で1フレーム2発までに間引く。SB-2262）を鳴らす
- 区画（SB-2210、SB-2220 で反撃と安定を足した）: 区画は `M1_SECTORS` in src/data/sectors.ts の11区画で、手前から（`id`・海側の縁 `seaZ`・陸側の縁 `landZ`・掃討後の待ち線 `holdZ`・確保に要る人数 `need`・反撃の敵の数 `counter`・湧き続けの予算 `budget`）`beach`（170・129・132・6・9・24）・`line1`（129・62・80・6・4・12・36）・`line2`（62・-11・30・6・18・48）・`pillboxes`（-11・-40・-6・6・24・60）・`cband`（-40・-55・-47・8・12・42）・`gate`（-55・-70・-60・8・18・36・12）・`yard`（-70・-100・-85・8・0・18）・`plug`（-100・-125・-96・8・0・0）・`field1`（-125・-175・-150・10・6・18・54）・`field2`（-175・-225・-200・10・24・60）・`magazine`（-225・-255・-232・10・0・36）。`goals`（SB-2283）は `pillboxes` がトーチカ `pillbox`、`gate` が要塞の機関砲 `fortressGun`、`yard` が旗 `yard-1-clear`・`yard-2-clear`・`yard-3-clear` の3つ（中庭の3波。波の間に敵が0になっても、3つ立つまで掃討にしない。2波目は陸側の門で出るので、帯の敵だけでは見えない）、`plug` が `wardenDown`（Warden が湧く前も、倒すまでも掃討にしない）、`magazine` が主砲2門 `gun`（弾薬庫そのもの `magazine` は入れない。壊すとミッションが終わる）。`cband`・`field1`・`field2` と手前の4区画は `goals` を持たず、敵だけで掃討を決める。判定は `src/logic/sectors.ts` の純粋な関数で、`stepSectors` は毎フレーム、手前から見て最初の `stable` でない区画だけを見る。掃討（`idle` → `advancing`）は、自機の z が `seaZ - enterDepth`（6m）以下で、z が `landZ` から `seaZ + seaMargin`（10m）までの生きている敵が0のとき（`y` のある矩形を持つ区画は、その壁の上にいる敵、とそこから飛び降りて空中にいる敵も数える。壁の上は `landZ` より海側に外れるため。SB-2304。そのうえ区画の `goals` が全部倒れていること。`goals` は任意の並びで、`{ kind: 'target', target: TargetKind }` はその種類の目標が1つでも `hp > 0`、`{ kind: 'flag', name }` は旗がまだ立っていない、`{ kind: 'wardenDown' }` は `script.wardenDown` が偽のとき立っている。目標の見方は `src/logic/sectors.ts` の `goalsStanding(sector, { targets, flags, wardenDown })` に1か所でまとめ、`sectorClear` と湧き続けの `scriptedFoeIn` が使う。SB-2283）。確保（`advancing` → `secured`）は、待ち線へ歩く兵（`post` が null）のうち、z が `holdZ + arriveBand`（8m）以下のものがその区画の `need` 体以上になったとき（SB-2320。割合ではなく決まった数なので、歩兵が減ると確保に要る人数は減らない）。生きている兵が0人では確保しない（`refill` が予備兵力から次の波を出す）。確保のフレームで着いた兵の数 `arrived` を記録し、着いた兵に持ち場を割り当て（上の「確保した区画に陣取る」）、すぐに `counter` へ移って `counterLeft` をその区画の `counter` にし、`sectorSecured` と `sectorCounter` を出す（`secured` は通るだけの段階）。反撃（`counter`）の間は `counterEvery`（0.55秒）ごとに1体ずつ `sectorSpawn` を出す。`spawn`（矩形の並び。SB-2282）を持つ区画（`cband`・`gate`）は、i 番目（0から）の反撃を `zones[i % zones.length]` の矩形に割り当て、その矩形の奥行きの中央に、x は同じ矩形に当たる n 体で `minX`〜`maxX` を n 等分した中央に出す（どちらも海側の壁の上の左 x -33〜-9・右 x 29〜33・細い x 8〜10 の3つの矩形で、`cband` の4体と `gate` の6体を順に割り当てる。SB-2304）。`spawn` の無い区画は、z が `landZ - counterBack`（12m 内陸）、x が `-counterSpread`〜`+counterSpread`（60m）に両端を含めて等間隔の点（`counter` が1なら x 0）。その点が地面の矩形 `rects` に `ENEMIES[counterKind].radius` 以内まで重なるなら、重からなくなるまで x を 2m ずつずらし（`spawn` の区画は矩形の x の範囲を出ない）、10回ずらしても重なるときは、`spawn` の区画は矩形の中の別の深さを同じように試し、それでも駄目なら最後に試した点に出す（反撃は必ず出る）。ただし `y` のある矩形（海側の壁の上。SB-2304）の点は、その壁の上に立つのが目的なので地面の矩形の判定をせず、`y` も一緒に返す。ただし、その点の `z` が `自機の z - SPAWN_AHEAD_TUNE.minAhead`（10m）より海側なら（湧き位置の矩形を持つ区画は、自機がその点より陸側に出たときだけ）、`spawn` を持たず `landZ` を `自機の z - minAhead` にした区画として `counterPoint` で出し直し、自機の前の帯に出す（SB-2331）。帯の点（移した点も）が要塞の壁を挟んで自機の反対側か要塞の両脇に来たら、自機の側の壁の手前（自機が中庭にいるときは、自機の前で中庭の幅の内）（`sideEdge`。壁の面から `SPAWN_AHEAD_TUNE.wallClear` 2m）に出し直す（`wallSide`・`sideEdge` in src/logic/fortressSide.ts。壁の向こうに出た敵は壁を抜けられず溜まるため）。game.ts が `counter-<区画 id>-<n>` の敵を `newEnemy` で作り（高さ `y`、壁の上なら `perchT = WALL_SPAWN_TUNE.perchSec`）、`awake` にして `enemies` と区画の `counterIds` に足す。出し終わって `counterIds` の敵が全部 `hp <= 0` になったら `stable` にし、`arrived` が `weakArrived`（8体）未満なら弱い支配 `weak` を立てて `sectorStable` を出す。次の区画は手前が `stable` になってから判定する。`sectorHold` は最後に `advancing` 以上になった区画の `holdZ` を返し、どれも無ければ `startHoldZ`（160、波打ち際）。ただし手前から見て最初の `stable` でない区画が `idle` の間は、その区画へ歩兵の待ち線を前へ出す（SB-2319。`SectorsState.sweptZ` に区画ごとの掃討の深さを持つ）。毎フレームの候補は、自機の z ＋ `SWEEP_TUNE.behind` 10m 海側と、その区画の中の生きて起きている敵のいちばん海側の z ＋ `SWEEP_TUNE.gap` 18m 海側のうち海側のほう（敵がいなければ自機の海側）で、候補が今の `sweptZ` より陸側ならそこまで進める（戻さない）。待ち線はその `sweptZ` と今の待ち線の陸側のほうだが、区画の `holdZ` より陸側へは出さない。次の前線の区画の `sweptZ` はその海側の端から始め、要塞の壁に掛かる区画（`yard` 以降）は壁の海側の面 ＋ `SWEEP_TUNE.wallGap` 0.6m から始める。その z が、まだ爆破を覚えていない防御線（`map.blasts` の `line`。同じ線のどれか1点が `script.blasts` にあれば開いている）の `line + lineMargin`（6m）より内陸なら、その線の手前まで戻す。確保の判定は区画の `holdZ` で見るので、線を開けるまで待っている間は確保にならない。`sectorCleared` の無線は出さず（SB-2314。掃討は見出しとゲージが伝える）、待ち線が閉じた線に止められているときは `m1.sector-line-closed` で爆破を促す。`held` は `magazine` が `secured` 以上になるまで真（`pillboxes` を確保しても、最後の `magazine` まで待ち線は解けない）。`counter` が 0 の区画（`yard`・`plug`・`magazine`。台本の波が反撃の代わり）は、確保のフレームの次にすぐ `stable` になり、確保の無線は `m1.sector-secured` になる（`sectorCounter` の event は無線を積まない。SB-2317）。`sectorCleared`・`sectorSecured`・`sectorCounter`・`sectorSpawn`・`sectorStable` は `game.events` の出来事になるが、無線は、反撃がある区画なら `m1.sector-secured-counter`（「{sector}を確保。反撃が来るぞ！」）、無ければ `m1.sector-secured`（「{sector}を確保」）の1本と、弱い支配の `m1.sector-weak` だけを出し、掃討と安定は出さない（SB-2314、SB-2317）。`newGame` の `sectors: false`（広場）は区画を回さず、待ち線を `startHoldZ`・`held` を真のままにする。区画と湧き続けの配列が11になったので、中断セーブの `SUSPEND_VERSION` は 34（SB-2280）。`yard` は `trickleOnEntry` を持ち、`idle` の間は自機が `seaZ - enterDepth` より陸側に入るまで湧き続けを出さない（罠の前に中庭を敵で埋めない）。`test/integration/m1Run.test.ts` のボットは区画の仕組みを知らないので、区画・反撃・湧き続けを止めた `sectors: false` で流す（区画を通るボットは todo）。確保の瞬間（SB-2310）は、無線（`m1.sector-secured` か `m1.sector-secured-counter`）に重ねて、ペイオフと同じ場所・同じ `PAYOFF_TUNE.headlineSec` の見出しに「区画確保」と区画の名前（`sector.<id>`）を出し、その下に小さく、区画が前線になってから確保までの時間（`frontAt` から `securedAt` まで、`0:42` の形）を出す。前線になった時刻は、出撃時は `beach`、それ以外は手前の区画を確保したフレーム（湧き続けの `frontSector` が次の区画へ移る時と同じ。`applySecure` が書く）。確保したフレームは `SECURE_TUNE.slowSec`・`slowScale` の弱いスローを入れ（残っているスローのほうが強い、つまり `scale` が `slowScale` より小さいときは置き換えない）、`SECURE_TUNE.calmSec` の間は戦線の湧き続けを止める（`stepTrickle` の `paused` に `game.secureCalmT > 0` を足す）。戦線ゲージでは確保した区画の帯を `SECURE_TUNE.flashSec` の間光らせる（`SectorFill.flash`）。同じフレームに台本のペイオフがあるときは、スロー・凪・見出しとも強いペイオフだけを残し（確保の時にペイオフの見出しが出ていたときも、確保の見出しは出さない）、確保は区画の記録とゲージの光だけにする。確保したフレームに自機の装甲を `SECURE_TUNE.armor`（仮 30）戻し、`MECH_TUNE.armor` を超えない。確保の時刻 `securedAt`・前線の時刻 `frontAt` は `SectorsState` に、湧き続けの休み `secureCalmT` は `GameModel` に入るので、中断の `SUSPEND_VERSION` は 39
- 野1の死守と援軍（SB-2361）: 区画 `field1` が確保されたフレーム（出来事 `sectorSecured`、`sector: 'field1'`）に、1回の出撃で1回だけ起きる（チェックポイントから戻して再び起きたら、もう一度起きてよい）。field1 のふつうの反撃は出さず（`counterLeft` を 0 にし、`sectorCounter` も出さない）、`HOLD_TUNE.holdSec` 45秒のあいだ `HOLD_TUNE.every` 0.45秒ごとに歩兵型の敵を1体ずつ出す（`grunt`、`HOLD_TUNE.assaultShare` 0.25 の割合で `assault`。波の名前 `hold`。`TRICKLE_TUNE.maxAlive` 35体を上限にし、達したら待つ）。出す点は、`field1.holdZ` の陸側 `frontBack` 12m から `frontDepth` 10m の前の帯と、マップの左右の端から `sideInset` 6m 内側の `sideWidth` 14m の帯を、前・左・右の順に交互に選び、`counterPointAhead` と同じ規則（`pointAhead`）で自機の背中側・要塞の壁の向こう・要塞の両脇に出さない。`lastStand.left` が残るあいだ戦線の湧き続けは `paused` と同じく止める。始まりに無線 `m1.hold-start`（ja「援軍が来るまで持ちこたえろ！」／en「Hold out until the relief comes!」、重さ `high`）を積み、残りが `HOLD_TUNE.almostSec` 15秒になったら `m1.hold-almost`（ja「あと少しだ！」／en「Just a little longer!」、`high`）を積む。死守のあいだ HUD の目的の行は `obj.hold`（ja「持ちこたえろ（援軍まで 0:32）」／en「Hold out (relief in 0:32)」）で、残り秒を数える。残り秒が尽きたフレームに、予備兵力から `HOLD_TUNE.reliefWave` 24人（足りなければ残りだけ）の波を出し、`lastStand.surge` が残る `HOLD_TUNE.surgeSec` 8秒のあいだ歩兵の歩く速さと味方機の走る速さに `HOLD_TUNE.surgeMul` 1.8 を掛け、無線 `m1.relief`（ja「援軍到着！押し返せ！」／en「Relief has arrived! Push them back!」、`high`）と見出し `m1.breach`（「突破」）を出す。field1 はそのフレームにふつうの安定の流れで `stable` になり、前線は `field2` へ進む（残っている敵は消さない）。`lastStand`（`left`・`every`・`surge`・`at`・`almost`・`started`・`spawned`）を `GameModel` に持ち、`started` で再び起きないようにする。`stepSectors` は `holding` のあいだ field1 を安定にしない。中断に保存するので `SUSPEND_VERSION` は 52
- 湧き続け（SB-2230）: 区画を確保するまで、その区画の奥から歩兵型の敵（`grunt`）を1体ずつ湧かせ続ける。状態は `GameModel.trickle`（次の敵までの秒 `t` と、区画ごとに出した数 `spent`。区画を回さない広場は null）で、定義は `TRICKLE_TUNE`・`TRICKLE_WAVE` in src/data/trickle.ts、判定は `src/logic/trickle.ts` の純粋な関数（`newTrickle`・`frontSector`・`stepTrickle`）。`game.ts` の `stepBattleLayer` が `stepSectors` のあとに `stepTrickle` を回し、返った場所に `newEnemy('trickle-<通し番号>', 'trickle', 'grunt', x, z, y)` を作り（壁の上なら `perchT = WALL_SPAWN_TUNE.perchSec`）、`awake` にして `game.enemies` に足す。波の名前 `trickle` はミッションの波に無いので、台本の `cleared` は待たない。引いた点の `z` が `自機の z - SPAWN_AHEAD_TUNE.minAhead`（10m）より海側なら（湧き位置の矩形の点は、自機がその点より陸側に出たときだけ）、捨てずに自機の前の帯へ移す。帯の点（移した点も）が要塞の壁を挟んで自機の反対側か、要塞の両脇（壁の間の z で、中庭の幅 `yardW` の外）なら使わず、次の点を試す（SB-2331。値は下の「湧き続けの値」）
  - 戦線の区画は `frontSector` が `phase` の手前から最初の `idle` か `advancing` の区画とする（`secured`・`counter`・`stable` は戦線にしない）。全部が確保済みなら湧かせない。予算は戦線の区画の `budget` から引き、確保するとその区画の予算は使わなくなる（早く押して確保すれば、湧き切る前に止まる）
  - 湧く条件はすべて満たすとき: (1) `sectors` があり、カットシーン中でなく、`downed` でなく、クリア後でない（`game.ts` が `paused` にして渡す）、(2) 戦線の区画の `spent` が `budget` 未満、(3) 生きている歩兵型（`hp > 0`・`dormant` でない・`emplacement` と `warden` 以外。台本の敵も数える）が `maxAlive` 未満、(4) 戦線の区画が `idle` のときは、その区画（`landZ`〜`seaZ + seaMargin`）に `trickle` 以外の生きた敵か、`goalsStanding` で区画の `goals` が立っている（`pillboxes` はトーチカ、`gate` は機関砲、`yard` は旗 `yard-3-clear`、`plug` は `wardenDown`、`magazine` は主砲2門。残りが0になったら新しく湧かない。SB-2283。`advancing` のときはこの条件を外す）、(5) 次の敵までの秒 `t` が 0 以下。湧いたら `t` を `intervalMin`〜`intervalMax` の乱数にし、位置が見つからなければ予算を使わずに `retryT` 後へ回す
  - 湧く位置: 区画に `spawn`（矩形の並び）があれば、そのどれか1つを面積の比で選び、その中の x と z を一様に引く（乱数の順は矩形の選択、x、z。`spawnInZones` in src/logic/trickle.ts）。矩形が `y` を持つ（海側の壁の上。SB-2304）なら、その高さも一緒に返す。無ければ z は戦線の区画の `landZ` から `spawnBack`〜`spawnBack + spawnDepth` 内陸（`z = landZ - spawnBack - rand(0, spawnDepth)`）、x は `-spawnSpread`〜`+spawnSpread`（乱数の順は z、x）。条件は (a) 見下ろしのカメラの視野の外、(b) 自機から `minDist` 以上、(c) `game.rects` のどの矩形からも `ENEMIES.grunt.radius` より遠い、(d) マップの `bounds` の内側（`radius` ぶん内側）。ただし `y` のある矩形の点は壁の上に立つのが目的なので (a)(c) を行わず（その壁自身の上でもよい）、(b) は `minDist` の代わりに `WALL_SPAWN_TUNE.minMechDist`（12m）で見て、(d) も見る。最大 `tries` 回引き直し、見つからなければその回は湧かせない。乱数は `stream('trickle')`
  - 視野の外にする理由は、敵が画面の中で突然現れるのを避けるため。ただし `y` のある矩形（海側の壁の上）は、門の前で戦う自機の視野にほぼ必ず入るので、視野の中でも湧いてよい。壁の上に現れた敵は `EnemyState.perchT`（`WALL_SPAWN_TUNE.perchSec` 0.6秒）の間そこに立って歩かず撃たず、そのあと `fall` で海（+z）へ飛び降り、壁の海側の地面に着地する（`settle`）。`fortress-drop` の波はこの待ちを持たない。視野は `src/logic/viewGround.ts` の `viewGround(feet, QUARTER_TUNE, viewAspect, viewMargin)` が、`view/quarterCamera.ts` の `quarterPose`・`groundPoint` と同じ式（three を使わない）で、自機の足元の水平面に画面の四隅（ndc の (-1,1)・(1,1)・(1,-1)・(-1,-1)）を当てて四角形にする。四隅のどれかが地平線より上なら、その向きの `FAR_LIMIT`（400m）で打ち切る。`viewMargin` は四角形の各辺を外向きに広げる余白（カメラの遅れと地面の高さの差を受ける）。標準の縦横比 16/9・余白0で、自機を原点にした四隅は (-75.6, 8.4)・(8.4, -75.6)・(24.5, -7.9)・(-7.9, 24.5)（21/9 では (-88.7, 21.5)・(21.5, -88.7)・(29.6, -12.9)・(-12.9, 29.6)）。`insideQuad` が四角形の内側かを返す
  - 倒れた `trickle` の敵は、`EnemyState.fallenT`（倒れてからの秒）が `fallenKeep` たった所で `game.enemies` から取り除く（台本の敵は残す）。`checkWaves` の `cleared` はミッションに無い波を捨て、レーダーは生きている敵だけを出すので、取り除いても見え方は変わらない
- 区画の値（`SECTOR_TUNE`）: `startHoldZ` 160m（出撃時の待ち線）・`lineMargin` 6m（閉じた防御線の手前で待つ余白）・`enterDepth` 6m・`seaMargin` 10m・`arriveBand` 8m・`surge` 12体（掃討で予備兵力から足す増援。`PAYOFF_TUNE.surgeAllies` と同じ値）・`refill` 12体（全滅したときに予備兵力から出す補充）・`counterEvery` 0.55秒（反撃の敵を1体ずつ出す間隔）・`counterBack` 12m（`spawn` の無い区画で、反撃の敵が区画の `landZ` から内陸へ出る距離）・`counterSpread` 60m（`spawn` の無い区画で、反撃の x の広がりの半分）・`weakArrived` 8体（これ未満の着いた兵で安定したら弱い支配）・`counterKind` `grunt`（反撃の敵の種類）・`postStayShare` 0.5（掃討で待ち線が動くとき、持ち場に残る歩兵の割合。SB-2262）。掃討の増援は、自機が先に進んでいれば海の縁ではなく自機の `allySpawnBehind`（60m）後ろに出る
- 掃討の待ち線の値（`SWEEP_TUNE` in src/data/sectors.ts。すべて仮）: `behind` 10m（自機の少し海側まで待ち線を出す）・`gap` 18m（いちばん海側の生きている敵の少し海側で止める）・`wallGap` 0.6m（要塞の海側の壁に掛かる区画で、壁の海側の面から止める余白）。前線の区画が `idle` の間、歩兵の待ち線はこの深さまで自機について行く（SB-2319）。待ち線が要塞の海側の壁の厚みの中（壁の海側の面 ＋ `wallGap` から、陸側の面 − `wallGap` まで）に落ちるときは、門の口に立たないよう壁の海側の面で待ち、自機が壁の向こうへ十分進んでから通す
- 確保の値（`SECURE_TUNE` in src/data/sectors.ts。すべて仮）: `slowSec` 0.15秒・`slowScale` 0.5（確保の瞬間の弱いスロー）・`calmSec` 3秒（湧き続けを止める長さ）・`flashSec` 0.8秒（戦線ゲージで確保した区画の帯を光らせる長さ）。見出しの長さはペイオフと同じ `PAYOFF_TUNE.headlineSec` 1.3秒を使う
- 野1の死守と援軍の値（`HOLD_TUNE` in src/data/sectors.ts。すべて仮）: `holdSec` 35秒（持ちこたえる長さ）・`every` 0.45秒（死守の波の間隔）・`assaultShare` 0.25（`assault` の割合）・`frontBack` 12m・`frontDepth` 10m・`frontSpread` 60m（待ち線の前の帯）・`sideInset` 6m・`sideWidth` 14m（左右の端の帯）・`reliefWave` 24人（予備兵力から出す援軍。足りなければ残りだけ）・`surgeSec` 8秒（歩兵と味方機が速く走る長さ）・`surgeMul` 1.8（そのあいだの速さの倍率）・`almostSec` 15秒（「あと少しだ！」を出す残り）。連続して出す上限は `TRICKLE_TUNE.maxAlive`（35体）
- 予備兵力（SB-2320、`RESERVE_TUNE` in src/data/tune.ts。すべて仮）: 出撃の初めに `start` 30人を持つ。区画の掃討の増援 `surge` 12体と、全滅したときの `refill` 12体は、この予備から出す（足りなければ残りだけ、0 なら出さない。`spendReserve` in src/logic/game.ts）。区画を確保するたびに `perSecure` 4人を予備へ足す（`addReserve`）。確保待ちの区画で、待ち線へ歩く兵が `need` に足りず（1体以上は生きている）予備が残っているときは、足りない数を予備から出す（全滅の `refill` も予備 0 の細い補充も届かない隙間を埋める）。予備が 0 の間は `trickleSec` 10秒ごとに1体の歩兵が海側から歩いて上がってくる（`spawnCrowd` で1体。区画の待ち線が解けるまで。予備が戻ると止まる）。予備は `GameModel.reserve`、尽きたあとの細い補充までの待ちは `GameModel.reserveT` に持ち、中断に保存する（SB-2320 で `SUSPEND_VERSION` 49、いまは 52）。予備が 0 になったら無線 `m1.reserve-empty`（ja「予備兵力が尽きた！」／en「No reserves left!」、重さ `high`）を一度だけ出し、プレイの記録に終わりの予備の数と尽きた時刻を残す（`PlayLog.reserve`・`reserveEmptyAt`）。修理はしない
- 歩兵の援護の値（`SUPPORT_TUNE` in src/data/sectors.ts。すべて仮）: `shooters` 12体（撃つ兵の上限）・`minFactor` 0.35・`maxFactor` 1.15・`factorPer` 12体（強さの係数 `f = clamp(着いた兵 / factorPer, minFactor, maxFactor)`）・`intervalMin` 1.1秒・`intervalMax` 1.7秒（1人あたりの撃つ間隔。`f` で割る）・`range` 57m（届く距離。スパイクの 240px を本家の縮尺に直した値）・`damageBase` 0.07・`damagePer` 0.17（1発のダメージを的の最大体力に対する割合で `damageBase + damagePer × f`。スパイクの `(2 + 5f) / 30` と同じ）・`suppressSec` 2.6秒（制圧の残り）・`suppressFire` 2.5（制圧中の射撃の間隔の倍率）・`suppressMove` 0.55（制圧中の動く速さの倍率）
- 湧き続けの値（`TRICKLE_TUNE` in src/data/trickle.ts。すべて仮）: `kind` `grunt`・`intervalMin` 0.35秒・`intervalMax` 0.6秒（次の敵までの間隔。仮）・`maxAlive` 35体（生きている歩兵型の上限。台本の敵も数える。仮）・`minDist` 40m（自機からこれ以上離して出す。スパイクの 170px を 0.2375m/px で読み替えた値。壁の上の矩形は代わりに `minMechDist` 12m。SB-2304）・`spawnBack` 12m・`spawnDepth` 60m・`spawnSpread` 60m（湧く帯）・`tries` 8回・`retryT` 0.5秒（位置が見つからないときの待ち）・`viewAspect` 16/9（視野の四角形を出す縦横比）・`viewMargin` 8m（視野の外の余白）・`fallenKeep` 10秒（倒れた敵を並びに残す秒）。区画ごとの湧き位置 `M1_SECTORS[].spawn`（SB-2282。すべて仮）は、`cband`・`gate` とも海側の壁の上（`y` は `FORTRESS_TUNE.wallH` 12m、z は壁の中心 `FORTRESS_TUNE.seaWallZ` -71 から陸へ `WALL_SPAWN_TUNE.wallZInset` 1.5m、奥行き `depth` 1m）の3つの矩形 x -33〜-9・29〜33・8〜10（門 x -6〜6 と機関砲の巣の箱 x 12〜28 を避ける。SB-2304）、`yard` の中庭の内側 x -26〜26・z -120〜-76（地面）。壁の上の値を `WALL_SPAWN_TUNE`（in src/data/sectors.ts。すべて仮）に置き、`perchSec` 0.6秒は現れてから飛び降りるまで壁の上で止まる秒、`minMechDist` 12m は壁の上の点を自機の真上に出さないための最短距離。ほかの区画（`beach`・`line1`・`line2`・`pillboxes`・`plug`・`field1`・`field2`・`magazine`）は既定の帯（`spawnBack`・`spawnDepth`・`spawnSpread`）を使う（`plug` は予算0で湧かない）。区画ごとの予算 `M1_SECTORS[].budget` は `beach` 24・`line1` 36・`line2` 48・`pillboxes` 60・`cband` 42・`gate` 36・`yard` 18・`plug` 0・`field1` 54・`field2` 60・`magazine` 36（合計 414体。反撃の 135体とは別）。自機の背中側に出る点の前への移し方は `SPAWN_AHEAD_TUNE`（in src/data/trickle.ts。仮）の `minAhead` 10m で決め、引いた点の `z` が `自機の z - minAhead` より海側なら、`z` は `自機の z - minAhead` から `spawnDepth` だけ陸側まで、`x` は `±spawnSpread` の乱数、`y` は無し（地面）に置き直す（SB-2331。反撃も同じ `minAhead` を使う）
- 本体では `newGame` が `newBattle(stream('crowd'), map.bounds, battleTune, SECTOR_TUNE.startHoldZ, map.spawns[M1_NEST_WAVE] ?? [])` で作り、`step` の `stepBattleLayer` が `stepSectors` を回して掃討・確保・反撃・安定の出来事を残し、反撃の敵を出し、`Crowd.holdZ` を `sectorHold` の値へ動かし、掃討で `SECTOR_TUNE.surge` 体の波を予備兵力から `spawnCrowd` で足す（SB-2320）。`buildPlayView` は `game.battle` を `buildBattle` に渡し、`drawPlay` は `view.battle.draw(dt, game.mech, sectorHold(game.sectors).held, game.events)` で描くだけ。旗の名前は `PILLBOXES_DOWN_FLAG` in src/data/missions/m1.ts（`PILLBOXES_FLAG` と同じ）
- 味方の土地と前線の見た目（SB-2322）: 確保した区画（`secured`・`counter`・`stable`）の帯（マップの幅いっぱい、z は `seaZ`〜`landZ`）の地面に、味方の琥珀の薄い塗りを重ねる（色 `HELD_GROUND_COLOR.held`、`HELD_GROUND_TUNE.opacity` 0.14、地面の `HELD_GROUND_TUNE.lift` 0.03m 上）。確保の瞬間から `fillSec` 0.8秒かけて海側の縁から陸側へ広がり、確保でない区画は塗らない。前線の線は、歩兵の待ち線 `Crowd.holdZ`（`sectorHold` の `holdZ`）に、マップの幅いっぱい・`frontWidth` 0.6m の細いシアンの線（色 `HELD_GROUND_COLOR.front`、ゲージの前線と同じ `HUD_COLOR.bar` の系統）を地面に描き、待ち線が動くと `frontLerp` で毎秒 8m まで寄る（途中の z は view だけが持つ）。壁・遮蔽・防波堤の上は塗らない（板は地面のすぐ上に敷き、物の下に隠れる）。迫撃砲の予告の輪・爆薬の警告の輪より下に描く（`renderOrder` が塗り -2・線 -1、輪は 0）。カットシーンの間も世界の一部として出す。`GameModel` には足さず、`SUSPEND_VERSION` も上げない。描くのは `buildHeldGroundView`・`drawHeldGround`・`removeHeldGroundView` in src/view/heldGround.ts で、`buildPlayView` が作り、`drawPlay` が毎フレーム呼ぶ。広場（`game.sectors === null`）では出さない。区画の帯は純粋な `sectorBand` in src/logic/frontGauge.ts が返す
- 描くのは `view/battle/`。砲撃の閃光と破片は `shellBurst` in src/view/hazards.ts（機体を狙う迫撃砲の着弾予告とは別で、予告の輪も機体への当たりも無い）。煙・曳光弾・飛行機・砲弾穴の乱数も同じ列から引く
- 乱数は本体では `stream('crowd')`（歩兵ドロイドの波・砲撃の予定）と `stream('battle')`（煙・曳光弾・飛行機）と `stream('craters')`（穴）。`#view-fx` は自分で状態を持つので、歩兵ドロイドも見た目も `stream('battle')` から引く
- 本体の状態は `GameModel` が持ち、出撃・やり直し・復帰のたびに `newGame`・`retryFromCheckpoint`・`restoreSuspend` が作る。`buildPlayView` はその `game.battle` を渡して描くだけで、状態を持たない。区画 `sectors` はチェックポイント・中断に入り、復帰のときは `sectorHold` の待ち線で歩兵ドロイドを作り直す。logic の `battle.ts` に出したのは、進行をページなしでテストするため
- 砲撃の揺れは本体のカメラの揺れ `FeelState.shake` に足す。戦場の層（歩兵ドロイド・分隊・着弾・煙・飛行機）の時計を止めるかは `CutsceneDef` の `holdsBattle` で決め、今は導入（`landing`）だけが持つ。止めている間は揺れも足さない。操作を渡した瞬間から進め、最初の分隊が走って機銃座の手前で倒れるのをプレイヤーが見られるようにする。カットシーン自身の機銃の曳光だけは `Battle.drawTracersOnly` で動かす（`drawPlay`）
- 描く回数: 本体の出撃（導入のカットシーンを飛ばした 90 フレーム後）は 103 calls・280k tris、`#view-fx` の段階 2（40 フレーム後）は 103 calls・463k tris（headless Chromium。`test/e2e/battle.test.ts`・`test/e2e/fxView.test.ts` が出力する。SB-2085 の実測）。歩兵ドロイドは近い形 3,948 三角形（体 3,360・頭 588）・4 draws、遠い形 820 三角形（体 688・頭 132）・4 draws（SB-2087 で頭と色分けを作り直し、首を詰めた後の値）。カメラから `DROID_TUNE.nearDistance`（38m）以内の兵は近い形、残りは遠い形で、近い形は `nearCap`（48体）まで。同じ兵を両方の形で描かない。本体の calls が揺れるのは、地面の塊などの視錐台カリング（`cullChunks`）のため

## 節目（突破の手応え）

SB-2010・SB-2020。M1 の節目は3つで、線1の爆破（`line1-open`）、線2の爆破（`line2-open`）、トーチカ2基目が落ちた瞬間（cp1）。トーチカ1基目にも小さめの決めを入れる。決めは「大きな爆発・一瞬の溜め・低い重い音・短い見出し」で、そのあとの数秒に「敵が下がる・味方がなだれ込む・砲撃が弱まる・前線が動く」を置く。値はどれも仮。定義は `PAYOFFS`・`PAYOFF_TUNE` in src/data/payoff.ts、`FRONT_TUNE` in src/data/front.ts、歩兵の待ち線の区画 `SECTOR_TUNE`・`M1_SECTORS` in src/data/sectors.ts、`PILLBOX_BREAK` in src/data/pillbox.ts、爆発の `bunkerSmall`・`bunker`・`breach` in src/data/boom.ts、音の `explosionHeavy` in src/data/sounds.ts。

- 契機: 台本の cue が `payoff` の動きを出す。`line1-open` は `breach`（旗 `line1-open`）、`line2-open` は `breach2`（旗 `line2-open`）、`pillbox1`（`destroyed` の `count: 1`）は `bunker1`、`cp1` は `bunker`（旗 `pillboxes-down`）。`payoff` は `logic/script.ts` が検証して出来事にし、`logic/game.ts` の `applyPayoff` が溜め・砲撃の凪・敵の後退を当て、`payoff` の出来事（場所は線を開けた爆発か落ちた目標の中心）を残す

| 名前（`PAYOFF_TUNE`）             | 値         | 単位・意味                                                                                                                                                                  |
| --------------------------------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `slowSec` / `slowScale`           | 0.25 / 0.3 | s と割合。線1と2基目の溜めの長さ（実際の秒）と、その間の時間の進み                                                                                                          |
| `firstSlowSec` / `firstSlowScale` | 0.12 / 0.5 | s と割合。1基目の小さい溜め                                                                                                                                                 |
| `calmSec` / `calmMul`             | 4 / 2      | s と倍。敵の迫撃砲の間隔をこの秒の間その倍率にする                                                                                                                          |
| `headlineSec`                     | 1.3        | s。短い見出しを出す長さ                                                                                                                                                     |
| `cheerDelay`                      | 1          | s。爆発のあと、味方の歓声を無線の帯に出すまで待つ長さ                                                                                                                       |
| `holdDelay`                       | 4          | s。爆発のあと、線2の「迎撃が来る。障害物の手前で片付けてから進め」（`m1.line2-hold`）を出すまで待つ長さ。歓声が帯に出る1秒＋最低3秒（`RADIO_TUNE.minSec`）のあと（SB-2025） |
| `retreatSpeed`                    | 1.35       | 倍。下がる敵の速さ（歩く速さに掛ける）                                                                                                                                      |
| `retreatHold`                     | 3          | s。次の遮蔽に着いてから留まる長さ                                                                                                                                           |
| `retreatArrive`                   | 1.5        | m。遮蔽に着いたと見る距離                                                                                                                                                   |
| `surgeAllies`                     | 12         | 体。節目で戦場の層に一度足す歩兵ドロイド                                                                                                                                    |

- 溜め: `applyPayoff` が `game.slow`（残りの実際の秒 `left` と時間の割合 `scale`）を置く。`step` はそのフレームの世界の時間を `dt * scale` にし、`left` は実際の `dt` で減らすので、0.25 秒たつと必ず戻る。入力は止めない（機体も撃もその割合で進む）。`timeScale` を `src/app/play.ts` の `update` が描画の `dt` にも掛けるので、爆発・煙・戦場の層も同じ割合でゆっくり動く。チェックポイントと中断は `slow` をそのまま持ち、`SUSPEND_VERSION` は 16
- 砲撃の凪: `game.calm`（残り秒 `left` と間隔の倍率 `mul`）を置き、`stepHazards` が敵の迫撃砲（`barrage.kind === 'mortar'` と狙う迫撃砲）だけ間隔を `mul` 倍にする。砲台の副砲は弱めない
- 爆発と崩れ: 線1の爆破は `breach`、2基目のトーチカは `bunker`、1基目は `bunkerSmall` の爆発にする（`drawPlay`）。`bunker` は破片と煙の柱が多く、揺れも大きい。`PILLBOX_BREAK` は 1.6 秒で沈み、2.3m 沈んで 0.36rad 傾く（強く・速く）。揺れは `boomShakeAt` が距離で弱める
- 音: `payoff` の出来事が `explosionHeavy`（低く長い爆発）を鳴らす。`m1.line1-cheer`（「線が開いた！続け！」）・`m1.line2-cheer`（「第二線も開いた！押し上げろ！」）と `m1.pillboxes-down`（「トーチカ沈黙！押し上げろ！」）は言語ファイルの無線で、`radio` の `delay` に `PAYOFF_TUNE.cheerDelay` を渡す。`queueRadio` がその秒まで帯に出さず、前の行が残っていればそのあとに出る
- 短い見出し: `HudModel.headline` が `m1.breach`・`m1.breach2`・`m1.bunker-down` を `PAYOFF_TUNE.headlineSec` の間だけ返し、`src/view/hud.ts` が画面の上の方に出す。時刻は台本の `fired` から読むので、チェックポイントで戻っても同じように出る
- 前線: `frontOf` が旗から `beach`・`line1`・`line2`・`pillboxes` のどれかを返す（`FRONT_TUNE` の z と `FRONT_HOLD` の待ち線）。旗はチェックポイント・中断に入るので、前線も戻る。HUD はレーダーに破線で描く。歩兵の待ち線は戦線の区画で決まり（6章「戦場の層」）、この旗の前線とは別に動く
- 戦場の層: 歩兵の待ち線は区画で決まり（6章「戦場の層」）、`beach`（z 132）→ `line1`（z 80）→ `line2`（z 30）→ `pillboxes`（z -6）。区画の待ち線がまだ開いていない防御線より内陸なら、歩兵はその線の `lineMargin` 6m 海側で待ち、爆破で開くと区画の線まで流れ込む。区画を掃討したフレームに `stepBattleLayer` が `Crowd.holdZ` をその区画の値へ動かし、海側から `SECTOR_TUNE.surge` 体の波を一度足す。待ち線に歩兵が着いて確保すると反撃（`counter` 体。`SECTOR_TUNE.counterEvery` ごと）が出て、全部倒れると安定（`stable`。着いた兵が `weakArrived` に満たなければ弱い支配 `weak`）になり、安定するまで次の区画は判定しない。区画と湧き続けは、カットシーンの間・`downed`・クリア後は進めない（反撃も湧きも無線も出ない）。`pillboxes` を確保すると `held` が偽になり、歩兵ドロイドは奥へ歩く。`newGame`・`retryFromCheckpoint`・`restoreSuspend` は `sectorHold` の待ち線で戦場の層を作るので、チェックポイント・中断から戻っても歩兵ドロイドは取り直した区画の線から進む。待ち線で待つだけでは減らず、倒れるのは実際の砲撃・地雷・爆発に巻き込まれたときだけ（SB-2262。`BATTLE_TUNE` の `holdLossRate`・`holdLossRamp`・`holdLossMax` は 0）。確保した区画では着いた兵が遮蔽物の陸側へ散って陣取り、次の区画へ進むときは `SECTOR_TUNE.postStayShare`（0.5）が残って地面を味方の場所に見せる
- 敵: `applyPayoff` が、その線より海側（`fallback.lineZ` より +z）にいる生きている歩く敵（`static` でない敵）に、いちばん近い次の遮蔽の点 `EnemyState.fallback` と `fallbackHold` を置く。`stepEnemy` は着くまで mech に背を向けて走り、撃たず、着いたら向きを戻して `fallbackHold` の間そこに留まって撃つ。機銃座は固定なので下がらず、壊れていなければ撃ち続ける。線1は線2の後ろ（z 58）へ、線2はトーチカ線の後ろ（z -22）へ、cp1 もトーチカ線の後ろへ下がる
- 守備の崩れ（SB-2015）: 持ち場の敵（6章「敵」の `post`）は `routeDefenders` が動かす。線1の爆破で `line1` の5体が、線2の爆破で `line2` の5体（線1から来て線2の後ろに着いた5体）が、cp1 で `pillbox` の5体が一斉に `post.next` へ走る。トーチカ1基目だけはその周り（`firstRout` の2体）だけが走る。走る間は撃たず、着いた持ち場で隠れる/身を出すをやり直す。`PAYOFF_TUNE.retreatSpeed`・`retreatArrive` は歩く敵と共通。値の表は `DEFENDER_TUNE` in `src/data/defenders.ts`、調整は `#view-pillbox`・`#view-map` のパネル
- 流れ: 線1の爆破では、線1の向こうの持ち場の5体が一斉に線2の後ろへ走るので、下がる敵が画面に残る（SB-2015）。線1の先は機銃座（線2の海側）が撃ち、機体が B に入ると `b-squad` が起きて近づくので、押し進む間の撃ち合いは途切れない。線2の手前では味方機の援護射撃が機銃座を一時黙らせる（8章）。線2の爆破でも、その後ろの5体がトーチカ線の後ろへ走る。cp1 では、B の持ち場の5体（と線1・線2から来た10体）がトーチカ線の後ろへ下がる。持ち場の敵は幅 200m に散っているので、一度に見えるのは数体だけ
- テスト: `test/integration/payoff.test.ts`（前線・敵の後退・味方の前進・溜めが戻る・砲撃の凪・チェックポイントと中断・線2の前線）と `test/integration/defenders.test.ts`（持ち場から動かない・線1と線2で一斉に走る・1基目は周りだけ・着いたら次の持ち場・チェックポイントと中断）。`test/integration/rhythm.test.ts` は線2の近い点・遠い点の射線と、援護射撃の窓を見る。`test/integration/m1.test.ts` は cue の並びに `payoff` と守備の `spawn` を足す

## 台本の味方の機体

台本の `ally` が出す、機体の隣を走る味方。5機いて、区画ごとの遮蔽の後ろで止まって撃つ。倒れるかどうかは台本の fate ではなく、敵の弾で体力が減るかで決まる（SB-2302、2303）。当たり判定は無いが、体力を持ち、敵の弾の一部は味方機へ向かう。定義場所は `AllyState`・`newAlly`・`moveAlly`・`stepAlly`・`catchUp`・`healthCall` in src/logic/allies.ts、`ALLY_TUNE`・`ALLY_DOWN_BYS`・`ALLY_CALL_LINES`・`ALLY_KITS`・`ALLY_FIRE_TUNE`・`ALLY_HP_TUNE`・`ALLY_HIT_TUNE` in src/data/allies.ts、`PROTO_KITS`（`allySniper`・`allyScout`）・`PROTO_PALETTES` in src/data/mechProto.ts・src/data/colors.ts、`buildAllyMech`・`drawAllies` in src/view/allies.ts、`stepAllies`・`spawnAlly`・`moveAllyTo`・`stepAllyFire`・`allyHealthCall`・`allyDownCall` in src/logic/game.ts、`stepAllyFire` in src/logic/allyFire.ts、`targetsAlly`・`pickAlly`・`fireAtAlly` in src/logic/allyHit.ts、`groundAt` in src/logic/collide.ts。

- M1 では5機が出る。出撃の最初（`intro` cue）から、`buddy`・`cover-b1`・`cover-b2`・`cover-b3`・`gunner` はプレイヤーの艇の両隣の艇（x −12 と 12、自分の艇と同じ z 175〜187）の甲板に乗っている（左舷に `buddy`・`cover-b1`・`cover-b2` を 1.3m 間隔で、右舷に `cover-b3`・`gunner` を同じ間隔で。割り当ては仮）。導入のカットシーンの間は甲板で待ち、操作を渡したフレームから、それぞれの艇のランプを降りて今の道に入る（`ashore` は待たない。SB-1967）。`buddy` は浜を走って `beach-run` の終わり（元の `beach-mid` (44,151)）まで走って止まり、撃たれなければ倒れない。3機と `gunner` は線1の海側の遮蔽（z 156 と `gunner-wait` (47,154)）で待つ。線1の爆破点（l1-a か l1-b）が爆破されると、台本の `line1-open`（trigger `blast`）が4機に `allyMove` を出し、**プレイヤーが最初に爆破した点の穴**を通る。覆いの3機は B の遮蔽の後ろ（z 110〜129）まで走って止まり、そこから撃ち続ける。`gunner` は開いた穴を抜けて B の手前（`gunner-run-l1b` の終わり、元の `b-mid` (45,112)）まで走って止まり、撃たれなければ倒れない（`pillboxes` の cue は gunner を出さない）。線2の爆破点が爆破されると（`line2-open`）、3機は線2の最初の穴を通ってトーチカ線の手前の投稿（z 0〜9）へ走る（SB-2044。それまでは `cp1` まで B の遮蔽で待ち、機体が 100m 先へ行っていた）。`cp1`（トーチカ2基が壊れた）で C の前の投稿（`c-front-1`〜`3`。機体の通り道 x 35 の抜けの先、z −54〜−60 の海側の門の手前）へ、`fortress-gun` が倒れて海側の門のシャッターが巻き上がる `gate-open` で中庭（x 0, z −95）へ（`yard-run-1`〜`3`）、`allyMove` で道を替えて走る。中庭の波が全部倒れ、歩兵が中庭を確保して予告のあと中ボスが出る `warden-out` で、3機は中庭の真ん中（`yard-front-1`〜`3`、z −102〜−106）へ進み、`fortress-down`（陸側の壁の爆発）の後は壊れた陸側の門を抜けて砲台の手前の野原（`field-run-1`〜`3`、z −192〜−201）へ走る。同じ線の2つ目の点も仕掛けられ、穴が2つになるだけで、通る道は最初の穴のまま。道の選択は `HolePaths`（`lines` の各線で、`ScriptState.blasts` の順で最初に爆破された点が `paths` の key を決める）で、爆破済みの印はチェックポイント・中断にも残る。未爆破の線は `wayPath` が先頭の id で埋めるが、これは dev とテストのための逃げ道で、本編の cue はどれもその線の爆破後にしか出ない。座標は仮
- 出る所: `ally` の出来事で `spawnAlly` が `GameModel.allies` に足す。道は `mission.paths[path]`。`AllyState` は道の点を自分で持つ（チェックポイントのコピーだけで立つため）。名前が無ければ例外。`validateMission` も `paths` と、`allyFall` の `by` が `ALLY_DOWN_BYS` にあることを確かめる
- 道を替える: `allyMove` の出来事で `moveAllyTo` が、その id の味方機に `moveAlly(ally, way)` を呼ぶ。倒れている味方機は動かさず、道が空なら例外。道はコピーし、`next` を 1 にして、今いる位置から新しい道の2点目へ向ける。新しい道の1点目は、前の投稿と同じ座標にする（テストで確かめる）。出ていない id なら何もしない（同じ cue の `ally` が先に来る順を守る）
- 走り方: `stepAlly` が `ALLY_TUNE.speed` で道の点を順に通る。機体より海側へ `catchGap` 以上遅れると、`catchUp` が `speed` に1から `catchMul` までの倍率を掛け、機体に追い付くまで急がせる（機体の前や横にいるときは1。`stepAllies` が `game.mech` を渡す。SB-2044、2303 で全機が急ぐ）。道の終わりに着いたら止まるが、撃つのは続ける。向き `yaw` は進む向き（0 が -z）
- 戦線につく（SB-2305）: 区画のある出撃（`game.sectors !== null`）で、台本の道を走り終えた（`next >= way.length`）味方機は、待ち線 `holdZ` が自分より `followGap` 12m 以上陸側にあると、待ち線の `followBack` 6m 海側の点へ歩き、着くと止まって撃つ。歩き始めたら着くまで続け、待ち線が海側へ戻っても味方機を下げない（途中かは `AllyState.following` に持ち、中断に保存する。`SUSPEND_VERSION` 39）。x は `followSlots`（cover-b1 −14・cover-b2 0・cover-b3 14、ほかの buddy −21・gunner 21。仮）で、マップの端と区画の `postRange` に収める。歩みは歩兵と同じ `gateWaypoint` と `moveClear`（src/logic/crowd.ts）を使い、`crowdWalls` の壁を避けて海側の門を通る。`catchUp` も効く。台本の `allyMove` が来たらその道を走り、ついていく歩みは止める
- 足元の高さ: `stepAllies` が毎フレーム `groundAt(x, z, ALLY_TUNE.groundRadius, game.rects, ALLY_TUNE.maxGround)` で足元の面を取り、上がるときはその高さにし、下がるときは `ALLY_TUNE.fallSpeed` ずつ下げて面で止める。M1 の道は坂も階段も通らず、味方機の足元は 0 のまま（坂や階段の上を通る道を引いたときだけ高さが変わる）
- 落ち方と無線（SB-2302、2303）: 敵の弾で体力が 0 になった味方機は `down` になり、`stepEnemies` が出来事 `allyDown`（`by: 'gun'`）を出す。台本の `allyFall` は、その `by` で立っている所で倒す（M1 は使わない）。fate（場所に着いたら倒れる）はやめた。無線は体力で出し、文は味方機ごとではなく kit ごとの共通（`ALLY_CALL_LINES`。sniper「狙撃機、被弾した！」「狙撃機がやられた！」、scout「偵察機、被弾！下がれない！」「偵察機がやられた！」）。最大体力の `ALLY_TUNE.callAt`（仮 0.5）を初めて下回ったフレームに `healthCall` が `hurtCalled` を立て、`queueRadio` と出来事 `allyCall`（`id`・`line`）で「被弾」を1回だけ出す。倒れたフレームには倒れた無線を出し、同じフレームに複数の味方機が倒れたら1本にまとめる（最初の機体の `id` と kit の文）。体力が半分より上から一撃で 0 になった機体は、倒れた無線だけを出す。`allyCall` は無線の列に積むだけで、体力の HUD はまだ無い。落ちたあとは動かず、出来事も出ない。当たり判定が無いので、機体も弾もすり抜け、ダメージも与えない
- カットシーンの間は `stepAllies` が動かさない（足元の高さだけは合わせる）。味方は `intro` から甲板にいて、導入（`landing`）が終わって操作を渡したフレームから、ランプを降りて道を走り出す（`script.ashore` は待たない。プレイヤーの機体は自分の手で降りる）。導入の間も5機は両隣の艇の甲板に描かれ、撃たない（`drawAllies` は `landing` の間だけ `shown` にし、撃つ所で止める。艇が浜へ進む間は艇と一緒に動かす）。ほかのカットシーンでは描かない
- 見た目: `buildAllyMech` が、味方の型のキット（`ALLY_KITS` の `sniper`・`scout` を `allySniper`・`allyScout` に当てたもの）を `buildProtoMech(ALLY_TUNE.height, ...)`（3.4m。機体は 4m）で作り、味方の印は肩の帯と番号の `PROTO_MARK_COLOR` で表す。材質ごとに1回なので1体4ドロー（機体と同じ4材質）。落ちたら同じ形を `allyWreck` のパレットで作ったものを `wreckTilt` 倒して置く（走る姿と残骸で8ドロー）。メッシュの名前は `ally`（機体の `mech-proto` と数え分ける）。走る姿と残骸の `userData.allyId` に味方機の id を入れる（e2e が5機の中の1機を探せるように）
- 撃つ弾（SB-2301）: 立っている味方機（`down` でない）は、`stepAllyFire` in src/logic/allyFire.ts が kit ごとの間隔で、kit の射程内の一番近い敵を撃つ。狙わないものは歩兵の援護射撃と同じで、`nearestFoe` in src/logic/support.ts を使い回す（死んだ敵・起きていない敵（中ボス `warden` は眠らないので除く）・`dormant`・隠れている守り兵。射線は見ない）。中ボスに当たったときは向きの倍率と `allyDamageMul` を掛け、`allyT` に撃った味方機の位置を残す（SB-2318）。1発は `ENEMIES[kind].hp × share`（sniper 0.35・scout 0.08）を `damageEnemy` で取り、倒れたら `enemyDown`、生きていれば `SUPPORT_TUNE.suppressSec` 2.6秒の制圧を置く。撃つ待ち `AllyState.fireT` は味方機ごとに `stream('allyFire')` の乱数で kit の間隔の中から始め、長いフレームでは来た分を全部撃つ。カットシーン中・`downed`・`cleared` は撃たない。出来事 `allyFire`（`id`・`kit`・`from`・`to`）を、同じフレームのダメージより先に出す
- 見た目: 撃った弾は出来事 `allyFire` で `drawPlay` が `Battle.tracer` で描く（`from` は味方機の `fireHeight`、`to` は敵の胸。速さは `ALLY_FIRE_TUNE` の `tracerSpeed`。sniper は `tracerLines` 2本を `tracerGap` だけ横にずらして太く見せ、scout は1本）。`drawAllies` は敵がいないときだけ、今までどおり `ALLY_TUNE.fireEvery` で向きの前へ曳光を出す（当たり無し）。敵がいる間は体を敵へ向けるだけで、撃つ見た目は出来事に任せる。音は `src/view/sound.ts` が `supportFire` の音を `allyFire` でも鳴らす
- 自機が見えない敵の狙い（SB-2308）: 自機への線が通らない歩く敵と持ち場の守りは、`fireRange` の中で `pickAlly` が選ぶ立っている一番近い味方機を、自機を撃つときと同じ間隔で撃つ（`stepEnemy` の戻り `EnemyShot.at === 'ally'`）。その弾は `game.bullets` にせず、`allyShare` の抽選もせずに `fireAtAlly` へ渡すので、当たりは `allyHitChance`、体力は `allyShotDamage` で決まり、`allyTargeted`・`allyDown`・`allyCall` の出し方は 2302 と同じ。機銃座の掃射は自機への線が通るときだけ、中ボス `warden` は味方機を撃たない。広場（`sectors: false`）では今までどおり味方機を狙わない
- 敵の弾と体力（SB-2302）: 味方機は `AllyState.hp` を持ち、生まれたとき kit の最大体力 `ALLY_HP_TUNE`（sniper 270・scout 210。仮）になる。区画のある出撃（`game.sectors !== null`）では、敵の1発ごとに、歩兵の振り分け（`targetShare`）で歩兵へ行かなかった弾のうち `ALLY_HIT_TUNE.allyShare` 0.3（仮）を、その敵の `fireRange` 内で、小道具と立っている目標（敵が自機を見る線と同じ遮り）に遮られていない立っている味方機のうち一番近い物へ向ける（`src/logic/allyHit.ts` の `targetsAlly`・`pickAlly`・`fireAtAlly`。歩兵と同じ形の純粋な関数）。乱数は `stream('allyHit')` から引き、歩兵の `stream('infantryFire')` の引く順は変えない。届く味方機がいない発は今までどおり自機へ飛ぶ弾になる。中ボス `warden` は味方機を撃たない。当たりは `ALLY_HIT_TUNE.allyHitChance` 0.5（仮）で、当たると `allyShotDamage[敵の種類]`（grunt 7・assault 5・heavy 28・emplacement 5。歩兵の `shotDamage` と同じ値から始めた仮の値）だけ `hp` から引く。0 になった味方機は `down` になり、`allyDown`（`by: 'gun'`）と倒れた無線（`allyCall`）を出す。広場（`sectors: false`）では今までどおり全部の弾が自機へ行く
- 敵の弾の見た目: 味方機へ向けた1発ごとに出来事 `allyTargeted`（`id`・`from`・`to`・`hit`）を出す。`drawPlay` が `from`（敵の胸）から `to`（味方機の体）へ `ALLY_TUNE.tracerSpeed` で曳光を飛ばし、当たったときは `to` に歩兵の当たりと同じ小さな火花（`FEEDBACK_TUNE`）を出す。見える弾と効く弾を同じにするため、以前の見た目だけの敵の曳光（`drawEnemyTracers`）はやめた。音は `src/view/sound.ts` が `enemyGun` を `allyTargeted` でも鳴らす
- 落ちたときの見た目: `allyDown` を `drawPlay` が受けて、`by` が `mortar` なら `shellBurst`（戦場の砲撃と同じ閃光と破片）と砂煙（`BLAST_DUST`）、`by` が `gun` なら砂煙（`HIT_DUST`）だけをその場に出す。どれも味方の足元の面の高さ（`blastFaceHeight`）に出す。機銃で倒れた機体を迫撃砲の着弾に見せない。着弾予告の輪は出さない

| 名前（`ALLY_TUNE`） | 値                                                          | 単位・意味                                                                                                         |
| ------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `speed`             | 9                                                           | m/s。走る速さ                                                                                                      |
| `catchGap`          | 20                                                          | m。味方機が、機体の後ろ（海側）にこれより離れたら急ぎ出す（SB-2044。SB-2333 で 40 から縮めた）                     |
| `catchRamp`         | 20                                                          | m。`catchGap` からこれだけ離れると、急ぐ倍率が `catchMul` に届く（その間は直線で上がる）                           |
| `catchMul`          | 3                                                           | 倍。急ぐときの `speed` の倍率の上限。SB-2303 で fate をやめたので、どの味方機も急ぐ。SB-2333 で 2 から上げた        |
| `followGap`         | 12                                                          | m。待ち線が自分よりこれだけ陸側にあると、道を走り終えた味方機が戦線へ歩き出す（SB-2305。仮）                       |
| `followBack`        | 6                                                           | m。戦線についた味方機が、待ち線からこれだけ海側で止まる（SB-2305。仮）                                             |
| `followSlots`       | cover-b1 −14・cover-b2 0・cover-b3 14・buddy −21・gunner 21 | m。戦線についたときの x。表に無い id は 0。マップの端と区画の `postRange` に収める（SB-2305。仮）                  |
| `height`            | 3.4                                                         | m。味方の機体の高さ                                                                                                |
| `fireEvery`         | 0.35                                                        | s。敵がいないときに前へ出す曳光弾の間隔（敵への弾は `ALLY_FIRE_TUNE`）                                             |
| `fireHeight`        | 2.2                                                         | m。曳光弾が出る高さ（足元から）                                                                                    |
| `fireAhead`         | 1.6                                                         | m。曳光弾が出る足元からの前への距離                                                                                |
| `tracerSpeed`       | 80                                                          | m/s。敵がいないときに前へ出す曳光の速さ（敵への弾は `ALLY_FIRE_TUNE`、敵から味方機への弾は `allyTargeted` が持つ） |
| `tracerSpread`      | 6                                                           | m/s。敵がいないときに曳光弾の速さへ足す横と上への散らし                                                            |
| `engageRange`       | 70                                                          | m。開発ビューが撃つ敵を探す距離（本体の体の向きと、前へ撃つ見た目を出すかの判断は kit の `range` を使う）          |
| `aimSpreadDeg`      | 1.5                                                         | deg。今は使わない（敵への照準は出来事 `allyFire` が持つ。SB-2301）                                                 |
| `wreckTilt`         | 1.35                                                        | rad。残骸が倒れる角度                                                                                              |
| `callAt`            | 0.5                                                         | 最大体力に対する割合。これを初めて下回ったフレームに「被弾」の無線を出す（SB-2303。仮）                            |
| `groundRadius`      | 0.5                                                         | m。`groundAt` に渡す足元の半径                                                                                     |
| `maxGround`         | 6.5                                                         | m。味方機が上がれる高さの上限（防波堤の 6m を含む）                                                                |
| `fallSpeed`         | 20                                                          | m/s。高い所から低い所へ移るときに落ちる速さ                                                                        |

味方機の撃つ弾の値（`ALLY_FIRE_TUNE` in src/data/allies.ts。すべて仮）:

| 名前          | sniper | scout | 単位・意味                                           |
| ------------- | ------ | ----- | ---------------------------------------------------- |
| `range`       | 85     | 55    | m。1発の届く距離                                     |
| `every`       | 2.4    | 0.8   | s。1発から次までの間隔                               |
| `share`       | 0.35   | 0.08  | 1発が取る、的の最大体力に対する割合                  |
| `tracerSpeed` | 150    | 80    | m/s。曳光の速さ                                      |
| `tracerLines` | 2      | 1     | 本。1発を何本の平行な曳光で描くか（2本で太く見せる） |
| `tracerGap`   | 0.14   | 0     | m。平行な曳光どうしの間隔                            |

味方機の体力（`ALLY_HP_TUNE` in src/data/allies.ts。仮）:

| 名前 | sniper | scout | 単位・意味                                                    |
| ---- | ------ | ----- | ------------------------------------------------------------- |
| 値   | 270    | 210   | 満タンの体力。0 になると倒れる（自機の装甲 200 より上）    |

敵の弾の味方機への振り分け（`ALLY_HIT_TUNE` in src/data/allies.ts。すべて仮）:

| 名前             | 値                                          | 単位・意味                                            |
| ---------------- | ------------------------------------------- | ----------------------------------------------------- |
| `allyShare`      | 0.3                                         | 歩兵へ行かなかった弾のうち、味方機へ向かう割合（0-1） |
| `allyHitChance`  | 0.5                                         | 味方機へ向けた1発が当たる確率（0-1）                  |
| `allyShotDamage` | grunt 7・assault 5・heavy 28・emplacement 5 | 1発が味方機の体力から引く量（敵の種類ごと）           |

## 中庭の囲まれと援護

SB-1840。要塞の中庭（z −122..−74）に入ると、三方の扉から量産機が出て機体を囲む。生き残った味方機 `cover-b1`〜`cover-b3` は海側の門の内側へ移り、台本の `assist` が決まった秒ごとに1機ずつ敵を倒す。当たり判定は無く、機体の当たり・体力・敵の狙いは変えない（D-19 と段階4の3はそのまま）。定義は `YARD_TUNE` in src/data/fortress.ts、`AssistState`・`newAssist`・`stepAssist` in src/logic/assist.ts、`stepAssist`・出来事 `assistFire` in src/logic/game.ts、曳光と砂煙は `drawPlay` in src/view/play.ts。

- 波: `fortress-yard` の cue が `yard-1`（左右の扉と中庭の真ん中から3）を出し、`YARD_TUNE.waveGapSec`（6秒）後に `yard-drop` が `yard-2`（中庭の奥から2）、`cleared yard-1` の `yard-gate` が `yard-3`（海側の門の脇から2）を出す。場所は `m1b-hand.ts` の `spawns`、種類は `M1_WAVE_ENEMY`。`yard-2` は壁の上からではなく中庭の奥の地面から出る（L1 に通路は無い）。落ちてくる途中（`y > 0`）の敵は `assist` が選ばない
- 旗: `cleared yard-1/2/3` で `yard-1-clear`・`yard-2-clear`・`yard-3-clear` を立て、`flag yard-3-clear` に `when` で3つを付けた `yard-clear` が `radio m1.yard-clear` を出す。中ボスはそのあと、区画 `yard` の確保を聞く `yard-secured`（動作なし）から `WARDEN_INTRO.warnDelay` 後に `warden-warn`（`wardenWarn`・無線 `m1.warden-warn`）、さらに `warnSec` 後に `warden-out`（無線 `m1.warden`・`spawn warden`・味方機の `yard-front-*`）で出る（SB-2318）。区画の無い出撃では `game.ts` が3つの旗から `sectorSecured yard` を渡す
- `assist`: `{ kind: 'assist', waves }` の action と `ScriptOut`。台本は狙う波だけを持ち、撃つ間隔と状態はゲームが持つ（`GameModel.assist`）。`applyScriptOut` が状態を置き、ゲームの `stepAssist` が `YARD_TUNE.gate`（海側の門の上）から、指定した波の `hp > 0` かつ `y <= 0` の敵のうち一番近いものを、`assistEvery`（12秒。`depot-down` が立っていれば `assistEveryDepot` 8秒）ごとに1機選ぶ。当たり判定は無く、その敵の `hp` を0にするだけ。同じフレームに `assistFire`（曳光）の出来事を先に、`enemyDown` を後に出す。チェックポイント・中断に `assist` と `left` が入る
- 味方機: 新しい機体は出さない。`fortress-yard` の cue の `allyMove` が3機を `yard-cover`（門の内側、z −76〜−75）へ移す。集積所を壊しても通り過ぎても、3機とも生きている（SB-2046）。倒れている味方機への `allyMove` は何もしない
- 見た目: `assistFire` で `Battle.tracer` の1本を門の上（高さ `gateY`）から敵へ、倒れた所に砂煙（`assistDust` 倍）を出す。`MAX_TRACERS` を超える分は描かない。音は `enemyGun`

| 名前（`YARD_TUNE`） | 値       | 単位・意味                            |
| ------------------- | -------- | ------------------------------------- |
| `gate`              | (0, −68) | m。援護の曳光が出る所（海側の門の上） |
| `gateY`             | 3        | m。その高さ                           |
| `assistEvery`       | 12       | s。寄らなかったときの1機から次まで    |
| `assistEveryDepot`  | 8        | s。弾薬庫を壊したときの間隔           |
| `assistTracerSpeed` | 80       | m/s。曳光の速さ                       |
| `assistDust`        | 1        | 倒れた敵の砂煙の倍率                  |
| `waveGapSec`        | 6        | s。`yard-1` から `yard-2` まで        |

## ボス（沿岸砲台）

SB-200、SB-2306。M1 の要塞の先（z −235〜−250）にある砲台。主砲2門が海の上の味方の艇を撃っていて、機体には副砲（着弾予告つきの砲撃）と機銃で応じる。主砲を先に倒すほど、弾薬庫に爆薬を仕掛けている間の反撃が弱くなる。弾薬庫は撃っても壊れず、海側の面の爆破点に自機が時間をかけて爆薬を仕掛け、それが爆ぜると出撃が終わる。寄り道の弾薬集積所（`depot`）を壊していると、副砲の砲撃が間遠になる。値はどれも仮。定義は `src/data/battery.ts`・`src/data/charge.ts`（`MAGAZINE_CHARGE_TUNE`）と `src/data/hazards.ts`、動きは `src/logic/battery.ts` と `src/logic/game.ts`（`stepBattery`・`checkShutters`・`stepHazards`・`flyBullet`・`magazinePressure`）、見た目は `src/view/world.ts`・`src/view/blasts.ts` と `src/view/seaFire.ts`。

- シャッター（表 `M1_SHUTTERS`: `ShutterDef` の一覧。`target`・`opensWhen`・省略できる `opensOnFlag`・板の大きさ `w`×`h`×`d`・`gap`。2つ目は要塞の機関砲の板で、旗で開く。「要塞の機関砲」の「起動の前のシャッター」）
  - 守られる目標と、開くきっかけの目標は表で決める。M1 は `magazine` を、`main-gun-1`・`main-gun-2` が両方壊れると開く。守られる目標が地図に無ければシャッターも作らない（`newShutters`）
  - 閉じている間: 機体の弾は弾薬庫の箱で止まり、出来事 `hit`（`target` は弾薬庫の id）を出すが、体力は減らず `destroyed` も出ない（`shuttered`）。弾の止まる順は変わらない
  - 開く: きっかけの目標が全部壊れると `game.shutters` の `open` が true になり、出来事 `shutterOpen`（`target`）を1回だけ出す（`openShutters`）。弾が主砲を壊したフレームで（`destroyed` の直後に）開く。毎フレームの `checkShutters` が、体力を別の道で 0 にした場合も拾う。台本の印 `shutter-open` は cue `shutter` が出す（目標 `hit-magazine` は SB-2306 で `plant-magazine` に替えた）
  - 弾薬庫は開いたあとも弾では壊れない（SB-2306）: `TARGET_CHARGE_ONLY.magazine` が真で、弾も殴りも体力を減らさず、出来事 `hit` の `deflected` が真になる。`hudModel` はロック枠も体力のバーも出さない。壊すのは爆破点 `magazine-charge` の爆薬だけ
  - 見た目: 弾薬庫の前（海側の面から `gap` 離れた所）の板を `THREE.Mesh`（名前 `sb-shutter-<target>`、色 `SHUTTER_COLOR`）で描く。`buildWorld` が `targetGroup` に足し、`syncWorld` が開いたものを隠す。当たりには関わらない（弾が止まるのは弾薬庫の箱）
- 弾薬庫の爆破点と仕掛け（SB-2306）
  - 爆破点は `M1B_HAND.blasts` の `magazine-charge`（x 0・z −242。弾薬庫の海側の面 −245 から 3m 海側）。`BlastPlace` の `holdSec` がこの点だけ `MAGAZINE_CHARGE_TUNE.holdSec`（9 秒）、`keepHold: true`、`fuse` が 3 秒。ほかの点は `CHARGE_TUNE.holdSec`（1.5 秒）で、離すと進みが消える
  - 仕掛けの進み: `logic/blasts.ts` の `stepCharge` が点ごとの `holdSec` まで use を数える。`keepHold` の点は、離す・跳ぶ・届かなくなる・別の点に移ると、進みを `GameModel.plantHolds[id]` に残し、戻って use を押すと続きから数える。置き終えると進みを消して爆薬を置く。進みはチェックポイント・中断に入る
  - 反撃: 進みが 0 より大きくなったフレームから爆薬が爆ぜるまで、`magazinePressure` が区画 `magazine` の湧き続けを強める。間隔は `pressureMul`（0.5）倍で、主砲が1門倒れるごとに `gunRelief`（1.3）倍に戻る（0門 0.5・1門 0.65・2門 0.845）。予算は区画の `budget` に `extraBudget`（10）を足したもの。尽きたら湧かない決まりはそのまま
  - 爆破: 点に `target: 'magazine'` があり、爆ぜたフレームに `damageTarget` が弾薬庫の残り体力以上を与えて必ず 0 にする（シャッターが閉じていても通す）。`win` cue が cutscene `beach-held` と `end` を出し、出撃が終わる
  - 台本と文: 区画 `magazine` が前線になったとき（手前の区画が `stable` になったフレーム）に `front` を台本へ渡し、cue `magazine-front` が目的 `plant-magazine`（「弾薬庫に爆薬を仕掛けろ」）を出す。仕掛けを始めた最初のフレームの `plant` で cue `magazine-planting`（`m1.magazine-planting`）、置き終えた `planted` で cue `magazine-armed`（`m1.magazine-armed`）の無線が出る
  - 見た目: `view/blasts.ts` は仕掛けの進みを点の輪で示す。輪は進みが 0 のとき普通の大きさで、進むほど 0.55 倍まで縮む。`keepHold` の点は離れていても `plantHolds` の進みで縮んだ輪を出す。HUD の use の棒は点の `holdSec` に対する進みを出す
- 副砲の砲撃（`BARRAGES.battery`）
  - 台本の波 `battery` が出ると始まる（`M1_WAVE_BARRAGE`）。届くのは機体が要塞の先の野（z ≤ −135）にいるとき。要塞の中庭や浜では撃たれない
  - 間隔・予告・半径・威力・ずらしは表のとおり。台本の印 `depot-down`（集積所を壊した）が立っている間は、間隔が `slow.mul` = 1.5 倍になる（`wait` を `dt / 1.5` ずつ数えるため、立った瞬間から効く）。乱数の列は `stream('mortar')`
  - 主砲が倒れたあとも続く
- 機銃（`GUN_TUNE`。`BatteryState.guns` に `kind` が `gun` の目標ごとの `GunState`（`id`・`wait`）を持つ）
  - 動き出す: 台本の波 `BATTERY_WAVE`（`battery`）が出ると `BatteryState.on` が true になる（`applyScriptOut`）。それまでは撃たない
  - 撃つ（`stepGun`）: 壊れていない主砲が、`wait` を `dt` ずつ減らし、0 になったとき、箱の中心から機体の足元までの水平距離が `range` 以内で、射線が物と、ほかの壊れていない目標に遮られないなら、1発撃って `wait` を `interval` に戻す。弾は主砲の箱の海側の面から `muzzleGap` 先の、箱の高さの `muzzle` 倍の所から、機体の胸へ向け、`spread` 度の範囲で散らして出る。最初の1発は動き出してから `interval` 後。乱数の列は `stream('battery')`
  - 弾: 型 `BatteryBullet`（`gun` に主砲の id）。速さ `bulletSpeed`、威力 `damage`、飛ぶ距離 `range`。扱いは敵の弾と同じ（機体・物・壊れていない目標・地面で止まり、機体に当たると装甲が減って `damaged` を出す）
- 主砲が海を撃つ見た目（`src/view/seaFire.ts`。当たりなし。ゲームの時計 `game.time` から決める）
  - 壊れていない主砲ごとに、`SEA_FIRE_PERIOD` ごとに箱の海側の面の砲口で閃光（`SEA_FLASH_COLOR`）を `FLASH_TIME` 出し、海の方（+z）へ曳光の線（`SEA_TRACER_COLOR`）を `TRACER_TIME` 走らせる。2門目の拍は `SEA_FIRE_OFFSET` ずらす。倒れた主砲は何も出さない。1門目が倒れて無線 `m1.gun1-down` が出ると、海を撃つのが片方止まる
  - 閃光の `Mesh`（名前 `sb-sea-flash`）と線の `Line`（名前 `sb-sea-tracer`）を主砲ごとに1つずつ作り、`buildSeaFire` が組み、`removeSeaFire` が片付ける（`clearPlay` から）
- チェックポイント: `shutters` と `battery` はコピーに入る（「本体のチェックポイントとやり直し」）。cp3 は波 `battery` を出した直後に取るので、戻すと機銃は動いたままで待ちはコピーの値、シャッターは閉じ、主砲は元の体力、副砲の砲撃は続く。落ちる前の予告 `shells` と飛んでいる弾は持ち越さない
- HUD: 弾薬庫は弾でも殴りでも壊れないので、`hudModel` はロック枠も体力のバーも出さない（`TARGET_CHARGE_ONLY.magazine`。SB-2306）。爆破点の use の棒は、ニアの点の `holdSec`（弾薬庫は 9 秒）に対する進みを出し、離れて残した進みも戻ったときに続きから見える。旗で開くシャッター（起動の前の要塞の機関砲。SB-2051）は別で、閉じている間は `enemy` と `lock` を null にする

| 名前                               | 値                  | 単位・意味                                                   |
| ---------------------------------- | ------------------- | ------------------------------------------------------------ |
| `MAGAZINE_CHARGE_TUNE.holdSec`     | 9                   | s。弾薬庫の点で use を押し続ける長さ（仮）                   |
| `MAGAZINE_CHARGE_TUNE.fuse`        | 3                   | s。仕掛けてから爆ぜるまで（仮）                              |
| `MAGAZINE_CHARGE_TUNE.pressureMul` | 0.5                 | 仕掛けている間の区画 `magazine` の湧き続けの間隔の倍率（仮） |
| `MAGAZINE_CHARGE_TUNE.gunRelief`   | 1.3                 | 主砲1門が倒れるごとに間隔へ掛ける倍率（仮）                  |
| `MAGAZINE_CHARGE_TUNE.extraBudget` | 10                  | 仕掛けている間に区画 `magazine` が余分に出せる敵の数（仮）   |
| `magazine-charge` の位置           | (0, −242)           | 弾薬庫の海側の面から 3m 海側の爆破点（m）                    |
| `GUN_TUNE.range`                   | 90                  | m。機体がこの水平距離以内なら撃つ。弾の飛ぶ距離でもある      |
| `GUN_TUNE.interval`                | 1.2                 | s。1発から次まで                                             |
| `GUN_TUNE.damage`                  | 3                   | 当たったときに減る装甲                                       |
| `GUN_TUNE.bulletSpeed`             | 200                 | m/s                                                          |
| `GUN_TUNE.spread`                  | 4                   | 度。狙いからのずれ                                           |
| `GUN_TUNE.muzzle`                  | 0.7                 | 撃つ高さ。主砲の箱の高さに対する割合                         |
| `GUN_TUNE.muzzleGap`               | 0.3                 | m。主砲の箱の海側の面から弾が出る所まで                      |
| `BARRAGES.battery.interval`        | 3                   | s。予告から次の予告まで                                      |
| `BARRAGES.battery.warn`            | 2                   | s。予告から着弾まで                                          |
| `BARRAGES.battery.radius`          | 6                   | m。爆発の半径                                                |
| `BARRAGES.battery.damage`          | 30                  | 当たったときに減る装甲                                       |
| `BARRAGES.battery.aimJitter`       | 8                   | m。狙いのずれの最大                                          |
| `BARRAGES.battery.minZ` / `maxZ`   | −Infinity / −135    | m。届くのは z が −135 以下の間（要塞の先の野）               |
| `BARRAGES.battery.slow`            | `depot-down` / 1.5  | 印が立っている間の間隔の倍率                                 |
| `M1_SHUTTERS[0]`                   | 10×8×1.5、`gap` 0.5 | m。弾薬庫の板の幅・高さ・厚さと、箱の面からの離れ            |
| `SEA_FIRE_PERIOD`                  | 3.2                 | s。主砲が海を撃つ間隔（`src/view/seaFire.ts`）               |
| `SEA_FIRE_OFFSET`                  | 1.3                 | s。2門目の拍のずれ                                           |
| `FLASH_TIME` / `TRACER_TIME`       | 0.15 / 0.9          | s。閃光と曳光の線が出ている間                                |
| `TRACER_SPEED` / `TRACER_LENGTH`   | 220 / 25            | m/s と m。線の頭の速さと長さ                                 |

テスト: 純粋な関数は `test/unit/battery.test.ts`・`test/unit/hazards.test.ts`、仕掛けの長さと残る進みは `test/unit/blasts.test.ts`、ゲームの中の動き（シャッター・波・集積所・弾薬庫の爆破・湧き続けの強まり・ボットでのクリア・チェックポイント・同じ seed で同じ出来事）は `test/integration/boss.test.ts` と `test/integration/battery.test.ts`、描画は `test/e2e/battery.test.ts`。

## 要塞の機関砲

SB-1830。要塞の海側の壁の上に機関砲が1基あり、海側の門の前の開けた所を掃射する。同時に海の艇を撃っていて、壁の上からは閃光と線が海へ走る（艇の mesh は作らない）。目標は `fortress-gun`（種類 `fortressGun`）で、壊すと掃射が止まる。値はどれも仮で、`#view-fortress` の調整パネルで決める。定義は `src/data/fortress.ts` の `FORTRESS_GUN_TUNE`、動きは `src/logic/fortress.ts` の `stepFortressGun` と `src/logic/game.ts` の `stepFortressGunNest`、見た目は `src/view/fortGunModel.ts`（砲台）・`src/view/shutterModel.ts` と `src/view/world.ts`（シャッター）・`src/view/fortWallModel.ts`（壁。「物と目標の見た目」の `fortWall`）と `src/view/seaFire.ts`。

| 名前          | 値   | 単位・意味                                                                |
| ------------- | ---- | ------------------------------------------------------------------------- |
| `range`       | 160  | m。弾の出る所から機体がこの水平距離以内なら掃射する。弾の飛ぶ距離でもある |
| `damage`      | 4    | 1発が減らす機体の装甲                                                     |
| `shots`       | 8    | 1回の掃射で撃つ数                                                         |
| `arcDeg`      | 60   | 度。機体への向きを `-arcDeg/2` から `+arcDeg/2` まで回す扇                |
| `interval`    | 0.12 | s。掃射の中の1発から次まで                                                |
| `rest`        | 2.5  | s。掃射が終わってから次まで                                               |
| `spread`      | 2    | 度。1発ごとの狙いのずれ                                                   |
| `bulletSpeed` | 200  | m/s。弾の速さ                                                             |
| `muzzle`      | 0.7  | 撃つ高さ。目標の箱の上端に対する割合                                      |
| `muzzleGap`   | 0.3  | m。目標の箱の海側の面から弾が出る所まで                                   |

シャッターの値は `FORTRESS_SHUTTER_TUNE`（`src/data/fortress.ts`。`#view-fortress` の調整パネルの2つ目の表）。

| 名前                      | 値      | 単位・意味                                                                                                    |
| ------------------------- | ------- | ------------------------------------------------------------------------------------------------------------- |
| `openSec`                 | 0.9     | s。シャッターが巻き上がり、砲がせり出す秒数。最初の掃射は起動から `rest`（2.5 s）後なので、開き切ってから撃つ |
| `sink`                    | 7       | m。閉じている間、砲が壁の中へ沈む深さ（壁の高さ 12m の中）                                                    |
| `TARGET_SIZE.fortressGun` | 16×10×6 | m。幅・高さ・奥行き。奥行きは壁の厚みと同じで、箱は壁の足元の中に収まる                                       |
| `TARGET_HP.fortressGun`   | 300     | 体力（機関砲30発・砲5発。仮）                                                                                 |

- 置き場所: 目標は `TargetPlace.y` を持ち、箱の下端を地面から `y` m 上げる。`fortress-gun` は海側の壁の上（`FORTRESS_TUNE.wallH` = 12m）に載る。`targetBox` は `minY = y`・`maxY = y + TARGET_SIZE[place.kind].h` を返し、`buildTargets` は `mesh.position.y = y` に置く。`mapBlockers` は `y` を知らないが、箱の足元（z −74〜−68・x 12〜28）は `fortWall` の四角の内側なので、地面に見えない壁を足さない
- 撃つ（`stepFortressGun`）: `wait` を `dt` ずつ減らし、0 になったとき、弾の出る所（下記）から機体の足元までの水平距離が `range` 以内で、箱の中心・箱の上端の `muzzle` 倍の高さ・箱の海側の面から `muzzleGap` 先（弾の出る所）から機体の胸への線が、物の箱とほかの壊れていない目標の箱に遮られないなら、1発撃つ。弾の出る所は固定値を持たず、箱から決める。最初の掃射は `rest` 後。この関数は起動の条件を持たず、旗は `stepFortressGunNest` が見る（下の「起動の条件」）
- 掃射: 機体への水平の向きを、その発の掃射の中の位置で `-arcDeg/2` から `+arcDeg/2` まで等分に回し（`index` 0 が左端、`shots - 1` が右端。1発なら回さない）、`spread` の散らしを重ねる。1発ごとに機体の今の位置を狙い直す。1発のあと `wait` を `interval` にし、最後の1発のあと `rest` に戻す。掃射の途中で線が通らなくなったら、その掃射をやめて `rest` 待つ。乱数は `stream('battery')` から引く
- 起動の条件（SB-2045）: 台本の旗 `fortress-gun-awake` が立つまで、機関砲は撃たない（`stepFortressGunNest` が旗を見る。待ち `wait` も進めないので、起動から `rest` 秒後が最初の掃射）。旗は cue `fortress-gun-wake`（`enter fortress-approach`、`when` なし）が立てる。トーチカの区画を戦っている間は、射程 160m の中で線が通っても撃たれない。`fortress-approach` は問いのあとに `rearm` されるが、旗を立てるだけなので何度入っても同じ。起動の前に壊された機関砲は、旗が立っても撃たない（目標が倒れているので動かない）。旗は台本の状態 `flags` に入るので、チェックポイント・中断・retry で保たれる（保存の形は変わらず `SUSPEND_VERSION` はそのまま）
- 起動の前のシャッター（SB-2051）: 機関砲の前に装甲の板があり、旗が立つまで閉じている。これはボスの弾薬庫と同じ仕組みの `M1_SHUTTERS` の2つ目（`target` は `fortress-gun`、`opensWhen` は空、`opensOnFlag` は `FORTRESS_GUN_FLAG`、板は 16×10×1・`gap` 0.05）で、開く条件が目標でなく旗。`openShutters` は旗が立った次のフレームの `checkShutters` で開け、出来事 `shutterOpen` を1回出す
  - 閉じている間: 弾は目標の箱で止まるが体力は減らず（`damageTarget` の `shuttered`）、爆薬や拳も同じ。出来事 `hit` の `deflected` は true で、板の前面（箱の海側の面から `gap + d` の所）に火花を出す（トーチカの正面の弾きと同じ見せ方）。ソフトロックの候補にも円の中にも入れず（`fcsTargets` の `lockable`、`armoured`）、体力のバーもロック枠も出さない（`hudModel`）。目標は生きているので、狙いの線の止まりや陰になる相手の壁には数える。ボスのシャッター（旗で開かない）は `armoured` にならず、ロック枠も体力も今までどおり出る
  - 海を撃つ演出（`seaFire`）は閉じている間は止める。閉じた板の前から海を撃つと変なため。旗が立つと、シャッターが開いた次のフレームから続く
  - 見た目: 板は `THREE.Mesh`（`sb-shutter-fortress-gun`、壁の上に載る）。閉じている間、砲は `FORTRESS_SHUTTER_TUNE.sink` だけ壁の中へ沈む。開くと `openSec` 秒かけて、板が上の縁を止めたまま下から巻き上がり（`scale.y` が 1 から 0）、砲が元の高さまでせり出す（なめらかな往復、`syncWorld` の `rollShutter`）。巻き上がりの進みは板の `userData.open` に持つ。チェックポイント・中断で戻ったときに最初から開いている板は、巻き上げずに開いた形から始める。壊れた砲は動かさない
  - 起動の知らせ: 旗を立てる cue `fortress-gun-wake` が、無線 `m1.fortress-gun-wake`（「要塞の機関砲が出てくるぞ！」）を1回出す。開き切るまでの `openSec` と、最初の掃射までの `rest` が、予兆の間になる
  - 保存: シャッターの状態は `game.shutters` と台本の旗で決まり、中断・チェックポイントのコピーに入る（`shutters` は元から保存の対象）。シャッターの無い古い保存（機関砲の板より前）を読むときは、`restoreSuspend` が足りないシャッターを足し、旗が立っていれば開けておく（`SUSPEND_VERSION` はそのまま）
- 弾: 型 `FortressBullet`（`fort` に撃った目標の id）。速さ `bulletSpeed`、威力 `damage`、飛ぶ距離 `range`。扱いは敵の弾と同じ（機体・物・壊れていない目標・地面で止まり、機体に当たると装甲が減って `damaged` を出す）。`isHostileBullet` に入るので、敵の弾の線（`src/view/play.ts`）と敵の射撃の音（`src/view/sound.ts`）にそのまま乗る
- 主砲との違い: `newBattery` は `kind === 'gun'` の目標だけを `battery.guns` にする。`fortressGun` は入らず、主砲の機銃の値と動きは変えない
- 海を撃つ拍: `buildSeaFire` は `battery.guns` の後ろに `fortressGun` の目標を1つ足し、その箱から（主砲は `GUN_TUNE`、機関砲は `FORTRESS_GUN_TUNE` の）`muzzle`・`muzzleGap` の所に閃光（`sb-sea-flash`）と海へ向かう線（`sb-sea-tracer`）を出す。倒れた目標は何も出さない。艇の mesh は作らない（`camera.far` 260 の外で、要塞の前から海は見えない）。沈む艇の画は L7 の出現カットシーンで見せる
- 壁の上の波 `fortress-drop`: `fortress-gate` の cue が `spawn fortress-drop` を出し、`M1_WAVE_ENEMY['fortress-drop'] = ['assault', 'grunt', 'assault']` の3体が、海側の壁の上（`M1_WAVE_DROP['fortress-drop'] = FORTRESS_TUNE.wallH` = 12m）から海側へ降りる。場所は x −20・8・32、z −70 で、門（x −6〜6）と目標の箱（x 12〜28）を避ける。落ち方は `seawall-drop` と同じ `fall` で、海（+z）へ跳ねながら壁の海側に着地する
- テスト: 純粋な関数は `test/unit/fortress.test.ts`（`rest` 後の開始・`interval`・扇・射線が切れたら止まる・弾の出る所・同じ seed）、ゲームの中は `test/integration/fortressGun.test.ts`（開けた所では装甲が減り、遮蔽の陰では減らない・壊すと止まる・壁の上の波が降りて着地する・旗の前は撃っても体力が減らず火花が弾かれて照準も寄らない・旗のあとは当たって壊れる・中断とチェックポイントでシャッターが旗と合う）、`test/unit/battery.test.ts` の旗で開くシャッター、`test/integration/hud.test.ts` の目標の数、`test/e2e/battery.test.ts` の海を撃つ拍、`test/e2e/props.test.ts` の目標の高さとシャッター（閉じた沈み・巻き上がり・開いた高さ）。絵は `shots/fortress-gun-shutter.shots.ts`・`shots/fortress-detail.shots.ts`（SB-2052。壁・砲台・シャッターを前後で撮る）。形の寸法と三角形の数は `test/unit/fortModel.test.ts`

## 海側の門のシャッター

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

## 要塞の爆破と脱出

SB-1860、SB-2307。中ボスの `wardenDown` のあと、要塞の陸側の壁（`fort-bomb`）に自機が爆薬を仕掛けられる。3 秒の短い導火線が HUD に出て、0 で要塞が爆発して陸側の壁が崩れ、野へ出る道が開く。中にいる自機・歩兵・味方機は傷を受けず、逃げる動きも要らない。爆発で壁が低い残骸になり、海側の壁の上の機関砲も壊れ、カットシーンのあと目標が「超重砲を止めろ」に変わって cp3 が立つ。値はどれも仮で、`#view-breach` の調整パネルで決める。定義は `FORT_BLAST_TUNE` in src/data/fortress.ts、仕掛けと導火線は既存の `stepCharge`・`stepBlasts`（6章「爆破点と爆薬」）、爆破の処理と壁の崩れは `fortressBlast` in src/logic/game.ts、描き方は `syncWorld` in src/view/world.ts と `drawPlay` in src/view/play.ts、台本は `fortress-bomb`・`fortress-down`（8章）。

| 名前      | 値  | 単位・意味                                           |
| --------- | --- | ---------------------------------------------------- |
| `fuseSec` | 3   | s。仕掛けてから爆発まで（`fort-bomb` の `fuse`。仮） |

- 仕掛ける: 爆破点は `MapDef.blasts` の `fort-bomb`（`line: null`・x 0・z −119.5（陸側の壁の中庭側の面 z −122 から 2.5m 手前。壁と扉の厚みの外に立てる。SB-2047）・`fuse: FORT_BLAST_TUNE.fuseSec`・`after: 'wardenDown'`）。中ボスが倒れて台本が `wardenDown` を受けるまでは仕掛けられない。長押しは 1500 の `CHARGE_TUNE.holdSec`（1.5 秒）をそのまま使い、HUD の「使う」もそのまま。`BlastPlace.fuse` を省略した点は `CHARGE_TUNE.fuse`（3 秒）。`newBlasts` は `BlastState.fuse` に写し、`stepCharge` は `ChargeState` に `left` と `total` を同じ値で積む。3 秒の導火線は HUD の `hud.charge`（「爆破まで」＋残り秒と棒）に出る。カットシーンの間は `stepBlasts` を数えない
- 陸側の扉: 陸側の門（x 0, z −125、幅 12m）に `fortWall` を1枚置き、`collapse: true` を付ける。`wardenDown` では開かず、爆発で外れる。爆発のあとは自機・歩兵・味方機とも、崩れた陸側の門から野へ出る。陸側の壁と左右の壁（既存の `fortWall` 14枚）にも `collapse: true` を付け、`breakable` は付けない（弾では壊れない）。海側の壁（z −71）の6枚は `collapse` を付けず、爆発のあとも立つ（機関砲が載っている）
- 爆発: `stepBlasts` が `fort-bomb` の `blast` を返したフレームで、`fortressBlast` が次を行う。(1) 要塞の範囲（|x| ≤ 36、z −128〜−74）の `collapse` の物の添字を `game.brokenProps` に集め、`rects`・`propBoxes`・`propRefs` から箱の番号の大きい順に抜く（二重に入れない）。海側の壁（z −71）は範囲の外なので残る（`collapse` も付けていない）。(2) `fortress-gun` を 0 にし、`damaged` と同じ道で `destroyed` を出す（`damageTarget`）。(3) `sendToScript({ kind: 'fortressDown' })` を必ず送る（機関砲を先に壊していても送る）。`openBlastHole` は `line: null` なので何も開かない。出来事 `blast`（`hit` は 9m の値で、この点では使わない）は1回だけ出る。自機・歩兵・味方機のどれにもダメージを与えない
- 壁の崩れ: `GameModel.brokenProps`（`map.props` の添字）が正で、`syncWorld` が `world.broken` と合わせて一度だけ `breakPropSlot` で低く暗い残骸にする（`propDestroyed` は出さない。砂煙と音を大量に出さないため）。`view/outdoor.ts` の `slots` は `breakable` と `collapse` の物に作る。チェックポイントや中断から戻した、すでに崩れた壁も最初のフレームから低い
- 台本（8章）: `wardenDown` で `fortress-bomb`（目標 `bomb-fortress`・無線 `m1.bomb-armed`）、`fortressDown` で `fortress-down`（旗 `fortress-down`・カットシーン `fortress-blast`・`checkpoint cp3`・目標 `silence-battery`・`spawn battery`）。`fortress-out` は無線 `m1.get-out` だけ。cp3 のコピーは `cutscene` を null にして保存し、戻しても `fortress-blast` を再生しない
- カットシーン `fortress-blast`（10 秒。8章「カットシーンの演出」）: カメラのキーはすべて `rel: true`（機体の x・z からの差）。0 秒は海側の門の外から要塞、3 秒は奥の砲座、4 秒で海（機体の z から +178 = z 120）へ切り、4.02 秒で同じ姿勢を保って飛びにしない。7 秒は海の艇（z 180・184）を見て、10 秒は機体の後ろの三人称の姿勢（x +2.15・y 4.4・z +8.6、look は x +2.15・y 2.9・z 0）。本体は見下ろしなので、最後のキーと本体カメラの 0.5m 比較はしない（`landing` のテストだけ）。出来事は 0.2〜2.8 秒に壁の数か所の `burst`、2.5 秒に海の艇の `sink`、6 秒に仮の超重砲の `burst`（x 0, z −265）と海の `sink`。文は `cutscene.blast.fall`・`cutscene.blast.gun`
- 見た目: `drawPlay` は `game.script.fortressDown` の立ち上がりで、要塞の壁の数か所に `blast('large', ...)` を出す（1回だけ。すでに崩れた状態で始めた出撃は出さない）。`wardenDown` の扉の爆発は出さない（扉は爆発まで残る）
- 超重砲: この票では模型を作らない。カットシーンの `burst` と海の `sink` で表し、L8 が模型に差し替える
- テスト: `test/unit/blasts.test.ts`（`fuse` と `ChargeState.total`。長い導火線が 20 秒で爆発する）、`test/integration/fortressBlast.test.ts`（3 秒の導火線と HUD・1回の `blast`・壁と扉が `rects` から消える・機関砲が壊れる・中にいる自機が無傷・中の歩兵と味方機も減らない・cp3 と目標と `battery`・戻すとカットシーンを再生しない・カットシーンの間は導火線が止まる）、`test/integration/mapM1.test.ts`（`fort-bomb` と扉の形）、`test/unit/mapCheck.test.ts`（`collapse` の物を避けない）、`test/e2e/props.test.ts`（崩れた壁の copy が低くなる）、`test/e2e/cutscene.test.ts`（`fortress-blast` の画）、`test/integration/m1Run.test.ts`（仕掛けて少し離れて待ち、崩れた陸側の門から野へ出る）

