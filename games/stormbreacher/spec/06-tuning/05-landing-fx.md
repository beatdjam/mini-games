# 上陸戦の迫力（FX）

## FX_TUNE

上陸戦の迫力の出発点は `FX_TUNE`。段階 2（中）の値で、`FX_STAGES` が段階 0（切る）・1（弱）・3（強）の上書きを持つ。色は `0xRRGGBB`。

- 本体の出撃は `LOOKS` の M1 の行（`FX_TUNE`）で、`pixel`・`saturate`・`contrast`・`sepia`・`haze`・`fogColor`・`skyColor`・`light`・`sun`・`groundColor` の10項目を使う。
- 戦場の層（歩兵ドロイド・砲撃・煙・曳光弾・飛行機・砲弾穴）は本体にも `FX_TUNE` の値（段階 2）で出る（下の「戦場の層」）。
- `#view-fx` は `FX_TUNE` をそのまま使う（歩兵ドロイドの体数 `allies`・波の間隔 `allyWaves`・分隊なし）。本体の歩兵ドロイドの波は `PLAY_BATTLE_TUNE` を使う（下の「戦場の層」）。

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
| `allyCatchGap`    | 40       | m。機体の後ろ（海側）にこれより離れた味方が歩く速さを上げ始める距離（本体は `BATTLE_TUNE` が 15）                 |
| `allyCatchMul`    | 1        | 倍。`allyCatchGap` の2倍離れたときの歩く速さの倍率（1 で速めない。`#view-fx` は追う機体が無いので 1。本体は 4）   |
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

- `allyCatchGap` を広く取るのは、群れの中で味方を待つ時間が長くならないため。`allyCatchMul` は `allyCatchGap` の2倍まで離れた味方を速める。

## 光

出撃の光は `SORTIE_LIGHT`（`src/data/looks.ts`、仮）1つ。`buildField` が起動時の光を建て、`applyAtmosphereLight`（`src/view/atmosphere.ts`）がマップを建てるときに同じ値をその場で入れ直す（ライトは増やさない）。

- `LookTune.light` と `LookTune.sun` が下の2つの強さに掛かる。
- three の影（shadow map）は使わない。

| 名前     | 値           | 単位・意味                                                                        |
| -------- | ------------ | --------------------------------------------------------------------------------- |
| `hemi`   | 1.3          | 半球光の強さ                                                                      |
| `sun`    | 1.55         | 平行光の強さ                                                                      |
| `sunAt`  | [45, 35, 22] | 太陽の位置。仰角 約35度で、見下ろしのカメラから見て影が画面の手前へ落ちない向き（仮） |
| `sky`    | 0xd3dfe3     | 半球光の上の色（`LIGHT_SKY_COLOR`）                                               |
| `ground` | 0x2c2823     | 半球光の下の色（`LIGHT_GROUND_COLOR`）                                            |

## 接地影

- 自機・味方機・歩兵・敵・中ボスと、地図の大きな物（トーチカ・要塞の壁・残骸・主砲・弾薬庫）の下に、地面に平らな丸い影を置く。
- 影は中心が濃く外が薄い1枚の絵（`softDiscTexture` in `src/view/puff.ts`）を貼った板。動く物は毎フレームその位置に追従し、大きな物はマップを建てたときに置く。
- 描くのは種類ごとに1つの `InstancedMesh`（`buildGroundShadow`・`drawGroundShadow`・`removeGroundShadowView` in `engine/src/render/groundShadow.ts`）。何に影を付けるか・種類ごとの大きさ・置く場所は `src/view/groundShadow.ts`、値は `GROUND_SHADOW`（`src/data/groundShadow.ts`、仮）。

| 名前                    | 値    | 単位・意味                               |
| ----------------------- | ----- | ---------------------------------------- |
| `opacity`               | 0.6   | 影の中心の濃さ（0 で描かない）           |
| `lift`                  | 0.045 | 地面から板までの高さ（m）                |
| `radius.mech`           | 1.6   | 自機の影の半径（m）                      |
| `radius.ally`           | 1.3   | 味方機の影の半径（m）                    |
| `radius.infantry`       | 0.4   | 歩兵1体の影の半径（m）                   |
| `radius.grunt`          | 0.9   | 敵の歩兵（grunt）1体の影の半径（m）      |
| `radius.assault`        | 0.75  | 敵の歩兵（assault）1体の影の半径（m）    |
| `radius.heavy`          | 0.95  | 敵の歩兵（heavy）1体の影の半径（m）      |
| `radius.emplacement`    | 2.9   | 機銃座1つの影の半径（m）                 |
| `radius.warden`         | 2.4   | 中ボスの影の半径（m）                    |
| `radius.pillbox`        | 6.2   | トーチカ1基の影の半径（m）               |
| `radius.fortWall`       | 6.2   | 要塞の壁1枚の影の半径（m）               |
| `radius.wreck`          | 5.6   | 残骸1つの影の半径（m）                   |
| `radius.gun`            | 7.2   | 主砲1門の影の半径（m）                   |
| `radius.magazine`       | 5.6   | 弾薬庫の影の半径（m）                    |

## 空気

| 名前                      | 値  | 単位・意味                             |
| ------------------------- | --- | -------------------------------------- |
| `ATMOSPHERE_TUNE.plumeCap` | 420 | 個。同時に出せる煙の粒の上限（仮）     |

空気の仕組みは 3章「浜の空気感」。

## 戦場の層

本体の出撃の戦場の層は `PLAY_BATTLE_TUNE`（`FX_TUNE` に `BATTLE_TUNE` の戦場の値だけを重ねたもの）。

- `BATTLE_TUNE.allyDeathRate` と `BATTLE_TUNE.squadFallShare` は 0 で、本体では理由のない死と分隊の台本の死は起きない（分隊は機銃座へ歩き、機銃座の射撃が倒す）。`#view-fx` は `FX_TUNE` のまま。

## 歩兵

歩兵の体力と、敵が歩兵を狙う値は `INFANTRY_TUNE`（仮）。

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
| `targetedSec`            | 1.5 | s。最後に狙われてから「狙われている」と見る長さ（仮）                   |

## 要塞の壁と門

要塞の壁と門の値は `CROWD_WALL_TUNE`（仮）。門は `CROWD_GATES`（`FORTRESS_TUNE.seaWallZ` の z に、`FORTRESS_TUNE.seaGate` の幅の海の門1つ）。

| 名前         | 値   | 単位・意味                                            |
| ------------ | ---- | ----------------------------------------------------- |
| `gateMargin` | 2    | m。門の海側の面から、門に並ぶ点までの海側の距離（仮） |
| `wallRadius` | 0.6  | m。歩兵が要塞の壁に寄れる最短の距離（仮）             |
