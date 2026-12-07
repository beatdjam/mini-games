# 見た目と状態

## 味方の土地と前線の見た目（SB-2322）

確保した区画（`secured`・`counter`・`stable`）の帯（マップの幅いっぱい、z は `seaZ`〜`landZ`）の地面に、味方の琥珀の薄い塗りを重ねる（色 `HELD_GROUND_COLOR.held`、`HELD_GROUND_TUNE.opacity`、地面の `HELD_GROUND_TUNE.lift` 上）。確保の瞬間から `fillSec` かけて海側の縁から陸側へ広がり、確保でない区画は塗らない。

前線の線は、歩兵の待ち線 `Crowd.holdZ`（`sectorHold` の `holdZ`）に、マップの幅いっぱい・`frontWidth` の細いシアンの線（色 `HELD_GROUND_COLOR.front`、ゲージの前線と同じ `HUD_COLOR.bar` の系統）を地面に描き、待ち線が動くと `frontLerp` で寄る（途中の z は view だけが持つ）。

壁・遮蔽・防波堤の上は塗らない（板は地面のすぐ上に敷き、物の下に隠れる）。

迫撃砲の予告の輪・爆薬の警告の輪より下に描く（`renderOrder` が塗り -2・線 -1、輪は 0）。カットシーンの間も世界の一部として出す。`GameModel` には足さず、`SUSPEND_VERSION`（src/logic/suspend.ts）も上げない。

描くのは `buildHeldGroundView`・`drawHeldGround`・`removeHeldGroundView` in src/view/heldGround.ts で、`buildPlayView` が作り、`drawPlay` が毎フレーム呼ぶ。広場（`game.sectors === null`）では出さない。区画の帯は純粋な `sectorBand` in src/logic/frontGauge.ts が返す。

値は `HELD_GROUND_TUNE`（すべて仮）。

| 名前 | 値 | 単位・意味 |
| ---- | -- | ---------- |
| `opacity` | 0.14 | 0〜1。確保した区画の帯の塗りの濃さ |
| `lift` | 0.03 | m。塗りの板を地面から浮かせる高さ |
| `frontWidth` | 0.6 | m。前線の線の z 方向の幅 |
| `frontLerp` | 8 | m/s。前線の線が待ち線へ寄る速さ |
| `fillSec` | 0.8 | 秒。確保した区画の塗りが海側から陸側へ広がる時間 |

## 描画・乱数・状態（SB-2085）

描くのは `view/battle/`。砲撃の閃光と破片は `shellBurst` in src/view/hazards.ts（機体を狙う迫撃砲の着弾予告とは別で、予告の輪も機体への当たりも無い）。煙・曳光弾・飛行機・砲弾穴の乱数も同じ列から引く。

乱数は本体では `stream('crowd')`（歩兵ドロイドの波・砲撃の予定）と `stream('battle')`（煙・曳光弾・飛行機）と `stream('craters')`（穴）。`#view-fx` は自分で状態を持つので、歩兵ドロイドも見た目も `stream('battle')` から引く。

本体では `newGame` が `newBattle(stream('crowd'), map.bounds, battleTune, SECTOR_TUNE.startHoldZ, map.spawns[M1_NEST_WAVE] ?? [])` で作る。本体の状態は `GameModel` が持ち、出撃・やり直し・復帰のたびに `newGame`・`retryFromCheckpoint`・`restoreSuspend` が作る。

`buildPlayView` はその `game.battle` を `buildBattle` に渡し、`drawPlay` は `view.battle.draw(dt, game.mech, sectorHold(game.sectors).held, game.events)` で描くだけで、状態を持たない。区画 `sectors` はチェックポイント・中断に入り、復帰のときは `sectorHold` の待ち線で歩兵ドロイドを作り直す。logic の `battle.ts` に出したのは、進行をページなしでテストするため。

砲撃の揺れは本体のカメラの揺れ `FeelState.shake` に足す。戦場の層（歩兵ドロイド・分隊・着弾・煙・飛行機）の時計を止めるかは `CutsceneDef` の `holdsBattle` で決め、今は導入（`landing`）だけが持つ。

止めている間は揺れも足さない。操作を渡した瞬間から進め、最初の分隊が走って機銃座の手前で倒れるのをプレイヤーが見られるようにする。

カットシーン自身の機銃の曳光だけは `Battle.drawTracersOnly` で動かす（`drawPlay`）。

描く回数は次のとおり（headless Chromium の実測）。本体の出撃（導入のカットシーンを飛ばした 90 フレーム後）は 103 calls・280k tris、`#view-fx` の段階 2（40 フレーム後）は 103 calls・463k tris。

歩兵ドロイドは近い形 3,948 三角形（体 3,360・頭 588）・4 draws、遠い形 820 三角形（体 688・頭 132）・4 draws。

カメラから `DROID_TUNE.nearDistance`（38m）以内の兵は近い形、残りは遠い形で、近い形は `nearCap`（48体）まで。同じ兵を両方の形で描かない。本体の calls が揺れるのは、地面の塊などの視錐台カリング（`cullChunks`）のため。

## 砲弾穴（SB-2414）

戦闘の層の穴は、手書きのマップの穴と同じ形（`craterGeometry` in src/view/craterModel.ts）を1つの `InstancedMesh` で描く。形の値は `DEFENSE_DETAIL.crater`、色は `CRATER_COLOR`、半径はインスタンスの横の縮尺で付ける。水のある穴は、暗い底の内側に底より小さく暗い水面を別の1つの `InstancedMesh` で置く。

- 横の縮尺は穴の半径を `CRATER_MODEL_RADIUS` で割った値。縦の縮尺は横の縮尺と `CRATER_RISE_CAP` の小さい方で、大きな穴の縁が高く盛り上がりすぎない。
- 水の半径は穴の半径 × `CRATER_FLOOR_SHARE` × `CRATER_WATER_SHARE`、高さは `(CRATER_FLOOR_Y + CRATER_WATER_LIFT)` × 縦の縮尺。水面は底の暗い色の中に収まり、地面とは重ならない。
- 向きは置き場所から決まる `craterTurn` で変える。乱数は `stream('craters')` のままで、ゲームの乱数の列には触らない。
- `scatterCraters` は、新しい穴の中心が既にある穴から半径の和 × `CRATER_GAP_SHARE` より近いとき、置き直す。置き直しは `REPLACE_TRIES` 回までで、それでも近ければその穴は捨てる。
- `addShellCrater` は、砲撃の穴の中心が既にある穴の半径 × `SHELL_INSIDE_SHARE` より内側に入るとき、新しい穴を足さない。
- 描くのは椀と水の2つ。1つの形は約380三角形で、描く回数は増えない。

値はすべて仮。

| 名前 | 値 | 単位・意味 |
| ---- | -- | ---------- |
| `CRATER_RISE_CAP` | 1 | 縦の縮尺の上限（横の縮尺に対する倍率） |
| `CRATER_WATER_SHARE` | 0.7 | 水の半径の、暗い底の半径に対する割合 |
| `CRATER_WATER_LIFT` | 0.003 | 形の値（m）。水面を底から浮かせる高さ |
| `CRATER_GAP_SHARE` | 0.8 | 穴どうしの間隔の、半径の和に対する割合 |
| `REPLACE_TRIES` | 40 | 回。1つの穴が重なりで置き直せる回数 |
| `SHELL_INSIDE_SHARE` | 0.7 | 砲撃の穴を捨てる、既にある穴の半径に対する内側の割合 |

定義場所は `craterMeshes` in src/view/battle/parts.ts（椀と水）、`drawCraters` in src/view/battle/index.ts（置き方）、`scatterCraters`・`addShellCrater` in src/logic/craters.ts（散らし方と重なり）、`craterGeometry`・`craterTurn` in src/view/craterModel.ts（形と向き）。
