# 2699 結果: STORMBREACHER を作り直すときの engine と今のコードの再利用棚卸し

- 前提ブランチ: `explore/sb-reuse-audit`（最初からこのブランチ。`git status --porcelain --untracked-files=no` は空だった）
- コードは変えていない（`games/stormbreacher/`・`engine/` とも無変更）。作ったのはこの結果ファイルだけ。テスト・ビルド・撮影は流していない（完了条件にコマンド指定はなく、読むだけの作業だった）。読むためのコマンドはすべて短時間で終わった。
- 読んだもの: `engine/ARCHITECTURE.md`・`engine/README.md`・`engine/SPEC.md`、`games/stormbreacher/SPEC.md`・`spec/01〜10`、`games/stormbreacher/src/` の各ファイルの見出しと主要箇所、試作 `.tasks/experiments/breach-fresh/src/*.js`（`rules.js`・`stage2.js`・`main.js`・`world.js`・`fx.js`・`soldiers.js`・`audio.js`・`models.js`・`geo.js`・`util.js`）。
- 読み方: **表の「ファイル:行」は確認した事実**。「そのまま使えるか」「手間」「判断」の欄は、コードを読んでの**推測（評価）**。最後に推測と未確認をまとめる。

---

## 1. 試作が自前で書いた物と engine の対応

試作は three 0.128 の上に、入力から保存までほぼ全部を `src/*.js` に自前で持っている。engine の対応物と突き合わせた。

| 役目 | 試作の実装（ファイル:行） | engine の同じ役目の物（ファイル:関数） | そのまま使えるか / 足りない所 | 置き換える手間 |
|---|---|---|---|---|
| 入力 | `main.js:90-97` ポインタロック・mousemove で yaw/pitch・mousedown 左右・keydown（Space は押した瞬間、P/Esc で一時停止）、`main.js:99-103` `input()`、`main.js:47` `keys`/`mouse`、`main.js:103` `dashQ` | `engine/src/ui/input.ts`（`INPUT`・`keys`・`mouseFire`・`requestLock`/`exitLock`、`mousemove` で `INPUT.look`、右 Shift 正規化）、`engine/src/ui/keymap.ts:37` `defineActions`・`:58` `actionOf`、`engine/src/ui/touchlayout.ts` | **直せば**。ポインタロック・マウス視点・キー割り当て・タッチ配置はある。足りないのは右ボタン押しっぱなし（`mouseFire` は左のみ）、押した瞬間の入力（Space ダッシュ。試作は `!e.repeat`、engine は key の状態だけ）、ゲーム独自の `sens` の持ち方。`main.js:100-101` の自動操縦（`bot`）はテスト用で作り直し | 小〜中 |
| カメラ | `main.js:139-151` 三人称の遅れ追従・壁/敵の遮蔽でカメラを寄せるレイ判定・揺れ/キック・fov、`main.js:141-144` タイトル/導入/沈没/勝利の特別カメラ、`main.js:145-146` カメラの地面/壁/敵回避、`main.js:149` 壁のカットアウェイ | `engine/src/render/quarterCamera.ts:28` `quarterPose`・`:39` `followQuarter`・`:64` `groundPoint`・`:105` `quarterTuneFrom`、`engine/src/world/viewGround.ts`、`engine/src/render/camera.ts:28` `screenRect`・`:60` `screenXOf`、`engine/src/render/feel.ts` | **使えない（そのままでは）**。engine の camera は見下ろし（quarter）専用で、試作の三人称追従・遮蔽回避・カットアウェイは無い。`feel.ts` の揺れ/ヒットストップ/fov の状態は流用できるが、カメラ姿勢は新規 | 大（カメラ一式をゲームに持つ） |
| 固定の刻み | `main.js:175-180` `dt=min(0.05, raw)`、`acc` に溜めて `h=1/90` で最大8歩 `step(G, inp, h)`、`dashQ` は1歩だけに渡す。`main.js:175` は実測 fps で解像度を下げる | `engine/src/core/loop.ts:31` `LOOP.maxDt=0.05`、`:68-73` `loopFrame` は可変 dt で `runSystems(dt)` を1回。アキュムレータは無い | **足りない**。engine は可変 dt のみ。試作の 90Hz 固定（当たり・盾の面交差・ブレイクの一貫性のため）は、loop に固定刻みの口を足すか、ゲーム側のシステムで回す必要がある。`main.js:175` の動的解像度も engine に無い | 小（ゲーム内 `acc`）〜中（engine `loop.ts` に固定刻みを足す） |
| 弾 | `rules.js:40` `shoot()`（目標点への散らし・速度・ダメージ・貫通/重力なしの直線）、`rules.js:115-129` `bullets()`（盾の面交差 `:117`、機体円 `:118`、歩兵 `:119`、敵の線分 `:121-124`、壁面 `:125`、地面 `:126`） | `engine/src/world/projectiles.ts:90` `stepProjectile`・`:107` `projHitsTerrain`・`:111` `steerToward`・`:68` `takeFromPool`、`engine/src/world/geometry.ts:68` `fireRayHit`・`:122` `fireRay` | **直せば**。engine は「刻んで動かし、ゲームの判定を呼ぶ」と線-箱の当たりを持つ。盾の面との交差、盾の幅/高さ、起爆弾（shell）の爆発、敵の円当たりは試作側のゲームロジック。engine の `projectiles.ts` は three を import しており（`projectiles.ts:1`）、試作の純粋ロジックとは形が違う | 中 |
| 当たり・遮蔽 | `rules.js:56-58` `inPart`/`wallStop`/`clearShot`、`rules.js:102` `moveMech`（壁・瓦礫・敵・巣との押し出し）、`rules.js:105-112` 突破の壁判定、`rules.js:42` `hurtMech`、`rules.js:45` `blast` の範囲 | `engine/src/world/collide.ts:24` `rectBox`・`:96` `rectDistance`・`:149` `groundAt`・`:183` `pushOutCircle`、`engine/src/world/geometry.ts:68` `fireRayHit`、`engine/src/world/tiles.ts`（タイル 4m 格子の段差・視線・フロー） | **一部直せば**。箱/回った四角/円の押し出しと線-箱は engine にあるが、試作の地形は高さ場 `groundY(x,z)`（`world.js:12`）と z 位置で切れる「壁＋穴」の配列（`rules.js:12-17`、`world.js` の地面・塀は別に描画）で、タイル格子でも GroundRect の集まりでもない。`wallStop` のような壁の切れ目判定はゲーム側に残る | 中（collide は使える、地形の当たりは作り直し） |
| 粒と煙 | `fx.js:10-25` instanced quad の加算/通常、`:27-49` `F.fire`/`F.smoke`/`F.spark`/`F.light`/`F.chunk`、`:51-52` `F.dust`/`F.ring`、`:59` `F.tracer`（streak）、`:61-67` `F.update`（風・霧・寿命） | `engine/src/render/fx.ts:47` `burst`・`:100` `fireball`・`:128` `clearFx`・`:142` `FX`（`PART_POOL=300`、箱の粒と fireball のみ、`FX.partMat` で差し替え可） | **そのままでは足りない**。engine は箱の粒と球の閃光だけで、板ビルボード（煙・火の手）・風・寿命の伸縮・streak・リング・ライトは無い。試作のシェーダ/インスタンス実装は移せる形だが engine の API には入っていない。試作の `fx.js` は three と `world.js` の `groundY` に依存 | 中（engine へ一般化して移すなら中〜大） |
| 破片 | `fx.js:31` 破片の `InstancedMesh`（形は `geo.js` の面取り箱由来、`:40` `F.chunk`、`:63` 更新）、`rules.js:105-112` の壁破壊・`main.js:60` の破片発生、`main.js:74-80` の破片演出 | 無し（`engine/src/render/fx.ts` の粒は小さな箱のみ、`burst` の `size` 指定のみ）。`engine/src/render/parts.ts`/`mechShapes.ts` は形だけ | **足りない**。破片は当たりなし・寿命・バウンド付きのインスタンスプールで、engine の `burst` の粒とは別物。試作側の実装は流用可 | 中 |
| 影 | `main.js:11` `renderer.shadowMap.enabled`、`PCFSoftShadowMap`、キーライトの shadow camera 設定、`main.js:20` モデルの `castShadow`/`receiveShadow`、`main.js:84-85` の爆発ライト等 | `engine/src/render/groundShadow.ts:56` `buildGroundShadow`・`:90` `drawGroundShadow`・`:103` `removeGroundShadowView`（接地の丸い板。shadow map は使わない）。`engine/SPEC.md:434-441` | **役目が違う**。engine には実影（shadow map）は無く、接地影の板だけ。試作は本物の影を使っている。今の STORMBREACHER は土台の接地影だけ使う（`view/groundShadow.ts`）。作り直しで影をどうするかは別判断 | 小（接地影）〜中（実影を自前で持つ） |
| 雨 | `fx.js:54-57` カメラ追従の雨粒（頂点シェーダで動かす instanced plane、`F.rain.value`）、`main.js:169` で夜明けと共に `1-dawn` へ、`audio.js:13` 雨の環境音 | 無し | **足りない**。engine に雨・環境粒子は無い。試作のシェーダは three の uniform/instanced のみで、engine にそのまま移せる形 | 中 |
| 後処理 | `main.js:3-6,37-43` `EffectComposer`＋`RenderPass`＋`UnrealBloomPass`＋独自 `ShaderPass`（ACES トーンマップ、露出、周辺減光、粒状、色収差、hurt/crit/dawn のうねり）。`main.js:44` 解像度上限 | 無し。`initRender` は `renderer.render(scene,camera)` で描き、ポストは持たない（`engine/src/render/render.ts`、`engine/ARCHITECTURE.md:72-73`）。今の STORMBREACHER は CSS の filter/ビネット/粒状で代用（`view/atmosphere.ts:175-241`、`view/hurt.ts`） | **足りない**。engine の描画は composer を通らない。試作は three の examples の postprocessing に依存（`main.js:3-6`）。engine にポストを足すなら、全ゲーム共通の renderer に口が必要 | 中〜大 |
| 音 | `audio.js:3-53` 全部自前。`A.start`（`:6-14`）で AudioContext・コンプレッサ・ノイズバッファ・残響（コンボルバ）・雨/海/唸りのループ・60ms の `setInterval` 曲。`:18-41` の `env`/`N`/`O` と銃・敵銃・ライフル・盾・爆発・破砕・無線・雷・充填・叫び等 | `engine/src/audio/audio.ts:112` `noiseBurst`・`:139` `sweepTone`・`:72` `tone`・`:189` `sfx`、`engine/src/audio/recipe.ts`（`playLayers` 等）、`engine/src/audio/room.ts`（残響・コンプレッサ）、`engine/src/audio/audio.ts:53` `unlockAudio`・`:65` `setVolumes`。ゲームは `SFX[name]` を `Object.assign` で入れる（`engine/SPEC.md:455`） | **直せば**。engine の合成・残響・コンプレッサ・パンはある。試作の各音はここの `N`/`O` を直接呼ぶ形なので、engine の `SFX`/`sweepTone`/`noiseBurst` の層レシピへ書き直す必要がある。ゲーム音の距離・音量・同時上限の仕組みは今の STORMBREACHER の `view/sound.ts` に既にある（10章） | 中 |
| 曲（BGM） | `audio.js:42-52` 126bpm、D minor 4 小節＋D major（夜明け）、層 0〜4（嵐のみ/パルス/ドラム/フル/夜明け）を `tick()` が `A.level` で切り替え、メロディと和声を手続き生成 | `engine/src/audio/music.ts:105` `setMusic`・`:133` `setMusicMix`、`engine/src/audio/musicInstruments.ts`、`engine/src/audio/musicTune.ts`。ゲームは `MUSIC_STYLES`/`LAYER_MIX`/`MUSIC` を入れる（`engine/SPEC.md:457-462`） | **直せば**（曲そのものは移植）。engine の BGM は既に「曲調・層ミックス・ボスアレンジ・切替の速さ」を持つ（`music.ts`）。試作の 5 段階レベルは `setMusicMix` と `MUSIC.mixOf` に読み替えられる。今の STORMBREACHER は BGM 無し（`data/sounds.ts:1` に「music は無い、SOUND_VOLUME.bgm は 0」） | 中 |
| 保存 | **無し**。`rules.js:20-33` の `newGame` と `rules.js:49-54` `retry()` はメモリ上の `cp` を戻すだけ。`stage2.js:22,25` の `save`/`restore` も同じメモリ内。`localStorage` 等は試作の src に無い | `engine/src/core/store.ts:19` `loadStore`・`:33` `migrateStore`・`:44` `saveStore`・`:49` `clearStore`・`:86` `encodeStore`・`:95` `decodeStore`、`engine/SPEC.md:517-533` | **engine ですべて済む**（試作側に流用できる物は無い）。今の STORMBREACHER も `app/storage.ts`・`logic/save.ts`/`suspend.ts` で同じものを使っている（5章） | 小（今の保存の作りを流用） |
| HUD | `main.js:47-50` DOM 参照と `big`/`pop`/`say`、`main.js:154-166` `hud()`（毎フレーム DOM を書き換え、`st = {}` で差分更新）、`main.js:49` ポップ、`main.js:50` 無線キュー、`index.html` の `#hud` 一式（目標・歩兵ドット・無線・照準の圧リング・プロンプト・装甲バー・マーカー・爆薬バー・敵方向・ポップ）。目標/マーカーは `rules.js:211-235` の `G.obj` を読む | 汎用 HUD は無し。近い物: `engine/src/ui/hitdir.ts:21` `createHitDirs`（被弾方向の弧）、`engine/src/ui/hitmark.ts:4` `createHitMark`、`engine/src/ui/dom.ts`、`engine/src/render/camera.ts:28` `screenRect`/`:60` `screenXOf`（ワールド→画面の投影） | **直せば**（DOM 差分更新の作りは流用）。engine は HUD の部品を持たないので、照準リング・マーカー投影・目標行・無線はゲーム側。今の STORMBREACHER の HUD は `logic/hud.ts`（値）と `view/hud.ts`（描画）に分かれており、作り（`HudModel` を差分で書く、`st` 比較）はそのまま移植できる | 中 |
| 台本 | **データではなくコード**。`rules.js:211-235` `script()` が zone ごとの if で敵・無線・目標を出し、`:238-244` `finale()` が要塞砲、`:246-248` `won()` が勝利。2面目は `stage2.js:32-48` `script2()` が part ごとの if、`:50-53` `carry()`（負傷兵の運搬）、`:56-63` `walker()`（歩く砲台） | engine にミッション台本の仕組みは無い（`engine/src/trailer/script.ts` はトレーラー用で別物）。今の STORMBREACHER には汎用の台本がある: `games/stormbreacher/src/logic/script.ts:541` `stepScript`（cue の when/unless・trigger・action、`data/missions/m1.ts`） | **直せば**。試作の zone/part 分岐は今の `logic/script.ts` のトリガー/アクション方式に載せ替えるのが早い。ただし action の種類（sector/allies/warden 等）は今のゲーム向けなので新しい動きを足す必要がある | 中（試作の script を移植するより台本の器を使う方が小） |
| 歩兵の動き | `rules.js:178-206` `men()`：3列の背後の位置（`M.x - fx*back - fz*lat`）に追従、`st` 状態（follow/post/assault/plant/fetch/cheer）、壁の穴を通る、歩兵同士の押し合い、近くの敵への射撃、負傷兵を運ぶ `stage2.js:50-53`、`soldiers.js:10-52` GLB（Quaternius）を読み、アニメミキサー＋腕の IK を着物に、伏せ/しゃがみ。歩兵隊の追従・配置・突撃 | `engine/src/world/steer.ts:77` `steerChase`（タイル格子の `flowDir`/`flowAt` に沿って追う）、`engine/src/world/projectiles.ts:111` `steerToward`（弾の追尾）。歩兵の隊列・フォーメーション・壁穴・IK は無い | **使えない（そのままでは）**。engine の追跡はタイル世界専用で、試作の連続地形・壁穴・隊列には合わない。`soldiers.js` の GLB/IK/ミキサーは three の examples を自前で使う実装で、engine の `modelKit`/`mechShapes` とは別系統。ただし移植自体は three 0.128 の機能で完結している | 大（新規に近い） |
| 難しさの調整 | `rules.js:7-11` `T`（歩き・ダッシュ・盾・圧・装甲・銃・歩兵数と HP・修理・迫撃砲）、`:12-17` `WALLS`、`:18` `HID`、`:33` 敵の HP/半径/高さ、`:169-176` 工兵と湧き、`:211-244` zone ごとの敵構成。`stage2.js:6` `WALK`、`:32-47` part の敵構成。調整パネルや URL 上書きは無い（定数を直すだけ） | 無し（値は各ゲームが持つ。`engine/src/core/dev.ts` の `devHook`/`showFps` は入口を足すだけ）。今の STORMBREACHER には `dev/tunePanel.ts` と `data/*.ts` の表、`quarterTuneFrom`（`quarterCamera.ts:105`）がある | **足りない**が、表にして `dev/tunePanel.ts` に載せる作りは今の STORMBREACHER から流用できる。試作の定数はそのまま値として移せる | 小（表に切り出す）〜中（遊んで決め直す） |

### 1 まとめ（推測を含む評価）

- engine がそのまま持っている物: 入力の土台（キー・ポインタロック・タッチ）、見下ろしカメラと投影、線/四角の当たり、弾のプールとステップ、接地影、`feel`（揺れ・ヒットストップ・fov）、音の合成/残響/BGM、セーブ/移行、dev フック。
- 試作にあって engine に無い物: 三人称の追従・遮蔽カメラ、固定 90Hz 刻み、板ビルボードの煙/火/リング、カメラ追従の雨、EffectComposer のブルーム＋独自トーンマップ後処理、実影（shadow map）、ミッション台本（今の STORMBREACHER 側にある）、隊列歩兵、GLB スキンメッシュ＋IK。

---

## 2. 今の STORMBREACHER の `src/` を役目で分けた表

`games/stormbreacher/src/` は 45,264 行（`find ... | xargs wc -l`）。作り直しで「そのまま・直せば・使えない」と、見下ろし/確保・前線に結びつく所を `ファイル:行` で示す。

| 役目 | 置き場所 | 判断 | 理由と結びつき（ファイル:行） |
|---|---|---|---|
| 入力（キー・マウス・タッチ） | `app/input.ts`・`app/keyboard.ts`・`app/touch.ts`・`logic/input.ts`・`logic/touchAim.ts`・`data/keys.ts`・`data/touch.ts` | **直せば**（一部使えない） | キー割り当て（`defineActions`/`actionDown`）とタッチ配置の土台は使える。ただし照準は**カーソルの地面点**前提: `app/play.ts:66-88` `cursorAim` が `view.aim`/`cursor` から `aimPointOf`（`app/play.ts:86`、実体は `view/play.ts:199-202` の `groundPoint`）で地面の点を出し、`logic/input.ts:27` `cursorAimInput` が `aimAt`/`face` にする。タッチも `logic/touchAim.ts` が同じ地面点・向き前提（3章「出撃中の操作」）。三人称の肩越し照準ならこの部分は捨てる |
| カメラ | `view/play.ts:930-941`、`view/cutscene.ts`、`data/tune.ts:37` の `QUARTER_TUNE`、`logic/quarterZoom.ts` | **使えない（作り直し）** | カメラは engine の見下ろし `quarterPose`/`followQuarter`（`view/play.ts:930`）で、`quarterTuneFrom` も見下ろし専用（3章・6章「調整の値」）。追従カメラ・壁回避はゲーム側に無い（`view/play.ts` は engine の `followQuarter` 任せ）。カットシーンは `quarterPoseFromCutscene`（`app/play.ts` 周辺の `view/play.ts:941`）で見下ろしの続きとして作られる。`feel` の揺れ/ヒットストップだけ流用 |
| 固定の刻み・ループ | `app/play.ts:167`（`sb-play` システム）、`:280-307` `update(dt)`、`logic/mech.ts:260-289` `stepMech`（`maxStep=1/120` でフレームを分割）、`data/tune.ts:98` | **直せば** | ゲーム全体の固定刻みは無く、engine の可変 dt をそのまま `step` に渡す（`app/play.ts:288`）。機体だけ `maxStep` で分割（`logic/mech.ts:283`）。試作の 1/90 固定は追加が必要。`step` の入口（1フレームで起きる出来事を配列で返す）は流用可 |
| 弾 | `logic/game.ts:639-733` `flyBullet`、`:625` `shoot`、弾の型 `:319-367`、`logic/weapons.ts`、`logic/fcs.ts`、`logic/melee.ts` | **直せば**（当たりの芯は流用、ダメージ/盾は新規） | `flyBullet` は engine の `fireRayHit`（`logic/game.ts:639` 付近、`engine/src/world/geometry.ts:68`）で箱との最初の当たりを取る 3D 弾。地面は **y=0 固定**（`logic/game.ts` の `bullet.y + bullet.dy * dist <= 0`、`logic/mech.ts:23` の「足元 y、地面は 0」）。目標の装甲板・トーチカの正面減衰・中ボスの部位倍率は今のルール専用。盾で受ける/反射する処理は無い。`melee.ts`/`weapons.ts` の状態機械は分離されているが「殴る・弾数」前提 |
| 当たり・地形 | `logic/mech.ts:7,23,44-47`（`GroundRect`/`groundAt`/`pushOutCircle`/`groundIsRamp`）、`logic/nav.ts`、`logic/mapShapes.ts`、`logic/mapCheck.ts`、`data/types.ts` の `MapDef` | **一部使えない** | 平地（高さは 0 と坂 `GroundRect` のみ）前提。`logic/mech.ts:1` の見出しに「flat ground」、`:23` 足元 `y` は 0、`:44-47` は `GroundRect` の配列と円で押し出す。`logic/nav.ts` は 2m 格子のフロー、`logic/mapCheck.ts` は平地を歩けるかの検査。試作の高さ場 `groundY`（`world.js:12`）＋壁の穴にはそのまま合わない。engine の `collide.ts` は直せるが、地形の表現自体は新規 |
| 粒と煙・爆発 | `view/atmosphere.ts`（煙柱・かすみ・燃える残骸）、`view/boom.ts`、`view/gunfire.ts`、`view/puff.ts`、`data/boom.ts`・`data/gunfire.ts`・`data/atmosphere.ts` | **直せば**（見た目は新ゲーム向けに差し替え） | 見下ろし・確保には直接結びつかない（データ駆動のインスタンス描画: `view/boom.ts:21` のプール、`view/atmosphere.ts:123` の `poolMesh`、`view/puff.ts` の丸い絵）。ただし煙の式は地上の残骸用で、試作の三人称用の煙/雨/粒子とは絵柄が違う。`view/atmosphere.ts` の CSS グレード（`:175-241`）は UI 層の作りとして流用可 |
| 破片・瓦礫 | `view/boom.ts`（`debrisAt`/`drawDebris`）、`view/outdoor.ts`（瓦礫・焦げ）、`data/rubble.ts`・`data/wrecks.ts` | **直せば** | 破片は `boom.ts` のプールで、地面の平らな前提（`groundY` 相当が 0）。試作の `fx.js:31,40` の破片プールと同じ発想。画像/形は今の STORMBREACHER 用に作られているので、残すなら破片の仕組みだけ |
| 影 | `view/groundShadow.ts:1-172`、`data/groundShadow.ts`、engine `groundShadow.ts` | **そのまま**（値は直す） | 4m の機体・歩兵・敵・目標物に対して engine の接地影の板を置くだけ（`view/groundShadow.ts:134` `drawGroundShadow`）。見下ろしにも確保にも依存しない。ただし半径・配置は `data/groundShadow.ts` の今の寸法（4m 機体）前提（6章・9章）なので、試作の寸法に合わせて値は直す |
| 雨 | 無し | **使えない（無い）** | `grep -rniE "rain|雨" games/stormbreacher/src` はヒット無し（`briefing.ts` の `terrain` のみ）。試作の `fx.js:54-57` は新規に移植 |
| 後処理 | `view/look.ts`（トーンマップ/露出）、`view/atmosphere.ts:175-241`（CSS filter・ビネット・粒状）、`view/hurt.ts` | **直せば**（CSS 系は使えない部分あり） | EffectComposer/bloom は無い。`look.ts:15` `applyToneBase` は `ACESFilmicToneMapping` を engine の共有 renderer に掛ける（9章）。CSS グレードとビネットは `#sbAtmosphere` 系の DOM（`view/atmosphere.ts:214-241`）。`view/hurt.ts:16` の 8 方向アンカーは「カメラが機体の後ろにいる見下ろし」前提（`view/hurt.ts:10-16` のコメント: 正面が画面の上）。三人称では `hurtAngle`（`:33`）の基準も変わる。`view/hurt.ts:138-169` の被弾の縁/白フラッシュの計算は流用可 |
| 音 | `view/sound.ts`（`planSounds`/`playSound`/`soundFrame`）、`data/sounds.ts`、`app/boot.ts:62-68`（音量設定）、`view/sound.ts:274` | **直せば** | engine の `noiseBurst`/`sweepTone`/`audioNow` だけを使う（`view/sound.ts:1-6`、10章）。出来事→音の表、距離・左右・連射ゆらぎ（`soundMix:63`、`planSounds:80`）の作りはそのまま新ゲームに移せる。音の種類（20種）と表の値は今の戦闘用。BGM は無し（`data/sounds.ts:1`） |
| 曲 | 無し | **使えない（無い）** | 今の STORMBREACHER に BGM は無い（`grep MUSIC`：ヒット無し、`data/sounds.ts:1` の「music は無い」）。engine の `MUSIC` は他ゲーム用に既にある（`engine/SPEC.md:457-462`）ので、試作の曲を載せる先は engine 側 |
| 保存・中断 | `app/storage.ts`、`logic/save.ts`（`SAVE_VERSION=2`、`MIGRATIONS`、`recordClear`）、`logic/suspend.ts`（`SUSPEND_VERSION=54`、`suspendOf`/`restoreSuspend`、`GAME_SHAPE`）、`logic/economy.ts` | **保存の土台はそのまま、中断内容は直せば** | 端末保存のキー・版移行・コード化は engine の `store.ts`（`engine/src/core/store.ts:19,33,86`）。キャンペーンの所持金/記録（5章）は新ゲームでも流用できる。中断（`logic/suspend.ts`）は `GameModel` 全体のコピーで、`sectors`・`battle`・`trickle`・`assist` など今の確保/前線の項目を保存対象に並べている（5章「中断」）。試作の `retry` は cp だけのメモリ内（`rules.js:49`）なので、中断を入れるなら `SUSPEND_VERSION` から作り直し |
| HUD | `logic/hud.ts`（`hudModel:214`）、`view/hud.ts`（`drawHud:553`、`buildPlayHud:486`）、`view/hudParts.ts`、`view/hudRing.ts`、`view/hudPlace.ts`、`logic/frontGauge.ts`、`view/heldGround.ts`、`data/tune.ts` の `HUD_*` | **多くは使えない（作り直し）、一部流用** | 照準がカーソル追従（3章「照準のマーク」）、ゲージが「戦線ゲージ」で、レーダーも前線の確保状態を描く（`logic/hud.ts:176` `gaugeOf`、`:214` `hudModel`、`logic/frontGauge.ts`、`view/heldGround.ts:1-3`）。3章の「前線」「戦線ゲージ」「孤立」は確保の仕組みそのもの（`logic/hud.ts` は `sectors` を読む）。部品としての `hudParts.ts`（レーダーの丸、ロック枠）と `hudRing.ts`（弧/バーの計算）は三人称でも使える。`hudModel` の毎フレーム値→差分描画（`view/hud.ts:553`）は作りとして流用 |
| 台本 | `logic/script.ts`（`stepScript:541`、`validateMission:103`、`restoreCheckpoint:473`、`checkpointReplay:482`）、`data/script.ts`、`data/missions/m1.ts` | **直せば** | 台本本体は trigger/action の純粋な状態機械で、three/DOM/乱数を使わない（`logic/script.ts:1-5`、8章）。仕組みは新ゲームにも持っていける。`Action` の種類（`sector*`・`ally`・`suppress`・`wardenWarn`・`payoff` など、8章の表）と `M1` の内容は今のミッション専用。`data/missions/m1.ts` は捨てる |
| 歩兵・敵・味方機 | `logic/battle.ts`、`logic/crowd.ts`、`logic/sectors.ts`、`logic/trickle.ts`、`logic/enemies.ts`、`logic/defenders.ts`、`logic/pillbox.ts`、`logic/battery.ts`、`logic/fortress.ts`、`logic/warden.ts`、`logic/hazards.ts`、`logic/support.ts`、`logic/infantryFire.ts`、`logic/allies.ts`、`logic/allyFire.ts`、`logic/allyHit.ts`、`logic/assist.ts`、`logic/front.ts`、`logic/frontGauge.ts`、`logic/roster.ts`、`view/enemies.ts`、`view/enemyMotion.ts`、`view/allies.ts`、`view/droidModel.ts`、`view/droidPose.ts`、`view/battle/`、`view/battleMarks.ts`、`view/heldGround.ts`、`data/enemies.ts`・`data/sectors.ts`・`data/front.ts`・`data/trickle.ts`・`data/allies.ts`・`data/defenders.ts` など | **使えない（新ゲームには新規）／一部は直せば** | 今の「歩兵」は**戦場の層のドロイドの群れ**で、確保の区画・前線・湧き続け・予備兵力と一体: `logic/battle.ts`（区画の前線に沿った波と砲撃）、`logic/sectors.ts`（区画の掃討・確保・反撃、`:427` `stepSectors`）、`logic/trickle.ts`（区画ごとの予算 `spent`）、`logic/front.ts`（`frontOf` が台本の旗から前線を読む）、`view/heldGround.ts`（確保した区画の帯）。`logic/support.ts`/`infantryFire.ts` も区画の待ち線・確保済み区画の兵を読む。味方機は台本の道沿いの `allies.ts`/`assist.ts` で、プレイヤーの隊列ではない。**試作の「背中を守る歩兵隊」（追従・3列・工兵/負傷兵）に相当する物は今の STORMBREACHER に無い**。`logic/roster.ts`/`playLog.ts`/`economy.ts` の集計は新ゲーム向けに流用可。`view/enemies.ts` の InstancedMesh 型ユニット描画・`view/enemyMotion.ts` の手続きモーションは、敵の見た目を作り直すなら参考/部分流用 |
| 難しさの調整 | `data/tune.ts`（`MOVE_TUNE`/`FCS_TUNE`/`QUARTER_TUNE`/`HUD_*`/`HURT_TUNE`/`ISOLATION_TUNE`/`FEEDBACK_TUNE` など 602 行）、`data/enemies.ts`、`data/sectors.ts`、`data/trickle.ts`、`data/hazards.ts`、`data/boom.ts`、`dev/tunePanel.ts`、`dev/views/*`、`?seed=`（`logic/rng.ts`）、`quarterTuneFrom` | **仕組みは直せば、値は捨てる** | 表→調整パネル→URL 上書きの作り（`dev/tunePanel.ts`、7章）は流用できる。`ISOLATION_TUNE`・`GAUGE_TUNE`・`FRONT_*`・`SECTORS` の値は確保/前線/見下ろしの前提（6章「孤立」「戦線ゲージ」、3章「前線」）。試作の `T`/`WALLS`/`HID`（`rules.js:7-18`）や `stage2.js:6` は新しい表へ移して遊んで決め直す |
| 乱数 | `logic/rng.ts`（`stream` ごとの名前と salt、`seed`、`rng`）、`data/*` | **直せば** | engine の `createStreams`（`engine/src/core/streams.ts:36`）に名前と salt を渡すだけ（4章）。列の名前（`field`/`fcs`/`map`/`craters`/`battle`/`crowd`/... `logic/rng.ts:8`）は今のゲームの要素名。試作は `Math.random` を直接使う（`util.js:8-9`、`rules.js`・`fx.js`・`audio.js`）ので、作り直しでは全箇所を stream に寄せる必要がある（新ゲームの列の設計は新規） |
| マップ・物・目標 | `data/maps/m1b-hand.ts`、`data/props.ts`、`data/types.ts`（`MapDef`/`Prop`/`TargetPlace`）、`logic/mapCheck.ts`、`logic/mapShapes.ts`、`view/outdoor.ts`、`view/world.ts`、`view/surfaces.ts`、`data/surfaces.ts`、`data/defenses.ts`、`data/rubble.ts`、`data/wrecks.ts`、`view/decor.ts` | **マップデータは捨てる、仕組みは直せば** | `MapDef` は手書きの M1（x −100〜100、z −300〜170）の平地マップ（9章）。物は `PROP_SIZE` の箱と平地の当たり。試作の地形は高さ場 `groundY`（`world.js:12`）と z で切れる壁/門（`rules.js:12-17`）なので、データ形式・当たり・描画（`outdoor.ts` のインスタンス群、`world.ts:90` `buildWorld`）とも新ゲームでは作り直し。テクスチャ生成の作り（`view/surfaces.ts`・`data/surfaces.ts`・engine の `paint.ts`）は流用可 |
| 画面の状態（タイトル/ブリーフィング/結果/一時停止） | `app/boot.ts`、`app/play.ts`（`startSortie`/`beginPlay`/`showResult`）、`app/screen.ts`、`data/states.ts`、`app/pause.ts`、`app/briefing.ts`、`app/skip.ts`、`app/fullscreen.ts`、`logic/briefing.ts`、`view/briefing.ts`、`data/briefings.ts` | **直せば**（画面の流れは流用） | 状態遷移（title→briefing→play→paused→result）と一時停止/中断/放棄の作り（3章「一時停止と中断」）、フルスクリーン、結果画面の枠は新ゲームでもほぼ同じ。ブリーフィングの中身（M1 の地図・4行）と結果画面の項目（5章「報酬と所持金」、M1 の部隊/記録）はゲーム固有。試作の結果画面は `main.js:193` `finish()` の1関数で、今の作りに載せ替えられる |
| その他: 台詞・文字 | `i18n/ja.ts`・`i18n/en.ts`、engine `core/i18n.ts` | **直せば**（キー枠は流用） | 文言は今のゲーム専用。engine の `t`/`fillData` の仕組みは流用 |

### 2 まとめ: 見下ろし/確保に結びついて外せない物（事実の場所）

- 見下ろしの視点に直接結びつく物:
  - カーソルの地面点を狙う入力と照準: `app/play.ts:66-88`（`cursorAim`）、`app/play.ts:86`（`aimPointOf`）、`view/play.ts:199-202`（`groundPoint`）、`logic/input.ts:27`（`cursorAimInput`）、`logic/touchAim.ts`、`logic/fcs.ts:104-110`（`FcsWorld.groundY` の水平面で狙いを切る）・`:114-155`（`manualDir` が地面 y で range を切る）。
  - 見下ろしカメラ: `view/play.ts:930-941`（`quarterPose`/`followQuarter`/`quarterPoseFromCutscene`）、`data/tune.ts:37` の `QUARTER_TUNE`、`logic/quarterZoom.ts`。
  - 被弾の縁の向き: `view/hurt.ts:10-16`（「カメラは機体の後ろ、機体の正面は画面の上」の8方向アンカー）。
  - 照準マークがカーソル追従: 3章「照準のマーク」、`view/hud.ts:252` `placeReticle`、`view/hudPlace.ts`。
  - 平地（高さ 0）前提の移動・当たり・弾: `logic/mech.ts:1,23,44-47`、`logic/game.ts:639-733` の地面 y=0、`logic/fcs.ts:104-110`、`logic/nav.ts`（2m 格子）。
- 確保・前線の仕組みに直接結びつく物:
  - 区画・前線・掃討/確保/反撃: `logic/sectors.ts`（`stepSectors:427`、`sectorHold:526`）、`logic/front.ts`（`frontOf`）、`logic/battle.ts`（戦場の層）、`logic/trickle.ts`、`logic/game.ts:2535-2540`（`stepBattleLayer` を毎フレーム）、`data/sectors.ts`・`data/front.ts`・`data/trickle.ts`。
  - 歩兵の群れ・援護射撃が区画/確保に依存: `logic/support.ts`（区画の兵）、`logic/infantryFire.ts`、`logic/sectors.ts` の `arrivedSoldiers:128`/`sectorPosts:172`/`releasePosts:233`、`logic/crowd.ts`。
  - HUD の前線/ゲージ/孤立: `logic/frontGauge.ts`、`logic/hud.ts:176` `gaugeOf`・`:194` `infantryOf`、`view/heldGround.ts`、`view/hud.ts` の `drawFrontGauge:761`、`ISOLATION_TUNE`（6章「孤立」）。
  - 中断の保存対象: `logic/suspend.ts`（`sectors`・`trickle`・`battle`・`assist`・`reserve` などを保存。5章「中断」）。
  - 台本の動き: `logic/script.ts:358`（`sectorSecured` などの action）・`data/missions/m1.ts`。

---

## 3. engine に足すとよい物（試作にあって engine に無く、ほかのゲームでも使えそう）

| 案 | 試作の根拠 | engine の現状 | 形の案（推測） |
|---|---|---|---|
| 固定刻みのループ | `main.js:176-180`（90Hz アキュムレータ、最大歩数、押した瞬間を1歩だけに） | `engine/src/core/loop.ts:31,68-73` は可変 dt の `runSystems(dt)` のみ | `LOOP.fixedDt` とサブステップ上限を足し、`update(fixedDt, frameDt)` を呼ぶか、`LOOP.runFixed(h, dt, fn)` のような口。既定は今の可変のまま（他ゲームに影響しない） |
| 板ビルボードの粒・煙・火プール | `fx.js:10-25,36-52,60-67`（加算/通常の quad、streak、煙の伸縮・風・霧、プール回収） | `engine/src/render/fx.ts` は箱の粒と fireball のみ | `render/fx.ts` に「煙/火/streak/ring」の InstancedMesh プールを追加（three の板、加算/通常、寿命・風・fog を uniform で）。ゲームは表で枚数・色・寿命を渡す |
| 地形の高さ場とカメラ遮蔽 | `world.js:12` `groundY`、`main.js:145-150` の遮蔽レイ、`rules.js:56-58` の壁/視線 | `engine/src/world/tiles.ts` は 4m タイル格子、`collide.ts` は `GroundRect`、`render/camera.ts` は投影のみ | 高さ関数（または高さグリッド）を渡す口と、線分が地形に当たるかの純粋関数。カメラの遮蔽回避は `quarterCamera` と別の三人称カメラ helper として足すかはゲームに任せる |
| 三人称カメラ helper（追従・遮蔽・カットアウェイ） | `main.js:139-151` | engine は見下ろしの `quarterCamera.ts` のみ | `quarterCamera` と並べる `followCamera`（注視点・遅れ・fov、遮蔽で寄せるのはゲームの判定関数を渡す）。少なくとも `followQuarter` に相当する追従の式は共通化できる |
| ポストプロセス（トーンマップ・ブルーム・色収差・ビネット・粒状） | `main.js:37-43` | engine の描画は `renderer.render(scene,camera)` のみ（`render/render.ts`、`ARCHITECTURE.md:69-74`） | `initRender` に任意の composer 口を足すか、engine の `render/post.ts` を用意。トーンマップ/露出は `view/look.ts:15` でゲームが既に設定しているので、その上に重ねる形 |
| 天候（雨・雪）のカメラ追従シェーダ | `fx.js:54-57` | 無し | `render/fx.ts` か `render/weather.ts` に、カメラ位置 uniform で雨粒を動かす instanced plane と、強さの口。ゲームは強さだけ渡す |
| 接地影の汎用化（今のままでよい） | `engine/src/render/groundShadow.ts` は既に汎用 | 既にある | 足す必要なし。今の STORMBREACHER の `view/groundShadow.ts` が良い使用例 |
| ミッション台本のトリガー/アクション | 試作はコード分岐（`rules.js:211-248`・`stage2.js:32-48`）で、今の STORMBREACHER は `logic/script.ts` に汎用台本がある | engine には無い | 今の `logic/script.ts` の trigger/when/unless/once/checkpoint の純粋な部分を engine の `world` か `core` へ移し、action はゲームが登録する形に。試作の zone/part もこの形で書ける |
| 隊列・フォーメーション追従の汎用ステア | `rules.js:178-206`（3列の後背位置、壁穴、押し合い、状態による速度） | `engine/src/world/steer.ts:77` はタイル格子の `flowDir` 追跡のみ | タイルに依存しない「目標点・列・間隔・壁すり抜け・仲間の押し合い」の純粋なステア。当たりはゲームの関数で渡す（`collide` と組み合わせる） |
| マーカー/照準の画面投影と HUD 差分描画の土台 | `main.js:154-166`（DOM を毎フレーム全書き換えせず差分）、`engine/src/render/camera.ts:28,60` は投影だけある | `hitdir.ts`/`hitmark.ts` はあるが、汎用の「HTML の id ごとに変わった値だけ書く」土台は無い | `ui/dom.ts` に差分テキスト/スタイルの小さな helper を足すと、各ゲームの HUD が短くなる。必須ではない |
| 音の距離・同時上限・層の選択 | 試作は `audio.js:17` の `ok()` と `audio.js:21-41` の直接呼び出し。今の STORMBREACHER は `view/sound.ts` に距離/左右/ゆらぎ/1フレーム上限を持つ | engine の `audio.ts` には `sfx(name,gap)` と層レシピ（`recipe.ts`）があるが、距離の音量・高さ・左右とフレーム上限の一般的な helper はゲーム任せ | 今の `view/sound.ts` の `soundMix`/`planSounds` の汎用部分を `audio/` へ移す（距離、パン、1フレーム上限、固定種のゆらぎ）。BGM は既存の `music.ts` を使う |
| セーブの版移行・中断の検査 | 試作は保存無し。今の STORMBREACHER の `logic/suspend.ts` は `GAME_SHAPE` で型検査 | `engine/src/core/store.ts` は `loadStore`/`migrateStore` がある | 既存で足りる。強いて言えば「保存しない項目名の一覧」と「型検査」の helper を `core/store.ts` に足すと各ゲームの suspend が楽になる（任意） |

---

## 4. 仕様（`spec/` の10章）の残す・書き直す・捨てる

| 章 | 判断 | 理由（1行） |
|---|---|---|
| 1. 位置づけ（`01-position.md`） | **残す** | M1 を一覧に出さない・`noindex`・GA の扱いは作り直し後も同じ運用で使える（中身の「M1 を遊べる」も新ゲームの公開方針として引き継げる）。 |
| 2. 構成（`02-structure.md`） | **書き直す** | 4層の分け方とエンジン利用の約束（`logic`/`data` は three/DOM 無し等）は残すが、ファイル一覧と「見下ろしカメラ・FCS は engine が持つ」等は新構成で書き直す。 |
| 3. 画面（`03-screen.md`） | **書き直す** | 状態遷移・一時停止/中断/結果の流れとブリーフィングの枠は残せるが、HUD の照準（カーソル追従）・前線/戦線ゲージ・孤立・撃たれている感の向きは見下ろし前提なので新画面で書き直す。 |
| 4. 乱数（`04-random.md`） | **書き直す** | 「`createStreams` に名前と salt を渡す」「種が無ければ `Math.random`」の仕組みは残すが、列の名前・使う所は新ゲームの要素で作り直す（試作は乱数を直に使っているので全部 stream へ寄せる）。 |
| 5. セーブ（`05-save.md`） | **残す**（中断の形は書き直す） | 所持金・クリア記録・版移行・保存キーの分け方は engine の `store` でそのまま使える。中断は `GameModel` の中身が変わるので、保存項目と `SUSPEND_VERSION` は新ゲームで書き直す。 |
| 6. 調整の値（`06-tuning.md` と `06-tuning/*`） | **捨てる**（表と調整パネルの作りだけ残す） | 値はすべて今の見下ろし・確保・旧武器/敵のバランス前提（`MOVE_TUNE`・`ISOLATION_TUNE`・`SECTORS` など）。試作の `T`/`WALLS`（`rules.js:7-18`）を種にして新ゲームで決め直す。 |
| 7. 確認用の入口（`07-dev-views.md`） | **書き直す** | `?fps`・`?stats`・`?seed=`・`#view-…` と調整パネルの仕組み（engine の `devHook`/`tunePanel`）は残すが、26 本の個別ビューは旧画面・旧マップ・旧戦闘前提なので、新ゲームで必要な物だけ作り直す（大半は捨てる）。 |
| 8. 台本（`08-script.md`） | **書き直す** | トリガー/アクションの決まり（`when`/`unless`・1回だけ・checkpoint）は台本の器として残すが、`sectorSecured`・`ally`・`wardenWarn` などのアクションと M1 の cue（`data/missions/m1.ts`）は新しい遊びに合わせて作り直す。 |
| 9. マップ（`09-map.md`） | **捨てる**（データ形式の考え方は参考） | M1 の手書きマップ・物・目標・M1 の大きさと体力（`MapDef`/`PROP_SIZE`/`TARGET_SIZE` の値）は旧ゲームのもの。新しい地形（高さ場・壁・門）と物/目標の当たりは新規に作る。 |
| 10. 音（`10-sound.md`） | **書き直す** | engine の合成音・距離/左右/ゆらぎ・環境音の作りはそのまま使えるが、音の表（20種）・出来事との対応・無線/砲撃の音は新ゲームの出来事で作り直す。曲は章に無い（無音）ので、試作の BGM を入れるなら章を足す。 |

---

## 5. engine の上に試作を載せ直す順番の案（1案）とつまずき

（推測の提案。順番は「最初に動く最小 → 足す」）

1. **最小で動く骨組み**
   - `games/<new-id>/src/main.ts` → `app/boot.ts` で engine の `initRender`/`initInput`（`defineActions` で WASD・Shift・クリック・Space・P/Esc）・`startLoop`・`setVolumes`/`unlockAudio` を組む。`LOOP.mode` は `play`/`paused`/`title` など。
   - `logic/rules` に試作 `rules.js` の `T`・壁配列・`step` を**純粋関数**として移植（three/DOM 無し）。乱数は `createStreams` の新しい stream（`rules.js` の `Math.random` を全部 stream に置換）。固定 90Hz は `app/play.ts` のシステム内で `acc` を回す（engine を触らない最小形。後で `loop.ts` に移す）。
   - 三人称カメラは `view/play.ts` に自前で置く（`quarterCamera` は使わない）。機体は試作 `models.js:9` の `mech` か、まず仮の箱。
   - 弾は `logic` 内の配列で、当たりは試作 `rules.js:115-129` をそのまま移植（または engine の `fireRayHit` に寄せる）。盾の面交差は `rules.js:117` の式を残す。
   - 最小 HUD は装甲バーと圧ゲージ・シンプルな照準だけ DOM で。音は `view/sound.ts` の `planSounds`/`playSound` の作りをコピーして `SFX` を数個だけ入れる。セーブはまだ無し。
   - 敵は `grunt` 1種と `nest` だけで、`spawn`/`foes` の最小部分を移植。ここで「歩く・盾で受ける・圧で壁を破る」の核が動くことを確認する。
2. **地形と壁・突破**
   - 試作 `world.js:12` の `groundY`/`footY`（高さ場）を移植。当たり（`wallStop`/`clearShot`、壁の切れ目）と突破（`rules.js:105-112`）を入れる。engine の `collide` はそのままでは地形に合わないので、地形の当たりはゲーム側に持つか、engine に高さ場の当たりを足してから使う。
   - 壁の崩壊・破片・煙（`fx.js` の `F.boom`/`F.chunk`/`F.smoke`）を移植。ここで engine の `render/fx.ts` に板ビルボードを足すならこの段階で。
3. **歩兵隊と工兵・2面目**
   - `rules.js:178-206` の `men`（隊列・状態・壁穴・射撃）と `soldiers.js` の GLB/IK を移植。asset は `games/<new-id>/` に置く（試作の `assets/human.b64.js` を持ってくる）。負傷兵の運搬（`stage2.js:50-53`）と歩く砲台（`:56-63`）はここ。
   - 台本は試作の zone/part 分岐を今の `logic/script.ts` の trigger/action に載せ替える（または engine へ移した台本の器を使う）。
4. **画面・音・保存**
   - タイトル/一時停止/結果/ブリーフィングの画面（今の `app/play.ts`/`app/pause.ts`/`app/skip.ts` の流れをコピーして中身を新ゲームに）。
   - 音は `SFX` の表・距離/左右/上限の helper（今の `view/sound.ts`）を移植。BGM は engine の `MUSIC_STYLES`/`LAYER_MIX`/`setMusic` に試作 `audio.js:42-52` の曲を移す。
   - セーブは今の `logic/save.ts`/`app/storage.ts` の作り（`loadStore`/`migrateStore`）を流用。中断（`suspendOf`/`restoreSuspend`）は新しい `GameModel` に合わせて新規。`retry` は試作の `rules.js:49-54` を保存と独立に持つ。
5. **見た目・手応えの後載せ**
   - 後処理（EffectComposer のブルーム＋独自トーンマップ）と雨（`fx.js:54-57`）、実影（shadow map）は最後。engine の描画を変える場合は他ゲームへの影響（`engine` の全テスト＋使っているゲームの確認）が必要。
   - 難易度の調整は値を `data/*.ts` の表に切り出し、`dev/tunePanel.ts` の仕組みで遊びながら決める。

### つまずきそうな所（事実と推測）

- **engine の地形モデルと試作の地形が違う**: engine は 4m タイル格子＋段差（`engine/SPEC.md:36-66`、`world/tiles.ts`）と `GroundRect`（`collide.ts`）。試作は高さ場 `groundY(x,z)`（`world.js:12`）と z で区切られた壁＋穴の配列（`rules.js:12-17`）。`collide` と `viewGround`/`quarterCamera` は高さ場にそのままは合わない。高さ場の当たりを engine に足すか、ゲーム内に持つかを最初に決める。
- **見下ろし専用の engine 部品をそのまま使うと崩れる**: `quarterPose`/`followQuarter`/`groundPoint`/`quarterPoseFromCutscene`/`quarterTuneFrom` は見下ろし前提（`engine/src/render/quarterCamera.ts`、`world/viewGround.ts`）。入力の `aimPointOf`（`view/play.ts:199`）が `groundPoint` を使っているので、三人称では入力から切り離す。`view/hurt.ts` の向き（`view/hurt.ts:10-16`）もカメラ基準に書き換える。
- **固定刻みが engine に無い**: `engine/src/core/loop.ts:68-73` は可変 dt 1回。試作の当たり（盾の面交差・弾の線分）は 90Hz 固定で安定している（`main.js:180`、`rules.js:115-129`）。ゲーム側の `acc` でまず 90Hz を保ち、engine に移すなら他ゲームの dt を変えない既定（固定は opt-in）にする。
- **ポストプロセスと影は engine の共有 renderer に無い**: engine は `renderer.render` のみ（`engine/ARCHITECTURE.md:69-74`）。試作の `EffectComposer`/`UnrealBloomPass`（`main.js:3-6,37`）は three examples を使うので、入れるなら engine の `render.ts` に口を足す必要がある。実影（`main.js:11`）は engine の `groundShadow`（接地板）とは別方式で、両立の可否は未確認（推測: 共存は可能だが描く回数は増える）。
- **乱数が試作全体で `Math.random`**: `util.js:8-9` の `R = Math.random` を `rules.js`・`fx.js`・`audio.js`・`world.js` が使う（`audio.js` の環境音は固定種の方が望ましい: 今の STORMBREACHER の 10章「環境音」のやり方）。`createStreams` に寄せないと、セーブ/リプレイ/テストの再現ができない。
- **音の互換**: 試作の `audio.js` は `AudioContext` を直接持ち、`setInterval` で 60ms ごとに曲を進める（`audio.js:13,47`）。engine の `audio.ts`/`music.ts` は最初の操作まで `actx` が null（`engine/SPEC.md:463`）で、`setMusic`/`setMusicMix` の層ミックスに置き換える必要がある。試作の残響（コンボルバ）は engine の `room.ts` に相当があるが、パラメータは作り直し。ポインタロックは engine の `requestLock`/`exitLock` に合わせ、右クリック長押しの盾は engine の `INPUT` に無いのでゲーム側で `mousedown`/`mouseup`（ボタン 2）を受ける。
- **HUD と入力のペア**: 試作は `main.js:95-103` で `pointerlock` と `keydown` を直接使い、`Space` は押した瞬間、`Shift`/右クリックは押している間という混在。今の STORMBREACHER の入力（`app/keyboard.ts` + `logic/input.ts`）は engine の `defineActions`/`actionDown` を使うが、画面基準の移動（`frame`）と地面の `aimAt` が入っている。新ゲーム用に `MechInput` 相当の純粋な入力型を新しく決め、エンジンの入力アダプタを薄く書く方が衝突しにくい（推測）。
- **歩兵の持ち込み**: 試作の `soldiers.js` は Quaternius の GLB を base64 で埋め込み、three の `GLTFLoader`/`SkeletonUtils` と腕の IK を自前で使う（`soldiers.js:3-4,10-35,37-52`）。engine の `render` には GLTF を読む口が無いので、ゲーム側で読み込むか engine に足す。`SkeletonUtils`/`GLTFLoader` は three 0.128 の examples にあり、試作も同じ 0.128 なので動く可能性が高い（未確認）。`data/`・`logic/` が three を読まない約束（2章）を守るなら、歩兵の見た目は `view/` に置く（試作は `rules.js` の歩兵状態と `soldiers.js` の表示が分かれているので、その分け方はそのまま使える）。
- **確認用の入口とビルド**: 今の `dev/`（26 本）は見下ろし・確保・旧マップ前提なので殆ど持ち込めない。試作の `window.__sb`（`main.js:196`）と `?dev` は新しい入口の叩き台になるが、公開ビルドに `dev` を入れない約束（`engine/SPEC.md:587`）を守る。
- **「背中の歩兵を守る」に相当する既存コードが無い**: 今の STORMBREACHER の歩兵は戦場の層の群れで、区画の確保・待ち線・湧き続けと結びついている（2章の表）。新ゲームの隊列歩兵は、試作 `rules.js:178-206` の状態機械を土台にする方が早い（推測）。今のコードからは `view/enemies.ts`/`view/enemyMotion.ts` のインスタンス描画・モーションと、`logic/roster.ts`/`playLog.ts`/`economy.ts` の集計だけが参考になる。
- **触って確かめていない**: 3人称でのカメラの当たり・揺れの量、試作の 6 万行規模の移植工数、three r128 の `UnrealBloomPass` と engine の `renderer` 設定（`ACESFilmicToneMapping` 等他ゲーム共有）の相性は未確認（推測）。ここは実装して遊ぶ段階で決める。

---

## 推測と未確認（まとめ）

- 上の表の「そのまま/直せば/使えない」「手間（小・中・大）」「順番の案」は、コードを読んだ上での評価（推測）で、遊んで確かめた物ではない。
- 未確認: 試作の three examples（`EffectComposer`・`UnrealBloomPass`・`GLTFLoader`・`SkeletonUtils`）を engine の three 0.128 と共有 renderer で同時に使ったときの挙動/描く回数、実影（`shadowMap`）と engine の描画・他ゲームへの影響、`render/fx.ts` の板ビルボード化で他ゲームの見た目が変わらないか、移植の総工数。
- 事実として確認した範囲: `engine/`・`games/stormbreacher/` のコードと仕様、試作 `src/` の全ファイル（`game.js` はビルド結果らしき 3,260 行で、ソースは `src/*.js` を読んだ）。
