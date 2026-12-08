# 台本の味方の機体

台本の `ally` が出す、機体の隣を走る味方。5機いて、区画ごとの遮蔽の後ろで止まって撃つ。倒れるかどうかは台本の fate ではなく、敵の弾で体力が減るかで決まる。当たり判定は無いが、体力を持ち、敵の弾の一部は味方機へ向かう。

定義場所は `AllyState`・`newAlly`・`moveAlly`・`stepAlly`・`catchUp`・`healthCall` in src/logic/allies.ts、`ALLY_TUNE`・`ALLY_FALL`・`ALLY_DOWN_BYS`・`ALLY_CALL_LINES`・`ALLY_KITS`・`ALLY_FIRE_TUNE`・`ALLY_HP_TUNE`・`ALLY_HIT_TUNE` in src/data/allies.ts。
`PROTO_KITS`（`allySniper`・`allyScout`）・`PROTO_PALETTES` in src/data/mechProto.ts・src/data/colors.ts、`buildAllyMech`・`drawAllies`・`allyMuzzle` in src/view/allies.ts。
`stepAllies`・`spawnAlly`・`moveAllyTo`・`stepAllyFire`・`allyHealthCall`・`allyDownCall` in src/logic/game.ts、`stepAllyFire` in src/logic/allyFire.ts、`targetsAlly`・`pickAlly`・`fireAtAlly` in src/logic/allyHit.ts、`groundAt` in engine の `world/collide.ts`。

## 出撃と道のり（SB-1967・SB-2044）

- M1 では5機が出る。出撃の最初（`intro` cue）から、`buddy`・`cover-b1`・`cover-b2`・`cover-b3`・`gunner` はプレイヤーの艇の両隣の艇（x −12 と 12、自分の艇と同じ z 175〜187）の甲板に乗っている。割り当ては仮。
  - 左舷に `buddy`・`cover-b1`・`cover-b2` を 1.3m 間隔で、右舷に `cover-b3`・`gunner` を同じ間隔で置く。
  - 導入のカットシーンの間は甲板で待ち、操作を渡したフレームから、それぞれの艇のランプを降りて今の道に入る（`ashore` は待たない）。
- `buddy` は浜を走って `beach-run` の終わり（元の `beach-mid` (44,151)）まで走って止まり、撃たれなければ倒れない。
- 3機と `gunner` は線1の海側の遮蔽（z 156 と `gunner-wait` (47,154)）で待つ。
- 線1の爆破点（l1-a か l1-b）が爆破されると、台本の `line1-open`（trigger `blast`）が4機に `allyMove` を出し、プレイヤーが最初に爆破した点の穴を通る。
  - 覆いの3機は B の遮蔽の後ろ（z 110〜129）まで走って止まり、そこから撃ち続ける。
  - `gunner` は開いた穴を抜けて B の手前（`gunner-run-l1b` の終わり、元の `b-mid` (45,112)）まで走って止まり、撃たれなければ倒れない（`pillboxes` の cue は gunner を出さない）。
- 線2の爆破点が爆破されると（`line2-open`）、3機は線2の最初の穴を通ってトーチカ線の手前の投稿（z 0〜9）へ走る。
- `cp1`（トーチカ2基が壊れた）で C の前の投稿（`c-front-1`〜`3`。機体の通り道 x 35 の抜けの先、z −54〜−60 の海側の門の手前）へ、`allyMove` で道を替えて走る。
- `fortress-gun` が倒れて海側の門のシャッターが巻き上がる `gate-open` で中庭（x 0, z −95）へ（`yard-run-1`〜`3`）走る。
- 中庭の波が全部倒れ、歩兵が中庭を確保して予告のあと中ボスが出る `warden-out` で、3機は中庭の真ん中（`yard-front-1`〜`3`、z −102〜−106）へ進む。
- `fortress-down`（陸側の壁の爆発）の後は壊れた陸側の門を抜けて砲台の手前の野原（`field-run-1`〜`3`、z −192〜−201）へ走る。
- 同じ線の2つ目の点も仕掛けられ、穴が2つになるだけで、通る道は最初の穴のまま。座標は仮。

## 道の選び方（`HolePaths`）

- 道の選択は `HolePaths`（`lines` の各線で、`ScriptState.blasts` の順で最初に爆破された点が `paths` の key を決める）で、爆破済みの印はチェックポイント・中断にも残る。
- 未爆破の線は `wayPath` が先頭の id で埋めるが、これは dev とテストのための逃げ道で、本編の cue はどれもその線の爆破後にしか出ない。

## 出る所と道の替え方

- 出る所: `ally` の出来事で `spawnAlly` が `GameModel.allies` に足す。道は `mission.paths[path]`。
- `AllyState` は道の点を自分で持つ（チェックポイントのコピーだけで立つため）。名前が無ければ例外。
- `validateMission` も `paths` と、`allyFall` の `by` が `ALLY_DOWN_BYS` にあることを確かめる。
- 道を替える: `allyMove` の出来事で `moveAllyTo` が、その id の味方機に `moveAlly(ally, way)` を呼ぶ。倒れている味方機は動かさず、道が空なら例外。
- 道はコピーし、`next` を 1 にして、今いる位置から新しい道の2点目へ向ける。新しい道の1点目は、前の投稿と同じ座標にする（テストで確かめる）。
- 出ていない id なら何もしない（同じ cue の `ally` が先に来る順を守る）。

## 走り方（SB-2303）

- `stepAlly` が `ALLY_TUNE.speed` で道の点を順に通る。
- 機体より海側へ `catchGap` 以上遅れると、`catchUp` が `speed` に1から `catchMul` までの倍率を掛け、機体に追い付くまで急がせる（機体の前や横にいるときは1。`stepAllies` が `game.mech` を渡す）。
- 道の終わりに着いたら止まるが、撃つのは続ける。向き `yaw` は進む向き（0 が -z）。

## 戦線につく（SB-2305）

- 区画のある出撃（`game.sectors !== null`）で、台本の道を走り終えた（`next >= way.length`）味方機は、待ち線 `holdZ` が自分より `followGap` 以上陸側にあると、待ち線の `followBack` 海側の点へ歩き、着くと止まって撃つ。
- 歩き始めたら着くまで続け、待ち線が海側へ戻っても味方機を下げない（途中かは `AllyState.following` に持ち、中断に保存する。`SUSPEND_VERSION`（src/logic/suspend.ts）を上げる）。
- x は `followSlots`（cover-b1 −14・cover-b2 0・cover-b3 14、ほかの buddy −21・gunner 21。仮）で、マップの端と区画の `postRange` に収める。
- 歩みは歩兵と同じ `gateWaypoint` と `moveClear`（src/logic/crowd.ts）を使い、`crowdWalls` の壁を避けて海側の門を通る。`catchUp` も効く。
- 台本の `allyMove` が来たらその道を走り、ついていく歩みは止める。

## 足元の高さ

- `stepAllies` が毎フレーム `groundAt(x, z, ALLY_TUNE.groundRadius, game.rects, ALLY_TUNE.maxGround)` で足元の面を取り、上がるときはその高さにし、下がるときは `ALLY_TUNE.fallSpeed` ずつ下げて面で止める。
- M1 の道は坂も階段も通らず、味方機の足元は 0 のまま（坂や階段の上を通る道を引いたときだけ高さが変わる）。

## 落ち方と無線（SB-2302・SB-2303）

- 敵の弾で体力が 0 になった味方機は `down` になり、`stepEnemies` が出来事 `allyDown`（`by: 'gun'`）を出す。
- 台本の `allyFall` は、その `by` で立っている所で倒す（M1 は使わない）。
- 無線は体力で出し、文は味方機ごとではなく kit ごとの共通（`ALLY_CALL_LINES`。sniper「狙撃機、被弾した！」「狙撃機がやられた！」、scout「偵察機、被弾！下がれない！」「偵察機がやられた！」）。
- 最大体力の `ALLY_TUNE.callAt`（仮）を初めて下回ったフレームに `healthCall` が `hurtCalled` を立て、`queueRadio` と出来事 `allyCall`（`id`・`line`）で「被弾」を1回だけ出す。
- 倒れたフレームには倒れた無線を出し、同じフレームに複数の味方機が倒れたら1本にまとめる（最初の機体の `id` と kit の文）。
- 体力が半分より上から一撃で 0 になった機体は、倒れた無線だけを出す。
- `allyCall` は無線の列に積むだけで、体力の HUD はまだ無い。落ちたあとは動かず、出来事も出ない。
- 当たり判定が無いので、機体も弾もすり抜け、ダメージも与えない。

## カットシーンの間

- `stepAllies` が動かさない（足元の高さだけは合わせる）。
- 味方は `intro` から甲板にいて、導入（`landing`）が終わって操作を渡したフレームから、ランプを降りて道を走り出す（`script.ashore` は待たない。プレイヤーの機体は自分の手で降りる）。
- 導入の間も5機は両隣の艇の甲板に描かれ、撃たない（`drawAllies` は `landing` の間だけ `shown` にし、撃つ所で止める。艇が浜へ進む間は艇と一緒に動かす）。
- ほかのカットシーンでは描かない。

## 見た目

- `buildAllyMech` が、味方の型のキット（`ALLY_KITS` の `sniper`・`scout` を `allySniper`・`allyScout` に当てたもの）を `buildProtoMech(ALLY_TUNE.height, ...)` で作り、味方の印は肩の帯と番号の `PROTO_MARK_COLOR` で表す。機体は 3.4m。
- 材質ごとに1回なので1体4ドロー（機体と同じ4材質）。
- 走る姿は毎フレーム `animateProtoMech` で骨格を動かす。速さは前フレームとの位置の差を `dt` で割ったもので、止まっているときと導入で艇に乗っている間は 0（待機の呼吸になる）。
- 撃ったフレームは `MotionInput.fired` で腕を引く。
- 落ちた味方機は、`ALLY_FALL.sec` かけて走る姿を `wreckTilt` まで smoothstep で傾け、`ALLY_FALL.sink` 沈める。そのあと `allyWreck` のパレットの残骸に替える（走る姿と残骸で8ドロー）。
- メッシュの名前は `ally`（機体の `mech-proto` と数え分ける）。走る姿と残骸の `userData.allyId` に味方機の id を入れる（e2e が5機の中の1機を探せるように）。

## 撃つ弾（SB-2301・SB-2318）

- 立っている味方機（`down` でない）は、`stepAllyFire` in src/logic/allyFire.ts が kit ごとの間隔で、kit の射程内の一番近い敵を撃つ。
- 狙わないものは歩兵の援護射撃と同じで、`nearestFoe` in src/logic/support.ts を使い回す（死んだ敵・起きていない敵（中ボス `warden` は眠らないので除く）・`dormant`・隠れている守り兵。射線は見ない）。
- 中ボスに当たったときは向きの倍率と `allyDamageMul` を掛け、`allyT` に撃った味方機の位置を残す。
- 1発は `ENEMIES[kind].hp × share` を `damageEnemy` で取り、倒れたら `enemyDown`、生きていれば `SUPPORT_TUNE.suppressSec` 2.6秒の制圧を置く。
- 撃つ待ち `AllyState.fireT` は味方機ごとに `stream('allyFire')` の乱数で kit の間隔の中から始め、長いフレームでは来た分を全部撃つ。
- カットシーン中・`downed`・`cleared` は撃たない。出来事 `allyFire`（`id`・`kit`・`from`・`to`）を、同じフレームのダメージより先に出す。

## 撃つ弾の見た目

- 撃った弾は出来事 `allyFire` で `drawPlay` が `Battle.tracer` で描く（`to` は敵の胸。速さは `ALLY_FIRE_TUNE` の `tracerSpeed`）。
- 出どころは `allyMuzzle` が返す `protoMuzzle` の銃口で、そこから `spawnMuzzleFlash` で kit の `flash` の銃口炎を出す。銃口を持たない scout の scanner は、`ALLY_TUNE.fireHeight`・`fireAhead` の足元前から出す。
- sniper は `tracerLines` の本数を `tracerGap` だけ横にずらして太く見せ、scout はそのまま描く。
- `drawAllies` は敵がいないときだけ、`ALLY_TUNE.fireEvery` で向きの前へ曳光を出す（当たり無し）。その曳光と銃口炎も銃口から出す。敵がいる間は体を敵へ向けるだけで、撃つ見た目は出来事に任せる。
- 音は `src/view/sound.ts` が `supportFire` の音を `allyFire` でも鳴らす。

## 自機が見えない敵の狙い（SB-2308）

- 自機への線が通らない歩く敵と持ち場の守りは、`fireRange` の中で `pickAlly` が選ぶ立っている一番近い味方機を、自機を撃つときと同じ間隔で撃つ（`stepEnemy` の戻り `EnemyShot.at === 'ally'`）。
- その弾は `game.bullets` にせず、`allyShare` の抽選もせずに `fireAtAlly` へ渡すので、当たりは `allyHitChance`、体力は `allyShotDamage` で決まり、`allyTargeted`・`allyDown`・`allyCall` の出し方は「落ち方と無線」と同じ。
- 機銃座の掃射は自機への線が通るときだけ、中ボス `warden` は味方機を撃たない。広場（`sectors: false`）では味方機を狙わない。

## 敵の弾と体力（SB-2302）

- 味方機は `AllyState.hp` を持ち、生まれたとき kit の最大体力 `ALLY_HP_TUNE` になる。
- 区画のある出撃（`game.sectors !== null`）では、敵の1発ごとに、歩兵の振り分け（`targetShare`）で歩兵へ行かなかった弾のうち `ALLY_HIT_TUNE.allyShare` を味方機へ向ける。
  - 向ける先は、その敵の `fireRange` 内で、小道具と立っている目標（敵が自機を見る線と同じ遮り）に遮られていない立っている味方機のうち一番近い物。
- これは `src/logic/allyHit.ts` の `targetsAlly`・`pickAlly`・`fireAtAlly`（歩兵と同じ形の純粋な関数）。
- 乱数は `stream('allyHit')` から引き、歩兵の `stream('infantryFire')` の引く順は変えない。届く味方機がいない発は自機へ飛ぶ弾になる。
- 中ボス `warden` は味方機を撃たない。当たりは `ALLY_HIT_TUNE.allyHitChance` で、当たると `allyShotDamage[敵の種類]` だけ `hp` から引く。
- 0 になった味方機は `down` になり、`allyDown`（`by: 'gun'`）と倒れた無線（`allyCall`）を出す。広場（`sectors: false`）では全部の弾が自機へ行く。

## 敵の弾の見た目

- 味方機へ向けた1発ごとに出来事 `allyTargeted`（`id`・`from`・`to`・`hit`）を出す。
- `drawPlay` が `from`（敵の胸）から `to`（味方機の体）へ `ALLY_TUNE.tracerSpeed` で曳光を飛ばし、当たったときは `to` に歩兵の当たりと同じ小さな火花（`FEEDBACK_TUNE`）を出す。
- 見える弾と効く弾を同じにするため、見た目だけの敵の曳光（`drawEnemyTracers`）は持たない。
- 音は `src/view/sound.ts` が `enemyGun` を `allyTargeted` でも鳴らす。

## 落ちたときの見た目

- 倒れた味方機は、`allyDown` のフレームから走る姿を `wreckTilt` まで `ALLY_FALL.sec` かけて傾け、`ALLY_FALL.sink` 沈める（途中は smoothstep）。倒れ始めに `spawnBoom('small', …)` を1回出し、傾き終わると残骸に替える。
- 最初から倒れている味方機（チェックポイントから再開したときなど）は、残骸から始める。
- `allyDown` を `drawPlay` が受けて、`by` が `mortar` なら `shellBurst`（戦場の砲撃と同じ閃光と破片）と砂煙（`BLAST_DUST`）、`by` が `gun` なら砂煙（`HIT_DUST`）だけをその場に出す。
- どれも味方の足元の面の高さ（`blastFaceHeight`）に出す。機銃で倒れた機体を迫撃砲の着弾に見せない。着弾予告の輪は出さない。

## 値

### `ALLY_TUNE` in src/data/allies.ts（仮）

| 名前           | 値                                                          | 単位・意味                                                                                     |
| -------------- | ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `speed`        | 9                                                           | m/s。走る速さ                                                                                  |
| `catchGap`     | 20                                                          | m。味方機が、機体の後ろ（海側）にこれより離れたら急ぎ出す                                       |
| `catchRamp`    | 20                                                          | m。`catchGap` からこれだけ離れると、急ぐ倍率が `catchMul` に届く（その間は直線で上がる）        |
| `catchMul`     | 3                                                           | 倍。急ぐときの `speed` の倍率の上限。どの味方機も急ぐ                                           |
| `followGap`    | 12                                                          | m。待ち線が自分よりこれだけ陸側にあると、道を走り終えた味方機が戦線へ歩き出す                   |
| `followBack`   | 6                                                           | m。戦線についた味方機が、待ち線からこれだけ海側で止まる                                         |
| `followSlots`  | cover-b1 −14・cover-b2 0・cover-b3 14・buddy −21・gunner 21 | m。戦線についたときの x。表に無い id は 0。マップの端と区画の `postRange` に収める             |
| `height`       | 3.4                                                         | m。味方の機体の高さ                                                                            |
| `fireEvery`    | 0.35                                                        | s。敵がいないときに前へ出す曳光弾の間隔（敵への弾は `ALLY_FIRE_TUNE`）                          |
| `fireHeight`   | 2.2                                                         | m。曳光弾が出る高さ（足元から）                                                                |
| `fireAhead`    | 1.6                                                         | m。曳光弾が出る足元からの前への距離                                                            |
| `tracerSpeed`  | 80                                                          | m/s。敵がいないときに前へ出す曳光の速さ（敵への弾は `ALLY_FIRE_TUNE`、敵から味方機への弾は `allyTargeted` が持つ） |
| `tracerSpread` | 6                                                           | m/s。敵がいないときに曳光弾の速さへ足す横と上への散らし                                        |
| `engageRange`  | 70                                                          | m。開発ビューが撃つ敵を探す距離（本体の体の向きと、前へ撃つ見た目を出すかの判断は kit の `range` を使う） |
| `aimSpreadDeg` | 1.5                                                         | deg。今は使わない（敵への照準は出来事 `allyFire` が持つ）                                      |
| `wreckTilt`    | 1.35                                                        | rad。残骸が倒れる角度                                                                          |
| `callAt`       | 0.5                                                         | 最大体力に対する割合。これを初めて下回ったフレームに「被弾」の無線を出す                       |
| `groundRadius` | 0.5                                                         | m。`groundAt` に渡す足元の半径                                                                 |
| `maxGround`    | 6.5                                                         | m。味方機が上がれる高さの上限（防波堤の 6m を含む）                                            |
| `fallSpeed`    | 20                                                          | m/s。高い所から低い所へ移るときに落ちる速さ                                                    |

### `ALLY_FIRE_TUNE` in src/data/allies.ts（すべて仮）

| 名前          | sniper | scout | 単位・意味                                           |
| ------------- | ------ | ----- | ---------------------------------------------------- |
| `range`       | 85     | 55    | m。1発の届く距離                                     |
| `every`       | 2.4    | 0.8   | s。1発から次までの間隔                               |
| `share`       | 0.35   | 0.08  | 1発が取る、的の最大体力に対する割合                  |
| `tracerSpeed` | 150    | 80    | m/s。曳光の速さ                                      |
| `tracerLines` | 2      | 1     | 本。1発を何本の平行な曳光で描くか                    |
| `tracerGap`   | 0.14   | 0     | m。平行な曳光どうしの間隔                            |
| `flash`       | heavyGun | autocannon | 銃口炎の種類（`GUNFIRE_TUNE.flash` の名前）       |

### `ALLY_FALL` in src/data/allies.ts（仮）

| 名前   | 値  | 単位・意味                         |
| ------ | --- | ---------------------------------- |
| `sec`  | 0.6 | s。倒れてから残骸に替わるまでの秒   |
| `sink` | 0.5 | m。倒れる間に走る姿が沈む量         |

### `ALLY_HP_TUNE` in src/data/allies.ts（仮）

| 名前 | sniper | scout | 単位・意味                                                    |
| ---- | ------ | ----- | ------------------------------------------------------------- |
| 値   | 270    | 210   | 満タンの体力。0 になると倒れる（自機の装甲 200 より上）    |

### `ALLY_HIT_TUNE` in src/data/allies.ts（すべて仮）

| 名前             | 値                                          | 単位・意味                                            |
| ---------------- | ------------------------------------------- | ----------------------------------------------------- |
| `allyShare`      | 0.3                                         | 歩兵へ行かなかった弾のうち、味方機へ向かう割合（0-1） |
| `allyHitChance`  | 0.5                                         | 味方機へ向けた1発が当たる確率（0-1）                  |
| `allyShotDamage` | grunt 7・assault 5・heavy 28・emplacement 5 | 1発が味方機の体力から引く量（敵の種類ごと。歩兵の `shotDamage` と同じ値） |
