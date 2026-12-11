# engine

考え方と構造の図は [ARCHITECTURE.md](ARCHITECTURE.md)、仕様は [SPEC.md](SPEC.md)、テストは `engine/test/`（Vitest。`npm run test:engine`）。

ゲームをまたいで使うコア。ES モジュールで、ソースは `engine/src/` にあり、ゲームは `@engine/<フォルダ>/index.ts`（6つの入口: `core`・`render`・`world`・`ui`・`audio`・`trailer`。`engine/src/` の別名。`tsconfig.json`・`vite.config.js`・`vitest.config.ts` で設定）からだけ import する。入口に無い名前を使うなら、入口に足す。engine はゲームを import しない。どちらも依存の規則（`.dependency-cruiser.cjs` の `engine-does-not-import-games`・`games-import-engine-entry`・`engine-core-is-bottom`・`no-circular`。`npm run deps`）で止まる。

テストやビルドの道具（`tools/`）の使い方は、リポジトリの README「開発」にまとめてある。

`engine/src/` のフォルダは関心ごとに分けている: `core/`（ループ・world・文言・セーブ・感想フォーム・アクセス解析・確認用フック・古いページ検出・小さな関数）、`render/`（描画）、`world/`（タイルの世界・ダンジョン生成と固定マップ・複数階・ドア・弾・追跡・線と四角の当たり）、`audio/`（効果音と BGM）、`ui/`（画面の部品と入力）。下の一覧もこの順に並べている（最後に `trailer/`）。

## ファイルの一覧

ファイルごとに、中身と、ゲームに用意してもらうもの（「ゲーム側」の行）を書く。

### core/

- `src/core/loop.ts`: メインループ。`requestAnimationFrame`、dt の上限、システムの実行、描画（`LOOP.render` を呼ぶ。`initRender` が入れる）
  - `addSystem({ name, order, modes, update })`, `stopFrame()`, `runSystems(dt, mode)`, `startLoop()`
  - `LOOP.maxFps`: 1秒に描くフレーム数の上限。0 で画面のまま。速い画面ではあいだのフレームを飛ばす。判定は `frameDue(now)`
  - `LOOP.draw`: false の間は描かない（システムは動く。false にした後の最初のフレームで一度だけ画面を消す）。既定は true
  - `framesDrawn()`: 描いたフレームの数
  - ゲーム側: `LOOP.mode = () => 今のモード名`。動かしたいものを `addSystem` で登録し、最後に `startLoop()`
- `src/core/world.ts`: 振る舞いを持つオブジェクト（Unity の MonoBehaviour に近い）
  - `spawn(obj)`: 毎フレーム `obj.update(dt)` を呼ぶ
  - `obj.dead = true`: 片付け（`onRemove` と、画面に残っているメッシュの破棄）
  - `query(tag)`, `clearWorld(tag)`
  - `worldGroup(tag, order)`: タグごとに更新の順番を分けられる（リストは同じ配列のまま使い続けられる）
  - ゲーム側: 各グループの `.system.modes` に動くモード。オブジェクトに `tag`, `update`, `mesh`
- `src/core/util.ts`: 小さな関数
  - `el`, `rand`, `randi`, `pick`, `clamp`, `shuffle`, `pct`
  - `createRng(seed)`: 同じシードなら同じ並びになる乱数。`rand`・`randi`・`pick`・`shuffle` を持つ
  - `distXZ`: x-z 平面の距離
  - `yawToward`: (dx, dz) を向く yaw。0 が -z、左回りが正
  - `wrapAngle`: 角度を -π〜π に収める
  - `turnToward`: 近いほうへ最大 max だけ向きを変える
  - `isTouch`: タッチの端末かどうか。`initInput` が body に `touch` / `desk` クラスを付ける
- `src/core/streams.ts`: 名前ごとに分けた乱数の列
  - `createStreams(salt)`: 列の名前と、列ごとに種へ混ぜる値（salt）の表から、`seed(n)`・`rng()`・`stream(name)` を持つものを返す
  - `seed(n)`: 種を入れ直し、作った列を忘れる。`rng()` は列を持たない所の乱数、`stream(name)` は種と salt を混ぜた所から始まる列
  - 種を入れていないときは、どれも `Math.random` から引く
  - ゲーム側: 列の名前一覧と salt の表。作ったものを、ゲームの乱数の口として公開する
- `src/core/i18n.ts`: `LANG`, `lang`, `t(key, values)`, `setLang(code)`, `setI18nHook(fn)`, `fillData`, `applyStaticText`, `defaultLang`
  - ゲーム側: `LANG.<code>` を登録する言語ファイル（`ja` は必須で、キーが無いときの予備）。定義に名前を流し込むなら `setI18nHook(fn)` で関数を登録
- `src/core/langslots.ts`: `withLang(table, blank)`
  - 定義の表の各項目に、言語ファイルが入れる項目（名前・説明）の空の値を先に入れる。配列でもオブジェクトでもよい。何も import しないので、データのファイルが読み込み時に呼べる
  - ゲーム側: 言語ファイルが入れる項目の空の値。中身は `setLang` のときに `fillData` で入れる
- `src/core/store.ts`: セーブと小さな保存
  - `encodeStore` / `decodeStore`: セーブを端末間で移す1行のコード。暗号化ではなく、読みにくく・書き換えにくくするだけ
  - `loadStore(key, defaults)`: 保存済みの値を既定値に深く重ねて `{ data, raw }` を返す。読めない保存（JSON でない・オブジェクトでない）は捨てて既定値にする
  - `migrateStore(data, raw, version, migrations)`: 版付きのセーブを今の版へ。`v` の無いセーブは版 0 として、保存された版より上の `[to, migrate]` を順に流し、最後に `v` を今の版にする。型 `StoreMigration<T>`
  - `saveStore`, `clearStore`
  - `packBits` / `unpackBits`: オン・オフの並びを1つ1ビットの短い文字列にする。探索済みのマップのタイルなど
  - `prefGet` / `prefSet`: タブの記憶など小さな値
  - ゲーム側: 既定値を返す関数、今の版の番号、版ごとの変換 `[to, migrate]` の並び
- `src/core/stale.ts`: 古いページ検出。キャッシュに残った古いページなら、最新版の URL へ1回だけ切り替える
  - ゲーム側: `<meta name="build" content="dev">`（ビルドが版番号に書き換え、`version.json` も出す。このファイルはページに埋め込まれる）
- `src/core/feedback.ts`: `openFeedback(info)`（全ゲーム共通の Google フォームを、ゲーム名・ビルド・`info` を記入済みで開く）、`feedbackReady()`、`FEEDBACK.game`、`FEEDBACK_FORM`
  - ゲーム側: 起動時に `FEEDBACK.game` へゲームID。`feedbackReady()` のときだけ送信ボタンを出し、押されたら今の状況をテキストにして `openFeedback` に渡す
- `src/core/analytics.ts`: `track(name, params)`（GA4 のイベントを送る。タグの無いページでは記録だけ）、`TRACK_LOG`（直近50件）、`ANALYTICS.game`
  - ゲーム側: 起動時に `ANALYTICS.game` へゲームID。送りたい出来事で `track` を呼ぶ。タグはビルドが入れる（`vite.config.js` の `GA_ID`）
- `src/core/dev.ts`: 確認用フック
  - `devHook('view-x', rest => ...)`: URL の `#view-x…` で動く確認用の入口
  - `showFps(more?)`: 直近1秒に描いたフレーム数を画面の上の真ん中に出す。`LOOP.maxFps` で飛ばしたフレームは数えない。重さを見るとき。`more` を渡すと、その文字も並べて出す
  - ゲーム側: テストの中身

### render/

- `src/render/render.ts`: three.js の描画まわり
  - `initRender(canvas)`: `<canvas id="gl">` から `renderer` を作り、`LOOP.render` に描画を入れる。`scene`・`camera`・`dynGroup` は読み込み時にできている（`render/fx.ts` が読み込み時に `dynGroup` へ粒を足すため）
  - `canvas`（`#gl`）, `renderer`, `scene`, `camera`, `dynGroup`, `resize`, `shared`, `basicMat`, `lineMat`, `disposeTree`, `textSprite`
  - 手に持つ銃: 部品の一覧から組み立てる `buildViewmodel` と、別パスで描く `gunScene`, `gun`, `renderGun`
  - `drawStats()`: 直前のフレームで描いた回数と三角形の数。シーンと手に持つ銃の両方の分を足したもの
  - ゲーム側: `<canvas id="gl">` を `initRender` に渡す。描くのは engine の `LOOP.render`（`initRender` が入れる）
- `src/render/paint.ts`: 絵を描く道具
  - `paintTex(seed, fn, size?, repeat?)`: シードから描く正方形の絵のテクスチャ。同じシードなら同じ絵
  - `paintRand(seed)`: その乱数
  - `canvasTex(w, h, fn)`: 好きな大きさの絵
  - `poolTex()`: 白い柔らかい光だまり。色はマテリアルで付ける
  - 筆づかい:
    - `grime`（汚れ）, `grain`（細かい粒）, `oval`
    - `smudge`（隣のタイルへ続くぼかし）
    - `stripes`（斜めの警告の縞）
    - `words`（引き伸ばされる面に書く文字）
    - `block`（左上から照らした箱）
    - `soil`（下の方の汚れと点）
  - 型 `Paint`、`PAINT_SIZE`（256）
  - ゲーム側: 描く関数（2D コンテキストと乱数を受ける）とシード、絵の大きさ。全体を覆う筆づかいは、渡さなければキャンバスの大きさを使う
- `src/render/windows.ts`: 外が見える窓。壁に穴は開けない
  - `buildWindowPanes(faces, wallH)`: 窓のガラスに、ステンシルに印を付ける板を置く。型 `WindowFace`
  - `buildBackdrop(map, radius, height)`: 目のまわりの円筒の遠景を、印の所にだけ描く
  - `seenThrough(src, into, clip?)`: `WindowFace.into` の窓の所にだけ、世界の中の場所の複製を描く
  - `keepOutOfPanes(src)`
  - `buildOutsideCards(cards, look, bandRadius)`: 窓の外の通りに立つ物。抜けのある絵を十字に組んだ板か、地面に平らに敷く板（`flat`）。型 `OutsideCard`
  - `buildWindowFrames(faces, wallH, color)`: 窓のまわりと桟に、壁から出っ張った枠を立てる。斜めから見たときに、外の景色が壁に貼り付いて見えないように
  - `WINDOW_ORDER`
  - ゲーム側: 窓のある面とガラスの長方形（面の 0〜1）、遠景の絵（円筒に巻く横長の絵）と円筒の大きさ。遠景は、動かないグループに入れる
- `src/render/fx.ts`: パーティクル（`burst`）と爆発の光（`fireball`）、`clearFx()`。システム `FX.particles` / `FX.fireballs` をエンジンが登録する
  - ゲーム側: 動かすモードを `FX.particles.modes` などに入れる（入れなければ全モードで動く）
- `src/render/feel.ts`: 撃つ・着地・被弾・爆発に合わせた画角・カメラの揺れ・ヒットストップ
  - `newFeel(baseFov)`: 状態 `FeelState`（画角 `fov`・揺れ `shake`・止める残り `stopT`・揺れの向きの種 `seed`）を作る
  - `addShake(f, amount)`・`addShakeCapped(f, amount, max)`: 揺れを足す。後者は `max` で止める（負の量は足さない）
  - `setHitStop(f, seconds)`・`extendHitStop(f, seconds)`: 止める時間を入れる・長い方を残す
  - `feelStep(f, dt, boosting, baseFov, tune)`: 1フレーム進め、画角・カメラのずれ（`THREE.Vector3`）・止まっているかを返す。揺れの向きは固定の並びから出し、`Math.random` は使わない
  - `playerHits(events)`: 撃った物・殴った物が当てた敵と倒した敵の id を集める（`HitEvent` の `kind`・`enemy`・`weapon`・`hit`・`id` を読む）
  - 型 `FeelState`・`FeelStepTune`・`HitEvent`・`PlayerHits`
  - ゲーム側: どの出来事でどれだけ揺らすか・止めるかの表、画角の目標と寄る速さ、揺れの減り方（`FeelStepTune`）
- `src/render/materials.ts`: ステージと敵で共通の、名前で引くテクスチャとマテリアル
  - `defineTexture(name, { src, size?, repeat? })`: 描く関数か画像の URL
  - `defineMaterial(name, def)`: 表面 `map`・光る部分 `glow`・色・発光・ライトの有無・透明度
  - `texture(name)`, `material(name)`（共有）
  - `ownMaterial(name)`: 1体用。被弾で光らせる
  - `texturesReady()`: 画像の読み込み待ち
  - `buildParts(parts, { own? })`: 箱・円柱などの部品から模型を組む。ジオメトリは共有
  - ゲーム側: テーマのテクスチャ（描き方か画像）とマテリアルの定義、敵や小物の部品の並び
- `src/render/parts.ts`: 模型の部品
  - `boxGeo(w, h, d)`・`cylGeo(rt, rb, len, seg?)`・`ballGeo(r, detail?)`: 大きさごとに1つ作って共有する
  - `at(geo, mat, x?, y?, z?, along?)`: メッシュをその位置に置く。`along` に `'x'`・`'z'` を渡すと、円柱の軸をそちらへ寝かせる
  - ゲーム側: これで組む（部品の一覧から組む `materials.ts` の `buildParts` とは別の形）
- `src/render/camera.ts`: 世界の箱と点を画面へ投影する純粋な関数
  - `screenRect(box, cam, width, height)`: 箱の8隅を投影した外接四角（`ScreenRect`）を画面の内側に切る。隅がカメラの後ろか、四角が画面の外なら null
  - `screenXOf(x, y, z, cam)`: 点の画面の x（-1 が左端、1 が右端、端で切る）。カメラの後ろなら null
  - `cameraBoxesOfRect(rect)`: 地面の四角（`GroundRect`）から、線の見通しに使う箱を作る。上面の無い四角は 100m まで
  - ゲーム側: カメラと画面の大きさ。カメラの行列は最新にして渡す
- `src/render/quarterCamera.ts`: 見下ろしのカメラの姿勢と、画面の点が地面に当たる所
  - `quarterPose(target, tune)`: 見る点とカメラの位置。`followQuarter(prev, pose, dt, tune)`: 時間定数 `lag` で前の姿勢から寄せる
  - `quarterPoseFromCutscene(shown)`: カットシーンが見せた姿勢から始める。`groundPoint(pose, fov, aspect, ndc, y)`: 画面の点が高さ `y` の面に当たる所（地平線より上なら null）
  - `quarterTuneFrom(params, base)`: URL の `q.<名前>` で調整値を上書きする（読めない値・範囲外・知らない名前は無視）
  - 型 `QuarterTune`・`QuarterPose`
  - ゲーム側: 調整値の表
- `src/render/modelKit.ts`: 模型を1つの形に組む道具。頂点色つきの三角形を積み、1つの `BufferGeometry` にする
  - `createKit(seed, uvMetres?)`: 種から同じ模型を作る。`box`・`prism`・`loft`・`bevelBox`・`turned`・`tilted`・`rod`・`bag` で形を置き、`face`・`decal`・`slab` で面に模様を貼る。`geometry()` が `position`・`normal`・`uv`・`color` を持つ形を返し、`count()` は三角形の数
  - `sequence(seed)`: 同じ種から同じ並びを返す小さな乱数。`darken(below, until, floor)` は下ほど暗くする
  - 型 `Kit`・`Face`・`V`
  - ゲーム側: 種・色・寸法と、`uvMetres`（絵1枚が覆うメートル）
- `src/render/mechShapes.ts`: 兵器や建物の部品になる手続き形状。どれもメートルの `BufferGeometry`
  - `plateGeometry(w, h, d, bevel, segments?, taper?)`: 角と長い辺を面取りした板。`taper` で上・前を細くし、前を下げ、片側を斜めに切れる
  - `tubeGeometry(r, len, axis, seg?)`・`ringGeometry(r, tube, axis, seg?)`・`pistonGeometry(r, len, axis, extend?)`・`boltsGeometry(r, count, bolt, axis)`・`flameGeometry(r, len, seg?)`: 筒・輪・ピストン・ボルト列・炎（`flameGeometry` は z = 0 から伸びる）
  - `bakeGeometry(geo, at, rot?)`: 位置と向きを形に焼く。`projectUV(geo, tile)`: 面の向きに合わせて UV を貼る。`mergeShapes(geos, groups?)`: 形を1つに結合する（`groups` なら形ごとのグループを残す）
  - 型 `ShapeAxis`・`PlateTaper`
  - ゲーム側: 寸法・軸・分割数・面取り。色は材質か、形に焼く頂点色で付ける
- `src/render/groundShadow.ts`: 地面に置く柔らかい接地影
  - `buildGroundShadow(def)`: 種類ごとに1つの `InstancedMesh` を作り、動かない種類はその場に置く
  - `drawGroundShadow(view, spots)`: 動く種類の影を、このフレームの場所（`GroundShadowSpot` の `x`・`y`・`z`・`radius`）へ置き直す。`y` は地面の高さで、板は `lift` だけ上に置く
  - `removeGroundShadowView(view)`: シーンから外し、板と絵を解放する。`groundShadowMeshName(name, kind)` は種類のメッシュの名前
  - 型 `GroundShadowDef`（`name`・`kinds`・`moving`・`opacity`・`lift`・`color`・`disc`・`capacity`・`staticSpots`）・`GroundShadowView`・`GroundShadowSpot`
  - ゲーム側: 何に影を付けるか、種類ごとの大きさ・濃さ・高さ・色・置く場所と、板に貼る柔らかい丸い絵
- `src/render/merge.ts`: 部品の多い模型を、少ない回数で描く。`mergeParts(root, keep)`（一緒に動く部品を、材質ごとに1つのメッシュにまとめる。見た目は変わらない）
  - ゲーム側: 動く部品とコードが触る部品を `keep` に渡す。模型を作った直後、描く前に一度呼ぶ
- `src/render/chunks.ts`: 区画ごとに描く
  - `chunkInstances(group, 大きさ)`: 直下の InstancedMesh を、置いた位置で区画ごとのまとまりに分け直し、区画と範囲の箱を返す
  - `cullChunks(区画, 元のまとまり, カメラ, 距離, 残す条件?)`: 画面に入っていて、距離より近い区画だけを見せる。three.js r128 は InstancedMesh を画面外でも描くので、そのかわり
  - ゲーム側: レベルを作ったあと、`mergeFlat` の前に一度 `chunkInstances`。毎フレーム、カメラが動いたあとに `cullChunks`
- `src/render/batch.ts`: 小さな物をたくさん置くとき、種類ごとに1つのインスタンスメッシュで描く。`batcher(group)` が `put(種類, 作り方, x, y, z, ry, rx, scale)` と `done()` を返す（作り方は種類ごとに最初の1回だけ呼ぶ）
- `src/render/tilemesh.ts`: タイルで組んだステージのメッシュ。絵・壁の高さ・天井の色はゲームから渡す
  - `wallTiles`: 見えている壁のタイル
  - `addFloor`・`addWalls`・`addDecks`・`addRamps`・`addCeiling`・`addTilePlanes`
  - `addSunkSides(side, ground, group)`: 低い床への段の面を描く
  - `wedgeGeo(slices)`: 坂の形。0 は横が三角形1枚、n は n 枚に切って段差の横と同じ絵の貼り方
- `src/render/mergeflat.ts`: 動かない、色だけの物をまとめて描く。`mergeFlat(root)`（照明を受けない・絵を貼らない・不透明な材質のインスタンスメッシュを、1つのメッシュにまとめる）
  - ゲーム側: 小物を作り終えたあとに一度呼ぶ。動かす・色を変える・あとで数える物には使わない
- `src/render/fogcull.ts`: 霧の向こうの物を描かない。`hideInFog(things, eye, fog, reach)`（目からの距離が霧の終わり＋ `reach` を超えた `mesh` を隠す）
  - ゲーム側: 動く物（敵など）の一覧と目の位置を渡して、毎フレーム、物が動いたあとに呼ぶ。霧を受けない材質を持つ物には使わない

### world/

- `src/world/tiles.ts`: タイルの世界
  - `TileGrid`: 地形1枚を表すオブジェクト。`createTileGrid(world)` で作る。複数作っても互いに影響しない
    - メソッド: `inBounds`, `isSolid`, `isFloor`, `solidAt`, `tileIndex`, `floorY`, `blocked`, `blockedDir`, `depenetrate`, `moveCircle`, `hasLOS`, `walkable`, `edgeH`, `passable`, `computeFlow`, `flowAt`, `flowDir`
  - 同じ名前のモジュール関数は「今の地形」（`activeTileGrid()`）に対するもの
  - 定数: `T`=4, `STEP`, `RISE`, `DECK_H`, `COVER_H`, `DOOR_PASS`（ドアが開いているとみなす開き具合）
  - 今の地形の `W`, `H`, `grid`, `hgt`, `ramp`, `cover`, `flow`
  - 地形に依存しない `tileCoord`, `tileCenter`
  - 辺の番号: `SIDE_PX`・`SIDE_NX`・`SIDE_PZ`・`SIDE_NZ`, `SIDE_STEP`, `OPPOSITE_SIDE`
  - ゲーム側:
    - 地形を生成して `setTileWorld({ W, H, grid, hgt, ramp, cover, flow, flowQ })` で今の地形に渡す
    - 複数の地形を持つときは、`TileWorld` ごとに `createTileGrid` する
    - ドアを使うなら `TileWorld` に任意の `door`・`doorOpen` を足す（ロックは `doorLock`。`lockDoor` が作る）（無い地形は今までと同じ計算。詳しくは下の `doors.ts` と SPEC 4.3）
- `src/world/dungeon.ts`: 部屋と通路のダンジョン生成。乱数は渡した `Rng` だけから引く（同じシードなら同じ地形）
  - `generateDungeon(opts, rng)` → `{ W, H, maps, rooms }`: 部屋を置く・通路でつなぐ・大きい部屋に高台か柱・瓦礫・橋
  - `hall` オプション: 入口が1つだけの部屋を足す（ボス部屋など）。通路はその部屋を避け、ドア付きの通路1本でつなぐ。結果の `hall` に部屋の番号とドアのタイル
  - `generateArena(size, from, to, pillars)`: 開けたアリーナ
  - `tileWorldOf(data)`: マップから `TileWorld` を作る（配列はそのまま、`flow` は新しく）
  - 単体で使える `addPlatform`, `addRubble`, `addBridges`
  - `sinkRect(maps, w, room, skip?, coverH?)`: 部屋の中の長方形を床より低くする
  - `forEachRoomTile(room, fn)`: 部屋の全タイルを回る
  - `addDoorways(maps, size)`: 部屋の出入口にドアを置く（`doors: true` で `generateDungeon` が呼ぶ）
  - `setDoor(maps, k)`: ドアを1つ置く
  - 型 `Room`, `TileMaps`（`grid`, `hgt`, `ramp`, `cover`, `roomOf`、ドアのあるマップだけ `door`, `doorOpen`）, `DungeonOptions`
  - ゲーム側: 生成の設定（`DungeonOptions`: 広さ・部屋数・部屋の大きさ・通路の幅・高台の確率・瓦礫の確率・橋の数・高さ・`doors`）と `Rng`。結果の `maps` はそのまま `setTileWorld` に渡せる。危険床・開始部屋など、ゲームのルールで決める部分はゲームが足す
- `src/world/tilemap.ts`: 文字の行から作る固定マップ。`tileMapFromRows(rows, legend?, rooms?)` → `{ W, H, maps, rooms }`、`DEFAULT_LEGEND`（ドアの文字 `+` を含む。ドアのある行があるときだけ `maps.door`・`maps.doorOpen` ができる）
  - ゲーム側: 行の配列。凡例（下）を変えたいときは `legend`
- `src/world/floors.ts`: 階を重ねたマップ
  - `createFloors(worlds, baseY, links)`: `Floors`（階ごとの `TileGrid`、各階の床の基準の高さ `baseY`、リンク `FloorLink`）を作る。リンクの誤りは、どのリンクが悪いか書いた例外
  - `feetY(f, floor, x, z)`: その階の床の高さ。ワールド座標
  - `linksAt(f, floor, i, j)`: そのタイルのリンク。`createFloors` で引ける形にしてある
  - `floorReach(f, from, use?)`: `from` から歩いて＋リンクを通って行ける床を、階ごとの `Uint8Array`（1 = 行ける）で返す。渡るのは `use` が true のリンクだけ（省略で全部）。ドアは開閉に関係なく床
  - `unreachableFloorTiles(f, from, use?)`: 行けない床の `FloorSpot` の一覧。生成したマップの検査用。階段だけで全部の階に行けるか、なども見られる
  - `floorFlow(f, target, use)`: 全部の階にまたがる `target` への経路で各階の `flow` を上書き。渡るのは `use` が true のリンクだけ
  - `flowLink(f, floor, i, j, use)`: そのタイルから目標に近づくリンク
  - `crossLink(f, m, use)`: 立っているタイルのリンクの反対側へ移す。出てきたタイルから出るまでは渡り直さない
  - `otherEnd(l, floor, i, j)`
  - 型 `FloorSpot`（`floor`, `i`, `j`）, `FloorLink`（`kind`, `a`, `b`）, `Floors`, `FloorMover`（`floor`, `x`, `z`, `linkTile?`）
  - ゲーム側: 階ごとの `TileWorld` と `baseY`、リンクの一覧。リンクの `kind`（'stairs' など）はゲームが決める文字列で、engine は読まない。どのリンクを使うか（`use`）と、いつ渡るか（踏んだらすぐ、エレベーターが動き終わったら、など）はゲームが決める
- `src/world/walls.ts`: 壁のタイルの向きと外壁。乱数なし
  - `floorSides(d, k)`: 床から見える面の向き
  - `wallSide(d, k)`: `'outer'` 外壁・`'inner'` 1タイルの厚さの間の壁・`null`
  - `facesToward(d, k, [dx, dz])`: その向きを見る面があるか
  - `alongOpen(d, k, beyond)`: 空に開いた中庭に面した壁の、壁ぞいの位置。内と外で窓の列をそろえるのに使う
  - `facadePicture(inside, isWindow, outer, pick)`: 壁の外側の面の絵を、内側の絵にそろえて選ぶ。内に窓があれば外も窓
  - 型 `WallMap`（`W`・`H`・`maps.grid`）
  - ゲーム側: どの絵をどの壁に出すか（窓は外壁だけ、など）と、どの向きを何と見るか（夕日の向きなど）
- `src/world/geometry.ts`: 線と箱の当たり（スラブ法）。乱数なし
  - 型 `Aabb`（軸に沿った箱）、`RayHit`（当たった箱の番号 `index` と、線に沿った距離 `dist`）
  - `fireRayHit(...)`: 原点から向きへ伸びる線が、`range` m 以内で最初に当たる箱と距離。向きは正規化しなくてよい。`skip` に渡した箱（同じオブジェクト）は無視する
  - `fireRay(...)`: 最初に当たる箱の番号。当たらなければ -1
  - ゲーム側: 箱の一覧と、線の原点・向き・長さ
- `src/world/collide.ts`: 平面（XZ）で円と回った四角の当たりと押し出し。乱数なし
  - 型 `GroundRect`（真ん中 `x`・`z`、回す前の半分の幅 `halfW`・奥行き `halfD`、向き `yaw`、上面の高さ `top`、坂 `ramp`）
  - `rectBox(rect)`・`rectBoxes(rect)`・`rectBoxCount(rect)`: 四角を、線が当たる箱にする。坂は面に沿った段の箱の集まりにする
  - `rectDistance(rect, x, z)`: 点から四角までの距離（中なら 0）。`isFar`: 円が届かないほど遠いか（三角関数なしの上限）
  - `rectGap(a, b)`: 2つの四角の最短距離
  - `surfaceAt(rect, x, z)`: 四角の上面の高さ。坂は低い端の 0 から高い端の `top` へ線形に変わる
  - `groundAt(x, z, radius, rects, maxTop)`: 円が立つ所のいちばん高い面。`groundIsRamp`: その面が坂か
  - `pushOutCircle(x, z, radius, rects, over?)`: 円を四角の外へ押し出し、新しい真ん中と押した向きを返す。`over` より低い面の四角には押されない
  - ゲーム側: 四角の一覧・円の半径・歩く物の高さと段の高さ（`over`）
- `src/world/viewGround.ts`: 見下ろしのカメラが地面に映す四角形の純粋な計算（three も DOM も読まない）
  - `viewGround(feet, tune, aspect, margin)`: 画面の四隅を足元の水平面に当てた四角形（`Quad`）。地平線より上の隅は 400m 先で切る。`margin` は各辺を外向きに広げる余白
  - `insideQuad(quad, x, z)`: 点が四角形の中か（辺は内側）
  - 型 `Quad`・`GroundPoint2`・`ViewGroundTune`（方位・高さ・後ろ・先読み・見る高さ・画角）
  - ゲーム側: 足元の位置と、この計算が読む調整値
- `src/world/stairwells.ts`: 別々に作った階を、あとから階段室とエレベーターでつないで建物にする。乱数は渡した `Rng` だけ
  - `makeRoute(floors, rng, reach?)`: 最上階から最下階まで全部の階を1回ずつ回る順番
  - `gapOf(cfg, up)`・`groundsOf(cfg, floors)`: 階の間隔と各階の地面の高さ。`cfg.gaps` で階ごとに変えられる
  - `placeLink(maps, keepOut, stairs, up, lo, at, rng, cfg?)`: 1歩ぶんの階段室かエレベーターを、直前に着いた所から部屋を `roomsBetween` 個はさむ場所に置く。中で `addStairs`・`addLift`
  - `allReached(maps, links, startIdx, cfg?)`: 開始部屋から全部の床へ行けるか
  - `markLinkOpenings(floors, maps, links)`: 各階の、リンクのまわりの描き分け `FloorOpenings`（床の穴・床を描かない・天井なし・すき間を埋める壁）
  - `noOpenings(size)`
  - 部品: `carveCorridorFrom`（いちばん近い床まで幅1の通路を掘る）, `allSolid`, `markAround`, `around`, `roomsOnWay`, `roomDoors`, `roomTiles`, `thinDoorPairs`（短い通路の両端のドアを1つにする）
  - `stripOf(cfg)`
  - 型 `BuildingLink`・`StairwellConfig`、既定値 `STAIRWELL_DEFAULTS`
  - ゲーム側: 階の数と、階ごとの `generateDungeon` の結果、`keepOut`（通路を通さないタイル。階ごと）、順路のどの1歩を階段室にするか。階の上の物（ボス部屋・危険床など）はゲームが決める
- `src/world/slots.ts`: 小物の置き場所
  - `slotsOf(data)`: 壁の面・部屋の隅・真ん中・部屋の床・通路・ドアの置き場所 `Slot`
  - `placeProps(data, rules, rng, keep?)`: `PropRule` の小物を置き場所に割り当てて `Placement`（`id`, `slot`）を返す。ふさぐ小物は通路・ドアの前・`keep` を避け、歩いて行ける範囲を減らさない
  - ゲーム側: テーマの `PropRule`（id、置ける種類、ふさぐか、数、同じ小物の間隔）と、空けておくタイル `keep`。メッシュとふさぐ小物の当たり判定はゲームが作る
- `src/world/doors.ts`: 近づくと開くドア。乱数なし
  - `updateDoors(grid, movers, dt, cfg?)`: `grid.world.door` の印のあるタイルの `doorOpen`（0 = 閉、1 = 全開）を動かす
    - `movers`（`{ x, z, r }` の並び）のだれかがドアのタイルの中心から `sense` m 以内か、タイルに重なっていると開く
    - 全員がいなくなって `closeDelay` 秒たつと閉じる。重なっている間は閉じない
    - 速さ・感知する距離・閉じるまでの待ちは `DOOR_SPEED`・`DOOR_SENSE_R`・`DOOR_CLOSE_DELAY`（`DoorConfig` で差し替え可）
    - ドアのタイルの一覧は最初の呼び出しで作る
  - `lockDoor(world, k, on?)`: ドアをロックすると、だれが近くにいても開かず、すぐ閉じる（タイルに重なっているキャラがいる間だけ待つ）。経路と到達チェックもロック中のドアへは入らない
  - `isDoorLocked(world, k)`: ロックの状態を読む
  - 型 `DoorConfig`, `DoorMover`、engine の中だけで使う既定値 `DOOR_DEFAULTS`（`updateDoors` が使う。ゲームは `DOOR_CFG` を持つ）
  - ゲーム側: その階（地形）にいるキャラの一覧を毎フレーム `movers` に渡す。`doorOpen` を見て、ドアの見た目（スライドなど）を動かす。閉じ込める部屋や、条件を満たすまで開けないドアは `lockDoor` でロックする
- `src/world/lifts.ts`: 乗ると自分で動くエレベーター
  - `createLift(link)`: `Lift` を作る
  - `updateLift(f, lift, rider, dt, cfg?)`: 毎フレーム呼ぶ。乗り場に `wait` 秒立つと `'depart'`、`ride` 秒で反対側へ移して `'arrive'`
  - `liftProgress(lift)`: 0〜1
  - `liftTarget(lift)`: 行き先
  - `useFloor(f, floor)`: その階の地形をモジュールの関数に渡す
  - 既定値 `LIFT_WAIT`, `LIFT_RIDE`
  - ゲーム側: どのリンクをエレベーターにするか、乗れるキャラ（`rider`）、`cfg`（`Partial<LiftConfig>`）。乗っている間の見せ方とキャラを止めるのはゲーム
- `src/world/projectiles.ts`: 弾の汎用部分
  - プール: `takeFromPool`, `clearPool`
  - `stepProjectile`: 細かく刻んだ移動。刻むたびにゲームの判定を呼ぶ
  - `projHitsTerrain`: 地形との当たり
  - `steerToward`: 追尾
  - 弾幕の方向: `ringAngles`, `aimFan`
  - ゲーム側: 弾の項目と、当たったときの処理（判定関数として渡す）
- `src/world/steer.ts`: `steerChase`: 見えていれば近づく（近すぎたら回り込む）、見えなければ経路をたどる、仲間と押し合う。乱数の元を渡せる（省略すると `Math.random`）
  - ゲーム側: 速さ・保つ距離・押し合う相手のリスト

### audio/

- `src/audio/audio.ts`: 効果音の合成（`tone`, `noiseBurst`, `sweepTone`, `gunshot`）、`sfx(name)`、`audioInit`, `sfxVolume`
  - ゲーム側: `Object.assign(SFX, { 名前: () => {...} })` で効果音のレシピを入れる。音量は `setVolumes(sfx, bgm)`（0〜1）
- `src/audio/music.ts`: BGM の再生（`setMusic(name, boss)`, `setMusicMix(kind)`, `musicVolume(duck)`, `musicTick`）、`SCALES`
  - `bossArrangement(st)` は、`mel` を持ち `arp` を持たない曲では旋律をそのまま残し、打楽器と8分のベースだけを強くする
  - ゲーム側: `MUSIC_STYLES`（曲調）と `LAYER_MIX`（層の混ぜ方）に `Object.assign` で中身を入れる
  - 名前の扱いは `MUSIC` にも `Object.assign` で渡す（SPEC「音」）
    - `fallback`: 予備の曲の名前
    - `mixOf(name, boss)`: 混ぜ方の選び方
    - `fadeOf(mix)`: その混ぜ方に切り替わる速さ

### ui/

- `src/ui/ui.ts`: `toast(msg, ms)`, `banner(code, sub)`, 全画面（`enterFs`, `exitFs`, `toggleFs`, `isFullscreen`）
  - `keepAwake(on)`: 画面のスリープを止める Screen Wake Lock。on の間は、ページが裏に回って外れても、見えるようになったときに取り直す。`navigator.wakeLock` が無い環境や取得の失敗では何もしない
  - ゲーム側: `#toast`, `#banner`（`#bannerCode`, `#bannerSub`）。遊んでいる間だけ `keepAwake(true)`、終わったら `keepAwake(false)`
- `src/ui/dom.ts`: HTML の文字列で組む画面の小さな部品
  - `rowsHTML(rows)`: ラベルと値の組を `<dl>` の中身にする
  - `onDataClick(root, ...table)`: `[data-属性]` の付いた要素のクリックを、表の最初に当たった属性の関数へ値つきで渡す。型 `DataClick`
  - ゲーム側: `<dl>` の見た目と、`data-` 属性を付けた HTML
- `src/ui/hitdir.ts`: 被弾方向の表示。`createHitDirs({ container, view, camera, time, max?, className? })` が `{ show(x, z), update(dt), list }` を返す。視界の外から当たったときだけ、攻撃元を指す弧を出し、振り向きに合わせて向きを追って薄れる
  - ゲーム側: `container`（照準の中心に置いた幅0・高さ0の要素。Sector Dive は `#hitDirs`）、`view()`（`x`・`z`・`yaw`。yaw は左が正）、`camera`、表示時間 `time`（秒）、弧の見た目の CSS（`className`、既定 `hdir`）。被弾で `show`、毎フレーム `update`
- `src/ui/hitmark.ts`: ヒットマーカー（撃った弾が当たったとき、照準の上に少しだけ出る印）。`createHitMark(要素, 秒)` が `show(crit?)` と `update(dt)` を返す
  - ゲーム側: 要素と見た目（CSS。クラス `on` の間は見える、会心では `crit` が付く）を用意する。当たったら `show`、毎フレーム `update`
- `src/ui/minimap.ts`: 上から見たタイルの地図。大きさの単位はキャンバスの幅の 1/160
  - `drawTileMap(canvas, ctx, { tile, overlay?, markers, viewer, viewerColor? })`: 次の順に描く
    1. タイル（`tile(k)` が色と濃さを返したものだけ）
    2. 重ね塗り
    3. 印（`square`・`ring`・`dot`、ラベル付きも可）
    4. 見ている人の向きの矢印
  - ゲーム側: どのタイルを何色で描くか（見た場所だけ、など）と、印の一覧（位置はワールドの x・z）
- `src/ui/floormap3d.ts`: 3D の詳細マップ。自分の WebGL レンダラーで描く
  - `createFloorMap3D(canvas)` → `{ build(floors, style, tileSize), draw(view), yaw, pitch, dispose() }`
  - 描くもの: 全部の階をタイルの板として重ね、リンクを角柱（か坂の板）、高さのある空間を箱、自分を矢印で描く。階ごとに建物の外周と階の名前も出せる
  - 操作: 1本指のドラッグで回し、2本指でズームと移動（マウスはホイールと右ドラッグ）
  - ゲーム側: 表示するタイルと色（`style.tile(floor, k)`）、リンクの色（`style.link(l)`）、階の間隔 `gap`、自分の階と位置・向き、印
- `src/ui/settings.ts`: 設定パネル。`SETTINGS.items` に並べた設定を、ページの `[data-settings="<場所>"]` の要素すべてに描き、どれかで変えると全部を描き直す（スライダーは動かしている間、ほかのパネルのつまみと値だけを追わせる）
  - 種類: `toggle`（オン・オフ）・`choice`（切り替えボタン）・`range`（スライダー。`format` を渡すと値も出す）・`button`
  - `show()` が false の項目は出さない
  - 言語と全画面は `languageSetting(label, change)`・`fullscreenSetting(label)` で作れる
  - `renderSettings()`
  - ゲーム側: `SETTINGS.items`（ラベル・値の読み書き）、`SETTINGS.onOff`（オン・オフの文言）、`SETTINGS.onChange(key)`（保存や反映）。見た目はゲームの CSS（`.toggle`・`.seg`・`.sens`）
- `src/ui/share.ts`: 画像のシェアのブラウザ側の部品
  - `canShareFile(file)`
  - `shareNative(file, text)`: `'shared'`・`'cancelled'`・`'failed'`
  - `canCopyImage()`
  - `copyImage(blob)`: 成功したか
  - `saveFile(blob, filename)`: 画像に限らず Blob をファイルとして保存
  - `openXPost(text)`: X の投稿画面を開く
  - カードを描く補助:
    - `fitText(ctx, 文字, 幅)`: 収まらなければ「…」で切る
    - `drawGrid(ctx, w, h, 間隔, 色)`: 1px の格子
  - ゲーム側: 画像（`Blob`）と投稿文、ファイル名。パネルの要素・文言・解析イベントはゲームが持つ（スマホは `shareNative`、失敗したらパネル、PC はコピー・保存・X 投稿のボタン）
- `src/ui/input.ts`: 入力
  - `initInput({ touch, fire, fire2 })`: ページの要素を受け取り、イベントの登録と body の `touch` / `desk` クラスを付ける
  - キー: `keys`（右の Shift などは左のキーとして入る。`normalizeCode`）
  - マウスとポインタロック: `requestLock`, `exitLock`, `locked`, `mouseFire`
  - タッチの移動スティック（`joy`）と視点ドラッグ
  - 押しっぱなしの射撃ボタン: `fireHeld`, `fire2Held`
  - `tapBtn(btn, fn)`, `releaseInputs`
  - ゲーム側: `INPUT` に `active`, `look`, `sens`, `key`, `pause`, `lockChanged` を入れる。`#touch`, `#joyBase`, `#joyKnob`, `#btnFire`, `#btnFire2`, `<canvas id="gl">`
- `src/ui/keymap.ts`: 操作 → キーの割り当て。操作の名前はゲームが決め、engine は何をする操作か知らない。知らない操作の名前は例外（打ち間違いを見逃さない）。右の Shift・Ctrl・Alt・Meta は左と同じキーとして扱う（`input.ts` の `normalizeCode`）
  - `defineActions([{ id, keys }])`: 操作と既定のキー。1操作に `KEYS_PER_ACTION` = 2つまで。既定が重なる・3つ以上・同じ操作の二重定義は例外。呼び直すと全部を置き換える
  - `actionDown(action)`: そのキーのどれかが押されているか
  - `actionOf(code)`: キーがどの操作か。無ければ null
  - `keysOf(action)`
  - `bindKey(action, slot, code)`: スロットにキーを割り当てる。ほかの操作が持っているキーはその操作から外し、外れた操作の名前を返す。同じ操作の別スロットのキーなら入れ替える
  - `resetBindings()`
  - `exportBindings()`: 全部の操作のキー
  - `changedBindings()` / `importBindings(saved)`: セーブ用の形 `{ 操作: [キー, …] }` の出し入れ。保存するのは既定と違う操作だけなので、あとで既定を変えると、触っていない操作には新しい既定が届く。読み込みは、知らない操作・おかしな値を無視し、無い操作は既定のキーで補う
  - `keyLabel(code)`: 画面用の短い名前。`KeyW` → W、`ArrowUp` → ↑、`ShiftLeft` → Shift
  - ゲーム側: 起動時に `defineActions` で操作と既定のキーを登録し、保存した割り当てを `importBindings` で入れる。キーを調べるときは `keys.KeyW` ではなく `actionDown('forward')`、`INPUT.key(e)` では `actionOf(e.code)`。割り当てを変える画面（キーの待ち受け）と文言はゲームが作り、変えたら `changedBindings()` をセーブに入れる
- `src/ui/touchlayout.ts`: タッチボタンの配置（`applyLayout`, `buttonLayout`）と配置の編集（`openLayoutEditor`, `closeLayoutEditor`）
  - `initTouchLayout()`: `#touch` の操作を登録する（`applyLayout` の前に呼ぶ）
  - ゲーム側: `TOUCH_LAYOUT` に `defs`, `first`, `edits`, `reset`, `save`, `afterApply`, `onOpen`, `onClose` を入れる。`data-lb` の付いたボタン、`#layoutBar`, `#lbName`

### trailer/

- `src/trailer/script.ts`, `src/trailer/film.ts`: トレイラーの台本を読む `parseScript(text)`, `setting`, `sceneAt`。台本から1コマずつ撮る `runTrailer(game, musicOnly)`（開発時だけ。`npm run trailer` が動かす。tools/trailer/README.md）
  - ゲーム側: `TrailerGame`: 台本の言葉のチェック、場面の始まり、毎コマの手の動き、BGM、タイトルの見た目

`tileMapFromRows` の凡例（`DEFAULT_LEGEND`。`legend` で文字と高さを差し替えられる）:

| 文字 | 意味 | `grid` / `hgt` / `ramp` / `cover` |
|------|------|-----------------------------------|
| `#` | 壁 | 0 / 0 / -1 / 0 |
| `.` | 床 | 1 / 0 / -1 / 0 |
| `=` | 高台（高さ `deckH` = `DECK_H` 2m） | 1 / `deckH` / -1 / 0 |
| `c` | 遮蔽物（高さ `coverH` = `COVER_H` 1.2m） | 1 / `coverH` / -1 / 1 |
| `>` `<` `v` `^` | 坂。上る向きが +x / -x / +z（次の行）/ -z（前の行）。`ramp` は順に 0 / 1 / 2 / 3 | 1 / 0 / 向き / 0 |
| `+` | ドア（床のタイルに `door` = 1、`doorOpen` = 0 で閉。`DEFAULT_LEGEND.door`） | 1 / 0 / -1 / 0 |
| `A`〜`Z` | 床。部屋の目印（A = 部屋0 …）。`rooms` を渡さないときだけ部屋になる | 1 / 0 / -1 / 0 |

- 坂のタイルの高さは 0 で、`RISE` 上った先が同じ高さの高台なら、坂の隣に `=` を置けば上がれる
- 行の長さが違う、凡例にない文字、`A` から途切れた部屋の文字は例外にする
- `rooms` を渡したときは、その長方形の中のタイルに `roomOf` を入れる（文字の目印は使わない）

- engine のファイルは、ゲーム固有の名前を読み込み時に使わない（実行時に使うものは上の一覧の「ゲーム側」の行だけ）
- engine を変えたら、使っている全ゲームで確認する。今のところ使っているのは Sector Dive・Sector Dive Extended・`tsume-vim`（`tsume-vim` は `core/analytics.ts`・`core/store.ts` を使う）

## まだ切り出していないもの

どのゲームでもそのまま使えるものは engine に置く。迷うものはゲームに置き、2本目のゲームで要るとわかったときに engine を広げる。今のところ候補は無い。

切り出すときの方針:

- ゲームの状態や操作を engine から直接呼ばず、設定オブジェクト（`INPUT`, `TOUCH_LAYOUT` のような形）やフック関数でゲームから渡す
- HTML の要素の ID を engine が前提にするときは、上の一覧に書く
