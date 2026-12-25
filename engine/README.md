# engine

考え方と構造の図は [ARCHITECTURE.md](ARCHITECTURE.md)、仕様は [SPEC.md](SPEC.md)（章ごとのファイルの目次）、テストは `engine/test/`（Vitest。`npm run test:engine`）。

ゲームをまたいで使うコア。ES モジュールで、ソースは `engine/src/` にあり、ゲームは `@engine/<フォルダ>/index.ts`（6つの入口: `core`・`render`・`world`・`ui`・`audio`・`trailer`。`engine/src/` の別名。`tsconfig.json`・`vite.config.js`・`vitest.config.ts` で設定）からだけ import する。入口に無い名前を使うなら、入口に足す。engine はゲームを import しない。どちらも依存の規則（`.dependency-cruiser.cjs` の `engine-does-not-import-games`・`games-import-engine-entry`・`engine-core-is-bottom`・`no-circular`。`npm run deps`）で止まる。

テストやビルドの道具（`tools/`）の使い方は、リポジトリの README「開発」にまとめてある。

`engine/src/` のフォルダは関心ごとに分けている: `core/`（ループ・world・文言・セーブ・感想フォーム・アクセス解析・確認用フック・古いページ検出・小さな関数）、`render/`（描画）、`world/`（タイルの世界・ダンジョン生成と固定マップ・複数階・ドア・弾・追跡・線と四角の当たり）、`audio/`（効果音と BGM）、`ui/`（画面の部品と入力）、`trailer/`（トレイラーの撮影）。下の一覧もこの順に並べている。

## ファイルの一覧

ファイルごとに、何があるかと、ゲームに用意してもらうもの（「ゲーム側」の行）を書く。動きの決まり・既定値・気をつけることは SPEC の章に書き、ここには繰り返さない（SPEC に章の無い小さなファイルだけは、ここに書く）。

「入口に無い」と書いた名前は、engine の中とテストだけが使う。ゲームで要るようになったら、そのフォルダの `index.ts` に足す。

### core/

- `src/core/loop.ts`: メインループ（[SPEC 2章](spec/02-loop.md)）
  - `LOOP`（`mode`・`maxDt`・`maxFps`・`draw`・`render`）, `addSystem({ name, order, modes, update })`, `stopFrame()`, `runSystems(dt, mode)`, `startLoop()`
  - `systems`（登録されたシステムの並び）、`loopFrame(now)`（1フレーム分。テストと撮影用）
  - 入口に無い: `framesDrawn()`（描いたフレームの数）、`frameDue(now)`（`maxFps` の判定）
  - ゲーム側: `LOOP.mode = () => 今のモード名`。動かしたいものを `addSystem` で登録し、最後に `startLoop()`
- `src/core/world.ts`: 振る舞いを持つオブジェクト（[SPEC 3章](spec/02-loop.md)）
  - `spawn(obj)`, `query(tag)`, `clearWorld(tag)`, `worldGroup(tag, order)`, `WORLD`。型 `WorldObject`
  - `groupOf(tag)`: そのタグのグループ（無ければ既定のグループ）。`sweepWorld()`: `dead` のものを、更新を待たずに今すぐ片付ける
  - `disposeTree` もここにある（入口は `@engine/render`）
  - ゲーム側: 各グループの `.system.modes` に動くモード。オブジェクトに `tag`, `update`, `mesh`
- `src/core/util.ts`: 小さな関数
  - `el`, `rand`, `randi`（両端を含む）, `pick`, `clamp`, `shuffle`（渡した配列を並べ替えて返す）, `pct`, `clockText(sec)`（整数の秒を `1:15` の形にする）
  - `createRng(seed)`: 同じシードなら同じ並びになる乱数。`next`・`rand`・`randi`・`pick`・`shuffle` を持つ。型 `Rng`
  - `distXZ`: x-z 平面の距離
  - `yawToward`: (dx, dz) を向く yaw。0 が -z、左回りが正
  - `wrapAngle`: 角度を -π〜π に収める
  - `turnToward`: 近いほうへ最大 max だけ向きを変える
  - `isTouch`: タッチの端末かどうか。`initInput` が body に `touch` / `desk` クラスを付ける
- `src/core/mousejump.ts`: ポインタロック中に、ブラウザがたまに送る異常に大きいマウスの移動を捨てる
- `src/core/streams.ts`: 名前ごとに分けた乱数の列
  - `createStreams(salt)`: 列の名前と、列ごとに種へ混ぜる値（salt。列ごとに違う値）の表から、`seed(n)`・`rng()`・`stream(name)` を持つもの（型 `Streams`）を返す
  - `seed(n)`: 種を入れ直し、作った列を忘れる。`rng()` は列を持たない所の乱数、`stream(name)` は種と salt を混ぜた所から始まる列
  - `rng()`・`stream(name)` は引くたびに呼ぶ。返ってきた物を取っておくと、`seed(n)` のあとも古い並びのまま
  - 種を入れていないときは、どれも `Math.random` から引く
  - ゲーム側: 列の名前一覧と salt の表。作ったものを、ゲームの乱数の口として公開する
- `src/core/i18n.ts`: 文言（[SPEC 10章](spec/10-i18n.md)）。`LANG`, `lang`, `t(key, values)`, `setLang(code)`, `setI18nHook(fn)`, `fillData`, `applyStaticText`, `defaultLang`
  - ゲーム側: `LANG.<code>` を登録する言語ファイル（`ja` は必須で、キーが無いときの予備）。定義に名前を流し込むなら `setI18nHook(fn)` で関数を登録（登録できるのは1つ）
- `src/core/langslots.ts`: `withLang(table, blank)`（SPEC 10章）
  - ゲーム側: 言語ファイルが入れる項目の空の値。中身は `setLang` のときに `fillData` で入れる
- `src/core/store.ts`: セーブと小さな保存（[SPEC 11章](spec/11-save.md)）
  - `loadStore(key, defaults)`, `saveStore`（保存できたかを返す）, `clearStore`, `mergeDefaults`
  - `migrateStore(data, raw, version, migrations)`: 版付きのセーブを今の版へ。型 `StoreMigration<T>`。変換は渡された `data` を書き換え、何も返さない（値を返すと型エラー）
  - `encodeStore` / `decodeStore`: セーブを端末間で移す1行のコード
  - `packBits` / `unpackBits`: オン・オフの並びの短い文字列
  - `prefGet` / `prefSet`: タブの記憶など小さな値
  - ゲーム側: 既定値を返す関数、今の版の番号、版ごとの変換 `[to, migrate]` の並び
- `src/core/stale.ts`: 古いページ検出（[SPEC 12章](spec/12-stale.md)）。ビルドがページに埋め込むので、import しない
  - ゲーム側: `<meta name="build" content="dev">`（ビルドが版番号に書き換え、`version.json` も出す）
- `src/core/feedback.ts`: 感想フォーム（[SPEC 13章](spec/13-feedback.md)）。`openFeedback(info)`（開いたら true）、`feedbackReady()`、`FEEDBACK.game`、`FEEDBACK_FORM`
  - 入口に無い: `FEEDBACK_INFO_MAX`
  - ゲーム側: 起動時に `FEEDBACK.game` へゲームID。`feedbackReady()` のときだけ送信ボタンを出し、押されたら今の状況をテキストにして `openFeedback` に渡す
- `src/core/analytics.ts`: アクセス解析（[SPEC 14章](spec/14-analytics.md)）。`track(name, params)`、`TRACK_LOG`、`ANALYTICS.game`
  - ゲーム側: 起動時に `ANALYTICS.game` へゲームID。送りたい出来事で `track` を呼ぶ。タグはビルドが入れる（`vite.config.js` の `GA_ID`）
- `src/core/dev.ts`: 確認用の道具（[SPEC 15章](spec/15-dev.md)）。`showFps(more?)`
  - 入口に無い: `devHook`

### render/

- `src/render/render.ts`: three.js の描画まわり（[SPEC 7.1](spec/07-renderer.md)）
  - `initRender(canvas)`: `renderer` を作り、`LOOP.render` に描画を入れる。`scene`・`camera`・`dynGroup` は読み込み時にできている（`render/fx.ts` が読み込み時に `dynGroup` へ粒を足すため）
  - `renderer`, `scene`, `camera`, `dynGroup`, `resize`, `shared`, `disposeTree`（実体は `src/core/world.ts`）, `textSprite`
  - `basicMat(色)`・`lineMat(色)`: 色ごとに1つの共有マテリアル（変更しない）
  - `V3`（`THREE.Vector3`）, `UP`（上向きの単位ベクトル。書き換えない）
  - 手に持つ銃: 部品の一覧（型 `ViewmodelDef`）から組み立てる `buildViewmodel` と、それを入れるグループ `gun`
  - `drawStats()`: 直前のフレームで描いた回数と三角形の数。シーンと手に持つ銃の両方の分を足したもの
  - 入口に無い: `canvas`（`#gl`）、`gunScene`・`renderGun`（手に持つ銃を別に描くシーンと処理）
  - ゲーム側: `<canvas id="gl">` を `initRender` に渡す。描くのは engine の `LOOP.render`（`initRender` が入れる）
- `src/render/fx.ts`: パーティクル（`burst`）と爆発の光（`fireball`）、`clearFx()`、粒の並び `parts`。システム `FX.particles` / `FX.fireballs` をエンジンが登録する（[SPEC 7.2](spec/07-renderer.md)）
  - ゲーム側: 動かすモードを `FX.particles.modes` などに入れる（入れなければ全モードで動く）
- `src/render/materials.ts`: ステージと敵で共通の、名前で引くテクスチャとマテリアル（[SPEC 7.3](spec/07-models.md)）
  - `defineTexture(name, { src, size?, repeat? })`: 描く関数か画像の URL
  - `defineMaterial(name, def)`: 表面 `map`・光る部分 `glow`・色・発光・ライトの有無・透明度
  - `material(name)`（共有）、`ownMaterial(name)`（1体用。被弾で光らせる）
  - 型 `TextureDef`・`MaterialDef`・`TextureSource`
  - 入口に無い: `texture(name)`、`texturesReady()`（画像の読み込み待ち）、`buildParts(parts, { own? })`（部品の一覧から模型を組む）と型 `PartDef`
  - ゲーム側: テーマのテクスチャ（描き方か画像）とマテリアルの定義
- `src/render/paint.ts`: 絵を描く道具（[SPEC 7.4](spec/07-models.md)）
  - `paintTex(seed, fn, size?, repeat?)`: シードから描く正方形の絵のテクスチャ。`paintRand(seed)`: その乱数
  - `canvasTex(w, h, fn)`: 好きな大きさの絵。`poolTex()`: 白い柔らかい光だまり。色はマテリアルで付ける
  - 筆づかい: `grime`（汚れ）, `grain`（細かい粒）, `oval`, `smudge`（隣のタイルへ続くぼかし）, `stripes`（斜めの警告の縞）, `words`（引き伸ばされる面に書く文字）, `block`（左上から照らした箱）, `soil`（下の方の汚れと点）
  - 型 `Paint`。入口に無い: `PAINT_SIZE`
  - ゲーム側: 描く関数（2D コンテキストと乱数を受ける）とシード、絵の大きさ
- `src/render/parts.ts`: 模型の部品
  - `boxGeo(w, h, d)`・`cylGeo(rt, rb, len, seg?)`・`ballGeo(r, detail?)`: 大きさごとに1つ作って共有する
  - `at(geo, mat, x?, y?, z?, along?)`: メッシュをその位置に置く。`along` に `'x'`・`'z'` を渡すと、円柱の軸をそちらへ寝かせる
  - ゲーム側: これで組む（部品の一覧から組む `materials.ts` の `buildParts` とは別の形）
- `src/render/modelKit.ts`: 頂点色つきの三角形を積んで、模型を1つの形に組む道具（[SPEC 7.7](spec/07-models.md)）。`createKit(seed, uvMetres?)`, `sequence(seed)`。型 `Kit`・`Face`・`V`
  - ゲーム側: 種・色・寸法と、`uvMetres`（絵1枚が覆うメートル）
- `src/render/mechShapes.ts`: 兵器や建物の部品になる手続き形状（[SPEC 7.7](spec/07-models.md)）
  - `plateGeometry`, `tubeGeometry`, `ringGeometry`, `pistonGeometry`, `boltsGeometry`, `flameGeometry`
  - `bakeGeometry`, `projectUV`, `mergeShapes`。型 `ShapeAxis`・`PlateTaper`
  - ゲーム側: 寸法・軸・分割数・面取り。色は材質か、形に焼く頂点色で付ける
- `src/render/merge.ts`: 部品の多い模型を、少ない回数で描く `mergeParts(root, keep)`（[SPEC 7.5](spec/07-models.md)）
  - ゲーム側: 動く部品とコードが触る部品を `keep` に渡す。模型を作った直後、描く前に一度呼ぶ
- `src/render/mergeflat.ts`: 動かない、色だけの物をまとめて描く `mergeFlat(root)`（[SPEC 7.5](spec/07-models.md)）
  - ゲーム側: 小物を作り終えたあとに一度呼ぶ。動かす・色を変える・あとで数える物には使わない
- `src/render/fogcull.ts`: 霧の向こうの物を描かない `hideInFog(things, eye, fog, reach)`（[SPEC 7.5](spec/07-models.md)）
  - ゲーム側: 動く物（敵など）の一覧と目の位置を渡して、毎フレーム、物が動いたあとに呼ぶ。霧を受けない材質を持つ物には使わない
- `src/render/chunks.ts`: 区画ごとに描く。型 `Chunk`
  - `chunkInstances(group, 大きさ, 最小の三角形の数?)`: 直下の InstancedMesh を、置いた位置で区画ごとのまとまりに分け直し、区画と範囲の箱を返す。三角形の合計が最小より少ないメッシュは分けない
  - `cullChunks(区画, 元のまとまり, カメラ, 距離, 残す条件?)`: 画面に入っていて、距離より近い区画だけを見せる。three.js r128 は InstancedMesh を画面外でも描くので、そのかわり
  - ゲーム側: レベルを作ったあと、`mergeFlat` の前に一度 `chunkInstances`。毎フレーム、カメラが動いたあとに `cullChunks`
- `src/render/batch.ts`: 小さな物をたくさん置くとき、種類ごとに1つのインスタンスメッシュで描く。`batcher(group)` が `put(種類, 作り方, x, y, z, ry, rx, scale)` と `done()` を返す（作り方は種類ごとに最初の1回だけ呼ぶ。`done()` は全部置いたあとに1回だけ。呼ぶまで何も描かれない）。型 `Batch`
- `src/render/tilemesh.ts`: タイルで組んだステージのメッシュ。絵・壁の高さ・天井の色はゲームから渡す。どれも「今の地形」（`setTileWorld`）を読む
  - `wallTiles`: 見えている壁のタイル。`touchesFloor(i, j)`: そのタイルか、まわり8タイルに床があるか
  - `addFloor`・`addWalls`・`addDecks`・`addRamps`・`addCeiling`・`addTilePlanes`
  - `addSunkSides(side, ground, group)`: 低い床への段の面を描く
  - 入口に無い: `wedgeGeo(slices)`（坂の形。0 は横が三角形1枚、n は n 枚に切って段差の横と同じ絵の貼り方。`addRamps` が使う）
- `src/render/windowPanes.ts`・`windowBackdrop.ts`・`windowOutside.ts`: 外が見える窓（[SPEC 7.6](spec/07-windows.md)）。壁に穴は開けない。`windows.ts` は3つをまとめて出し直すだけのファイル
  - 窓: `buildWindowPanes`, `buildWindowGlass`, `windowGlassTex`, `buildWindowFrames`, `seenThrough`, `keepOutOfPanes`, `WINDOW_ORDER`。型 `WindowFace`
  - 遠景: `buildBackdrop(map, radius, height, ends?)`, `Backdrop`
  - 窓の外に立つ物: `buildOutsideBlocks`（建物）, `buildOutsideCards`（木・街灯など）。型 `OutsideBlock`・`OutsideLook`・`OutsideCard`
  - ゲーム側: 窓のある面とガラスの長方形（面の 0〜1）、遠景の絵（円筒に巻く横長の絵）と円筒の大きさ。遠景は、動かないグループに入れる
- `src/render/camera.ts`: 世界の箱と点を画面へ投影する（[SPEC 7.8](spec/07-camera.md)）。`screenRect`, `screenXOf`, `cameraBoxesOfRect`。型 `ScreenRect`
  - ゲーム側: カメラと画面の大きさ
- `src/render/quarterCamera.ts`: 見下ろしのカメラの姿勢と、画面の点が地面に当たる所（[SPEC 7.8](spec/07-camera.md)）。`quarterPose`, `followQuarter`, `quarterPoseFromCutscene`, `groundPoint`, `quarterTuneFrom`。型 `QuarterTune`・`QuarterPose`
  - ゲーム側: 調整値の表
- `src/render/groundShadow.ts`: 地面に置く柔らかい接地影（[SPEC 7.9](spec/07-renderer.md)）。`buildGroundShadow`, `drawGroundShadow`, `removeGroundShadowView`, `groundShadowMeshName`。型 `GroundShadowDef`・`GroundShadowView`・`GroundShadowSpot`
  - ゲーム側: 何に影を付けるか、種類ごとの大きさ・濃さ・高さ・色・置く場所と、板に貼る柔らかい丸い絵
- `src/render/feel.ts`: 撃つ・着地・被弾・爆発に合わせた画角・カメラの揺れ・ヒットストップ（[SPEC 7.10](spec/07-camera.md)）。`newFeel`, `addShake`, `addShakeCapped`, `setHitStop`, `extendHitStop`, `feelStep`, `playerHits`。型 `FeelState`・`FeelStepTune`・`HitEvent`・`PlayerHits`
  - ゲーム側: どの出来事でどれだけ揺らすか・止めるかの表、画角の目標と寄る速さ、揺れの減り方（`FeelStepTune`）

### world/

- `src/world/tiles.ts`: タイルの世界（[SPEC 4章](spec/04-tiles.md)）
  - 今の地形を読む関数: `inBounds`, `isSolid`, `isFloor`, `tileIndex`, `floorY`, `blocked`, `moveCircle`, `hasLOS`, `walkable`, `passable`, `computeFlow`, `flowAt`, `flowDir`
  - 今の地形の `W`, `H`, `grid`, `hgt`, `ramp`, `cover`, `flow`。入れ替えは `setTileWorld`、オブジェクトは `activeTileGrid()`
  - 地形に依存しない `tileCoord`, `tileCenter`, `SIDE_STEP`, `OPPOSITE_SIDE`
  - 定数: `T`, `STEP`, `RISE`, `COVER_H`, `DOOR_PASS`, `SINK_EDGE`, `SINK_FLOOR`
  - 入口に無い: `createTileGrid(world)` と型 `TileGrid`・`TileWorld`（地形を何枚も持つとき。`createFloors` は中で使う）、`solidAt`・`blockedDir`・`depenetrate`・`edgeH`（`activeTileGrid()` のメソッドとしては使える）、`DECK_H`、`SIDE_PX`・`SIDE_NX`・`SIDE_PZ`・`SIDE_NZ`
  - ゲーム側: 地形を生成して `setTileWorld(...)` で今の地形に渡す（生成したマップなら `setTileWorld(tileWorldOf(data))`）
- `src/world/dungeonGen.ts`・`dungeonDecor.ts`・`dungeonBase.ts`: 部屋と通路のダンジョン生成（[SPEC 4.1](spec/04-dungeon.md)）。順に、生成・高台や瓦礫や橋・共通の型。`dungeon.ts` は3つをまとめて出し直すだけのファイル
  - `generateDungeon(opts, rng)` → `{ W, H, maps, rooms, hall? }`（型 `TileMapData`）
  - `generateArena(size, from, to, pillars)`: 開けたアリーナ
  - `tileWorldOf(data)`: マップから `TileWorld` を作る
  - `sinkRect(maps, w, room, skip?, coverH?)`: 部屋の中の長方形を床より低くする
  - 型 `Room`, `TileMaps`
  - 入口に無い: `addPlatform`, `addRubble`, `addBridges`, `addDoorways(maps, size)`, `setDoor(maps, k)`, `forEachRoomTile(room, fn)` と型 `DungeonOptions`
  - ゲーム側: 生成の設定（広さ・部屋数・部屋の大きさ・通路の幅・高台の確率・瓦礫の確率・橋の数・高さ・`doors`・`hall`）と `Rng`。危険床・開始部屋など、ゲームのルールで決める部分はゲームが足す
- `src/world/tilemap.ts`: 文字の行から作る固定マップ（[SPEC 4.1](spec/04-dungeon.md) に凡例の表）。`tileMapFromRows(rows, legend?, rooms?)` → `{ W, H, maps, rooms }`
  - 入口に無い: `DEFAULT_LEGEND` と型 `Legend`
  - ゲーム側: 行の配列。凡例を変えたいときは `legend`
- `src/world/slots.ts`: 小物の置き場所（[SPEC 4.6](spec/04-dungeon.md)）。`placeProps(data, rules, rng, keep?)`。型 `PropRule`・`Slot`
  - 入口に無い: `slotsOf(data)` と型 `Placement`
  - ゲーム側: テーマの `PropRule`（id、置ける種類、ふさぐか、数、同じ小物の間隔）と、空けておくタイル `keep`。メッシュとふさぐ小物の当たり判定はゲームが作る
- `src/world/doors.ts`: 近づくと開くドア（[SPEC 4.3](spec/04-tiles.md)）。`updateDoors(grid, movers, dt, cfg?)`, `lockDoor(world, k, on?)`, `isDoorLocked(world, k)`。型 `DoorMover`
  - 入口に無い: 既定値 `DOOR_SENSE_R`・`DOOR_SPEED`・`DOOR_CLOSE_DELAY`・`DOOR_DEFAULTS` と型 `DoorConfig`
  - ゲーム側: その階（地形）にいるキャラの一覧を毎フレーム `movers` に渡す。`doorOpen` を見て、ドアの見た目（スライドなど）を動かす。閉じ込める部屋や、条件を満たすまで開けないドアは `lockDoor` でロックする
- `src/world/walls.ts`: 壁のタイルの向きと外壁（[SPEC 4.7](spec/04-tiles.md)）。`floorSides`, `wallSide`, `facesToward`, `alongOpen`, `facadePicture`。型 `WallMap`（`W`・`H`・`maps.grid`）
  - ゲーム側: どの絵をどの壁に出すか（窓は外壁だけ、など）と、どの向きを何と見るか（夕日の向きなど）
- `src/world/floors.ts`: 階を重ねたマップ（[SPEC 4.2](spec/04-floors.md)）。`createFloors(worlds, baseY, links)`。型 `Floors`
  - 入口に無い: `feetY`, `linksAt`, `floorReach`, `unreachableFloorTiles`, `floorFlow`, `flowLink`, `crossLink`, `otherEnd` と型 `FloorSpot`, `FloorLink`, `FloorMover`
  - ゲーム側: 階ごとの `TileWorld` と `baseY`、リンクの一覧。どのリンクを使うか（`use`）と、いつ渡るか（踏んだらすぐ、エレベーターが動き終わったら、など）はゲームが決める
- `src/world/lifts.ts`: 乗ると自分で動くエレベーター（[SPEC 4.4](spec/04-floors.md)）
  - 入口に無い（使っているゲームが無い）: `createLift`, `updateLift`, `liftProgress`, `liftTarget`, `useFloor`, `LIFT_WAIT`, `LIFT_RIDE` と型 `Lift`・`LiftConfig`
  - ゲーム側: どのリンクをエレベーターにするか、乗れるキャラ（`rider`）、`cfg`。乗っている間の見せ方とキャラを止めるのはゲーム
- `src/world/stairwells.ts`: 別々に作った階を、あとから階段室とエレベーターでつないで建物にする（[SPEC 4.5](spec/04-floors.md)）
  - `makeRoute(floors, rng, reach?)`, `placeLink(maps, keepOut, stairs, up, lo, at, rng, cfg?)`, `allReached(maps, links, startIdx, cfg?)`, `groundsOf(cfg, floors)`
  - `markLinkOpenings(floors, maps, links)`, `noOpenings(size)`: 各階の、リンクのまわりの描き分け `FloorOpenings`（床の穴・床を描かない・天井なし・すき間を埋める壁）
  - 部品: `carveCorridorFrom`, `markAround`, `around`, `roomsOnWay`, `roomDoors`, `roomTiles`, `thinDoorPairs`
  - 型 `BuildingLink`・`StairwellConfig`・`FloorOpenings`
  - 入口に無い: `addStairs`, `addLift`, `allSolid`, `gapOf`, `stripOf`, 既定値 `STAIRWELL_DEFAULTS`
  - ゲーム側: 階の数と、階ごとの `generateDungeon` の結果、`keepOut`（通路を通さないタイル。階ごと）、順路のどの1歩を階段室にするか。階の上の物（ボス部屋・危険床など）はゲームが決める
- `src/world/geometry.ts`: 線と箱の当たり（[SPEC 4.8](spec/04-collide.md)）。`fireRayHit`, `fireRay`。型 `Aabb`・`RayHit`
  - ゲーム側: 箱の一覧と、線の原点・向き・長さ
- `src/world/collide.ts`: 平面（XZ）で円と回った四角の当たりと押し出し（[SPEC 4.8](spec/04-collide.md)）。`rectBox`, `rectBoxes`, `rectBoxCount`, `rectDistance`, `rectGap`, `isFar`, `surfaceAt`, `groundAt`, `groundIsRamp`, `pushOutCircle`。型 `GroundRect`
  - ゲーム側: 四角の一覧・円の半径・歩く物の高さと段の高さ（`over`）
- `src/world/viewGround.ts`: 見下ろしのカメラが地面に映す四角形（[SPEC 4.9](spec/04-collide.md)）。`viewGround`, `insideQuad`。型 `Quad`・`GroundPoint2`・`ViewGroundTune`。`@engine/render` の入口からも読める
  - ゲーム側: 足元の位置と、この計算が読む調整値
- `src/world/projectiles.ts`: 弾の汎用部分（[SPEC 5章](spec/05-projectiles.md)）。`takeFromPool`, `clearPool`, `stepProjectile`, `projHitsTerrain`, `steerToward`, `ringAngles`, `aimFan`。型 `Projectile`
  - ゲーム側: 弾の項目と、当たったときの処理（判定関数として渡す）
- `src/world/steer.ts`: 追跡 `steerChase`（[SPEC 6章](spec/05-projectiles.md)）。乱数の元を渡せる（省略すると `Math.random`）
  - ゲーム側: 速さ・保つ距離・押し合う相手のリスト

### audio/

どれも [SPEC 8章](spec/08-audio.md)。

- `src/audio/audio.ts`: 効果音。`sfx(name, gap?)`, `sfxLayers(name, gap, layers)`, `SFX`、合成の部品 `tone`・`noiseBurst`・`sweepTone`・`gunshot`、音の時計 `audioNow()`
  - 音を出せるようにする `unlockAudio()`・`audioInit()`、音量 `setVolumes(sfx, bgm)`（すぐ効く。`applySfxVolume()` は中で呼ばれる）
  - ゲーム側: `Object.assign(SFX, { 名前: () => {...} })` で効果音のレシピを入れる。音量は `setVolumes`（0〜1）
- `src/audio/music.ts`: BGM の再生。`setMusic(name, boss)`, `stopMusic()`, `setMusicMix(kind)`, `musicVolume(duck)`、器 `MUSIC_STYLES`・`LAYER_MIX`・`MUSIC`、`musicInit`（`audioInit` が呼ぶ）。型 `MusicStyle`・`MusicPart`
  - 入口に無い: `bossArrangement(st)`、`musicTick`、`SCALES`（音階の名前。`MusicStyle.scale` に書く: `minor`・`dorian`・`phrygian`・`locrian`・`harmonic`）
  - ゲーム側: `MUSIC_STYLES`（曲調）と `LAYER_MIX`（層の混ぜ方）に `Object.assign` で中身を入れる。名前の扱いは `MUSIC`（`fallback`・`mixOf`・`fadeOf`）にも `Object.assign` で渡す
- `src/audio/musicInstruments.ts`・`musicTune.ts`: BGM の楽器と、その調整値。`musicState`（今の曲と混ぜ方。読むだけにする）, `playStep`。型 `MelodyPart`・`MelodyEvent`・`DrumKit`・`AmbienceSpec`・`AmbientBed`
- `src/audio/room.ts`: 部屋の響き。`setRoom(spec)`, `impulseResponse`。型 `RoomSpec`
- `src/audio/recipe.ts`: 層の表で書く効果音。`playLayers`, `playLayer`, `playHeldLayers`, `grainPoints`。型 `Layer`・`LayerType`・`LayerFilter`・`LayerPitch`・`LayerGain`・`LayerPartial`・`LayerGrain`・`GrainPoint`・`HeldHandle`
- `src/audio/voice.ts`: もう1つの書き方の層。`playVoice`, `playVoices`。型 `VoiceSpec`
- `src/audio/pluck.ts`: 弦の音。`pluck`, `pluckCached`, `ksBuffer`, `clearKsCache`
- `src/audio/audioCore.ts`: 上のファイルが共有する状態。入口にあるのは `actx`（最初の操作までは null）だけ

### ui/

どれも [SPEC 9章](spec/09-ui.md)。

- `src/ui/ui.ts`: `toast(msg, ms)`（既定 2.2 秒）, `banner(code, sub)`（2 秒）, 全画面（`enterFs`, `toggleFs`, `isFullscreen`, `fsSupported`, `isStandalone`）, 画面のスリープを止める `keepAwake(on)`
  - 入口に無い: `exitFs`
  - ゲーム側: `#toast`, `#banner`（`#bannerCode`, `#bannerSub`）。遊んでいる間だけ `keepAwake(true)`、終わったら `keepAwake(false)`
- `src/ui/dom.ts`: HTML の文字列で組む画面の小さな部品。`rowsHTML(rows)`, `onDataClick(root, ...table)`。型 `DataClick`
  - ゲーム側: `<dl>` の見た目と、`data-` 属性を付けた HTML
- `src/ui/hitdir.ts`: 被弾方向の表示。`createHitDirs({ container, view, camera, time, max?, className? })` が `{ show(x, z), update(dt), list }` を返す
  - ゲーム側: `container`（照準の中心に置いた幅0・高さ0の要素。Sector Dive は `#hitDirs`）、`view()`（`x`・`z`・`yaw`。yaw は左が正）、`camera`、表示時間 `time`（秒）、弧の見た目の CSS（`className`、既定 `hdir`）。被弾で `show`、毎フレーム `update`
- `src/ui/hitmark.ts`: ヒットマーカー（撃った弾が当たったとき、照準の上に少しだけ出る印）。`createHitMark(要素, 秒)` が `show(crit?)` と `update(dt)` を返す
  - ゲーム側: 要素と見た目（CSS。クラス `on` の間は見える、会心では `crit` が付く）を用意する。当たったら `show`、毎フレーム `update`
- `src/ui/minimap.ts`: 上から見たタイルの地図。大きさの単位はキャンバスの幅の 1/160。型 `MapMarker`・`TileStyle`
  - `drawTileMap(canvas, ctx, { tile, overlay?, markers, viewer, viewerColor? })`: 次の順に描く
    1. タイル（`tile(k)` が色と濃さを返したものだけ）
    2. 重ね塗り（1 で描いたタイルにだけ）
    3. 印（`square`・`ring`・`dot`、ラベル付きも可）
    4. 見ている人の向きの矢印
  - ゲーム側: どのタイルを何色で描くか（見た場所だけ、など）と、印の一覧（位置はワールドの x・z）
- `src/ui/floormap3d.ts`: 3D の詳細マップ。自分の WebGL レンダラーで描く。型 `FloorMap3D`・`FloorMapMarker`・`FloorMapVolume`
  - `createFloorMap3D(canvas)` → `{ build(floors, style, tileSize), draw(view), yaw, pitch, zoom, panX, panZ, dispose() }`
  - ゲーム側: 表示するタイルと色（`style.tile(floor, k)`）、リンクの色（`style.link(l)`）、階の間隔 `gap`、自分の階と位置・向き、印
- `src/ui/settings.ts`: 設定パネル。`SETTINGS`, `renderSettings()`。型 `SettingItem`
  - 種類: `toggle`（オン・オフ）・`choice`（切り替えボタン）・`range`（スライダー。`format` を渡すと値も出す）・`button`。`show()` が false の項目は出さない
  - 言語と全画面は `languageSetting(label, change)`・`fullscreenSetting(label)` で作れる
  - ゲーム側: `SETTINGS.items`（ラベル・値の読み書き）、`SETTINGS.onOff`（オン・オフの文言）、`SETTINGS.onChange(key)`（保存や反映）、要素 `[data-settings="<場所>"]`。見た目はゲームの CSS（`.toggle`・`.seg`・`.sens`）
- `src/ui/share.ts`: 画像のシェアのブラウザ側の部品
  - `canShareFile(file)`、`shareNative(file, text)`（`'shared'`・`'cancelled'`・`'failed'`）
  - `canCopyImage()`、`copyImage(blob)`（成功したか）
  - `saveFile(blob, filename)`: 画像に限らず Blob をファイルとして保存
  - `openXPost(text)`: X の投稿画面を開く
  - カードを描く補助: `fitText(ctx, 文字, 幅)`（収まらなければ「…」で切る）、`drawGrid(ctx, w, h, 間隔, 色)`（1px の格子）
  - ゲーム側: 画像（`Blob`）と投稿文、ファイル名。パネルの要素・文言・解析イベントはゲームが持つ（スマホは `shareNative`、失敗したらパネル、PC はコピー・保存・X 投稿のボタン）
- `src/ui/input.ts`: 入力
  - `initInput({ touch, fire, fire2 })`: ページの要素を受け取り、イベントの登録と body の `touch` / `desk` クラスを付ける
  - マウスとポインタロック: `requestLock`, `exitLock`, `locked`, `mouseFire`
  - タッチの移動スティック（`joy`）と視点ドラッグ
  - 押しっぱなしの射撃ボタン: `fireHeld`, `fire2Held`。`setFireHeld(v)` は、テストと確認用の入口から射撃を押す
  - `tapBtn(btn, fn)`, `releaseInputs`
  - 入口に無い: `keys`・`normalizeCode`（ゲームは `keymap.ts` の `actionDown`・`actionOf` で調べる）
  - ゲーム側: `INPUT` に `active`, `look`, `sens`, `key`, `pause`, `lockChanged` を入れる。`#touch`, `#joyBase`, `#joyKnob`, `#btnFire`, `#btnFire2`, `<canvas id="gl">`
- `src/ui/keymap.ts`: 操作 → キーの割り当て。操作の名前はゲームが決め、engine は何をする操作か知らない
  - `defineActions([{ id, keys }])`: 操作と既定のキー。1操作に `KEYS_PER_ACTION` = 2つまで。既定が重なる・3つ以上・同じ操作の二重定義は例外。呼び直すと全部を置き換える
  - `actionDown(action)`（押されているか）、`actionOf(code)`（キーがどの操作か。無ければ null）、`keysOf(action)`
  - `bindKey(action, slot, code)`（外れた操作の名前か null を返す）、`resetBindings()`
  - `changedBindings()` / `importBindings(saved)`: セーブ用の形の出し入れ。`exportBindings()`: 全部の操作のキー
  - `keyLabel(code)`: 画面用の短い名前。`KeyW` → W、`ArrowUp` → ↑、`ShiftLeft` → Shift
  - ゲーム側: 起動時に `defineActions` で操作と既定のキーを登録し、保存した割り当てを `importBindings` で入れる。キーを調べるときは `actionDown('forward')`、`INPUT.key(e)` では `actionOf(e.code)`。割り当てを変える画面（キーの待ち受け）と文言はゲームが作り、変えたら `changedBindings()` をセーブに入れる
- `src/ui/touchlayout.ts`: タッチボタンの配置（`applyLayout`, `buttonLayout`）と配置の編集（`openLayoutEditor`）。型 `ButtonPlace`
  - `initTouchLayout()`: `#touch` の操作を登録する（`initInput` のあと、`applyLayout` の前に呼ぶ）
  - 入口に無い: `closeLayoutEditor`（編集画面の「完了」が呼ぶ）
  - ゲーム側: `TOUCH_LAYOUT` に `defs`, `first`, `edits`, `reset`, `save`, `afterApply`, `onOpen`, `onClose` を入れる。`data-lb` の付いたボタン、`#layoutBar`（`[data-lbact]` = `minus`・`plus`・`reset`・`done` のボタン）, `#lbName`

### trailer/

- `src/trailer/script.ts`・`src/trailer/film.ts`: トレイラーの台本を読む `parseScript(text)`, `setting`, `FILM_SETTINGS`（engine が読む設定の名前）。台本から1コマずつ撮る `runTrailer(game, musicOnly)`（開発時だけ。`npm run trailer` が動かす。[SPEC 15章](spec/15-dev.md) と tools/trailer/README.md）。型 `TrailerGame`・`Script`・`ScriptScene`・`ScriptLine`
  - 入口に無い: `sceneAt`
  - ゲーム側: `TrailerGame`: 台本の言葉のチェック、場面の始まり、毎コマの手の動き、BGM、タイトルの見た目

## 使っているゲーム

engine のファイルは、ゲーム固有の名前を読み込み時に使わない（実行時に使うものは上の一覧の「ゲーム側」の行だけ）。engine を変えたら、使っている全ゲームで確認する。

| ゲーム | 使っている入口 |
|---|---|
| Sector Dive | `core`・`render`・`world`・`ui`・`audio` |
| Sector Dive Extended | `core`・`render`・`world`・`ui`・`audio`・`trailer` |
| Guild of Lanterns | `core`・`audio`・`ui` |
| STORMBREACHER | `core` |
| 詰めvim | `core` |

## まだ切り出していないもの

どのゲームでもそのまま使えるものは engine に置く。迷うものはゲームに置き、2本目のゲームで要るとわかったときに engine を広げる。今のところ候補は無い。

切り出すときの方針:

- ゲームの状態や操作を engine から直接呼ばず、設定オブジェクト（`INPUT`, `TOUCH_LAYOUT` のような形）やフック関数でゲームから渡す
- HTML の要素の ID を engine が前提にするときは、上の一覧に書く
