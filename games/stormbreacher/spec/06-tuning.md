# 6. 調整の値

## 戦場と光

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

`src/data/looks.ts` の `BASE_LIGHTS` はシーンの光の元の強さ。

| 名前            | 値           | 単位・意味                                       |
| --------------- | ------------ | ------------------------------------------------ |
| `hemi`          | 1.9          | 半球の強さ                                       |
| `sun`           | 1.25         | 太陽の強さ                                       |
| `sky`           | 0xe6f7ff     | 半球の上の色                                     |
| `ground`        | 0x4c4942     | 半球の下の色                                     |
| `sunAt`         | [42, 30, 22] | 太陽の位置。横から当てて箱の面ごとに陰影を付ける |
| `TONE.exposure` | 0.85         | 露出                                             |

合計の元は engine の半球 1.0・太陽 0.45 と `src/view/field.ts` の半球 0.9・太陽 0.8。上を向いた面の光は 1 を超えるため、`src/data/looks.ts` の `TONE.exposure` を露出にして `ACESFilmicToneMapping` を掛け、砂や白波が白に飛ばないようにする（`applyToneBase` in `src/view/look.ts`。engine のレンダラーは共有なので STORMBREACHER の側で設定する）。

## 機体

機体そのものの大きさは `MECH_TUNE`。下の `MOVE_TUNE`・`QUARTER_TUNE` はこの高さを基準に書く。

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

半透明は、壁で寄ったカメラに画面を埋められないための決まり。`setProtoOpacity`（`src/view/mechProtoModel.ts`。炎の材質は自分の不透明度に同じ割合をかける）が機体の材質の `transparent` と `opacity` を切り替えるだけなので、描く回数は増えない。毎フレーム、カメラを置いたあとに距離を測る（`drawPlay`）。

## 試作の機体

出撃・導入のカットシーン・艇の甲板の自機は、試作の模型（`buildProtoMech` in `src/view/mechProtoModel.ts`、表は `src/data/mechProto.ts`）で描く。骨と `SkinnedMesh` で、材質ごとに1回描く。動きは `src/view/mechDrive.ts` が `animateProtoMech` に渡す（入力と数は `mechMotion.ts` のまま）。

- 敵の歩兵と味方機も同じ試作の部品から作る: 敵は `bakeProtoMech` で焼いた形（6章「敵」）、味方は `buildAllyMech` in `src/view/allies.ts` が `allySniper`・`allyScout` を着せた形（6章「台本の味方の機体」）。
- キットは `PROTO_KITS` の名前（`player`・`ally`・`sniper`・`scout`・`enemy`・`enemyRifle`・`enemyGunner`・`enemyHeavy`・`boss`）で、`ProtoKit.scale` はボスのように高さを掛けて大きくする口、`handL` は空いた手を爪に替える口。
- 色は `PROTO_PALETTES` の行で、自機は白＋黄・青緑、狙撃は暗いオリーブ＋紺＋橙、偵察は暗い青灰＋白＋黄、敵は暗い灰＋赤。味方の印は型の色ではなく、肩の帯と番号の青緑 `PROTO_MARK_COLOR` で表す。
- 立ちの姿勢は `PROTO_TUNE.pose` の値で決める（仮）。影と環境の光は既定で入れない。`?shadow=1`・`?env=1` を付けたときだけ `src/view/protoStage.ts`（太陽・縁の光・環境）を自機に追わせて入れる。
- `#view-mech` は試作の機体をキット（`?kit=<名前>`）と脚の動き（`?pattern=a|e|f|b|d`）で切り替えて見る入口で、姿勢・材質・色の調整パネルと、歩き・ブースト・撃つ・殴るの実演を持つ。

| 名前   | 値   | 単位・意味 |
| ------ | ---- | ---------- |
| `hip`  | 0.5  | 立ちの姿勢 |
| `knee` | 0.85 | 立ちの姿勢 |

## 出撃と艇

出撃の値は `LANDING_TUNE`。艇の寸法は `CRAFT_TUNE`（`src/data/craft.ts`）。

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
| `sideGap`          | 5                                      | m。プレイヤーの艇と両隣の艇の船体の間の水面。中心の間は `width + sideGap` = 12m            |
| `rampLength`       | 5                                      | m。ランプの板の長さ                                                                        |
| `rampTilt`         | 0.35                                   | rad。ランプの先を蝶番から下ろす角度                                                        |

## HUD

HUD の値は `HUD_TUNE`。値は仮。

| 名前                                         | 値   | 単位・意味                                                                                                                                                        |
| -------------------------------------------- | ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `radarRange`                                 | 200  | m。レーダーの見える距離。これより遠い目標は描かない                                                                                                               |
| `PLAY_HUD_PLACES`                            | —    | `src/view/hud.ts` の HUD の固定の部品（目標・任意の印・無線・敵の体力・中ボスのゲージ・見出し・警告・指示・使う・殴る・レーダー・ロック枠）の位置。寸法は 1280x720 向けの px で仮 |
| `HUD_RING_TUNE`                              | 下表 | 照準のマークの寸法。`reticle` はカーソルの照準のマーク、弧とバー（px）                                                                                           |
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

## 戦線ゲージ

`GAUGE_TUNE` は戦線ゲージの値。値は仮。色は `HUD_COLOR.gaugeEnemy`・`gaugeSecured`・`gaugeStable`（暗い赤灰・琥珀・明るいシアン。明るさでも区別できる）と、区画の境目の `gaugeBoundary`（塗りより少し明るい）。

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

戦線ゲージの下端の左（ゲージの左から 8px、行の下端をゲージの下端にそろえる）に、生きている歩兵と予備兵力を「歩兵 12 / 予備 18」の形で出す（ゲージの下はポップとタッチのブーストボタンの間が狭いので、そこへは置かない）。

- 前線の区画の `need` に足りないときは歩兵の数を赤くし、「確保にあと3人」を添える（数えるのは確保と同じ、待ち線へ歩く兵。確保待ちの区画では持ち場に着いた兵を除き、掃討中は生きている兵すべて。`frontNeed` in src/logic/sectors.ts）。
- 値は `HudModel.infantry`（`src/logic/hud.ts`）、描くのは `src/view/hud.ts`。歩兵の戦死のポップは、ゲージの下端の 6px 下に出る。

## 中ボスのゲージ

`BOSS_BAR_TUNE` は中ボスのゲージの寸法。値は仮。色は塗りが `HUD_COLOR.warn`、名前が `HUD_COLOR.text`、区切りが `HUD_COLOR.text`。

| 名前                     | 値  | 単位・意味                                                                |
| ------------------------ | --- | ------------------------------------------------------------------------- |
| `BOSS_BAR_TUNE.width`    | 420 | px。ゲージの幅（1280x720 のとき。画面の上の真ん中に置く）                 |
| `BOSS_BAR_TUNE.height`   | 10  | px。ゲージの高さ                                                          |
| `BOSS_BAR_TUNE.top`      | 24  | px。画面の上からの位置。左上の一時停止・右上の全画面のボタンと重ならない |
| `BOSS_BAR_TUNE.nameGap`  | 8   | px。名前の右端とゲージの左端の間                                          |
| `BOSS_BAR_TUNE.markWidth` | 1   | px。段階の区切りの縦線の太さ                                              |

## 地面の味方の土地

`HELD_GROUND_TUNE` は地面に描く味方の土地と前線の線の値。値は仮。色は `HELD_GROUND_COLOR.held`（戦線ゲージの確保した区画と同じ琥珀の系統）と `front`（ゲージの前線と同じシアンの系統）。

| 名前 | 値 | 単位・意味 |
|------|----|------------|
| `HELD_GROUND_TUNE.opacity` | 0.14 | 0〜1。確保した区画の帯の塗りの濃さ |
| `HELD_GROUND_TUNE.lift` | 0.03 | m。塗りの板を地面から浮かせる高さ。地面とちらつかないため |
| `HELD_GROUND_TUNE.frontWidth` | 0.6 | m。前線の線の z 方向の幅 |
| `HELD_GROUND_TUNE.frontOpacity` | 0.8 | 0〜1。前線の線の濃さ |
| `HELD_GROUND_TUNE.frontLift` | 0.04 | m。前線の線を地面から浮かせる高さ |
| `HELD_GROUND_TUNE.frontLerp` | 8 | m/s。前線の線が待ち線へ寄る速さ |
| `HELD_GROUND_TUNE.fillSec` | 0.8 | s。確保した区画の塗りが海側から陸側へ広がる秒 |

## 孤立

`ISOLATION_TUNE` は孤立が遊びに効く値。どれも仮で、遊んで決める。

| 名前 | 値 | 単位・意味 |
|------|----|------------|
| `ISOLATION_TUNE.warnShareMul` | 0.5 | 0〜1。`warn` のとき、敵の弾が歩兵・味方機へ行く割合（`INFANTRY_TUNE.targetShare`・`ALLY_HIT_TUNE.allyShare`）に掛ける。残りが自機へ寄る |
| `ISOLATION_TUNE.fireMul` | 0.7 | `isolated` のとき、敵の撃つ間隔に掛ける（0.7 で間隔が 0.7 倍。短いほど速い） |
| `ISOLATION_TUNE.mortarEvery` | 4 | 秒。`isolated` のとき、止まっていなくても狙い撃ちの迫撃砲が自機の足元へ予告を出す間隔（予告から着弾までは `AIMED_MORTAR.warn` の 2.5 秒） |

## 歩兵の被弾・戦死の知らせ

`FEEDBACK_TUNE` は歩兵の被弾・戦死の知らせの値。値は仮。色は `FEEDBACK_COLOR.mark`（琥珀）・`markHit`（赤）・`spark`（橙）。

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

## 使う（爆破点）

- `use`（「使う」。`hud.use`）は爆破点の `CHARGE_TUNE.reach` 以内にいるとき、画面の中央から `--ring` だけ上の真ん中（`top: calc(50% - var(--ring) - 80px)`。着弾予告の警告の上）に1つだけ出し、長押しの進み（`plant.hold / CHARGE_TUNE.holdSec`）を細い棒で表す。
- 仕掛けたあとは同じ場所に導火線（`charge`。`hud.charge` と残り秒）と棒を出す。弾数の2段（`50% + ring + 36px`）とは重ねない。
- 値は `HudModel.use`・`HudModel.charge`（`src/logic/hud.ts`）、描くのは `src/view/hud.ts`。

## 目次

- [射撃](06-tuning/01-shooting.md): 武器の表と、弾の飛び・当たり・曳光の値
- [殴り](06-tuning/02-melee.md): 近接の一撃の値と、当たる相手ごとの倍率
- [機体の動き](06-tuning/03-mech-move.md): 歩き・ブースト・脚の種類と、見た目の動きの値
- [カメラ・手応え・FCS](06-tuning/04-camera-feel-fcs.md): 見下ろしカメラ・画角・揺れ・照準装置・低い物の透かしの値
- [上陸戦の迫力（FX）](06-tuning/05-landing-fx.md): 画面の色・霧・砲撃・煙・曳光弾・飛行機の値
- [敵](06-tuning/06-enemies.md): 敵4種の表・波の配分・動きと経路の値
- [中ボス（重装指揮機）](06-tuning/07-mid-boss.md): 中ボスの段階・突進・迫撃砲・排熱・装甲の値
- [トーチカ](06-tuning/08-pillbox.md): トーチカの射撃・制圧・爆破・壊れた見た目の値
- [爆破点と爆薬](06-tuning/09-blasts-and-charges.md): 爆破点の仕掛け・導火線・線の穴と光の目印の値
- [迫撃砲の砲撃と地雷](06-tuning/10-mortar-and-mines.md): 砲撃・狙う迫撃砲・地雷の値
- [爆発](06-tuning/11-booms.md): 爆発の火球・煙・破片・柱・揺れの値
- [戦場の層](06-tuning/12-battlefield-layer.md): 歩兵ドロイド・区画・湧き続け・援護射撃の値
- [節目（突破の手応え）](06-tuning/13-payoffs.md): 線の爆破とトーチカの節目の、溜め・後退・前線の値
- [台本の味方の機体](06-tuning/14-scripted-allies.md): 味方機の道・体力・射撃の値
- [中庭の囲まれと援護](06-tuning/15-yard-assist.md): 中庭の波と、門の上からの援護の値
- [ボス（沿岸砲台）](06-tuning/16-boss-battery.md): 沿岸砲台の主砲・副砲・弾薬庫の爆破の値
- [要塞の機関砲](06-tuning/17-fortress-gun.md): 要塞の機関砲の掃射と、起動前のシャッターの値
- [海側の門のシャッター](06-tuning/18-sea-gate-shutter.md): 海側の門の板と開閉の値
- [要塞の爆破と脱出](06-tuning/19-fort-blast-escape.md): 陸側の壁の爆破と脱出の値
