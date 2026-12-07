# 敵

敵は `src/data/enemies.ts` の表 `ENEMIES`（`Record<EnemyKind, EnemyDef>`）に置く。値はどれも仮。種類は4つ。

- `grunt`（射撃）: 量産機。
- `assault`（突撃）: 速くて柔く、近くまで詰めて撃つ。
- `heavy`（重装）: 遅くて硬く、遠くから間隔の長い重い1発を撃つ。
- `emplacement`（機銃座）: 動かず、機体への向きを扇に掃射する。

## 値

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

- `hp` の内訳: `grunt` 20 は機関砲2発・砲1発、`assault` 20 は機関砲2発、`heavy` 120 は機関砲12発・砲2発、`emplacement` 140 は機関砲14発・砲3発で倒れる。

### 掃射の値（`burst`）

| 名前       | 値   | 単位・意味                       |
| ---------- | ---- | -------------------------------- |
| `shots`    | 6    | 発。1回の掃射の弾数              |
| `arcDeg`   | 36   | 度。機体への向きを回す扇の開き    |
| `interval` | 0.16 | s。1発から次まで                 |
| `rest`     | 2.4  | s。掃射のあとの休み              |

`burst`（`emplacement`）は `shots` 発を `interval` 秒ごとに、機体への向きを `-arcDeg/2` から `+arcDeg/2` まで等分に回して撃ち、`rest` 秒待つ。

### 共通の値

| 名前               | 値   | 単位・意味                                        |
| ------------------ | ---- | ------------------------------------------------- |
| `ENEMY_CHEST`      | 0.7  | 敵が撃つ高さの、高さに対する割合                  |
| `DROP_GRAVITY`     | 20   | m/s²。落ちるときの下向きの加速度                  |
| `DROP_PUSH`        | 10   | m/s。落ちるときに海（+z）へ跳ぶ速さ               |
| `SEPARATION_DIST`  | 2.5  | m。この距離より近い敵から離れる                   |
| `SEPARATION_SPEED` | 3    | m/s。0 の距離のときの離れる速さ                   |
| `CELL`             | 2    | m。敵の道の格子の一辺                            |
| `NAV_MARGIN`       | 0.25 | m。四角からこの距離までを塞ぐ                     |
| `NAV_RADIUS`       | 0.75 | m。道の格子を塞ぐのに使う半径（最大の歩く敵の `radius`） |
| `NAV_GOAL_REACH`   | 5    | 格子。機体の格子が塞がれているとき探す範囲         |
| `NAV_LOOKAHEAD`    | 6    | 格子。歩く先をたどる長さ                          |
| `NAV_SAMPLE`       | 1    | m。直線の判定の間隔                               |
| `NAV_REBUILD_GAP`  | 0.25 | s。歩数の作り直しの最短間隔                       |

## 波ごとの配分

波ごとの配分（`M1_WAVE_ENEMY`。種類は `map.spawns[波]` の順に並べる）:

| 波               | 出る数 | 種類（`map.spawns` の順）                                |
| ---------------- | ------ | -------------------------------------------------------- |
| `b-squad`        | 6      | `heavy`・`assault`・`grunt`・`grunt`・`assault`・`grunt` |
| `b-emplacements` | 6      | `emplacement`×6                                          |
| `depot-guard`    | 4      | `grunt`・`grunt`・`grunt`・`emplacement`                 |
| `seawall-drop`   | 6      | `assault`・`grunt`・`heavy`・`grunt`・`assault`・`grunt` |

- M1 の台本（`M1.waves`）が出す波は `b-squad`・`b-emplacements`・`depot-guard` と、敵の居ない砲撃だけの波 `shelling`。敵の数は表のとおり。
- `seawall-drop` は表と `M1B_HAND` の `spawns` に場所が無く、どの cue も出さない（防波堤の上から降りる仕組みの例として表に残す）。
- 守備の2波 `line1-hold`・`pillbox-hold` が `beach` cue で5体ずつ出る（下の「守備」）。

### 機銃座の配置（SB-1975）

- `b-emplacements` は `beach` cue（導入が終わる時）が `dormant` で6基とも置き、`ashore`（機体が艇を降りた）で一番手前の1基（`b-emplacements-1`、x −30・z 147）だけを `wake` し、`pillboxes` cue（B に入る）で残りを `wake` する。
- 置かれた時から見えていて撃って壊せるが、起きるまで `notice` では起きず撃たない。
- 最初の掃射は起きてから `fireInterval`（`burst.rest` と同じ値）を待ってからで、撃つのは射程の中に機体がいて線が通る基だけ。
- 前の線のハリネズミが間にある基は機体が近づくまで撃たない。

## 動き

- 動きは `stepEnemy`（`src/logic/enemies.ts`）が決める。
- `EnemyState` は `id`・`wave`・`kind`・`x`・`z`・`y`・`vy`・`yaw`・`hp`・`awake`・`dormant`・`wait`・`burstLeft`・`fallback`・`fallbackHold`・`post`・`fallbackPost`・`holdOut`・`holdLeft`。

### 出る

- 台本の `spawn` で、波の名前が `M1_WAVE_ENEMY`（`src/data/enemies.ts`。波の名前ごとに `map.spawns[波]` の場所の順に並べた種類の配列）にあれば、i 番目の場所に i 番目の種類の敵を1体ずつ出す（`spawnWave` in `src/logic/game.ts`）。
- 配列の長さが `map.spawns[波]` の場所の数と違う波は出さない。
- 高さ `y` は `M1_WAVE_DROP`（`src/data/enemies.ts`。`seawall-drop` が防波堤の高さ `PROP_SIZE.seawall.h` = 6m。表に無い波は地面の 0）。
- id は `<波>-<番号>`（番号は1から）。場所が無ければ出さない。
- `spawn` に `dormant: true` を付けると眠ったまま置き、台本の `wake` まで `notice` では起きない。
- `beach-mortar`（迫撃砲）と `battery`（ボス）は表に入れず、出さない。
- 出たとき出来事 `spawned`（`wave`・`count`）を残す。

### 起こす

- 台本の `wake` は、波の名前なら生きているその波の敵を全部、敵の id ならその1体を起こす（`wakeEnemies` in `src/logic/game.ts`）。
- 倒れている敵は起こさない。起きた敵は `dormant` を下ろす。

### 寝る

- 起きる前は動かず撃たない。
- 機体が地面での距離で `notice` に入ると起き、一度起きたら寝ない。
- `dormant` の敵は `notice` に入っても起きず、`wake` だけが起こす。

### 降りる

- `y` が 0 より大きい敵（表では `seawall-drop`。M1 の台本は今出さない）は、起きる前でも落ちる（`fall` in `src/logic/enemies.ts`）。
- 毎フレーム `vy` を `DROP_GRAVITY` で下へ増やして `y` を動かし、同時に海（+z）へ `DROP_PUSH` で跳ぶ（防波堤の海側の面 z −65 から離れて降りるため）。
- 落ちている間は壁を無視し、撃たず、歩かない。
- `y` が 0 以下になったら地面に着き、`pushOutCircle` で壁の外へ押し出す。
- `enemyBox` の y は足元 `y` から `y` + `height`（機体の弾は落ちている敵にも当たる）。`src/view/enemies.ts` は `y` の分だけ上に描く。

### 歩く

- 起きると機体へ向く（`yaw`）。
- `static: true` の種類（機銃座）は歩かず、落ちず、押されない。それでも向きと撃つ判定は同じ。
- 止まる距離 `stopDist` は種類ごとに違う。
- `stopDist` の外では歩き、`stopDist` の中でも機体への線（撃つときと同じ判定）が通らない間は歩き続ける。線が通っていて `stopDist` 以内なら止まって撃つ。線が通って `stopDist` の外なら、`stopDist` を越えて進まない。
- 歩く先は `navTarget`（下の「敵の道」）が返す点で、道が引けないときは機体そのもの。
- 1フレームの歩幅は `speed` × dt で、歩く先を越えない。
- 物の四角（`game.rects`）からは `pushOutCircle` で押し出されるので、壁に当たると壁に沿って滑る。
- マップの範囲（`bounds`）の中に `radius` 分だけ入った所から出ない。

## 守備（SB-2015）

### 持ち場

- `line1-hold`・`pillbox-hold` の敵は `post`（`DEFENDER_POSTS` in `src/data/defenders.ts` の添字）を持ち、`stepHolder` が動かす。
- 持ち場は隠れる点と身を出す点の2つで、`holdLeft` の間ずっと隠れ、`DEFENDER_TUNE.peekSec` の間だけ身を出し、線が通れば `DEFENDER_TUNE.fireInterval` ごとに1発撃つ。
- 歩く敵のように機体へ寄らず、`notice` でも持ち場を離れない（`keepApart` も呼ばないので、持ち場から押されない）。
- 身を出している間だけ撃ち、隠れている間は撃たない。
- `awake` は `notice` で立つが、立たなくても持ち場から動かない。

| 名前（`DEFENDER_TUNE`） | 値  | 単位・意味                          |
| ----------------------- | --- | ----------------------------------- |
| `hideSec`               | 2.6 | s。持ち場で隠れている長さ           |
| `peekSec`               | 3   | s。身を出している長さ               |
| `stepSpeed`             | 4.5 | m/s。隠れる点と身を出す点を行き来する速さ |
| `arrive`                | 0.5 | m。持ち場の点に着いたと見る距離     |
| `firstWait`             | 1.2 | s。身を出してから最初の1発まで      |
| `fireInterval`          | 2.8 | s。身を出している間の1発から次まで  |

### 崩れる

- 節目の `payoff` が `applyPayoff` から `routeDefenders` を呼ぶ。
- `breach` は `line1` の持ち場を、`bunker1` は `firstRout` の付いた（トーチカ1基目の周りの）`pillbox` の持ち場を、`bunker` は残りの `pillbox` の持ち場を、`post.next` の点へ走らせる（`fallback` と `fallbackPost`）。
- 走る間は機体に背を向け、撃たない（歩く敵の `fallback` と同じ `stepEnemy` の道）。
- 持ち場の敵の走りは `run` で、自分の線のハリネズミには押し出されず（敵の通る切れ目を使う扱い）、マップの外にだけ出ない。
- 着くと `holdAt` がその点の持ち場に変え、隠れる/身を出すをやり直す。`next` が null の最後の線はそこで持ち続ける。

## 離れる

- 生きていて地面にいる他の敵が `SEPARATION_DIST` より近いと、その敵から遠ざかる向きに、近いほど強く押される（0 の距離で `SEPARATION_SPEED`、`SEPARATION_DIST` で 0）。
- 歩いていても止まっていても押される。全く同じ所の2体は id の順で左右に分かれる。
- 押したあとも壁の外へ押し出す（`keepApart` in `src/logic/enemies.ts`）。
- 機銃座は押されず、ほかの敵を押しもしない。

## 撃つ（SB-2308）

- 機体が `fireRange` の中にいて、胸（高さの `ENEMY_CHEST`）から機体の胸への線が物の箱（`game.propBoxes`）と壊れていない目標の箱に遮られないとき、`wait` が 0 になるたびに1発撃ち、`wait` を `fireInterval` に戻す。
- この判定はそのフレームの歩く前の位置で1回だけ行い、止まるかどうかの判定と撃つ判定に使う。
- 起きた直後は `fireInterval` 待ってから。向きは `spreadDir(…, spread, stream('enemies'))` で散らす。
- 自機への線が通らないときも、`fireRange` の中で `pickAlly`（`src/logic/allyHit.ts`）が選ぶ、物と目標の箱に遮られていない一番近い立っている味方機がいれば、`wait` が 0 になるたびにその味方機を撃つ。
- 歩く先は今までどおり自機で、狙いだけが味方機へ向く。
- 味方機への弾は自機への弾にせず、`allyHit.ts` の `allyHitChance` と `allyShotDamage` で当たりと体力を決める（自機への線が通るときは今までどおりで、歩兵・味方機への振り分けもそのまま）。
- 味方機もいなければ撃たずに待つ（歩き続けて線の通る所を探す）。
- `burst` を持つ種類（機銃座）は今までどおり自機への線が通るときだけ掃射する。
- 持ち場の守り（`stepHolder`）も同じで、身を出している間に自機への線が通らなければ味方機を狙う。

## 掃射

- `burst` を持つ種類（機銃座）は、`wait` が 0 になるたびに `burstLeft` を1減らし、`index = shots - burstLeft - 1` から `-arcDeg/2 + arcDeg × index / (shots - 1)` 度だけ機体への水平の向きを回して撃つ（`spread` の散らしはその上に重ねる）。
- 1発ごとに `wait` を `burst.interval` にし、最後の1発のあと `burstLeft` を `shots` に戻して `wait` を `burst.rest` にする。
- 掃射の途中で線が通らなくなったら、その掃射をやめて `burstLeft` を `shots` に戻し、`burst.rest` 待つ（`stepPillbox` と同じ考え）。
- 乱数は `stream('emplacements')` から引き、歩く敵の `enemies` の列を動かさない。
- `burst` を持たない種類は1発ずつ撃つ。

## 敵の道

- 壁を回り込む道を、`CELL` 四方の格子と機体までの歩数で引く（`src/logic/nav.ts`。何も import しない純粋なファイルで、検査の格子と同じ考え方）。

### 格子（`buildNavGrid`）

- マップの範囲を `CELL` 四方に切り、中心が `game.rects` のどの四角からも「半径 + `NAV_MARGIN`」より近い格子を塞ぐ。
- 半径は歩く敵の種類のうち最大の `radius`（`NAV_RADIUS` in `src/logic/game.ts` で、塞ぐ距離は検査の機体と同じ 1m。動かない機銃座は入らない）。
- 階段・坂・目標の四角も敵には壁（敵は登らないため）。
- 壊した物は `game.rects` から抜けるので、`rectCount` が変わったら格子を作り直す。
- 目標は `game.rects` から抜けないので、壊れたときに `game.nav.grid` を捨て、次の歩く敵のフレームで作り直す（`damageTarget` in `src/logic/game.ts`）。

### 歩数（`buildNavField`）

- 機体のいる格子（塞がれていれば `NAV_GOAL_REACH` 格子以内でいちばん近い空き）を 0 として、4方向の幅優先で各格子の歩数を数える。
- たどり着けない格子は `FAR`（65535）。

### 歩く先（`navTarget`）

- 敵から機体への直線が塞がれた格子を通らなければ機体そのもの。
- 通るなら、敵のいる格子から歩数の少ない隣（8方向。斜めは両側が空いているときだけ。同じ歩数なら機体に近いほう）を `NAV_LOOKAHEAD` 格子まで先へたどり、敵から直線で行ける最も遠い格子の中心を返す（角でだけ曲がる）。
- 敵が壁沿いで塞がれた格子の中にいるときは、まわりでいちばん歩数の少ない格子から始める。
- 機体が囲われていて歩数がつかないときは null（まっすぐ歩く）。
- 直線の判定は `NAV_SAMPLE` ごとの点で、始まりの格子は数えない。

### 作り直し（`stepNav`）

- `game.nav`（`NavState`）が持つ。生きていて `speed > 0` の敵がいるフレームだけ呼ぶ（機銃座だけが残ったら作らない）。
- 格子は最初と `rectCount` が変わったとき、歩数は格子を作ったときと、機体が別の格子に移ったとき（前の作り直しから `NAV_REBUILD_GAP` 以上たっていれば）に作り直す。
- M1 の手書きマップ（四角 603 個）で、歩数の作り直しは1回 約 0.3 ms、格子は約 3 ms（壊せる物が壊れたときだけ）。

### 保存

- `nav` は四角から作り直せるので、チェックポイント（`snapshotOf`・`GameSnapshot`）にも中断（`suspendOf`・`SuspendedGame`）にも入れず、戻したときは `newNav()`。

## 倒れる

- 体力 0 の敵は `game.enemies` に残るが、動かず、撃たず、弾も当たらない。FCS の対象にもならない。
- 出来事 `enemyDown`（`id`・`x`・`y`・`z`）を出し、`y` は倒れた所の面の高さ（`blastFaceHeight`）と敵の足元の高いほう（落ちている途中なら足元）。
- 爆発はその高さに `BLAST_LIFT.small` を足した所に出る。

## 波の終わり

- 波の敵が全部倒れると、`checkWaves` が台本に `cleared`（`wave`）を渡す。台本が覚えるので1回だけ。敵を出さなかった波には渡さない。

## 見つける

- 生きている敵も `fcsTargets` に入る。`aimTarget` は目標か敵の id。
- 胸から相手の箱の中心への線が、物の箱か壊れていない目標の箱（相手自身の箱は除く）に先に当たる相手は、生きていても `fcsTargets` で生きていない扱いにする（トーチカの陰の敵にソフトロックとロック枠が寄らないため。`inSight` in `src/logic/game.ts`）。

## 見た目

- `src/view/enemies.ts` が種類ごとの `InstancedMesh`（名前 `sb-enemy-<kind>`、最大 256 体）で描く。
- 歩兵は `src/view/mechProtoBake.ts` の `bakeProtoMech` が `src/data/enemyLooks.ts` の `ENEMY_KITS` のキットを立ち姿で焼いた形で、近距離用（`sb-enemy-<kind>`）と簡易用（`sb-enemy-<kind>-far`）の2つを作る。1体は塗装と発光の2グループなので2ドロー。
- 兵は `ENEMY_DETAIL_DISTANCE`（grunt 45m・assault 40m・heavy 55m）の境目を ±3m の幅で切り替えるので、境目を行き来しても形がちらつかない。
- 簡易形は板を面取りの無い箱にし、丸の分割を減らし、ピストンとボルトを省いた形（1体 2,500 三角形以下）で、頭の3つ目・肩のポッド・武器の輪郭は残す。
- カメラの後ろと霧（`MAP_FOG.far`）の外の兵はインスタンスに書かないので、描く数と三角形に入らない。
- 形で役割が分かる: 射撃（`grunt`）は小柄で3つ目と小銃、突撃（`assault`）は両肩の4連ポッドとガトリング、重装（`heavy`）は広い胸と左肩の6連ポッド・小銃。
- 機銃座（`emplacement`）は砂袋・銃・盾・射手の部品で描く（6章「敵」の上の節）。
- 色は `PROTO_PALETTES.enemy`（暗い灰＋赤）を形に焼き、倒れた敵は高さを `DOWN_SCALE_Y` 倍にして `ENEMY_DOWN_TINT` を掛ける。
- 持ち場で隠れている敵は高さを 0.55 倍にして、遮蔽の陰にしゃがんだ姿で描く（身を出すと元の高さ）。
- HUD の敵の名前は `target.<kind>`、レーダーの印は赤い点。
- 弾の線は機体のものと敵のもので別々に `MAX_BULLET_LINES` = 96 本までで、6基が同時に掃射しても1基6発（36本）なので足りる（`test/integration/enemies.test.ts` が開放された野原で測る）。

### 歩く・撃つ・倒れる

- 歩兵の体の動きは `src/view/enemyMotion.ts` が作り、`src/view/enemies.ts` がインスタンスの行列に書く（SB-2416）。歩く・撃つ・倒れるの値は `src/data/enemyLooks.ts` の `ENEMY_GAIT`・`ENEMY_RECOIL`・`ENEMY_FALL` に置く。
- 歩く敵は、前のフレームからの位置の差で速さを出し、速さに比例した歩調で体を上下させ、左右に傾ける。位相は敵の id から決めて、群れがそろって揺れないようにする。
- 突撃は歩く間、前へ `lean` 傾く。重装は歩調が遅く、上下が大きい。
- 撃ったフレーム（`wait` が戻ったフレーム）から `ENEMY_RECOIL.sec` の間、後ろへ `pitch` 傾き、高さを `drop` だけ沈める。重装はより大きく長い。
- 体力が 0 になった敵は、`ENEMY_FALL.sec` かけて自機から離れる向きへ倒れ、高さを ease-in で `DOWN_SCALE_Y` 倍まで落とす。傾きは `ENEMY_FALL.pitch` まで増え、倒れたあとも傾いたまま残る（高さ `DOWN_SCALE_Y` 倍、色 `ENEMY_DOWN_TINT`）。
- 当たりの箱は傾きや揺れに関係なく今のまま。

| 名前                 | grunt | assault | heavy | 単位・意味                               |
| -------------------- | ----- | ------- | ----- | ---------------------------------------- |
| `ENEMY_GAIT.bob`     | 0.05  | 0.07    | 0.11  | m。歩く間に体が上がる高さ（仮）          |
| `ENEMY_GAIT.sway`    | 0.03  | 0.05    | 0.04  | rad。歩く間の左右の傾き（仮）            |
| `ENEMY_GAIT.stride`  | 2.8   | 3.2     | 4.6   | m。歩調1周期で進む地面（仮）             |
| `ENEMY_GAIT.lean`    | 0     | 0.12    | 0     | rad。歩く間の前への傾き（仮）            |
| `ENEMY_RECOIL.sec`   | 0.15  | 0.15    | 0.3   | s。撃ったあとの反動の長さ（仮）          |
| `ENEMY_RECOIL.pitch` | 0.1   | 0.12    | 0.22  | rad。撃ったあとに後ろへ傾く大きさ（仮）  |
| `ENEMY_RECOIL.drop`  | 0.03  | 0.04    | 0.07  | 高さの割合。撃ったあとに沈む大きさ（仮） |

| 名前               | 値   | 単位・意味                                   |
| ------------------ | ---- | -------------------------------------------- |
| `ENEMY_FALL.sec`   | 0.45 | s。倒れ込みにかける時間（仮）                |
| `ENEMY_FALL.pitch` | 0.55 | rad。倒れて自機と反対へ傾く大きさ。倒れたあともこの傾きのまま（仮） |
| `DOWN_SCALE_Y`     | 0.35 | 倒れた敵の高さの割合                         |

- 動きの計算は `test/unit/enemyMotion.test.ts` が、描画を通さずに時刻と速さから確かめる。

## 保存

- 敵は `kind` の文字列ごと保存するので、種類を増やしても読める。
- 機銃座の `burstLeft`（掃射の残り）は `EnemyState` の項目なのでチェックポイントと中断に入る（版は5章のとおり上げる）。
- 持ち場の `post`・走る先 `fallbackPost`・隠れ/身を出す残りも `EnemyState` の項目なので同じに入り、`SUSPEND_VERSION`（`src/logic/suspend.ts`）を上げる（5章）。
- 野1の死守の `lastStand` は `GameModel` の項目なので同じに入り、`SUSPEND_VERSION` を上げる。
