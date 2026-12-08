# 湧き続け（SB-2230）

区画を確保するまで、その区画の奥から歩兵型の敵（`grunt`）を1体ずつ湧かせ続ける。状態は `GameModel.trickle`（次の敵までの秒 `t` と、区画ごとに出した数 `spent`。区画を回さない広場は null）で、定義は `TRICKLE_TUNE`・`TRICKLE_WAVE` in src/data/trickle.ts、判定は `src/logic/trickle.ts` の純粋な関数（`newTrickle`・`frontSector`・`stepTrickle`）。

`game.ts` の `stepBattleLayer` が `stepSectors` のあとに `stepTrickle` を回し、返った場所に `newEnemy('trickle-<通し番号>', 'trickle', 'grunt', x, z, y)` を作り（壁の上なら `perchT = WALL_SPAWN_TUNE.perchSec`）、`awake` にして `game.enemies` に足す。波の名前 `trickle` はミッションの波に無いので、台本の `cleared` は待たない。

引いた点の `z` が `自機の z - SPAWN_AHEAD_TUNE.minAhead` より海側なら（湧き位置の矩形の点は、自機がその点より陸側に出たときだけ）、捨てずに自機の前の帯へ移す。帯の点（移した点も）が要塞の壁を挟んで自機の反対側か、要塞の両脇（壁の間の z で、中庭の幅 `yardW` の外）なら使わず、次の点を試す。

戦線の区画は `frontSector` が `phase` の手前から最初の `idle` か `advancing` の区画とする（`secured`・`counter`・`stable` は戦線にしない）。全部が確保済みなら湧かせない。予算は `M1_SECTORS[].budget` から引き、確保するとその区画の予算は使わなくなる（早く押して確保すれば、湧き切る前に止まる）。

湧く条件はすべて満たすとき。

1. `sectors` があり、カットシーン中でなく、`downed` でなく、クリア後でない（`game.ts` が `paused` にして渡す）。
2. 戦線の区画の `spent` が `budget` 未満。
3. 生きている歩兵型（`hp > 0`・`dormant` でない・`emplacement` と `warden` 以外。台本の敵も数える）が `maxAlive` 未満。
4. 戦線の区画が `idle` のときは、その区画（`landZ`〜`seaZ + seaMargin`）に `trickle` 以外の生きた敵か、`goalsStanding` で区画の `goals` が立っている（`pillboxes` はトーチカ、`gate` は機関砲、`yard` は旗 `yard-3-clear`、`plug` は `wardenDown`、`magazine` は主砲2門。残りが0になったら新しく湧かない。`advancing` のときはこの条件を外す）。
5. 次の敵までの秒 `t` が 0 以下。

湧いたら `t` を `intervalMin`〜`intervalMax` の乱数にし、位置が見つからなければ予算を使わずに `retryT` 後へ回す。

湧く位置は、区画に `spawn`（矩形の並び）があれば、そのどれか1つを面積の比で選び、その中の x と z を一様に引く（乱数の順は矩形の選択、x、z。`spawnInZones` in src/logic/trickle.ts）。

矩形が `y` を持つ（海側の壁の上）なら、その高さも一緒に返す。無ければ z は戦線の区画の `landZ` から `spawnBack`〜`spawnBack + spawnDepth` 内陸（`z = landZ - spawnBack - rand(0, spawnDepth)`）、x は `-spawnSpread`〜`+spawnSpread`（乱数の順は z、x）。

位置の条件は次の4つ。

1. 見下ろしのカメラの視野の外。
2. 自機から `minDist` 以上。
3. `game.rects` のどの矩形からも `ENEMIES.grunt.radius` より遠い。
4. マップの `bounds` の内側（`radius` ぶん内側）。

ただし `y` のある矩形の点は壁の上に立つのが目的なので 1・3 を行わず（その壁自身の上でもよい）、2 は `minDist` の代わりに `WALL_SPAWN_TUNE.minMechDist` で見て、4 も見る。最大 `tries` 回引き直し、見つからなければその回は湧かせない。乱数は `stream('trickle')`。

視野の外にする理由は、敵が画面の中で突然現れるのを避けるため。ただし `y` のある矩形（海側の壁の上）は、門の前で戦う自機の視野にほぼ必ず入るので、視野の中でも湧いてよい。

壁の上に現れた敵は `EnemyState.perchT`（`WALL_SPAWN_TUNE.perchSec`）の間そこに立って歩かず撃たず、そのあと `fall` で海（+z）へ飛び降り、壁の海側の地面に着地する（`settle`）。`fortress-drop` の波はこの待ちを持たない。

視野は engine の `world/viewGround.ts` の `viewGround(feet, QUARTER_TUNE, viewAspect, viewMargin)` が、engine の `render/quarterCamera.ts` の `quarterPose`・`groundPoint` と同じ式（three を使わない）で、自機の足元の水平面に画面の四隅（ndc の (-1,1)・(1,1)・(1,-1)・(-1,-1)）を当てて四角形にする。四隅のどれかが地平線より上なら、その向きの `FAR_LIMIT`（400m）で打ち切る。`viewMargin` は四角形の各辺を外向きに広げる余白（カメラの遅れと地面の高さの差を受ける）。

標準の縦横比 16/9・余白0で、自機を原点にした四隅は (-75.6, 8.4)・(8.4, -75.6)・(24.5, -7.9)・(-7.9, 24.5)（21/9 では (-88.7, 21.5)・(21.5, -88.7)・(29.6, -12.9)・(-12.9, 29.6)）。`insideQuad` が四角形の内側かを返す。

倒れた `trickle` の敵は、`EnemyState.fallenT`（倒れてからの秒）が `TRICKLE_TUNE.fallenKeep` たった所で `game.enemies` から取り除く（台本の敵は残す）。`checkWaves` の `cleared` はミッションに無い波を捨て、レーダーは生きている敵だけを出すので、取り除いても見え方は変わらない。

値は `TRICKLE_TUNE`（すべて仮）。

| 名前 | 値 | 単位・意味 |
| ---- | -- | ---------- |
| `kind` | `grunt` | 湧かせる敵の種類 |
| `intervalMin` | 0.35 | 秒。次の敵までの間隔の下限 |
| `intervalMax` | 0.6 | 秒。次の敵までの間隔の上限 |
| `maxAlive` | 35 | 体。生きている歩兵型の上限（台本の敵も数える） |
| `minDist` | 40 | m。自機からこれ以上離して出す（スパイクの 170px を 0.2375m/px で読み替えた値） |
| `spawnBack` | 12 | m。湧く帯の始まり（`landZ` から内陸） |
| `spawnDepth` | 60 | m。湧く帯の奥行き |
| `spawnSpread` | 60 | m。湧く帯の x の広がりの半分 |
| `tries` | 8 | 回。位置を引き直す回数 |
| `retryT` | 0.5 | 秒。位置が見つからないときの待ち |
| `viewAspect` | 16/9 | 視野の四角形を出す縦横比 |
| `viewMargin` | 8 | m。視野の外の余白 |
| `fallenKeep` | 10 | 秒。倒れた敵を並びに残す秒 |

区画ごとの湧き位置 `M1_SECTORS[].spawn` は、`cband`・`gate` とも海側の壁の上（`y` は `FORTRESS_TUNE.wallH` 12m、z は壁の中心 `FORTRESS_TUNE.seaWallZ` -71 から陸へ `WALL_SPAWN_TUNE.wallZInset` 1.5m、奥行き `depth` 1m）の3つの矩形 x -33〜-9・29〜33・8〜10（門 x -6〜6 と機関砲の巣の箱 x 12〜28 を避ける）、`yard` の中庭の内側 x -26〜26・z -120〜-76（地面）。

ほかの区画（`beach`・`line1`・`line2`・`pillboxes`・`plug`・`field1`・`field2`・`magazine`）は既定の帯（`spawnBack`・`spawnDepth`・`spawnSpread`）を使う（`plug` は予算0で湧かない）。

自機の背中側に出る点の前への移し方は `SPAWN_AHEAD_TUNE.minAhead` で決め、引いた点の `z` が `自機の z - minAhead` より海側なら、`z` は `自機の z - minAhead` から `spawnDepth` だけ陸側まで、`x` は `±spawnSpread` の乱数、`y` は無し（地面）に置き直す（反撃も同じ `minAhead` を使う）。

値は `WALL_SPAWN_TUNE`（src/data/sectors.ts。すべて仮）と `SPAWN_AHEAD_TUNE`（src/data/trickle.ts。仮）。

| 名前 | 値 | 単位・意味 |
| ---- | -- | ---------- |
| `wallZInset` | 1.5 | m。壁の中心から陸へずらす距離 |
| `depth` | 1 | m。矩形の奥行き |
| `perchSec` | 0.6 | 秒。現れてから飛び降りるまで壁の上で止まる時間 |
| `minMechDist` | 12 | m。壁の上の点を自機の真上に出さないための最短距離 |
| `minAhead` | 10 | m。自機の背中側の点を前へ移す線 |
| `wallClear` | 2 | m。壁の手前に出し直す点を壁の面から離す距離 |
