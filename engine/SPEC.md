# engine 仕様

ゲームをまたいで使うコアの仕様。ファイルと関数の一覧は [README.md](README.md)、考え方と構造の図は [ARCHITECTURE.md](ARCHITECTURE.md)。

## 1. 基本

- 開発・ビルド・テストのコマンドはリポジトリの README「開発」、型や名前の付け方は STYLE.md
- engine が外に見せる型（設定オブジェクト・システム・world のオブジェクト・言語ファイルの形など）は、持ち主のモジュールから export する。ブラウザ固有の古い API の型は `engine/src/vendor.d.ts`
- **engine はゲームを import しない**。ゲームの状態や操作は、設定オブジェクト（`LOOP`, `INPUT`, `TOUCH_LAYOUT`, `MUSIC`）、登録用の関数（`setI18nHook`, `addSystem`, `spawn`）、ゲームが中身を入れる器（`SFX`, `MUSIC_STYLES`, `LAYER_MIX`）で受け取る
- 他のモジュールの変数には代入できないので、ゲームや engine の状態を外から変えるときは、持ち主のモジュールの関数（`setTileWorld`, `setVolumes` など）を呼ぶ
- モジュールの読み込み時は、宣言だけにする。要素の取得とイベントの登録は入口（`games/<id>/src/main.ts`）の初期化関数（`initRender`・`initInput`・`initTouchLayout`）から行い、ほかのモジュールの値を使う起動処理は、入口が全部を読み込んだあとに呼ぶ（import が循環していると、読み込みの順番は保証されないため）
- engine が前提にする HTML の要素（`<canvas id="gl">`, `#touch` など）は README の表に書く

## 2. ループ・モード・システム（core/loop.ts）

- engine が `requestAnimationFrame` を持ち、毎フレーム「システムを順に実行 → `renderer.render(scene, camera)` → 手に持つ銃の描画」を行う。dt は `LOOP.maxDt`（0.05秒）で頭打ち
- **モード**: ゲームは `LOOP.mode = () => 今のモード名` を渡す。フレームの頭で1回だけ読むので、フレームの途中でモードが変わっても、そのフレームの残りは元のモードのまま進む
- **システム**: `addSystem({ name, order, modes, update })`
  - `order` の小さい順に実行する
  - `modes` に今のモードが含まれるものだけ動く（省略すると全モード）
  - 戻り値のシステムの `modes` や `enabled` はあとから変えられる
- `stopFrame()` を呼ぶと、そのフレームの残りのシステムを飛ばす（次の区画に移った直後など）
- `runSystems(dt, mode)` で1ステップを手で進められる（テスト用）

## 3. 振る舞いを持つオブジェクト（core/world.ts）

- `spawn(obj)` で登録したオブジェクトは、毎フレーム `obj.update(dt)` が呼ばれる（Unity の MonoBehaviour に近い）
- 登録順に呼ぶ。更新の途中で `spawn` されたものも、同じフレームのうちに呼ばれる
- `obj.dead = true` にすると、そのグループの更新が終わったところでリストから外れる。そのとき `obj.onRemove()` があれば呼び、`obj.mesh` が画面に残っていれば破棄する
- `obj.tag` でまとめる。`query(tag)` で生きているものを取り出し、`clearWorld(tag)` でまとめて消す（タグなしは全部）
- **グループ**: `worldGroup(tag, order)` で、そのタグのオブジェクトを別のリストとシステムに分けて、更新の順番を決められる
  - それ以外のタグは順番30の既定のグループに入る
  - グループのリストは作り直さず同じ配列を使い続けるので、ゲーム側で参照を持っていてよい
- 各グループのシステムは `group.system`（既定は `WORLD.system`）。動くモードは `.modes` で指定する

## 4. タイルの世界（world/tiles.ts）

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
- `isSolid(i, j)` は壁か、マップの外か、開ききっていないドア。`isFloor(i, j)` は `grid` = 1 のタイル（ドアは開閉に関係なく床）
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
  - `door`・`doorOpen` は、キーを渡したときだけ入れ替わる（`undefined` を渡すとドアなしに戻る）。この2つは `W` などのような読み取り用の変数を持たないので、`activeTileGrid().world` から読む

### 4.1 ダンジョンの生成と固定マップ（world/dungeon.ts, world/tilemap.ts）

- `generateDungeon(opts, rng)` は、次の順に作る
  1. 部屋を置く
  2. 近い順に通路でつなぐ（部屋が5つより多ければ輪になる通路を1本足す）
  3. 部屋ごとに高台か柱と瓦礫
  4. 橋
  - 乱数はこの順に `rng` から引くので、同じシードなら同じ結果になる（順番を変えると地形が変わる）
- 返す `maps`（`TileMaps`: `grid`, `hgt`, `ramp`, `cover`, `roomOf`。ドアのあるときだけ `door`, `doorOpen`）は上の章の配列と同じ決まりで、`setTileWorld` に渡せる
  - `rooms` は部屋の長方形（`plat` は高台のある部屋）
- `tileWorldOf(data)` は、生成した（または `tileMapFromRows` の）マップから `TileWorld` を作る
  - 配列はコピーせずそのまま使い、`flow`・`flowQ` は新しく作る
  - ドアのあるマップなら `door`・`doorOpen` も入れる
  - `setTileWorld` にも `createFloors` にも渡せる
- 高台は大きい部屋（6タイル四方以上）の内側だけで、外周は地面のまま残る
- 橋は両側が壁の直線通路（5タイル以上）が、両端に坂の付いた高い通路になる
- 瓦礫は部屋の中央・坂・高台・ほかの瓦礫の隣には置かない
- `sinkRect(maps, w, room, skip?, coverH?)`: 部屋の壁から1マス内側の長方形を床より低くする
  - 外周1マスが `SINK_EDGE`、その内側が `SINK_FLOOR`（内側が取れなければ全部 `SINK_EDGE`）
  - 底のマスは、角も含めて下げていないマスと隣り合わない
  - 下げるのは平らな床と遮蔽物（遮蔽物は底からの高さを保つ）だけで、ドア・坂・高台と `skip` が true を返すマスは下げない
  - 下げたマスの配列を返す。乱数は使わない
- `addPlatform`, `addRubble`, `addBridges` は単体でも使える。`generateArena` は柱の位置を渡す開けた四角いアリーナ
- **出入口のドア**: オプションの `doors: true` で、`addDoorways` が部屋の出入口にドアを置く
  - 出入口は「部屋の外側の通路のタイルで、部屋のタイルに接していて、その向きの反対側が床、両脇が壁」のタイル
  - 幅2の通路には、並んだ2タイルの両方に置く（片側が壁、もう片側が同じ条件のタイルで、その向こうが壁）
  - 幅3以上のところや、部屋を出てすぐ曲がるところには置かない
  - 乱数は引かず、ドア以外の地形も乱数の消費も `doors` なしと同じ（橋だけは、ドアのタイルを避けて選ぶ）
  - ドアは閉じた状態（`doorOpen` = 0）で、床のまま（`grid` = 1）なので、全部の床へ行けることは変わらない
  - `doors` を指定しないと `door`・`doorOpen` は作らない
- **ホール**（入口が1つだけの部屋）: オプションの `hall: { w, h }` で、その大きさの部屋を1つ足す。ボス部屋のように、ゲームが閉め切る部屋に使う
  - 置く場所は最初に乱数で決める（x、y の順に2つ）。マップの端から3タイル以上離す（`HALL_GAP`）。ほかの部屋はホールから3タイル以上離して置く
  - ほかの部屋どうしの通路は、ホールとその周りの壁1タイルに触れない。L字の通路が触れるときは逆向きのL字にし、両方触れるときはホールを避けるいちばん短い経路にする（乱数は、触れないときと同じく1つ引く）
  - 入口は1つ。いちばん近い部屋を向いた辺の中央のすぐ外にドアを置き、そこからその部屋の中央へ幅1の通路を引く（乱数なし）。このドアは `doors` の指定に関係なく置く
  - ホールには高台・柱・瓦礫を置かない。中は全部平らな床
  - 返り値の `rooms` の最後がホールで、`hall` に `{ room, door }`（`rooms` の番号と、ドアのタイル）が入る
  - `hall` を指定しないときは、マップも乱数の消費も指定の無いときと同じ。ホールがマップに入らないとき、ほかの部屋を1つも置けなかったときは例外
- `tileMapFromRows(rows, legend?, rooms?)` は文字の行から同じ形のマップを作る（凡例は README の表）
  - 手で描いたステージと、地形が決まっていてほしいテストに使う
  - ドアは `+`（凡例の `door`。`door`・`doorOpen` は、ドアの文字がある行があるときだけ作る）

### 4.2 複数階（world/floors.ts）

部屋が縦に重なるマップのための入れ物と、階をまたいだ到達チェック。階ごとの地形は `createTileGrid` で作る `TileGrid`（4章）で、互いに影響しない。

- `Floors` は `grids`（階ごとの `TileGrid`）、`baseY`（各階の床の基準の高さ。ワールド座標、m）、`links`（リンク）を持つ
  - `createFloors(worlds, baseY, links)` が作り、`worlds` はコピーせず持つ
  - `links` と `baseY` は作ったときの内容で固定する（`linkIndex` はそこから作る）
- `feetY(f, floor, x, z)` は、その階のその位置の床の高さ（ワールド座標）。`baseY[floor]` に、その階の `floorY(x, z)`（坂の途中も含む）を足した値
- **リンク**: `FloorLink` は `kind`・`a`・`b`
  - `a` と `b` は `FloorSpot`（階の番号 `floor` とタイル `i`・`j`）で、両方向に通れる2か所のつながり。同じ階の2か所でもよい
  - リンクは「この2か所がつながっている」というデータだけで、engine は動きを持たない
  - `kind`（'stairs'、'elevator' など）はゲームが決める文字列で、engine は解釈しない
  - 階段やエレベーターをいつ使うか（踏んだらすぐ、乗って何秒か待ってから、など）はゲームが決める。engine は、階をまたぐ経路と、リンクの反対側へ移す処理だけを持つ（下の「階をまたぐ移動」）
  - `linksAt(f, floor, i, j)` は、そのタイルに端があるリンクの一覧。`createFloors` が作った索引から引くので、全リンクは走査しない。リンクのないタイルや、マップの外・存在しない階では空
- **入力の検査**: `createFloors` は、次のときに例外を投げる。メッセージにリンクの番号と `kind`、どちら側（`a` か `b`）かを入れる
  - `baseY` の数が階の数と違うとき
  - リンクの `floor` がない階を指すとき
  - リンクのタイルがマップの外か床（`grid` = 1）でないとき
- **到達チェック**: `floorReach(f, from, use?)` は、`from` から歩いて行ける床を、階ごとの `Uint8Array`（添字 `j * W + i`、1 = 行ける。`from` も含む）で返す
  - `from` が床でないと例外
  - 隣のタイルへの1歩は、その階の `passable(今のタイル, 隣, 辺)`（4章の段差の規則）で決める。向きは「今いるタイルから外へ歩く」向きで、目標へ向かう向きで調べる `computeFlow` とは逆。足元より `STEP` を超えて高い隣へは上れず、降りるのは自由
  - リンクは、端のタイルから反対の端へ、高さに関係なく渡れる（向きの制限もない）。`baseY` の違いは歩ける・歩けないに影響しない
  - 渡るのは `use(l)` が true のリンクだけ（省略すると全部）
  - エレベーターに乗らない敵のために「階段だけで全部の階に行けるか」を確かめるなら `l => l.kind === 'stairs'` を渡す
  - ただし向きは `from` から外へ歩く向きなので、「どこからでも `from` へ来られるか」（降りるだけの段差があるとき）を見るなら `floorFlow` で歩数が -1 のタイルが無いかを見る
  - ドアのタイルは、開閉に関係なく床として歩ける（近づけば開くので）。`createFloors` のリンクの端にもできる
  - `unreachableFloorTiles(f, from, use?)` は、`floorReach` で行けない床のタイルを `FloorSpot` の一覧（階、行、列の順）で返す。空なら全部の床に行ける。生成したマップの検査に使う
- **階をまたぐ移動**:
  - `otherEnd(l, floor, i, j)` は、リンク `l` の、タイル (i, j) ではないほうの端（自分自身へのリンクならそのタイル）
  - `floorFlow(f, target, use)` は、全部の階にまたがる `target` への経路（4章の `computeFlow` の複数階版）
    - 各階の `world.flow` を、そのタイルから `target` までの歩数（-1 = 行けない）で上書きする
    - アクティブな地形がどれかの階なら、その `flow` も書き換わる
    - 隣のタイルへの1歩は `computeFlow` と同じ規則（目標へ向かって歩く向きで `passable` を調べる。ドアは開閉に関係なく床）
    - リンクを渡るのは1歩。渡るのは `use(l)` が true のリンクだけ（敵は階段だけ、など。エレベーターに乗らない敵は `l => l.kind === 'stairs'` を渡す）
    - 読むのは各階の `flowAt`・`flowDir` のまま。リンクの端のタイルでは、近づく隣が無いので `flowDir` は null になる。そこで `flowLink` を聞く
    - `target` が存在する階の床でないと例外
  - `flowLink(f, floor, i, j, use)` は、`floorFlow` のあと、そのタイルのリンクのうち、反対側の端の歩数がこのタイルより少ない（目標に近づく）ものを返す。`use` が true のものだけ。いくつもあれば一番近づくもの。無いとき、このタイルに経路が無いとき、目標そのもの、マップの外では null
  - `crossLink(f, m, use)` は、`m`（`FloorMover`: `floor`・`x`・`z`・任意の `linkTile`）が立っているタイルのリンクのうち、`use` が true の最初の1本の反対側へ `m` を移す
    - `m.floor` を反対側の階にし、(x, z) を反対側のタイルの中心にする
    - y は変えない（その位置の床は `feetY` で出す）
    - 渡ったリンクを返し、渡らなければ null
    - 渡った直後は、出てきたタイルを `m.linkTile`（その階での `j * W + i`）に持ち、そのタイルから出るまで何もしない。階段を降りた先ですぐ上り直さないため。タイルを出ると -1 に戻す
    - いつ呼ぶかはゲームが決める（階段なら毎フレーム、エレベーターなら乗って動き終わったとき、など）。敵を経路どおりに渡らせるなら、`use` に `l => l === flowLink(...)` を渡す

### 4.3 ドア（world/tiles.ts, world/doors.ts, world/dungeon.ts, world/tilemap.ts）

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
  - `dt` が 0 以下のときは何もしない。`door` が無い地形では何もしない。`door` があって `doorOpen` が無い（大きさも違う）と例外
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
  - `setTileWorld` は、新しい `grid` を渡すと `doorLock` も入れ替える（渡さなければ無しになる）。`tileWorldOf` が作る地形はロック無しで始まる
- ゲームは `doorOpen[k]` を見て、ドアの見た目（スライドなど）を動かす。見た目と当たり判定は `DOOR_PASS` でそろう（半分開くと通れる）
- **固定マップ**: `tileMapFromRows` の凡例に `+`（`Legend.door`）
- **ランダム生成**: `generateDungeon` の `doors: true`（4.1）

### 4.4 エレベーター（world/lifts.ts）

乗ると自分で動くエレベーターと、プレイヤーのいる階の地形を切り替える `useFloor`。乱数は使わない。

- **持ち方**: `createLift(link)` が `Lift`（`link`・`phase`・`t`・`from`）を作る。`link` は `Floors` のリンクの1本で、その両端が乗り場。どのリンクをエレベーターにするかはゲームが決める
- `updateLift(f, lift, rider, dt, cfg?)`: ゲームが毎フレーム呼ぶ。`rider` は乗れるキャラ1人（`FloorMover`。プレイヤーなど）。乗らない敵は渡さない
  - `idle`（だれもいない）→ `rider` がどちらかの乗り場のタイルに立つと `wait`
  - `wait` → `wait` 秒たつ前に降りたら `idle`、たったら `ride` に変わり、その回は `'depart'` を返す
  - `ride` → `ride` 秒たったら、`rider` を乗った側の乗り場から反対側へ移す（`crossLink` と同じく、`floor` と反対側のタイルの中心、出てきたタイルの保持）。`idle` に戻り、その回は `'arrive'` を返す。それ以外の回は null
  - 乗っている間に `rider` が動かないようにするのと、移動の見せ方はゲームが作る。エレベーターは乗っている間の `rider` の位置を見ない（ずれていても、乗った側から反対側へ移す）
  - 降りた乗り場には、そのタイルから一度出るまで反応しない（`FloorMover.linkTile`）。着いてすぐ戻らないため。タイルを出ると保持を外す
  - 既定は `LIFT_WAIT`（0.8 秒）・`LIFT_RIDE`（2.5 秒）。ゲームは `cfg`（`Partial<LiftConfig>`）で1つずつ差し替えられる。`dt` が 0 以下なら何もしない
- `liftProgress(lift, cfg?)` は `ride` の間の進み具合（0〜1）、それ以外は 0。`liftTarget(lift)` は `ride` の間の行き先の乗り場、それ以外は null
- `useFloor(f, floor)`: その階の地形をモジュールの関数（4章の `isSolid`・`moveCircle`・`computeFlow` など）に渡す（`setTileWorld` にその階の `world` を渡す）
  - 地図はコピーせず共有するので、その階で開けたドアはその階で開いたまま
  - プレイヤーが階を変えたときに呼ぶ
  - 存在しない階なら例外
  - ほかの階にいる敵は、その階の `TileGrid`（`f.grids[e.floor]`）のメソッドで動かす

### 4.5 階段室とエレベーターで建物にする（world/stairwells.ts）

別々に作った階の、どの階でも壁の所にあとから階段室やエレベーターを掘り、通路でつなぐ。Sector Dive Extended の建物はこれで作る。乱数は渡した `Rng` だけから引き、同じシードなら同じ建物になる。

- **階の間隔**: ふつうは `floorH`。`gaps` を渡すと、階ごとに変えられる（`gaps[n]` が、階 n＋1 の地面から階 n の地面まで。無い階は `floorH`）
  - `gapOf(cfg, up)` がその間隔、`groundsOf(cfg, floors)` が各階の地面の高さ（最上階が 0、下へ負）
  - 間隔は `RISE` の整数倍
- 階段室は `stripOf(cfg, up)`（= 間隔 ÷ `RISE` ＋ 3）タイルのまっすぐな帯: 入口 E、坂、踊り場 L1・L2
  - 間隔が高いほど坂が増え、帯が長くなる
  - 下の階では帯の全部が床（坂で間隔の高さまで上がる）、上の階では L1・L2 だけが床
  - エレベーターは、両方の階で床の1タイル S
- `addStairs`: 2つの階で、帯と周り1タイルが全部壁で、`keepOut` に当たらない場所を、最大 `placeTries` 回くじで探す
  - 置いたら、下の階は入口の手前から、上の階は踊り場の先から、いちばん近い平らな床まで幅1の通路を掘る（`carveCorridorFrom`。`keepOut` と、ドア・坂・高台・遮蔽物のある床は通らない）
  - `addLift` は、通り抜ける階も含めて壁の所に S を置き、止まる2つの階から通路を掘る
- `placeLink`: 置いた場所から、直前に着いた所（`at.from`）までの最短の道が、部屋を `roomsBetween` 個以上通るまで、置き直す（`linkTries` 回。3分の2を過ぎたら1部屋でよい。最後の1回はそのまま）。その階の部屋が足りなければ、あるだけ
- `makeRoute(floors, rng, reach)`: 最上階（0）から最下階まで、全部の階を1回ずつ回り、1歩が `reach` 階以内の順番を、ありうる全部から1つ選ぶ（乱数1つ）
- `allReached`: 階を `groundsOf` の高さに置いて、開始部屋の中央から、全部のリンクを使って、遮蔽物のタイルを除く全部の床へ行けるか（`createFloors` と `unreachableFloorTiles`）
- `markLinkOpenings`:
  - リンクの上の階より下の階は、帯の所に天井が無く、周りにすき間を埋める壁（`shaft`）
  - エレベーターが通り抜けるだけの階は、帯の所が穴（`voids`）で周りに壁（`shaftWall`）
  - 上の階は、踊り場（エレベーターは S）の床を描かず（`noFloor`）、入口と坂の所は穴で、穴の周りの壁でないタイルに壁を描く
- `thinDoorPairs(d, reach)`: 通路にそって `reach` タイル以内に並んだ2つのドアのうち、あとのほうを外す（ボス部屋のドアは残す。幅2の通路の2タイルのドアは1つとして扱う）。`roomDoors(d, room)`: 部屋の周りのドアのタイルと、出入口が全部ドアか

### 4.6 小物の置き場所（world/slots.ts）

テーマごとの小物（看板・配管・箱・柱など）を、通り道をふさがずにマップへ置くための仕組み。engine は小物の見た目を知らない。id と置き場所を返すだけで、メッシュはゲームが作る。乱数は渡した `rng` だけを使う。

- `slotsOf(data)` は、マップの置き場所（`Slot`: `kind`・`i`・`j`・`room`、壁の面だけ `side`）を、行ごと・タイルごとに返す。1つのタイルでは壁の面を辺の順に先に、そのあとほかの1つ。乱数は使わない
  - 置き場所があるのは平らな床（高台・坂・カバーでない）だけ
  - `wall`: 床の隣の壁の面（`side` は、そのタイルのどの辺に壁があるか）。`corner`: 部屋の中で、x 方向と z 方向の両方に壁があるタイル。`center`: 部屋の真ん中のタイル。`floor`: 部屋の中で壁に接していないタイル。`corridor`: 部屋の外の床。`doorway`: ドアのタイル（ドアの上や横に付けるもの用。ドアのタイルはこれだけ）
- `placeProps(data, rules, rng, keep?)` は、`PropRule`（`id`・`slots`（置ける種類）・`blocks`（ふさぐか）・`count`（数。範囲なら乱数で1つ決める）・任意の `gap`）を順に処理し、置いた結果（`Placement`: `id` と `slot`）を置いた順に返す
  - ルールごとに、置ける種類の置き場所を `rng.shuffle` で混ぜ、前から入るものを取る。足りなければ数より少なくなる
  - 1つの置き場所に1つ。ふさぐ小物のタイルには、ほかに何も置かない
  - `gap`: 同じ id の小物どうしを、x・z の大きいほうでそのタイル数以上離す
  - **ふさぐ小物**: `wall`・`corridor`・`doorway` には置かない。ドアの隣のタイル、`keep`（リンクの端や湧き位置など、`j * W + i`）のタイルにも置かない。置いたあとに歩いて行けるタイルが自分のタイル以外に減るなら置かない（`keep` の最初のタイル、無ければ最初の床から数える。それまでに置いたふさぐ小物は壁として数える）
  - ふさぐ小物を置いたタイルを、当たり判定で壁にするのはゲーム（`grid` を 0 にして壁の代わりに小物を描く、など）
  - 複数階なら、階ごとに呼んで、その階のリンクの端を `keep` に入れる

### 4.7 壁の向きと外壁（world/walls.ts）

壁のタイルが、まわりの床に対してどう立っているか。壁に何を描くか（窓は外壁だけ、夕日は西を向いた窓だけ、など）をゲームが決めるのに使う。`grid`（1 = 床）だけを読み、乱数は使わない。

- `floorSides(d, k)`: 壁のタイル k から、隣の床のタイルへの向き（`SIDE_STEP` の順）。床から見える面の向き
- `wallSide(d, k, beyond?)`: 床から見える面のどれについても、その床と反対側へマップの端までまっすぐ見て床が無ければ `'outer'`（外壁）
  - `beyond`（タイルごと）で、見た先の扱いを変えられる: 1 は床と同じ（建物のほかの階の床。外壁はもっと外にある）、2 はマップの端と同じ（空に開いた中庭）
  - どの面も、すぐ裏のタイルが床なら `'inner'`（1タイルの厚さの、2つの場所の間の壁）
  - どちらでもない（少し奥に床がある）か、床から見えないなら `null`
- `facesToward(d, k, [dx, dz])`: その向きを見る面があるか（見ている床が反対側 `k - (dx, dz)` にあるか）

### 4.8 線と箱・四角の当たり（world/geometry.ts, world/collide.ts）

ゲームの表を読まず、箱・四角・半径・高さをすべて引数で受ける。乱数は使わない。

- `geometry.ts` は線と軸に沿った箱の当たり（スラブ法）
  - 型 `Aabb`（`minX`・`minY`・`minZ`・`maxX`・`maxY`・`maxZ`）、`RayHit`（当たった箱の番号 `index` と、線に沿った距離 `dist`）
  - `fireRayHit(ox, oy, oz, dx, dy, dz, range, targets, skip?)`: `range` m 以内で最初に当たる箱と距離。向きは正規化しなくてよい。`skip` に渡した箱（同じオブジェクト）は無視する
  - `fireRay(...)`: 最初に当たる箱の番号。当たらなければ -1
- `collide.ts` は平面（XZ）で円と回った四角の当たり
  - 型 `GroundRect`（真ん中 `x`・`z`、回す前の半分の幅 `halfW`・奥行き `halfD`、向き `yaw`、上面の高さ `top`、坂 `ramp`）
  - `rectBox`・`rectBoxes`・`rectBoxCount`: 四角を、線が当たる箱にする。坂は面に沿った段の箱の集まりにする
  - `rectDistance(rect, x, z)`: 点から四角までの距離（中なら 0）。`isFar`: 円が届かないほど遠いか（三角関数を使わない上限）
  - `rectGap(a, b)`: 2つの四角の最短距離
  - `surfaceAt(rect, x, z)`: 四角の上面の高さ。坂は低い端の 0 から高い端の `top` へ線形に変わる
  - `groundAt(x, z, radius, rects, maxTop)`: 円が立つ所のいちばん高い面。`groundIsRamp`: その面が坂か
  - `pushOutCircle(x, z, radius, rects, over?)`: 円を四角の外へ押し出し、新しい真ん中と押した向きを返す。`over` より低い面の四角には押されない

### 4.9 見下ろしのカメラが地面に映す四角形（world/viewGround.ts）

- `viewGround(feet, tune, aspect, margin)`: 見下ろしのカメラの画面の四隅を、足元の高さの水平面に当てた四角形を返す。地平線より上を向く隅は、その向きの 400m 先で切る。`margin` は四角形の各辺を外向きに広げる余白（m）
- `insideQuad(quad, x, z)`: 点が四角形の中か。辺の上は内側
- `tune` は方位・高さ・後ろ・先読み・見る高さ・画角だけを読む（`ViewGroundTune`）。three も DOM も読まない
- 型 `Quad`（4つの隅 `x`・`z`）、`GroundPoint2`

## 5. 弾（world/projectiles.ts）

- engine は「動かす」「何かに触れたら知らせる」まで。当たったあとの処理（ダメージ・盾・貫通・爆発など）はゲームが判定関数で渡す
- `stepProjectile(b, dt, maxStep, visit, speed)`: 重力（`b.grav`）をかけてから、1回が `maxStep` m 以下になるよう刻んで動かし、刻むたびに `visit(b)` を呼ぶ
  - true が返ったら止める
  - 速い弾でも壁や敵をすり抜けない
- `projHitsTerrain(b, ceil, pad)`: 壁の中、床より下（`pad` の余裕つき）、`ceil` より上
- `steerToward`: 速さを保ったまま、向きを目標へ寄せる（追尾弾）
- `ringAngles(n, offset)`: 全方位に等間隔の角度。`aimFan(...)`: 狙った方向を中心に扇に広げた単位ベクトル
- `takeFromPool` / `clearPool`: メッシュを使い回すプール。上限まで埋まっているときは null を返す。`recycle` を付けると、いちばん前に渡した弾を使い回して返す（新しい弾を落とさない）

## 6. 追跡（world/steer.ts）

- `steerChase`: 目標が見えていれば真っすぐ近づく。`keep` m より近ければ、60%の速さで周りを回る（ときどき向きを変える）。見えなければ経路をたどる。仲間どうしは押し合って重ならない

## 7. 描画（render/）

### 7.1 レンダラーと手に持つ銃（render/render.ts）

- `render.ts`: `initRender(canvas)` で `<canvas id="gl">` からレンダラーを作り、`LOOP.render` に描画を入れる。シーン、カメラ、画面サイズへの追従。`scene`・`camera`・`dynGroup` は読み込み時にできている
  - `shared()` を付けたジオメトリとマテリアルは `disposeTree` で破棄しない
- **手に持つ銃**: 専用のシーン（`gunScene`）に置き、世界を描いたあと奥行きをリセットしてから描く（`renderGun`）
  - 壁や半透明の床に隠れず、銃の部品どうしは奥行きで正しく重なる
  - 形は部品の一覧を `buildViewmodel` に渡して組み立てる

### 7.2 パーティクルと爆発の光（render/fx.ts）

- engine がシステムとして自分で更新する（`FX.particles` / `FX.fireballs` の `modes` で動くモードを決める）
  - 粒は既定では色のついた小さな立方体
  - ゲームが `FX.partMat = (色, 上へ昇る粒か) => マテリアル` を入れると、粒のマテリアルをゲームが決められる（形を変えるなら、`parts` の各メッシュのジオメトリを共有のものに差し替える）

### 7.3 名前で引くテクスチャとマテリアル（render/materials.ts）

ステージと敵で共通の、名前で引くテクスチャとマテリアル、部品から組む模型。

- `defineTexture(name, { src, size?, repeat? })`: `src` は描く関数（2D コンテキストと一辺の px を受けて1回だけ描く。一辺は既定 128）か、画像ファイルの URL。描いたものと画像は混ぜて使える。`repeat` は既定 true（面に敷き詰める）
- `defineMaterial(name, { color?, map?, glow?, emissive?, emissiveIntensity?, lit?, opacity? })`:
  - `map` は表面のテクスチャ名、`glow` は光る部分（目・通気口・ライン）のテクスチャ名
  - `glow` があると既定で白く光る。`emissiveIntensity` を上げると光る部分が強く光る（敵の被弾の光り方と同じ）
  - `lit: false` はライトの影響を受けない（Basic）
  - `opacity` が 1 未満なら半透明
- 同じ名前を2回登録すると例外。知らない名前を引くと、名前を書いた例外
- `texture(name)` は最初に使うときに作って、そのあとは同じものを返す。画像はそのとき読み込みを始め、`texturesReady()` が読み込み（失敗も含む）を待つ。読めない画像は無地のまま進む
- `material(name)` は名前ごとに1つの共有マテリアル（`shared()` 付き。変更しない）。`ownMaterial(name)` は1体用の新しいマテリアル（被弾で光らせる敵など）。テクスチャは共有なので、`disposeTree` はマテリアルだけを捨ててテクスチャは残す
- ゲームはこれらを `@engine/render` の公開口から読む: `defineTexture`・`defineMaterial`・`material`・`ownMaterial` と、型 `TextureDef`・`MaterialDef`・`TextureSource`
- `buildParts(parts, { own? })`: `PartDef`（`shape`: box / cylinder / cone / sphere / tetra / octa / ico、`size`、マテリアル名 `mat`、任意の `pos`・`rot`）の並びから `THREE.Group` を作る
  - 同じ形と大きさのジオメトリは全部の模型で共有する
  - `own` なら、使うマテリアル名ごとに1つ自分用のマテリアルを作り、`mats` に最初に使った順で返す（被弾で全部光らせるため）
- 当たり判定は見た目と別に持つ。あとで部品の代わりにモデルファイル（glTF）を受ける入口を足しても、当たり方は変わらない

### 7.4 絵を描く道具（render/paint.ts）

- `paintTex(seed, fn, size, repeat)` は `size` px 四方のキャンバスに、`paintRand(seed)` の乱数を渡して `fn` で1回だけ描き、テクスチャにする（同じシードと関数なら同じ絵。異方性フィルタは最大 4）。`paintRand` は `@engine/render` の公開口から読む
  - `canvasTex(w, h, fn)` は好きな大きさで、乱数は渡さない
  - `poolTex()` は白い丸い光だまりを1枚だけ作って使い回す
- 筆づかい:
  - `grime`（薄い四角の汚れを `n` 個）・`grain`（画素ごとに明るさを散らす）・`smudge`（ぼかしを上下左右にもう1枚ずつ描き、隣のタイルへ続かせる）は、絵の大きさを渡さなければキャンバスの大きさを使う
  - `stripes`（帯の中に斜めの縞、下の方に汚れの色）、`words`（`aspect` で縦に縮めて書き、面に引き伸ばされたとき縦横がそろう。太さ 900、中央ぞろえ）、`block`（影・色・左上から明るく右下へ暗いグラデーション・上の縁の光）、`soil`（`from` の行から下へ濃くなる汚れと点を、描いてある所の上にだけ）

### 7.5 まとめて描く・霧の向こうを描かない（render/mergeflat.ts, merge.ts, fogcull.ts）

- `mergeflat.ts`: 動かない、色だけの物をまとめて描く
  - `mergeFlat(root)` は、`root` の下の各物の直下で、照明を受けない・絵を貼らない・不透明な材質のインスタンスメッシュを、1つのメッシュにまとめる（コピーごとの色は、材質の色×コピーの色を頂点の色に焼き込む）
  - 描き方（面の表裏、霧、奥行き）の違う材質は分ける
  - 絵や半透明の材質、照明を受ける材質、ふつうのメッシュ（動くドアなど）はそのまま残す
  - 物ごとの直下でまとめるので、単独で見せたり隠したりするグループの中身は、そのグループの中でまとまる
  - 動かす・色を変える・あとで数える物には使わない（まとめたあとは元のインスタンスメッシュが無い）
  - 小物を作り終えたあとに一度呼ぶ
- `merge.ts`: 部品の多い模型を、少ない回数で描く
  - `mergeParts(root, keep)` は、`root` と `keep` の各物（動く物: アニメーションで回す部品、ゲームのコードが触る部品）の下で、一緒に動く部品を材質ごとに1つのメッシュにまとめる（位置は形に焼き込む。部品の形は共有されていてもよい、形は複製してから焼く）
  - 描く物も材質も同じなので、見た目は変わらない（被弾で胴の材質を光らせれば、胴の全部が光る）
  - `keep` の物（と、そこへの道にあるグループ）、ふつうのメッシュでない物（線、インスタンス、複数の材質、`onBeforeRender` を持つ物）を含むグループ、隠れている物はそのまま残す
  - 模型を作った直後、描く前に一度呼ぶ
- `fogcull.ts`: 霧の向こうの物を描かない
  - `hideInFog(things, eye, fog, reach)` は、`things` の各 `mesh` を、目からの距離が霧の終わり（`fog.far`）＋ `reach` を超えたら隠し、内なら見せる（位置は親の座標で見るので、親は原点に置く）
  - 霧が無ければ全部見せる
  - 霧の終わりより先は霧の色一色で、描いても見えないのに、部品の多い模型は部品ごとに描く分の手間がかかる
  - 毎フレーム、物が動いたあとに、動く物（敵など）に使う。止まっている物は、毎フレーム見るより一度まとめて軽くする
  - 霧を受けない材質（霧の中でも光って見えるランプなど）を持つ物には使わない（隠すと消えてしまう）

### 7.6 外が見える窓（render/windows.ts）

外が見える窓（と、世界の中の場所を覗く窓）。壁に穴は開けない（1タイルの厚さの壁ではトンネルになる）。

- `buildWindowPanes(faces, wallH)`: 窓のある面（`WindowFace`: タイル `i`・`j`、床へ向かう `di`・`dj`、ガラスの長方形 `rects`。面の左上からの 0〜1。左は床から見た左）ごとに、ガラスの所に板を置いた1つの `InstancedMesh` を返す（面が無ければ null）
  - 板は面の 2cm 手前に立ち、色も奥行きも書かず、見えた所のステンシルを 1 にする。`renderOrder` は `WINDOW_ORDER`（900）で、固い物を全部描いたあと
  - 手前にある物（敵など）は奥行きの比べっこで板を隠すので、そこには印が付かない
  - 外の景色を描き終えたら（`renderOrder` は `WINDOW_ORDER` + 4）、同じ板をもう一度、色を書かずに奥行きだけ書く（印の所だけ）
  - 外の景色は自分の奥行き（遠く）を残すので、そのままだと、あとから描く半透明の物（切り抜きの絵、光だまり）が壁の向こうにあっても窓の中に見えてしまう
  - 返すのはグループ
  - `WindowFace.deep`（m）を付けた面は、その厚さの壁の奥にも同じ形の開口を置き、視線が両方を通る所だけ外が見える（斜めからは壁の側面にさえぎられて、窓の絵が見える。ステンシルを2段使う）
  - `WindowFace.into`（1〜63）を付けた面は、外ではなく、世界の中の場所を覗く窓になる: 外の景色とは別の値（`into` を2ビットずらした値）で印を付け、そこの奥行きをいちばん遠くに戻して色を霧の色で塗り（壁の奥行きがじゃまなので、`WINDOW_ORDER` + 0.6。複製に何も無い所は霧の色に見える）、そこにだけ `seenThrough` の複製を描く。外の景色はそこには描かない。この板は奥行きを戻す封をしない（場所の半透明の物は、封のあとに描かれるため）
- `seenThrough(src, into, clip?)`: `src` の複製を、`into` の窓の所にだけ、壁の上から描く（`renderOrder` は `WINDOW_ORDER` + 0.7。中での順番は元のまま）
  - 形・絵・シェーダの値は元と共有する
  - メッシュだけ（線・点・スプライトは写さない）
  - 置き場所は呼ぶ側が決める（例: 中庭を1タイル手前に寄せ、窓の面を中庭の壁の位置にする）
  - `clip`（平面）を渡すと、その表側だけを描く（ガラスのすぐ前に来る物を描かない）
  - 複製の分だけ描く回数が増えるので、窓が見えているときだけ見せるとよい
- `keepOutOfPanes(src)`: `src` の半透明の物を、場所を覗く窓の所には描かない。半透明の物は固い物を全部描いたあとに描くので、壁の向こうの本物が、窓の中の複製の上に見えてしまう
- `buildWindowGlass(faces, wallH, map)`: 同じ面のガラスの所に、透ける絵（`windowGlassTex(tint)`: 色のついた膜、枠ぎわと下枠の汚れ、雨だれ、点の汚れ）を重ねた1つのメッシュ。外の景色を全部描いたあとに描く。これが無いと、外が穴から見たようにくっきり明るく見え、屋内の調子から浮く
- `buildBackdrop(map, radius, height, ends?)`: 遠景。`Backdrop`（`THREE.Group`）を返す。どれもステンシルが 1 の所にだけ描き、描く直前に目の位置へ動く（`onBeforeRender`）ので、空と同じく近づかない
  - 帯: 半径 `radius`・高さ `height` の円筒の内側に `map` を張り、真ん中を目の高さにする（`renderOrder` は板の次）。カメラの描く距離に、円筒の上下の端まで収まる大きさにする。絵の左端が +z、4分の1が +x、半分が -z、4分の3が -x の向き
  - 底: 円筒の下端をふさぐ円。色は書かず、奥行きだけ書く。帯と蓋と底は奥行きの比べっこを常に通し、自分の奥行きを残す（奥行きの比べっこを切ると、奥行きも書かれないため）。窓の所の奥行きが、壁から遠景の距離に置きかわるので、その手前にある物（`buildOutsideBlocks`）が描ける
  - 蓋（`ends.sky`）: 円筒の上端をふさぐ1色の円。帯の絵のいちばん上の色にする
  - 地面（`ends.ground`）: `Backdrop.groundY`（遠景を入れたグループの中の高さ）に平らに置く絵。地平線の 0.7°下まで広がる
    - そのままではカメラの描く距離を越えるので、目を中心に縮めて描く（目から見た形は変わらない。奥行きは比べない）
    - 絵は世界に固定で（`tile` m で1回くり返す。`map` はくり返せる絵）、歩くと足の下を流れる
    - `clear` m までははっきり見え、そこから `fade` m ごとに残りの半分ずつ `haze` の色に霞む
    - 円筒の、地面の端より下の所は見えないので、帯の絵の地平線より下は `haze` の色で塗っておく
- `buildOutsideBlocks(blocks, look, bandRadius)`: 遠景の手前に立つ建物（窓から通りを挟んだ向かいのビルと、窓から見える自分の建物の外壁）。`OutsideBlock` は箱（足元の長方形 `x0`〜`x1`・`z0`〜`z1`、`bottom`（無ければ地面、グループの y 0）から `top` まで）
  - 作るのは屋上（`noRoof` なら無し）と、`under` なら底面と、`sides` に挙げた側面だけ（側の番号は world/tiles.ts と同じ。0 が +x を向く面）
    - 面は外向きで、表からだけ描く
    - 外壁の絵の段は地面から数えるので、積んだ箱の段がつながる
    - `paint: [下, 上]` を渡すと、絵の段をその高さ（m）で貼る（箱の高さと違ってよい。1つの階だけ背の高い建物で、その階に1段ぶんの絵を引き伸ばし、上の段をずらさないため）
  - 面の絵は `look.facades[facade]` を `look.storey` m ごとにくり返し、屋上は `look.roofs[roof]` を `look.roofTile` m ごと。光は面の向きごとの `look.light[side]` と、屋上の `look.roofLight`（[r, g, b]。1 を超えると明るく）
  - ステンシルが 1 の所にだけ、遠景のあとに奥行きを比べて描く（ビル同士も奥行きで隠し合う）。地面と同じ式で霞む（`clear`・`fade`・`haze`）。全部を同じ割合で目を中心に縮めて描き、`look.reach` m 先が帯の半径の内側に来るようにする（それより遠いビルは、帯の奥行きに負けて描かれない）
  - シェーダで描く点を捨てないので、奥行きとステンシルの判定はシェーダの前にできる
- ステンシルは毎フレームの最初に消える（three.js の `autoClear`）

### 7.7 模型を組む形の道具（render/modelKit.ts, render/mechShapes.ts）

形体を1つの形に組む道具。どれも three だけを読み、色・寸法・軸・分割数は引数で受ける。乱数は `sequence` と `createKit` が種から作る。

- `modelKit.ts` は、頂点色つきの三角形を積んで1つの `BufferGeometry`（`position`・`normal`・`uv`・`color`）にする
  - `createKit(seed, uvMetres?)` は、`box`・`prism`・`loft`・`bevelBox`・`turned`・`tilted`・`rod`・`bag` で閉じた形を置く。`sheet`・`face`・`decal`・`slab` は面に平らな模様や板を貼る。`ring(xz, y)` は平面の点を同じ高さの輪にする
  - `uvMetres` は絵1枚が覆うメートル（既定 6）。`darken(below, until, floor)` は `below` から `until` まで下ほど暗くする
  - `count()` は積んだ三角形の数、`geometry()` は今の形を返す
  - `sequence(seed)` は同じ種から同じ並び（0〜1）を返す乱数
- `mechShapes.ts` は、兵器・鎧・建物の部品になる手続き形状を返す
  - `plateGeometry(w, h, d, bevel, segments?, taper?)`: 角と長い辺を面取りした板。`taper` は上・前の幅、前の高さ、前の下がり、片側の斜めの切れ目を割合で決める
  - `tubeGeometry(r, len, axis, seg?)`・`ringGeometry(r, tube, axis, seg?)`・`pistonGeometry(r, len, axis, extend?)`・`boltsGeometry(r, count, bolt, axis)`・`flameGeometry(r, len, seg?)`: 筒・輪・2部品のピストン・ボルト列・炎。`flameGeometry` は z = 0 から伸び、z の拡大で長さが変わる
  - `bakeGeometry(geo, at, rot?)` は位置と向きを形に焼く。`projectUV(geo, tile)` は面の向き（いちばん大きい法線の軸）に合わせて UV を貼る。`mergeShapes(geos, groups?)` は形を1つに結合し、`groups` なら形ごとのグループを残す
  - 形はすべて非インデックスの三角形で、同じ属性を持つので `mergeShapes` でまとめられる

### 7.8 画面への投影と見下ろしのカメラ（render/camera.ts, render/quarterCamera.ts）

どれも three のカメラか、カメラの姿勢を表す値だけを読み、調整値は引数で受ける。

- `camera.ts` は世界の箱と点を画面へ投影する
  - `screenRect(box, cam, width, height)`: 箱の8隅を投影した外接四角を画面の内側に切って返す。隅がカメラの後ろにあるときと、四角が画面の外にあるときは null
  - `screenXOf(x, y, z, cam)`: 点の画面の x（-1 が左端、1 が右端、端で切る）。カメラの後ろなら null
  - `cameraBoxesOfRect(rect)`: 地面の四角から、線の見通しに使う箱を作る。上面の無い四角は 100m まで
  - 型 `ScreenRect`（`left`・`top`・`width`・`height`、px）
- `quarterCamera.ts` は見下ろしのカメラの姿勢を返す
  - `quarterPose(target, tune)`: 見る点とカメラの位置。見る点は的から画面の上へ `lead` 進み、カメラはそこから `back` 下の向きへ、`height` 上に立つ
  - `followQuarter(prev, pose, dt, tune)`: 前の姿勢から、時間定数 `lag` で目標の姿勢へ寄せる。前の姿勢が null か `lag` が 0 なら目標をそのまま返す
  - `quarterPoseFromCutscene(shown)`: カットシーンが見せた位置と見る点から姿勢を作る
  - `groundPoint(pose, fov, aspect, ndc, y)`: 画面の点が高さ `y` の水平面に当たる所。地平線より上を向くなら null
  - `quarterTuneFrom(params, base)`: URL の `q.<名前>` で調整値を上書きする。読めない値・範囲外の値・知らない名前は無視する
  - 型 `QuarterTune`（方位 `azimuth`・高さ `height`・後ろ `back`・先読み `lead`・見る高さ `lookHeight`・画角 `fov`・遅れ `lag`・寄りの倍率 `zoomScale`・寄りの距離 `zoomRange`・寄りの遅れ `zoomLag`）、`QuarterPose`（`pos`・`look`）

### 7.9 接地影（render/groundShadow.ts）

- 影は、地面に伏せた半径 `radius`（m）の平らな板で、中心が濃く外へ薄れる1枚の絵（ゲームが渡す）を貼る。three の影（shadow map）は使わない
- 種類（ゲームが付ける名前）ごとに1つの `InstancedMesh`。`kinds` の順にグループへ入れ、名前は `<name>-<kind>`。ゲームは種類・大きさ・濃さ・高さ・色・場所を引数で渡す
- `buildGroundShadow(def)`: 種類ごとのメッシュを作り、`moving` に入っていない種類は `staticSpots(kind)` の場所に置いて見せる。`capacity(kind)` が1種類の上限。板は `lift`（m）だけ地面から上げる
- `drawGroundShadow(view, spots)`: `moving` の種類を空にしてから、`spots[kind]` の各 `GroundShadowSpot` を置く。`x`・`z` と地面の高さ `y` に `lift` を足した所へ、半径 `radius` の2倍に広げた板を置き、入りきらない分は捨てる。1枚も無い種類は隠す
- `removeGroundShadowView(view)`: グループをシーンから外し、板と絵を解放する。`groundShadowMeshName(name, kind)` は種類のメッシュの名前
- 型 `GroundShadowDef`（`name`・`kinds`・`moving`・`opacity`・`lift`・`color`・`disc`・`capacity`・`staticSpots`）・`GroundShadowView`（`group`・`meshes`・`def`）・`GroundShadowSpot`（`x`・`y`・`z`・`radius`）

### 7.10 手応え（render/feel.ts）

- 撃つ・着地・被弾・爆発の揺れ、画角の寄り、ヒットストップを1つの状態 `FeelState` で持つ。状態は画角 `fov`（度）・揺れ `shake`（m）・止める残り `stopT`（s）・揺れの向きの種 `seed`
- `newFeel(baseFov)` が状態を作る。`addShake(f, amount)` が揺れを足し、`addShakeCapped(f, amount, max)` は `max` を超えないように足す（負の量は足さない）。`setHitStop(f, seconds)` は止める時間を入れ、`extendHitStop(f, seconds)` は長い方を残す
- `feelStep(f, dt, boosting, baseFov, tune)` が1フレーム進める。画角はブースト中 `tune.boostFov` だけ広い目標へ `tune.fovRate` で寄り、揺れは `tune.shakeDecay` で減る。揺れの向きは固定の並び（種 `seed`）から出し、`Math.random` は使わない。カメラのずれ `THREE.Vector3` と、止まっているか（`stopT > 0`）を返す
- `playerHits(events)` は `hit`（`enemy` と `weapon` がある）・`melee`（`hit` と `enemy`）・`enemyDown`（`id`）を読み、当てた敵 `hits` と、その中の倒した敵 `kills` を返す
- 型 `FeelState`・`FeelStepTune`（`boostFov`・`fovRate`・`shakeDecay`）・`HitEvent`・`PlayerHits`
- ゲーム側: どの出来事でどれだけ揺らすか・止めるかの表、画角の目標と寄る速さ、揺れの減り方

## 8. 音（audio/）

- 効果音も BGM も、音声ファイルを使わず Web Audio で合成する
- 効果音: `sfx(name)` が `SFX[name]` を鳴らす（`SFX` は engine の器で、ゲームが `Object.assign(SFX, {...})` で中身を入れる）。同じ音が短い間に重なりすぎないよう間引く。出口に軽いコンプレッサー
- 効果音の `noiseBurst`・`sweepTone` は最後の引数に `pan`（−1が左・1が右・省略で0）を受け、その層の音を `StereoPannerNode` に通す。`StereoPannerNode` の無い環境では真ん中で鳴らす
- BGM: `MUSIC_STYLES`（調・音階・和音の進行・テンポ・パターン。ゲームが中身を入れる）を鳴らす。層（pad / arp / bass / drums / tension）の混ぜ方は `LAYER_MIX` を `setMusicMix(kind)` で切り替える。ボス戦は同じ曲調を速く激しくしたアレンジにできる
- BGM の名前は engine が1つも知らない
  - `setMusic(name, boss)` は `MUSIC_STYLES[name]` を鳴らし、無い名前は `MUSIC.fallback`（曲の名前）の曲を鳴らす
  - `fallback` が `null`（既定）か、その曲も無いときは何も鳴らさず、今の曲もそのまま
  - 層の混ぜ方は `MUSIC.mixOf(name, boss)` が返す `LAYER_MIX` のキーで決まる。`null`（既定）を返すか `LAYER_MIX` に無いキーなら、混ぜ方は変えない
  - 混ぜ方が切り替わる速さ（各層の音量を寄せる時定数、秒）は `MUSIC.fadeOf(mix)` で決まる（既定は 1.2 秒）
- 音量はゲームが `setVolumes(sfx, bgm)`（0〜1）で入れる。最初のタップかクリックまで音は出ない（`audioInit`）。ゲームは起動時に `unlockAudio()` を1回呼ぶ。スマホではタッチの pointerdown では音を出せない（指を離したときなら出せる）ので、音が実際に動き出すまで、どの入力でも試し直す

## 9. 画面の部品と入力（ui/）

- `ui.ts`: トースト（`#toast`）、バナー（`#banner`）、全画面（横向きに固定を試みる）
  - `keepAwake(on)`: 画面のスリープを止める（Screen Wake Lock）。on の間、ページが見えるようになる（`visibilitychange`）たびに、外れていれば取り直す。off で外す。`navigator.wakeLock` が無い環境や、取得の失敗（Promise の reject）では何もしない
- `input.ts`: PC はキーとマウス（ポインタロック）、タッチは左45%が移動スティック、残りが視点ドラッグ。射撃ボタンは押したままドラッグすると視点も動く。ゲームは `INPUT` に `active`（今操作を受け付けるか）, `look`, `sens`, `key`, `pause`, `lockChanged` を入れる
  - ロックが外れたとき、ページが裏に回ったときは、`INPUT.active()` なら `INPUT.pause()` を呼ぶ
  - メニューを開く直前に要求したロックがあとから効いた場合（Firefox で起きやすい）は、すぐ外す
- `keymap.ts`: 操作 → キーの割り当て（操作の名前と既定のキーはゲームが `defineActions` で登録する）。割り当ての規則:
  - 1つの操作に最大2つのキー。キーは1つの操作にだけ属する。ほかの操作が持つキーを `bindKey` で割り当てると、そのキーは元の操作から外れる（元の操作はキーが0個になりうる。`bindKey` は外れた操作の名前を返すので、ゲームが知らせられる）。同じ操作の別スロットのキーなら入れ替える
  - 右の Shift・Ctrl・Alt・Meta は左と同じキー（`ShiftRight` は `ShiftLeft` として `keys` に入り、割り当てにも `ShiftLeft` と書く）
  - セーブ用の形は `{ 操作ID: [キー, …] }`
  - `changedBindings()` は、キーが既定と違う（同じキーでも順番が違えば違う）操作だけを返す。これを保存するので、あとで既定のキーを変えたとき、その操作を触っていないセーブには新しい既定が届く
  - `exportBindings()` は全部の操作を返す（画面や確認用）
  - `importBindings` は、知らない操作・文字列でない値・2つを超えるキー・重なりを取り除き、保存にない操作には既定のキー（保存側が使っているキーを除く）を入れる
  - 同じキーが2つの操作に保存されていたら、先に定義した操作が持つ
  - 知らない操作を `actionDown` / `keysOf` / `bindKey` に渡すと例外
- `dom.ts`: HTML の文字列で組む画面の小さな部品
  - `rowsHTML` はラベルと値の組を `<div><dt>…</dt><dd>…</dd></div>` の並びにする（文字はそのまま入れるので、利用者の入力を渡さない）
  - `onDataClick` は `root` の中のクリックで、押された要素か、いちばん近い祖先の `data-属性` を表の順に探し、最初に見つかった属性の関数に値を渡す（あとの項目は見ない）
- `hitdir.ts`: 被弾方向の弧（視界の外から当たったときだけ。振り向いても攻撃元を指し、`time` 秒で薄れる）。ゲームが `container`・`view`・`camera` を渡す
- `share.ts`: 画像のシェアのブラウザ側の部品（共有シート・コピー・保存・X 投稿）。パネルと文言はゲームが持つ
- `minimap.ts`: タイルの地図を canvas に描く（ゲームが渡したタイルの色・重ね塗り・印と、見ている人の矢印）
- `settings.ts`: 設定パネル。ゲームが並べた項目（オン・オフ、切り替え、スライダー、ボタン）を、ページの `[data-settings]` の要素すべてに描き、どれかで変えるとそろえる。変更のたびに `SETTINGS.onChange(key)` を呼ぶ
- `touchlayout.ts`: タッチボタン（`data-lb`）の配置と、ドラッグで動かす・大きさを変える編集画面（`#layoutBar`）
- `floormap3d.ts`: 3D の詳細マップ。`createFloorMap3D(canvas)` が、自分の WebGL レンダラーでその canvas に描く地図を作る（レンダラーは1回だけ作る）
  - `build(floors, style, tileSize)`: 階ごとに、`style.tile(floor, k)` が色を返したタイルを板として並べ（1つの階を `InstancedMesh` 1つで）、階 n を高さ n × `gap`（既定 `FLOOR_GAP` = 8 タイル）に置く
    - `style.link(l)` が色を返したリンクは、両端を結ぶ角柱にする（太さは既定 `LINK_W` = 0.35 タイル。`{ color, width, flat }` を返すと太さを変えられ、`flat` なら幅 `width` の板になる。斜めに渡る階段を坂として見せる用。真上に延びるリンクは `flat` でも角柱）
    - 表示するタイルが変わったとき（見たタイルが増えたなど）に呼ぶ。毎フレームは呼ばない
  - 階の板は半透明で、下の階から順に描く（深度は書かない）。カメラはいつも上から見下ろすので、これで奥から手前の順になり、明るい階が上の階より手前に見えることがない
  - `style.frame`（色）を渡すと、建物の外周（全部の階の床タイルを囲む四角。表示していないタイルも数えるので、見た所が増えても動かない）を、どの階にも線で描く。`style.label(floor)` が文字を返した階は、外周の角の外側にその文字を出す（いつもカメラを向く）
  - `style.volumes`: 高さのある空間を箱で描く（階をまたぐ吹き抜け、天井の高い部屋など）。タイルの範囲（`i`・`j`・`w`・`h`）と、下の階 `floor` から何階ぶん上までか（`floors`。小数でもいい）を渡す。面は薄く、辺ははっきり描き、階の板のあとに描く。`quiet: true` の箱は、面も辺ももっと薄くする（あることは伝えたいが、目立たせたくない空間）
  - `draw(view)`: 自分の階（`view.floor`）を明るく、ほかの階を薄く描く。隣の階は 0.4、そこから1階離れるごとに 0.75 倍（0.18 より薄くはしない）。外周と階の文字も、その階と同じ割合で薄くなる。自分の位置に向き付きの矢印、`markers` に印を置く。地図を開いている間、毎フレーム呼ぶ
  - 印は小さい球。`beacon: true` の印は、床から浮いた大きめの八面体で、ゆっくり膨らんで縮み、階の板に隠れない（板と同じ色の印でも見つけられるように）
  - canvas を1本の指（かマウス）でドラッグすると、左右で地図のまわりを回り、上下で傾きが変わる（傾きは 0.15〜1.45 rad）
  - 2本の指: 開く・閉じるで拡大・縮小（`zoom`。1 = 地図全体が入る距離、0.3〜1.5）、そろえて動かすとカメラの見る場所が動く（`panX`・`panZ`。地図の中心からのタイル数で、地図の外へは出ない）。3本目からは無視する
  - マウス: ホイールで拡大・縮小、右ボタンのドラッグで見る場所を動かす（右クリックのメニューは出さない）
  - `yaw`・`pitch`・`zoom`・`panX`・`panZ` はゲームからも書ける（キーで回す、など）
  - 地図の座標は1タイル = 1。位置はワールド座標（m）で渡し、`tileSize`（`T`）で割って置く
  - `dispose()` で破棄する。ゲームは 2D の詳細マップの代わりに、地図を開いたときだけこれを出せばいい（複数階のマップのとき）

## 10. 文言（core/i18n.ts）

- 言語ファイルが `LANG.<code> = { name, ui, data }` を登録する。`ja` は必須で、キーが無いときの予備
- `t(key, values)`: `{name}` を値で置き換える。文言が関数なら値のオブジェクトを渡して呼ぶ
- HTML は `data-i18n="キー"`（中身の文字）、`data-i18n-aria` / `-alt` / `-content`（属性）で引く。`setLang` のたびに書き換える
- `setLang(code)` は、ゲームが `setI18nHook(fn)` で登録した関数があれば `fn(data)` を呼ぶ（定義に名前と説明を流し込むため）。`fillData` は ID・キー・添字で対応させて上書きする
- `defaultLang()`: ブラウザの言語が日本語なら `ja`、それ以外は `en`
- `withLang(table, blank)`（core/langslots.ts）: 定義の表（配列かオブジェクト）の各項目に `blank` の項目を先に入れ、項目の上書きは定義の側が勝つ
  - 言語が決まる前に読んでも `undefined` にならない（`''` など `blank` の値）
  - 何も import しない
  - オブジェクトの表は、3つ目の型引数でキーの型を決められる（`withLang<T, K, Id>`。返す表は `Record<Id, T>` になり、キーの足りない表は型エラーになる。省略すると `string`）

## 11. セーブ（core/store.ts）

- `loadStore(key, defaults)`: 既定値に保存済みの値を重ねる
  - オブジェクトはキーごとに深く重ね、配列やそれ以外の値は置き換える
  - 新しい版で足した項目は、古いセーブでも既定値で補われる
  - `__proto__`・`constructor`・`prototype` のキーは重ねない（貼り付けたセーブコードから、すべてのオブジェクトに項目を足されないように）
  - 読めない保存（JSON でない・オブジェクトでない）は捨てて、既定値を返す
- 返り値の `raw` は保存されていたそのままの値
- `migrateStore(data, raw, version, migrations)`: 版付きのセーブを今の版へ変換する
  - `v` の無い保存は版 0。保存された版より上（`to > v`）の `[to, migrate]` を並びの順に流し、最後に `data.v` を `version` にする
  - `data` は既定値に保存を重ねたもの、`raw` は保存されていたそのままの値（無ければ null）。`migrations` は `StoreMigration<T>` の並び
  - ゲームは今の版の番号と、版ごとの変換の並びを渡す
- `prefGet` / `prefSet`: タブの記憶など、失っても困らない小さな値
- **セーブのコード**: `encodeStore(tag, obj)` はセーブを1行の文字列にする（別の端末へ移すため）。`decodeStore(tag, code)` は戻す
  - 形式は `<tag>:<base64url>.<チェックサム8桁>`
  - 暗号化ではない。JSON を鍵で XOR して Base64 にし、ぱっと見では読めず、手で書き換えにくくするだけ。チェックサム（元の JSON の FNV-1a）が合わない・タグが違う・途中で切れているときは `null`
  - 空白や改行は無視するので、折り返されたコードを貼ってもよい。ゲームごとにタグを変える（Sector Dive は `SD1`）

## 12. キャッシュ対策（engine/src/core/stale.ts と vite.config.js）

- GitHub Pages は html も js も約10分キャッシュする。古い js と新しい html が混ざると動かないことがある
- ビルドした JS はファイル名に中身のハッシュが付くので、古い JS と新しい HTML が混ざることはない。ただし公開し直すと古い JS はサーバーから消えるので、キャッシュに残った古い HTML は読み込みに失敗する
- ビルドは、ページの `<meta name="build" content="dev">` をビルドの時刻に書き換え、同じ値を `games/<id>/version.json` に出す。開発サーバーでは `dev` のまま（比べない）
- `stale.ts` はビルドのときにページの `<head>` に直接埋め込む（JS にまとめると、古いページでは読み込めずに動かないため）
  - 起動時に `version.json` を取りに行き、`<meta name="build">` と違えば `?b=<版>` 付きの URL に移って読み直す（同じ版への切り替えは1セッションに1回まで）

## 13. 感想フォーム（core/feedback.ts）

- 全ゲームで Google フォームを1つ共有する。記入済みにする質問は「ゲーム」「ビルド」「プレイ情報」の3つで、残り（感想・不具合など）はプレイヤーが書く
- フォームの場所と3つの質問の ID は `FEEDBACK_FORM`（`url` は `.../viewform` のアドレス）
  - フォームの「事前入力したURLを取得」で3つを埋めてリンクを作ると、`entry.<ID>=<値>` として ID が分かる
  - `url` が空の間は `feedbackReady()` が false で、`openFeedback` は何もしない
- ゲームは起動時に `FEEDBACK.game` に自分の ID を入れ、`feedbackReady()` のときだけ送信の導線を出す
  - 押されたら今の状況（到達地点・装備・強化など）をテキストにして `openFeedback(info)` に渡す
  - ビルドはページの `<meta name="build">`（開発サーバーでは `dev`）
- `info` は `FEEDBACK_INFO_MAX`（1500文字）で切る（アドレスが長くなりすぎないように）。個人を特定できる値は入れない
- 送られた内容はフォームの回答（スプレッドシート）にたまる。プライバシーポリシー（`privacy.html`）に記載済み

## 14. アクセス解析（engine/src/core/analytics.ts と vite.config.js）

- ビルドが、公開する全ページ（engine のテストを除く）に GA4 のタグを入れる。測定 ID は `vite.config.js` の `GA_ID`（空にするとどのページにも入らない）
- タグは公開先のホスト（`beatdjam.github.io`）で開いたときだけ動く。開発サーバー・テスト・手元の `npm run preview` では何も送らない
- ゲームは起動時に `ANALYTICS.game` に自分の ID を入れる。全イベントに `game` として付く
- ゲームは `track(name, params)` でイベントを送る。タグがあれば `gtag('event', name, params)` を呼び、どのページでも `TRACK_LOG` に直近50件を残す（テストで確かめるため）
- 名前は snake_case で40文字以内、パラメータは文字列・数値・真偽値だけで25個まで（GA4 の決まり）。個人を特定できる値は送らない
- **パラメータを GA のレポートで使うには、GA の管理画面でカスタム定義に登録する**（管理 → カスタム定義。分類で見るものはイベント範囲のカスタム ディメンション、合計・平均で見るものはカスタム指標。登録前のデータには効かない）
  - パラメータは全ゲームで共有なので、ゲーム固有の言葉を避けた一般的な名前にして、同じ意味なら使い回す
  - GA の推奨イベント（`share` の `method`、`earn_virtual_currency` の `value`・`virtual_currency_name` など）に合う所はその名前に寄せる
  - GA に登録済み（2026-09-28。`stage_role` は追加分）: ディメンション `game` `result` `method` `level` `start_level` `stage` `stage_type` `stage_role` `target` `item_name` `virtual_currency_name`、指標 `value` `count` `upgrades` `duration_sec`
  - GA が予約している名前（`currency` など EC 用のもの）は登録できない。登録で弾かれたら、推奨イベントの名前に置き換える
  - 意味: `level` 深度・ステージ番号などの段階 / `stage` その中の区切り / `stage_type` ステージの種類 / `stage_role` 部屋の役割（`normal` / `boss` など。何番目かに頼らず絞るため） / `target` 倒した・挑んだ相手 / `item_name` 使っている道具 / `value`＋`virtual_currency_name` 手に入れた通貨の量と種類 / `count` 倒した・こなした数 / `upgrades` 取得した強化の数 / `duration_sec` かかった秒数 / `mode` ゲームのモード（`arcade` / `endless`）
  - 新しいパラメータを足したら、この一覧に足して、登録してもらうよう伝える

## 15. 確認用フックとテスト

- `core/dev.ts`: `devHook('view-x', fn)` は URL の `#view-x…` で動く確認用の入口
- `trailer/`: テキストの台本からトレイラーを撮る（`npm run trailer`。使い方と台本の書き方は tools/trailer/README.md）
  - `script.ts`: 台本を読む
    - `parseScript(text)` は設定（左端の `key 値…`）、場面（`scene <秒> <字幕>`。字幕 `^` は前の字幕を続ける）、タイトルカード（`end <秒>`。中身は title・line・sub・url）と、字下げした中身の行（`key 語… 名前=値…`）を返し、間違いは「line N: …」で集める
    - `in cut|flash|fade [秒]` は場面への切り替わりとしてここで読む
    - `#` から行末はコメント
    - ページも three.js も使わない
  - `film.ts`: `runTrailer(game, musicOnly)` は、tools/trailer/capture.mjs が差し込んだ台本（`window.__trailerScript`）と仮想時計で、1コマずつ撮る
    - 場面の最初のコマで `game.scene`、毎コマ `game.frame`（手の動き）を呼び、字幕・切り替わり（白い光、暗転）・タイトルカード（タイトルの字が寄る、行が順に出る）を重ねる
    - 音は `OfflineAudioContext` に流し、最後に WAV で返す
    - ゲームは `TrailerGame`（`check` で自分の言葉の間違い、`begin`、`scene`、`frame`、`paint`、`music`、`title`、`cardBackground`）を渡す
    - `?tframes`・`?tfrom`・`?tevery`・`?tscene` で一部だけ撮る
- **engine のテスト**: `engine/test/*.test.ts`（Vitest のブラウザモードで Chromium の中で動かす。`npm run test:engine`）
  - engine が前提にする画面の要素は `engine/test/setup.ts` が作る
  - engine を変えたら、engine のテストと、engine を使う全ゲームのスモークテストを流す（`npm test` が両方を流す。README「開発」）
- 確認用のコードは公開版に入れない: ゲームは入口で `if (import.meta.env.DEV) import('./src/dev/dev.ts')` のように読み込む。テスト（engine の `test/`、各ゲームの `test/`）はビルドには入らない（Vitest が直接動かす）
