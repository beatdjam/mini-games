# 7.1・7.2・7.9 レンダラーと効果

## 7.1 レンダラーと手に持つ銃（render/render.ts）

- `render.ts`: `initRender(canvas)` で `<canvas id="gl">` からレンダラーを作り、`LOOP.render` に描画を入れる。シーン、カメラ、画面サイズへの追従。`scene`・`camera`・`dynGroup` は読み込み時にできている
  - `shared()` を付けたジオメトリとマテリアルは `disposeTree` で破棄しない（`disposeTree` の実体は core/world.ts。入口は `@engine/render`）
  - `disposeTree` がマテリアルの絵（`map`）まで破棄するのは、`material.userData.ownMap = true` のときだけ。その物だけの絵を作ったら、これを付ける
- **手に持つ銃**: 専用のシーン（`gunScene`）に置き、世界を描いたあと奥行きをリセットしてから描く（`renderGun`）
  - 壁や半透明の床に隠れず、銃の部品どうしは奥行きで正しく重なる
  - 形は部品の一覧を `buildViewmodel` に渡して組み立てる

## 7.2 パーティクルと爆発の光（render/fx.ts）

- engine がシステムとして自分で更新する（`FX.particles` / `FX.fireballs` の `modes` で動くモードを決める）
  - 粒は既定では色のついた小さな立方体
  - ゲームが `FX.partMat = (色, 上へ昇る粒か) => マテリアル` を入れると、粒のマテリアルをゲームが決められる（形を変えるなら、`parts` の各メッシュのジオメトリを共有のものに差し替える）

## 7.9 接地影（render/groundShadow.ts）

- 影は、地面に伏せた半径 `radius`（m）の平らな板で、中心が濃く外へ薄れる1枚の絵（ゲームが渡す）を貼る。three の影（shadow map）は使わない
- 種類（ゲームが付ける名前）ごとに1つの `InstancedMesh`。`kinds` の順にグループへ入れ、名前は `<name>-<kind>`。ゲームは種類・大きさ・濃さ・高さ・色・場所を引数で渡す
- `buildGroundShadow(def)`: 種類ごとのメッシュを作り、`moving` に入っていない種類は `staticSpots(kind)` の場所に置いて見せる。`capacity(kind)` が1種類の上限。板は `lift`（m）だけ地面から上げる
- `drawGroundShadow(view, spots)`: `moving` の種類を空にしてから、`spots[kind]` の各 `GroundShadowSpot` を置く。`x`・`z` と地面の高さ `y` に `lift` を足した所へ、半径 `radius` の2倍に広げた板を置き、入りきらない分は捨てる。1枚も無い種類は隠す
- `removeGroundShadowView(view)`: グループをシーンから外し、板の形と材質を解放する。絵（`disc`）は解放しないので、もう使わないならゲームが `dispose()` する。`groundShadowMeshName(name, kind)` は種類のメッシュの名前
- 型 `GroundShadowDef`（`name`・`kinds`・`moving`・`opacity`・`lift`・`color`・`disc`・`capacity`・`staticSpots`）・`GroundShadowView`（`group`・`meshes`・`def`）・`GroundShadowSpot`（`x`・`y`・`z`・`radius`）
