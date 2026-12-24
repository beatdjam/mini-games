# 4. タイルの世界（world/tiles.ts）

- 1タイルは `T` = 4m 四方。`grid[k] === 1` が歩ける床、それ以外は壁。`k = j * W + i`
- 座標の変換:
  - `tileCoord(v)` はワールド座標（x か z）のタイル番号（`Math.floor(v / T)`）
  - `tileCenter(i)` はタイル番号（列 i か行 j）の中心のワールド座標（`(i + 0.5) * T`）
  - `inBounds(i, j)` はタイルが `W` × `H` の中か
- 辺の番号は坂の向きと同じ（`SIDE_PX` = 0:+x、`SIDE_NX` = 1:-x、`SIDE_PZ` = 2:+z、`SIDE_NZ` = 3:-z）。`SIDE_STEP[sd]` はその辺の隣へ進む `[di, dj]`、`OPPOSITE_SIDE[sd]` は反対側の辺
- `hgt[k]` は床の高さ。`ramp[k]` が 0〜3 ならその向き（0:+x 1:-x 2:+z 3:-z）へ `RISE` だけ上る坂、-1 は平ら
- `door[k]`・`doorOpen[k]` はドア（4.3）。どちらも任意で、無い地形はドアなしの計算のまま
- `cover[k]` は腰の高さの遮蔽物（高さは `hgt` に入れる。既定は `COVER_H` = 1.2m、高台は `DECK_H` = 2m）
- `hgt` は負でもよい（床より低い所）。移動・見通し・流れ場は高さの差だけで決まるので、そのまま効く
  - `sinkRect` が作る低い床は、縁が `SINK_EDGE` = -0.5、底が `SINK_FLOOR` = -1（段が `STEP` 以下なので、どこからでも降りて登れる。底が高さ0の床と直に隣り合わない）
- **段差の規則**: 足元より `STEP` (0.7m) 以上高いところへは進めない。降りるのは自由
  - 当たり判定は、進む向きの先端（中央と両脇）で見る。段の上から半分はみ出していても、離れる向きには歩ける
  - 着地して段にめり込んだときは押し出す（`depenetrate`）
- `isSolid(i, j)` は壁か、マップの外か、`doorOpen` が `DOOR_PASS` 未満のドア（4.3）。`isFloor(i, j)` は `grid` = 1 のタイル（ドアは開閉に関係なく床）
- `moveCircle(o, dx, dz, r)`: 軸ごとに動かして、壁か段で止まったら true。`o.fy`（足の高さ）が無いものは壁とだけ当たる
- `hasLOS(x0, z0, x1, z1, y0, y1)`: 壁で視線が切れるか。高さを渡すと、間にある高い床や遮蔽物でも切れる
- **経路（フローフィールド）**: `computeFlow(i, j)` で、目標のタイルまでの歩数を全タイルに入れる（段差の規則に従う）。`flowDir(x, z)` は歩数が減る隣への単位ベクトル
- ゲームは地形を生成して `setTileWorld({ W, H, grid, hgt, ramp, cover, flow, flowQ })` で渡す（渡したキーだけ入れ替わる）
- **地形オブジェクト**: `createTileGrid(world)`（`world` は `TileWorld` = `W`, `H`, `grid`, `hgt`, `ramp`, `cover`, `flow`, `flowQ` と、任意の `door`, `doorOpen`）は、その地形を読む関数をまとめた `TileGrid` を返す
  - 地形を何枚持っても互いに影響しない（`computeFlow` が書くのも、そのオブジェクトの `world.flow` だけ）
  - メソッド: `inBounds`, `isSolid`, `isFloor`, `solidAt`, `tileIndex`, `floorY`, `blocked`, `blockedDir`, `depenetrate`, `moveCircle`, `hasLOS`, `walkable`, `edgeH`, `passable`, `computeFlow`, `flowAt`, `flowDir`。意味と計算は上の各項のとおり
  - `world` はコピーせず、そのまま持つ。配列の中身や項目を後から変えると、次の呼び出しから反映される
  - `tileCoord`・`tileCenter`・辺の番号（`SIDE_*`）は地形に依存しないので、オブジェクトには入れない
- **今の地形**: モジュールの関数と変数は、今の地形（`activeTileGrid()` が返すオブジェクト）に対するもの
  - 関数: `inBounds`, `isSolid`, `isFloor`, `solidAt`, `tileIndex`, `floorY`, `blocked`, `blockedDir`, `depenetrate`, `moveCircle`, `hasLOS`, `walkable`, `edgeH`, `passable`, `computeFlow`, `flowAt`, `flowDir`
  - 変数: `W`, `H`, `grid`, `hgt`, `ramp`, `cover`, `flow`
  - `setTileWorld` はこの地形の中身を入れ替え、`W` などもそれに合わせて更新する
  - `door`・`doorOpen`・`doorLock` は、`grid` を渡すといつも一緒に入れ替わる（新しい `grid` は新しいステージなので、渡さなければドアもロックも無しになる）。`grid` を渡さないときは、キーを渡したものだけが入れ替わる（`undefined` を渡すと無しに戻る）
  - この3つは `W` などのような読み取り用の変数を持たないので、`activeTileGrid().world` から読む

## 4.3 ドア（world/tiles.ts, world/doors.ts, world/dungeon.ts, world/tilemap.ts）

近づくと開くドア。プレイヤーも敵も開けられる（`updateDoors` に渡したキャラのだれでも）。

- **持ち方**: ドアのタイルは `grid[k]` = 1 の床のまま
  - `TileWorld` の任意の `door`（Uint8Array。1 = ドア）で印を付け、`doorOpen`（Float32Array。0 = 閉、1 = 全開）で開き具合を持つ
  - 2つは `grid` と同じ大きさで、組で渡す
  - `door` が無い地形は、この章のほかの計算とまったく同じ結果になる
- **当たり判定と見通し**: `doorOpen[k]` が `DOOR_PASS`（0.5）未満のドアは壁と同じ
  - `isSolid`・`solidAt`・`blocked`・`moveCircle`・`hasLOS`、弾と地形の当たり（`projHitsTerrain`）がそう扱う
  - `DOOR_PASS` 以上なら床と同じ
  - ドアのタイルの高さは `hgt` のまま（ふつうは 0）
- **経路と到達チェック**: `computeFlow`・`flowAt`・`flowDir`・`passable` と、`floorReach`・`unreachableFloorTiles` は、ロックされていないドアを開閉に関係なく通れる床として扱う（ロックは下の「ロック」）
  - 敵は近づけば開けられるので、閉じたドアの向こうへも経路が伸びる
  - ドアの上に立っているキャラの `flowAt`・`flowDir` も値が返る
  - `walkable` もドアを床として数える
- `updateDoors(grid, movers, dt, cfg?)`（`doors.ts`）: ゲームが毎フレーム呼ぶ。`movers` は `{ x, z, r }` の並び（配列でも `Set` でもよい）。複数階なら、その階にいるキャラだけを渡す。乱数は使わない
  - ドアのタイルの中心から `sense` m 以内、またはタイルの四角に円（半径 `r`）が重なっているキャラが1人でもいれば、`speed`（毎秒 `doorOpen` がいくら変わるか）で開く
  - だれも近くにいない時間が `closeDelay` 秒を超えたら、同じ速さで閉じる。ドアに重なっているキャラがいる間は「近く」なので閉じない
  - 既定は `DOOR_SENSE_R`（3.5 m）・`DOOR_SPEED`（2.5。全開まで0.4秒）・`DOOR_CLOSE_DELAY`（1.5 秒）。ゲームは `cfg`（`Partial<DoorConfig>`）で1つずつ差し替えられる
  - ドアのタイルの一覧と、ドアごとの「最後に近くにいてからの時間」は、最初の呼び出しで `door` 配列ごとに作って持つ。毎フレーム全タイルは走査しない。あとから同じ配列にドアを足しても反映されないので、ドアの位置を変えるときは新しい配列を渡す（新しいステージ）
  - `dt` が 0 以下のときは何もしない。`door` が無い地形では何もしない。`door` があって `doorOpen` が無いか、大きさが違うと例外
  - 最初の `doorOpen` が 0 より大きいドアは、最初の呼び出しから `closeDelay` 秒たってから閉じ始める
- **ロック**: `lockDoor(world, k, on = true)`（`doors.ts`）で、タイル `k` のドアをロックする（`on` = false で解除）
  - 部屋に閉じ込める、決まった条件まで開けない、などに使う
  - 持ち方は `TileWorld` の任意の `doorLock`（Uint8Array。1 = ロック中）。最初にロックしたときに作る。`doorLock` の無い地形は、ロックの無い地形と同じ計算になる。`isDoorLocked(world, k)` で読める
  - ロック中のドアは、だれが近くにいても開かない。開いていたら `closeDelay` を待たずに `speed` で閉じる。ドアのタイルに重なっているキャラがいる間だけは閉じない（体が壁の中に残らないように）。重なりがなくなると閉じる
  - 経路と到達チェックは、ロック中のドアのタイルへは入れないものとして扱う（`passable(a, b, side)` は `b` がロック中のドアなら false）
    - ドアの向こうへの経路は切れる
    - ドアのタイルに立っているキャラは、外へ出る経路を持つ
    - `isFloor` はロック中も true
  - ロックを変えたあとの経路は、次に `computeFlow`・`floorFlow` を呼んだときから変わる
  - 解除すると、ふつうのドアに戻る。ドアの無いタイルを渡すと例外
  - `setTileWorld` での入れ替わり方は4章の「今の地形」。`tileWorldOf` が作る地形はロック無しで始まる
- ゲームは `doorOpen[k]` を見て、ドアの見た目（スライドなど）を動かす。見た目と当たり判定は `DOOR_PASS` でそろう（半分開くと通れる）
- **固定マップ**: `tileMapFromRows` の凡例に `+`（`Legend.door`）
- **ランダム生成**: `generateDungeon` の `doors: true`（4.1）

## 4.7 壁の向きと外壁（world/walls.ts）

壁のタイルが、まわりの床に対してどう立っているか。壁に何を描くか（窓は外壁だけ、夕日は西を向いた窓だけ、など）をゲームが決めるのに使う。`grid`（1 = 床）だけを読み、乱数は使わない。

- `floorSides(d, k)`: 壁のタイル k から、隣の床のタイルへの向き（`SIDE_STEP` の順）。床から見える面の向き
- `wallSide(d, k, beyond?)`: 床から見える面のどれについても、その床と反対側へマップの端までまっすぐ見て床が無ければ `'outer'`（外壁）
  - `beyond`（タイルごと）で、見た先の扱いを変えられる: 1 は床と同じ（建物のほかの階の床。外壁はもっと外にある）、2 はマップの端と同じ（空に開いた中庭）
  - どの面も、すぐ裏のタイルが床なら `'inner'`（1タイルの厚さの、2つの場所の間の壁）
  - どちらでもない（少し奥に床がある）か、床から見えないなら `null`
- `facesToward(d, k, [dx, dz])`: その向きを見る面があるか（見ている床が反対側 `k - (dx, dz)` にあるか）
- `alongOpen(d, k, beyond)`: 空に開いた中庭（`beyond` が 2）にすぐ接する壁の、壁ぞいの位置（x に沿う壁なら列、z に沿う壁なら行）。接していないか、`beyond` を渡さなければ `null`。壁の内と外で窓の列をそろえるのに使う
- `facadePicture(inside, isWindow, outer, pick)`: 壁の外側の面の絵を、内側の絵 `inside` にそろえて選び、`{ pic, window }` を返す
  - 内側が窓なら外も窓: `outer(inside)` の絵、それが `null` なら `pick(true)` の絵。内側が窓でなければ `pick(false)` の絵
