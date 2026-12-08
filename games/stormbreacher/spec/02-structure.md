# 2. 構成

ソースは4層に分ける。`logic/` と `data/` は three も DOM も読まず、ページなしの node で動く。

| フォルダ     | 中身                           | 読んでよいもの                    |
| ------------ | ------------------------------ | --------------------------------- |
| `src/data/`  | 表と定義（型・状態・調整の値） | `data/` と engine の core         |
| `src/logic/` | 状態と1フレームの更新          | `data/`・`logic/`・engine の core・world |
| `src/view/`  | 状態を読んで描く               | `data/`・`logic/`・engine・three  |
| `src/app/`   | 入力・画面・起動               | すべて                            |

## 層の決まり

`logic/`・`data/` は three・DOM・`view/`・`app/`・`dev/`・`i18n/` を読まない。`data/` は `logic/` も読まない。`view/` は `app/` と `dev/` を読まない。`app/` は `dev/` を読まない（本体のページに開発用の入口が入らないため）。この向きは dependency-cruiser の規則（`sb-logic-data-no-render`・`sb-logic-data-inward`・`sb-data-is-data`・`sb-view-reads-only`・`sb-app-no-dev`・`sb-portable-no-game`）で止めてある。

- 規則 `sb-portable-no-game` に入っているファイルは `src/logic/mech.ts`・`src/logic/fcs.ts`・`src/data/tuneTypes.ts` の3つ。機体・見下ろしカメラ・FCS の調整の型は値と分けて `src/data/tuneTypes.ts` に置く（値は `src/data/tune.ts`）
- 弾の線と箱の交差、平面での円と回った四角の当たりは engine の `world/geometry.ts`・`world/collide.ts` が持つ。ゲームは四角と半径を引数で渡す
- 画面への投影・見下ろしのカメラ・地面に映る四角形は engine が持つ。箱と点の投影は `render/camera.ts`、姿勢と地面の点は `render/quarterCamera.ts`、地面の四角形は `world/viewGround.ts`。ゲームはカメラ・画面の大きさ・足元と、調整値（`QUARTER_TUNE`）を引数で渡す
- 接地影の板を作る・置く・消す仕組みは engine の `render/groundShadow.ts` が持つ。ゲームは影を付ける物・種類ごとの大きさ（`GROUND_SHADOW`）・濃さ・高さ・色・置く場所を `src/view/groundShadow.ts` から引数で渡す
- 画角・揺れ・ヒットストップの計算は engine の `render/feel.ts` が持つ。ゲームはどの出来事でどれだけ揺らすか（`FEEL_TUNE` など）と画角の目標・寄る速さ・揺れの減り方を引数で渡す
- 模型を組む形の道具は engine が持つ。閉じた形を積んで1つの形にする `createKit`・`sequence` は `render/modelKit.ts`、面取りした板・筒・輪・ピストン・ボルト・炎と、それらを焼いて結合する道具は `render/mechShapes.ts`。ゲームは種・寸法・色・UV の縮尺を引数で渡す

## データ（src/data/）

- `src/data/colors.ts`: 地面の砂と空と海の色、敵・弾・爆発・トーチカ・爆破点の色を名前で持つ（HUD の色は3章「HUD」）
- `src/data/looks.ts`: ミッションごとの見た目の表（`LOOKS`・`lookOf`）と出撃の光（`SORTIE_LIGHT`）を持つ
- `src/data/groundShadow.ts`: 接地影の濃さ・地面からの高さ・種類ごとの半径（`GROUND_SHADOW`、仮）を持つ
- `src/data/mech.ts`: 機体の部品の表（腕・脚・背中・FCS の4スロットと武器2、胴は4スロットの外の枠、箱は高さの割合、色は名前、値は仮）を持つ
  - M1 の固定の1組 `M1_MECH`（見本 E の部品: 胴 `medium`・腕 `midArms`・脚 `midLegs`・背中 `pack`・FCS `blockHead`）、その色 `M1_MECH_PALETTE`（色の名前ごとの16進数）、武器の大きさ `M1_WEAPON_SCALE`
  - M1 の E 中量の部品は、装甲板の段・関節・脚の油圧・背中の箱と排気口・武器の銃身/弾倉/照準・頭のセンサーの窓を持つ（形は箱のままで、シルエットの寸法は 4m）
- `src/data/enemies.ts`: 敵の表（`EnemyKind`・`ENEMY_KINDS`・`ENEMIES`・波の名前から出る敵の種類の並びを引く `M1_WAVE_ENEMY`・撃つ高さの割合 `ENEMY_CHEST`）。歩兵の3種（`SoldierKind`・`SOLDIER_KINDS`）は着るキットを `src/data/enemyLooks.ts` の `ENEMY_KITS` に、近距離の形から簡易な形へ切り替える距離を `ENEMY_DETAIL_DISTANCE`（grunt 45m・assault 40m・heavy 55m）に持つ。歩く・撃つ・倒れる動きの値も同じファイルの `ENEMY_GAIT`・`ENEMY_RECOIL`・`ENEMY_FALL` に持つ
- `src/data/defenders.ts`: 守備の敵の持ち場の表（`DefenderPost`・`DEFENDER_POSTS`・波ごとの最初の持ち場 `DEFENDER_START_POSTS`・湧く場所 `DEFENDER_SPAWNS`・`DEFENDER_TUNE` の隠れる/身を出す秒と射撃の間隔）
- `src/data/hazards.ts`: 迫撃砲の砲撃と地雷の表（`BarrageKind`・`BARRAGE_KINDS`・`BARRAGES`・波の名前から出る砲撃の種類を引く `M1_WAVE_BARRAGE`・地雷の `MINE_TUNE`）
- `src/data/boom.ts`: 爆発の表（`BoomKind`・`BOOM_DEFS`・`BOOM_CAP`・`BOOM_SHAKE`・`boomShakeAt`）
- `src/data/battery.ts`: ボス（沿岸砲台）の表（機銃の `GUN_TUNE`・機銃が動き出す波 `BATTERY_WAVE`・シャッターの `ShutterDef` と `M1_SHUTTERS`）
- `src/data/pillbox.ts`: トーチカの表（`PILLBOX_TUNE`）
- `src/data/sounds.ts`: 音の表（`SoundName`・`SOUND_NAMES`・音ごとの層 `SOUND_LAYERS`・1フレームの上限 `SOUND_FRAME_LIMIT`・距離 `SOUND_DISTANCE`・音量 `SOUND_VOLUME`・環境音 `SOUND_AMBIENT`）を持つ
- `src/data/script.ts`: カットシーンの秒・カットシーンを飛ばせない最初の秒 `CUTSCENE_SKIP_GUARD_SEC`・無線の表示の表 `RADIO_TUNE`（1行を出す最低の秒 `minSec`・待たせる行の上限 `maxPending`・待ちすぎた行を捨てる秒 `staleSec`（`normal` と `low`。仮））・無線の重さの表 `RADIO_WEIGHT`（`high`・`normal`・`low`。表に無いキーは `normal`。仮）
- `src/data/missions/m1.ts`: M1 の cue の並びと、場所・物・波・目標・印・味方・道の名前の一覧
- `src/data/front.ts`: 前線の表（`FRONT_TUNE` の4本の z と、線1・線2・トーチカ線の旗 `LINE1_FLAG`・`LINE2_FLAG`・`PILLBOXES_FLAG`）と、`FRONT_HOLD`（HUD のレーダーの前線の表。歩兵ドロイドの待ち線は区画 `M1_SECTORS` が持つので、ここの値では動かない）
- `src/data/sectors.ts`: 区画の表（`SECTOR_TUNE` の掃討・確保の値と、`M1_SECTORS` の11区画の z・待ち線・確保に要る人数 `need`・反撃の数・湧き続けの予算 `budget`。予備兵力は `RESERVE_TUNE` in `src/data/tune.ts`）
- `src/data/trickle.ts`: 湧き続けの表（`TRICKLE_TUNE` の間隔・上限・出す距離・視野の縦横比と余白・倒れた敵を残す秒と、波の名前 `TRICKLE_WAVE`）
- `src/data/payoff.ts`: 節目の表（`PAYOFFS` の契機・旗・見出し・下がる敵の次の線・爆発の種類と、`PAYOFF_TUNE` の溜め・砲撃の凪・下がり方・増援の数）
- `src/data/maps/m1b-hand.ts`: M1 の B の手書きのマップ

## ロジック（src/logic/）

- `src/logic/mechTune.ts`: 脚の種類ごとの動きの値を作る `moveTuneOf`
- `src/logic/mech.ts`: 機体の歩く・跳ぶ・ブースト・着地を、状態を引数で受けて進める純粋な関数で、three も DOM も読まない
- `src/logic/fcs.ts`: 照準の線・機体の胸・的から、撃つ向きと `hard` が捕まえた的を決める純粋な関数。本体の射撃は `soft` を使う（`game.ts`）。撃つ向きは弾の出る所（機体の右腕の先）から照準の点へ向ける
- `src/logic/planes.ts`: 飛行機の動き（機体と関係なくマップの座標で往復）を持つ
- `src/logic/battle.ts`: 戦場の層の進行（歩兵ドロイドの波と砲撃の予定。6章「戦場の層」）を持ち、`src/view/battle/` が読んで描く（本体と `#view-fx` が同じものを使う）
  - 歩兵は人間ではなくドロイド。形は `src/data/droids.ts` が持つ（`DROID_PARTS.near` と `DROID_PARTS.far`・`DROID_JOINTS`・`DROID_TUNE`）
  - 近い形: 面取りした札を重ねた胸と腰、関節の円筒、腿と脛の装甲、小さい暗い顔に横長の青緑のバイザーと白い殻をかぶせた頭（頭の上は 1.47m。胸の上の白い襟に首が収まり、首は短く見える）、小銃、背中のパック
  - 遠い形: 同じ輪郭の軽い形（体の色の割り当てだけ近い形に合わせ、胸の板や腿の枠は持たない）。`DROID_TUNE.nearDistance` 以内を近い形で `nearCap` 体まで
  - 組み立ては `src/view/droidModel.ts`（形の道具で体と頭をまとめる）、姿勢は `src/view/droidPose.ts`（`writeDroid`・`showDroid`・`selectNearSoldiers`。膝を曲げた走り、待つときのしゃがみ、仰向けの倒れ）が持つ
  - 色は味方の明るい灰・黄色・青緑の `DROID_COLOR` in src/data/colors.ts。パイロットと無線の声は人間のまま
- `src/logic/enemies.ts`: 敵1体の状態 `EnemyState` と1フレームの動き `stepEnemy`（three も DOM も読まない純粋な関数。乱数は引数で受ける）。持ち場の敵は `stepHolder`（6章「敵」）
- `src/logic/hazards.ts`: 砲撃と地雷の純粋な関数（`newBarrage`・`stepBarrage`・`stepShells`・`inCircle`・`mineStepped`。乱数は引数で受ける）
- `src/logic/battery.ts`: 機銃とシャッターの純粋な関数（`newBattery`・`newShutters`・`stepGun`・`shuttered`・`openShutters`。乱数は引数で受ける）
- `src/logic/pillbox.ts`: トーチカの純粋な関数（`PillboxState`・`newPillbox`・`pillboxFront`・`pillboxMuzzle`・`stepPillbox`・`suppressPillbox`。乱数は引数で受ける）
- `src/logic/sectors.ts`: 区画の判定の純粋な関数（`SectorsState`・`newSectors`・`arrivedSoldiers`・`stepSectors`・`sectorHold`。three も DOM も読まない）
- `src/logic/trickle.ts`: 湧き続けの判定の純粋な関数（`TrickleState`・`newTrickle`・`frontSector`・`stepTrickle`。three も DOM も読まない）
- `src/logic/front.ts`: 台本の旗から前線を読む純粋な関数 `frontOf`
- `src/logic/script.ts`: ミッションの台本を進める純粋な関数
- `src/logic/mapCheck.ts`: マップが台本と機体の大きさに合うかを調べる純粋な関数
- `src/logic/mapShapes.ts`: `mapBlockers` が `MapDef` から四角の一覧を作り、通り道の検査と機体の当たりがそれを読む
- `src/logic/game.ts`: 出撃の `GameModel` を持ち、`step(game, input, dt)` で入力から1フレーム進める
  - `GameModel` の項目（機体・マップ・目標）: 機体・機体の装甲 `armor` と倒れた印 `downed`・マップ・目標の体力と向き（`yaw`）・トーチカの状態 `pillboxes`（制圧の残り `suppress` と一度撃たれたか `shot` を含む）・壊せる物の体力（`breakables`）
  - `GameModel` の項目（脅威・敵・味方）: 浜の脅威の予告を言ったか `threatMortarCalled`・`threatGunCalled`・敵 `enemies`（持ち場 `post` と逃げる先 `fallbackPost` を含む）・味方の機体 `allies`（足元の高さ `y` と、倒れる前に無線で叫んだか `called`、次の一撃までの待ち `fireT` を含む）・そのフレームの出来事
  - `GameModel` の項目（武器・弾・爆発）: メインとサブの武器・殴りの待ち・振り・踏み込み `melee`・FCS の状態 `fcs`・ソフトロックが狙いを寄せている目標か敵の id `aimTarget`・飛んでいる弾 `bullets`・始まった砲撃 `barrages`・落ちる前の着弾予告 `shells`・残っている地雷 `mines`・爆破点 `blasts`（爆破済みの印）・仕掛けた爆薬 `charges`・長押しの途中 `plant`
  - `GameModel` の項目（台本・戦場の層・区画）: 台本の状態 `script`・戦場の層 `battle`（歩兵ドロイド `crowd` と次の砲撃までの秒 `shellT`）・層の値 `battleTune`・区画の状態 `sectors`（区画ごとの `idle`・`advancing`・`secured`・`counter`・`stable` と、反撃の残り・着いた兵・弱い支配。区画を回さない広場は null）・湧き続け `trickle`（次の敵までの秒 `t` と区画ごとに出した数 `spent`。広場は null）
  - `GameModel` の項目（無線）: 今出している無線 `radio`・その次に出す無線の列 `radioQueue`・味方機の援護射撃の途中 `cover`（制圧する波・残り秒・次の曳光弾までの待ち・次に撃つ機銃座・「弾が切れる」の無線を出したか）
  - 1フレーム: 機体が歩き、FCS（`soft`）が吸着の円錐（`cone`）の中の生きている目標と敵へ狙いを寄せ、メインとサブの武器が撃ち（`data/weapons.ts` の表の威力・射程・弾速・間隔・弾数）、殴りが待ちの明けたときに振りかぶって、振り抜きのフレームに前の扇のものを打って踏み込む
  - 敵が起きて歩いて撃ち（6章「敵」）、トーチカが見える機体へ予兆のあとに連射する（6章「トーチカ」）。弾が飛んで目標や敵に当たると体力が減って0で壊れる・倒れる（トーチカは弾では壊れず、制圧されるだけ。6章「トーチカ」）
  - 台本: `step` は壊れた目標（`destroyed`）と入った場所（`enter`）を台本に渡し、波の敵が全部倒れたら `cleared` を台本に渡し、台本の時間を進め、台本の出来事を `script` の出来事として残す。台本の `spawn`（敵の波）は敵を出し、`ally`（味方）は味方の機体 `allies` を出す（6章「台本の味方の機体」）
  - 無線: `queueRadio` が列に積み、`stepRadio` が1フレームに1行だけ `RADIO_TUNE.minSec`（秒）の間ずつ出す。重さ（`RADIO_WEIGHT`）と捨てる決まりは「HUD の無線」に書く
  - 終わり: 出撃が終わる（`cleared`）のは台本の `end` が来たときだけ。`cleared` になったときカットシーンが流れていれば（M1 の `win`）、そのカットシーンが終わる（飛ばしも）まで `step` は動き続け（台本の時間も進む）、結果の画面は閉じのカットシーンのあとに出す（`step` in `src/logic/game.ts`、`update` in `src/app/play.ts`）。機体の装甲が 0 になる（`downed`）と `step` は何もしない（`cleared` のあと、閉じのカットシーンが終わってからも同じ）
  - 壊れる物: `breakable` の物は撃つと体力が減って0で壊れ、機体の当たりと弾の箱から外れて通れるようになる。壊れた物は戻らない。壊れた物は出来事 `propDestroyed`（`prop` は `map.props` の添字）で知らせる
  - 入力: `GameInput` は `MechInput` に、サブ射撃 `sub`・画面の狙いの線 `aim`・指した地面の点 `aimAt`・爆薬 `use`・殴り `melee` を足したもの
  - `aimAt`（世界の座標、m）があると、`step` は機体からその点への yaw を `MechInput.face` に入れ（機体から `AIM_MIN_DIST` 0.9m より近いときは入れない）、`stepMech` は `face` があれば `turn` を使わず、近い回りで `MOVE_TUNE.faceRate × dt` まで向き直る
  - `MechInput.frame`（yaw）があると、`moveX`・`moveZ` は機体の向きではなくその yaw を基準に回す（画面の上を基準に動く）。照準の線 `aim` が無く `aimAt` があるときは、胸から `aimAt` へ水平（`dy: 0`）の線を照準に使う
  - `aimPointOf` が点を返さないときは、`cursorAim` が `face` に直前の `mech.yaw` を入れて向きを保つ（矢印キーの `turn` には戻さない）
- `src/logic/suspend.ts`: 中断のスナップショットを作る `suspendOf` と、読み戻す `restoreSuspend`（純粋）。保存と読み出しは `src/app/storage.ts`（5章）
- `src/logic/input.ts`: タッチとキーボードの `MechInput` を合わせる純粋な関数（three も DOM も読まない）

## 画面（src/view/）

- `src/view/world.ts`: マップの描き方を本体と開発用の入口で共有する。`syncWorld`（毎フレーム `dt` を受ける）が、壊れたトーチカを `PILLBOX_BREAK.sec` かけて砂へ沈ませ陸側へ傾け、ほかの壊れた目標をその場で低く暗い姿にし、壊れた物（`breakable` の物）・爆破で開いた物（`game.blasts` の `blasted` の点のハリネズミ）を低く暗い姿にする。シャッターの板も描く（6章「ボス（沿岸砲台）」）
- `src/view/outdoor.ts`: 地面と物を描く
- `src/view/shore.ts`: 海と揚陸艇を描く（9章。艇の寸法は `src/data/craft.ts`、歩ける面の四角は `src/logic/craft.ts`。プレイヤーの艇の両隣に、味方機を乗せた艇が並ぶ）
- `src/view/mechProxy.ts`: 寸法の確認用の仮の模型を描く（開発用の入口だけが使う）
- `src/view/mechMotion.ts`: 状態と角度の計算（three を読まない）
- `src/view/mechDrive.ts`: ゲームの状態から動きへの入力を作る
- `src/view/play.ts`: 出撃中の画面を組み立てて描く
  - 本体の機体は試作の機体（`buildProtoMech`・`src/view/mechProtoModel.ts`）を高さ `MECH_TUNE.height` で作り、向きと位置はゲームの機体に合わせる（材質ごとにまとめた SkinnedMesh。メッシュの名前は `mech-proto`）。動かすのは `animateProtoMech`
  - カメラが機体の胸から `MECH_TUNE.fadeDist` より近いと半透明にする判定は `mechSeeThrough` in `src/view/mechFade.ts`。出撃を作り直すときは `disposeProtoMech`（形・材質と、骨の質感を持つ skeleton）で片付ける
  - 味方機も同じ試作の味方のキット（`allySniper`・`allyScout`）を `buildAllyMech`（`src/view/allies.ts`）で作り、`animateProtoMech` で動かす
  - 敵の歩兵は `bakeProtoMech`（`src/view/mechProtoBake.ts`）で焼いた形を `src/view/enemies.ts` が `InstancedMesh` で描く（6章「敵」）
  - 色は `PROTO_PALETTES` in `src/data/colors.ts`: 自機は白＋黄・青緑、狙撃は暗いオリーブ＋紺＋橙、偵察は暗い青灰＋白＋黄、敵は暗い灰＋赤。味方の印は型の色ではなく、肩の帯と番号の青緑 `PROTO_MARK_COLOR` で表す
  - 銃眼の予兆の光と、制圧されて黙った銃眼の煙を `InstancedMesh` 1つずつ（名前 `sb-pillbox-warn`・`sb-pillbox-smoke`）で描く（色は `src/data/colors.ts` の `PILLBOX_WARN_COLOR`・`PILLBOX_SMOKE_COLOR`。6章「トーチカ」）
- `src/view/look.ts`: 解像度・色味・霧・空・光・地面の色をかけ、`#view-fx`・本体が同じ関数を使う
- `src/view/field.ts`: 光は半球1つ・太陽1つ（engine の光は外す）
- `src/view/feel.ts`: 動きの出来事からカメラの揺れ・ヒットストップ・砂煙を作る（画角・揺れ・ヒットストップの計算は engine の `render/feel.ts`）
- `src/view/sound.ts`: 音の表から出来事の音を選び、engine の合成音で鳴らす（10章「音」）
- `src/view/enemies.ts`: 敵を種類ごとの `InstancedMesh` で描く。歩兵は `src/view/mechProtoBake.ts` の `bakeProtoMech` が役割のキット（`ENEMY_KITS`）を立ち姿で焼いた形を、近距離用と簡易用の2つ作る。歩く・撃つ・倒れるときの体の動きは `src/view/enemyMotion.ts` が作り、インスタンスの行列に書く（6章「敵」の見た目）
  - 1体は塗装と発光の2グループなので2ドローで、描く回数は見えている近距離用・簡易用のメッシュのグループ数の合計
  - カメラからの距離（`ENEMY_DETAIL_DISTANCE`、境目は ±3m の幅）で使い分け、簡易形は板を面取りの無い箱にし、丸の分割を減らし、ピストンとボルトを省く（1体 2,500 三角形以下）
  - カメラの後ろと霧（`MAP_FOG.far`）の外の兵はインスタンスに書かない。色は `PROTO_PALETTES.enemy` を形に焼き、倒れた敵は `ENEMY_DOWN_TINT` を掛ける。弾の線は `ENEMY_BULLET_COLOR`。持ち場で隠れている敵は低く描く（6章「敵」）
- `src/view/hazards.ts`: 着弾予告の輪と地雷の円盤を `InstancedMesh` 1つずつで描く。色は `src/data/colors.ts` の `SHELL_WARN_COLOR`・`SHELL_LAND_COLOR`・`MINE_COLOR`
- `src/view/boom.ts`: その表から火球・煙の柱・破片・砂柱・水柱を種類ごとに1つの `InstancedMesh` で描く（`spawnBoom`・`drawBooms`・`buildBooms`・`clearBooms`・`removeBooms`）。色は `src/data/colors.ts` の `BOOM_COLOR`。詳しくは6章「爆発」
- `src/view/seaFire.ts`: 主砲が海を撃つ見た目。詳しくは6章「ボス（沿岸砲台）」

## アプリ（src/app/）

- `src/app/touch.ts`: engine のスティック・視点のドラッグ・タッチのボタンを `MechInput` の形に変え、ボタンの配置の編集と、押した回数・同時に触れている指の数・動作が同時に効いた時間を測る
- `src/app/keyboard.ts`: engine のキーの動作とマウスを読み、ロックの押した瞬間、右クリックのサブ射撃を `MechInput` の形にする。ジャンプは入力に無く、ロジックにだけ残る。PC ではポインタロック無しでキャンバスの左ボタンをメイン・右ボタンをサブとして読む（離すのは `document` の `mouseup` と `window` の `blur` で受け、キャンバスの `contextmenu` は止める）
- `src/app/input.ts`: タッチとキーボードを1つの `MechInput` にまとめる口。本番のゲームもここから読む
- `src/app/play.ts`: 出撃の開始（`startSortie`）・出撃中のシステム・結果の画面（`showResult`）と、タイトルから出撃へ進む入り口（`pressStart`・`continueSortie`・`syncTitle`）。中断と放棄でタイトルへ戻る `returnToTitle` もここ
- `src/app/pause.ts`: 一時停止のメニュー（`initPause`）。P・Esc・一時停止のボタンで `paused` にし、「再開」「中断」「放棄」を出す（3章「一時停止と中断」）
- `src/app/briefing.ts`: 出撃の前のブリーフィング（`openBriefing`。3章「ブリーフィング」）。記号と時計は `src/logic/briefing.ts`、絵は `src/view/briefing.ts`、表は `src/data/briefings.ts`
- `src/app/skip.ts`: カットシーンを飛ばす要求（クリック・タップ・Enter・Space・Esc）を受け、`update` が1コマに1回取る（8章「カットシーンの演出」）

## テストの層

| 層          | 何を確かめるか              | 動く場所 | project の名前              | 流し方                                               |
| ----------- | --------------------------- | -------- | --------------------------- | ---------------------------------------------------- |
| unit        | 純粋な関数1つ               | node     | `stormbreacher-unit`        | `npx vitest run --project stormbreacher-unit`        |
| integration | `logic/` を何フレームも回す | node     | `stormbreacher-integration` | `npx vitest run --project stormbreacher-integration` |
| e2e         | ページを起動する            | Chromium | `stormbreacher-e2e`         | `npx vitest run --project stormbreacher-e2e`         |

E2E に書いてよいのは、画面か入力が無いと確かめられないものだけ。
