# 9. マップ

M1 の浜・B トーチカ線・C・防波堤・要塞と砲台の場所（x −100〜100、z −300〜170）は、手書きのマップ（`src/data/maps/m1b-hand.ts`）で作る。簡易エディタ（`#view-mapedit`）は、手書きと同じ形のデータを編集する開発用の入口。

## マップのデータ

- `MapDef`（`src/data/types.ts`）は `id`・`bounds`（`minX`・`maxX`・`minZ`・`maxZ`）・`props`・`targets`・`spawns` を持つ。
  - 省略できる `mines`（`MinePlace`: `x`・`z`）と `blasts`（`BlastPlace`: `id`・`line`・`x`・`z`・`target?`・`fuse?`・`after?`）も持つ。6章「爆破点と爆薬」「要塞の爆破と脱出」。
  - `bounds` の外は作らない。
- `Prop` は `kind`・`x`・`z`・`yaw`・`scale`・`breakable?`・`collapse?` を持つ。
  - 種類（`PropKind`）は `tile`（地面）・`hedgehog`・`block`・`bunker`・`seawall`・`cliff`・`crater`（砲弾の穴）・`wreck`（壊れた車両や艇。トラック・小舟・装甲車の3つの形）・`lowWall`（低い障害物）・`stairs`（防波堤へ上る階段1本）・`ramp`（防波堤へ上る坂1本）・`fortWall`（要塞の壁）。
  - `breakable: true` は撃つと壊れる物の印。`collapse: true` は要塞の爆破で崩れる物の印で、弾では壊れない。
- `TargetPlace` は `id`・`kind`・`x`・`z`・`yaw` と、省略できる `y`（箱の下端の地面からの高さ。m。省略は 0）を持つ。
  - 種類（`TargetKind`）は `pillbox`・`depot`・`gun`・`magazine`・`fortressGun`（要塞の海側の壁の上の機関砲）。
- `spawns` は波の名前 → `SpawnPoint`（`x`・`z`）の一覧。

## 物と目標の大きさ・体力

- 物と目標の大きさは `src/data/props.ts` の `PROP_SIZE`（物）・`TARGET_SIZE`（目標）に置く。描く形（`src/view/outdoor.ts`）も検査も当たりもこの表を読む。
- `PropSize` は `w`（x の幅）・`h`（高さ）・`d`（z の奥行き）・`blocks`（機体の通り道を塞ぐか）を持つ。
- 物の大きさは高さ 8m・当たり半径 2m の機体を基準にする。機体は 4m・当たり半径 1m（`MECH_TUNE`）で、ジャンプの最高点は約 2.5m（`MOVE_TUNE.jump`）なので、対戦車障害物（3m）は跳んでも越えられない。本体の入力からはジャンプを出せない。
- 目標の大きさは `TARGET_SIZE` の値で、主な目標は次のとおり。

| 目標 | 大きさ (m) | 体力 (`TARGET_HP`) |
| --- | --- | --- |
| `pillbox` | 12×6×8 | 100 |
| `depot` | — | 60 |
| `gun` | 14×8×14 | 200 |
| `magazine` | 10×8×10 | 80 |
| `fortressGun` | 16×10×6 | 300 |

- `TARGET_HP` は仮の値。武器の表の威力で減り、トーチカだけは弾で減らず、爆破点の爆薬でだけ壊れる（6章「トーチカ」）。
- `PROP_HP`（仮）は種類ごとの体力で、次の値。`tile`・`crater`・`stairs`・`ramp` は 0 で、階段と坂は壊さない。

| 種類 | 体力 (`PROP_HP`) |
| --- | --- |
| `hedgehog` | 30 |
| `block` | 60 |
| `bunker` | 150 |
| `seawall` | 120 |
| `wreck` | 80 |
| `cliff` | 300 |
| `lowWall` | 40 |

- `breakable` の物は同じ形のまま色を少し赤っぽくし、種類ごとの `InstancedMesh` と描く回数は増やさない（`instanceColor`）。
- 壊れると機体の当たりと弾の箱から外れて通れる。見た目は低い暗い残骸（`BROKEN_SCALE_Y`）で、`InstancedMesh` と描く回数は増えない。
- 低い障害物 `lowWall` は 6×0.85×1m（`PROP_SIZE`）。段差 `MOVE_TUNE.stepHeight`（0.75m）より高く歩いては乗れないので、回り込む障害物になる。
- `wreck` の当たりの箱は 12×5×6m（`PROP_SIZE`）。3つの形はどれもこの箱の中に実寸で置き、箱いっぱいには引き伸ばさない。

## 見た目の質感

- 見た目の値は `src/data/surfaces.ts` に置く（種・大きさ・繰り返し・汚れの量・濡れの幅・波の速さ）。値はどれも仮で、`shots/surfaces.shots.ts` の3か所と `shots/surfaces-landing.shots.ts` の上陸直後の絵を見て決める。
- 名前を付けた色は `src/data/colors.ts` に置く（`DRY_SAND_COLOR`・`WET_SAND_COLOR`・`RUST_COLOR`・`BURNT_COLOR`・`FOAM_COLOR`・`SKY_TOP_COLOR`）。
- 絵は `src/view/surfaces.ts` が engine の `defineTexture`・`defineMaterial`（engine の SPEC 7.3節）で描き、名前で引く。起動後に1回だけ作り、毎フレームは作らない。node の単体テストには canvas が無いので、絵の無い材質に切り替える。
- 地面: `tile` は範囲を覆う1枚の平面（名前 `tile`）で、種類ごとの `InstancedMesh` は使わない。
  - UV はワールドの x・z を `SAND_SURFACE.repeatM`（12m）で割ったもの。砂の絵（粒・まだら・轍・足跡）がタイルの継ぎ目なく繰り返す。
  - 海の縁から `wetBand`（15m）は頂点色で `WET_SAND_COLOR` の比まで暗くし、奥は乾いた `DRY_SAND_COLOR` にする。地面は1回で描き、区画には分けない。
- 物: `block`・`bunker`・`seawall`・`lowWall`・`stairs`・`ramp` はコンクリートの絵（汚れ・雨だれの筋・欠け）、`hedgehog` は錆びた鉄、`crater` は砂。`wreck` は形ごとに絵が変わる（トラックは焦げた鉄、小舟は木、装甲車は錆びた鉄）。
  - 目標は `pillbox`・`magazine` がコンクリート、`gun` が錆びた鉄、`depot` が木。絵は灰色で、色は物の `instanceColor` か目標ごとの材質で付ける。
  - コンクリートは 0x8a8780 のまわりの灰色に落とし、錆は 0x4a3f38 の暗い灰褐色に赤茶の斑点を混ぜる（周りのコンクリートより暗い）。
  - 大きさ・置き場所と、`wreck` 以外の種類ごとに1回の描く回数は変えない（形は「防御物と艇の形」の範囲で作り込む）。`wreck` は形ごとに1回で3回になる。坂は手で並べた形なので、UV を位置から作る（幅で u、上る向きと高さで v）。
- 海: 1枚の平面の頂点色を、曇りの日の荒れた海の灰緑〜灰青 `SEA_COLOR`（0x3d5560）から浜の白波（`FOAM_COLOR` 0x9aa5a3、幅 `foamWidth`・薄れ `foamFade`・揺れ `foamWobble`）へ変える。
  - 白波は幅 2.4m・薄れ 2.5m の細い線にし、白に飛ばないよう白そのものは使わない。
  - 平面の奥行きは `foamRows` の行に分け、1行を白波の幅の半分より細かくして、白波がぼかしではなく線に見えるようにする。
  - 波の絵は `waveSpeed` で流す（`onBeforeRender` で `offset` を書くだけで、毎フレーム絵は作らない）。海の描く回数は1回のまま。
- 空と光: トーンマッピング（`ACESFilmicToneMapping` と露出 `TONE.exposure` 0.85、`src/data/looks.ts`）は STORMBREACHER のページ全体に掛かる。確認用の入口（`#view-map`・`#view-boom`・`#view-fx` など）も同じレンダラーで描くので同じく掛かる。
  - engine のレンダラーは他のゲームと共有しているため、設定は `src/view/look.ts` の `applyToneBase` が `initRender` のあとに STORMBREACHER の側で行う。
  - 空はカメラの位置に付く大きな内向きの球（`toneMapped: false`・`fog: false`・`depthTest: false`）の縦グラデーション。赤道（地平）は霧の色 `fogColor`、上は `skyColor` を `SKY_TOP_COLOR` へ `SKY_TOP_MIX` 混ぜた色にする。
  - 背景の絵（`scene.background`）はトーンマッピングを通るが、Lambert の霧はトーンマッピングの後に混ざるため、絵では地平で空と霧の色がずれる。球はトーンマッピングを通さないので、地平で霧と同じ値になる。
  - 絵は `src/view/sky.ts` が作り、色が変わったときだけ描き直す。太陽の向き（`SORTIE_LIGHT.sunAt`）は横からにして、箱の面ごとに陰影を付ける（影の計算はしない）。上を向いた面の光は 1 を超えるので、露出を 1 未満にして白に飛ばさない。

## 防御物と艇の形

- 値は `src/data/defenses.ts` の `DEFENSE_DETAIL`、色は `src/data/colors.ts` の `DEFENSE_COLOR`・`CRAFT_COLOR` に置く。物の値は `PROP_SIZE` へ `fitBox` で合わせる前の長さ（m）、艇の値は実寸（m）。`#view-props` の調整パネルで変える。残骸の値と色は `src/data/wrecks.ts` の `WRECK_DETAIL` と `src/data/colors.ts` の `WRECK_COLOR` に置く（仮）。
- 当たりの箱 `PROP_SIZE`・`TARGET_SIZE` は変えず、形はその外へ大きく出さない。
- `hedgehog`: 3本の梁を L 字の断面（細い箱2枚）にし、交点に板を溶接した形。錆の絵はそのまま。1体の三角形は 84 に抑える。
- `bunker`: 胴と屋根の角を落とした（面取り）コンクリの塊。正面に横長の銃眼があり、奥は暗い箱、手前の柱と上下の枠で奥行きを出す。屋根に土嚢と草、左側面に暗い入口。
  - 壊れた物は同じ形のまま `BROKEN_SCALE_Y` で低く暗くする（形とは別）。
- `wreck`: `src/view/outdoor.ts` の `truckGeometry`・`boatGeometry`・`armorGeometry` が `WRECK_DETAIL` の値から頂点色つきの1つの形を作る。形ごとに1つの `InstancedMesh` で、チャンクには割らない（`WHOLE_KINDS`）。
  - 焼けたトラックは運転台・荷台・外れた車輪、小舟は船体・割れた板・肋材、装甲車は車体・傾いた砲塔・履帯で組む。
  - 色は `WRECK_COLOR` の錆の茶・焼けた黒・塗装の剥げた灰緑を部品ごとに分ける。向きと大きさは置き場所の `yaw` と `scale` のまま。
  - 形は置き場所の座標（`wreckKindAt`）で決める。値は次。

| 名前 | 値 | 意味 |
| --- | --- | --- |
| `YARD_Z` | −74 m | これより海側は浜、陸側は中庭と野 |
| `BEACH_BOAT_SHARE` | 50 | 浜の残骸のうち小舟になる割合（100中）。残りはトラック |
| `YARD_TRUCK_SHARE` | 45 | 中庭と野の残骸のうちトラックになる割合（100中） |
| `YARD_ARMOR_SHARE` | 90 | 中庭と野の残骸のうち装甲車になる割合（100中）。残りは小舟 |

- 目標の `pillbox`: `src/view/pillboxModel.ts` が頂点色つきの1つの形（約6,900三角形、1基1メッシュ・1回の描画）で作る。材質の色は中立のコンクリートの灰（`TARGET_COLORS.pillbox`）で、目標の印の赤は頂点色（屋根の縁の赤白の縞と、銃眼の上の赤い帯）に持たせる。
  - 銃眼は前の壁を実際にくり抜き（鉄の枠・庇・リベット・中の銃）、左の壁に入口と開いた扉、前に4段の土嚢、屋根に網・見張り台・通風管、壁に型枠の継ぎ目・ひび・欠けと鉄筋・雨だれ・瓦礫を付ける。
  - 銃眼の高さ・当たりの箱（12 x 6 x 8m）・爆破点は変えない。壊れた姿は同じ形を縮めて沈める（`syncWorld`）。
- `fortWall`: `src/view/fortWallModel.ts` が頂点色つきの1つの形（1枚 約2,900三角形）で作る。21枚が1つの `InstancedMesh`・1回の描画で、チャンクには割らない（`WHOLE_KINDS` in `src/view/outdoor.ts`。割ると描く回数が増える）。
  - 面取りの土台・厚さ 5m の胴・窓の下の笠木・先細りの控え壁（足に黄黒の警告縞）・両縁に並ぶ胸壁・実際にくり抜いた銃眼（鉄の枠・庇・奥の暗がり）を、海側（+z）と中庭側（-z）に同じく付ける。
  - 型枠の継ぎ目・打継ぎの溝・ボルト穴・砲撃の傷と出た鉄筋・ひび・雨だれ・錆・煤・投光器を足す。中庭側にははしごと安全かごがある。
  - 色はコンクリートの灰（`KIND_COLOR.fortWall`）への掛け率。高さ 12m・当たりの箱・2048 の透かしの対象外は変えない。
- 目標の `fortressGun`: `src/view/fortGunModel.ts` が頂点色つきの1つの形（約7,400三角形）で作る。材質はトーチカと同じコンクリートの灰（`TARGET_COLORS.fortressGun`）で、鉄は暗い頂点色、目標の印の赤白の縞は甲板の縁。
  - 面取りの甲板・装甲の台座（斜めの前面・左右の翼に弾薬庫と発電機）・旋回輪と胴・八角の砲塔・5枚の盾（砲口が2つ）・二連の砲身（受け台・防盾・冷却の帯・砲口制退機）・弾帯・薬莢・後ろの射手の囲い（のぞき窓・はしご）・マスト・土嚢を付ける。
  - 砲口（箱の高さの 0.7 の所、海側の面）と当たりの箱（16×10×6m）は変えない。
- シャッター: `src/view/shutterModel.ts` が板（`shutterPlateGeometry`）と巻き上げの機械（`shutterHousingGeometry`）を作る。板は厚い胴に箱割りの装甲板をリベットで留め、I 形の梁・斜めの筋交い・足の吊り棒と黄黒の縞・両側の案内溝・傷と錆を付ける。
  - 機械は上端に立つ巻き胴・歯車の箱・電動機・警告灯で、板の子の `Mesh` として付き、板が巻き上がっても高さを保つ（`rollShutter` in `src/view/world.ts` が板の縮みを打ち消す）。板が見えなくなれば機械も隠れる。大きさ・巻き上がる 0.9 秒は変えない。
- `block`・`lowWall`: 上の角（低い壁は端）を欠かし、欠けた所から鉄筋を出し、正面に細い割れを入れる。欠けは箱を2段に分けて作る（削る計算はしない）。
- `crater`: `src/view/outdoor.ts` の `craterGeometry()` が、底の暗い浅い椀と、外へ盛り上がって崩れた縁を持つ1つの形を作る（SB-2410）。形の値は `DEFENSE_DETAIL.crater`、色は `CRATER_COLOR`（砂の材質の色への掛け率）に置く。
  - 底は地面のすぐ上で暗く、縁は外へ盛り上がった土の輪にし、外周は地面と同じ砂の絵と色になじませる。輪郭線は描かない。
  - 縁の高さと半径は焼いた形で崩し、置き場所から決まる乱数（`craterLook`）で大きさ・向き・縦横の比を変える。乱数は毎回同じで、当たりの箱（`PROP_SIZE.crater`）は変えない。
  - 11個で1つの `InstancedMesh`・1回の描画（`WHOLE_KINDS`）。1つの形は約380三角形。
- `揚陸艇`（`src/view/shore.ts`）: 船体の側面に板の継ぎ目、ランプに桟・蝶番・鎖、操舵室に窓、船首に波よけを付ける。船体・甲板・ランプの3つの `Mesh`（船体の group は2つ）は変えず、色は頂点色で分ける。
- どの作り込みも頂点色（`color`）で部品の色を分け、`wreck` 以外の物は種類ごとの `InstancedMesh` 1つ、艇は共有の材質1つにまとめる。`wreck` は形ごとに1つで3つになり、描く回数が2増える。三角形だけが増える。

## 階段と坂

- 階段 `stairs`（`STAIRS_TUNE`・`STAIR_RISE` in `src/data/props.ts`）は幅 8m で、1つの物が段ごとの四角になる（`mapBlockers` が `STAIRS_TUNE.steps`＝9 の四角を出す。`propRects` in `src/logic/mapShapes.ts`）。
  - 段は奥行き `STAIRS_TUNE.run`（1.5m）、1段の高さ `STAIR_RISE` は防波堤の高さ（`PROP_SIZE.seawall.h` 6m）を段の数で割った 0.667m で、段差 0.75m 以下。
  - n 段目の `top` は `STAIR_RISE × n`、最上段は防波堤と同じ高さ。`scale` は幅・段の奥行き・高さに掛かる。
  - `yaw` 0 で -z の向きへ上り、最も低い段が +z 側。`yaw` で段の並びごと回る（`yaw` π/2 で -x の向きへ上る）。
  - 壊れず（`PROP_HP` 0）、斜めの面の当たりは無い（四角は段ごと）。`blockingPropIndexes` は四角ごとに元の物の番号を返すので、階段は段の数だけ同じ番号が並ぶ。
  - 見た目は段の箱ではなく坂（手前の上の辺を地面まで下げた箱）で、段ごとの `top` の奥の辺を通る。種類ごとに `InstancedMesh` 1つで、描く回数は増えない。
- 坂 `ramp`（`RAMP_TUNE` in `src/data/props.ts`）は幅 8m・長さ 18m・高さ 6m（防波堤と同じ）のくさび形で、1つの物が1つの四角になる（`mapBlockers` が `ramp: true` の四角を1つ出す。`propRects` in `src/logic/mapShapes.ts`）。
  - `yaw` 0 で -z の向きへ上り、低い端が +z 側。`yaw` で坂ごと回る（`yaw` π/2 で -x の向きへ上る）。壊れず（`PROP_HP` 0）。
  - 四角の `top` は高い端の高さで、`logic/collide.ts` の `surfaceAt` が四角の上の位置から低い端の 0 へ線形に下げる。
  - 機体の足元は `groundAt` が返す坂の面の高さをそのまま使う（段差 `stepHeight` は使わない）。坂の中央が四角の上にあるときだけ面を読み、`radius` の重なりでは読まない（低い端は地面から段なく入り、高い端は防波堤の上面に段なく続く）。
  - 坂の横の面はどの高さでも壁で、坂の上にいる機体は `pushOutCircle` が当たり半径の分だけ幅の内側に留める（低い端と高い端は面の高さに応じて通す）。
  - 傾きは `atan2(高さ, 長さ)` で約 18.4°。歩いて上がれる傾きの上限 `RAMP_TUNE.maxSlopeDeg`（20°）を超えたら物の表の検査（`test/unit/ramp.test.ts`）が落ちる。
  - 見た目は、低い端の辺から高い端の上辺へ上がる斜めの面と、両側の三角形の側面で、色と質感は階段と同じ。斜めの面は手で並べた頂点で法線を上向きにする。
  - M1 での置き場所は下の「手書きの M1」（`ramp`）。階段 `stairs` の種類はエディタと確認用の入口のために残す。

## 目標の破壊

- 目標は `buildTargets`（`src/view/outdoor.ts`）が id を名前にした `THREE.Mesh` で作り、位置 (x, y ?? 0, z)・向き yaw だけを持つ。`buildWorld` が `World.targets` に id で持ち、`syncWorld(world, game, dt)` が毎フレーム、体力 0 の目標を低く暗くする。
- トーチカだけは `PILLBOX_BREAK` に従って時間で沈み・傾き（6章「トーチカ」）、ほかの目標はその場で `WRECK_SCALE_Y`（0.35）・`WRECK_COLOR` になる。
- `World.breaks` は view だけが持ち、保存しない。壊れた目標の地面の四角の `top` も `TARGET_SIZE[kind].h × WRECK_SCALE_Y` にする（`damageTarget` in `src/logic/game.ts`）。`WRECK_SCALE_Y` の定義は `src/data/props.ts`。
- 古い中断データの四角は読み込み時に、チェックポイントの四角は作るときと戻すときに直す（`lowerBrokenTargetRects`・`snapshotOf`・`retryFromCheckpoint` in `src/logic/game.ts`、`restoreSuspend` in `src/logic/suspend.ts`）。

## 手書きの M1

- 手書きは `src/data/maps/m1b-hand.ts`。範囲は x −100〜100・z −300〜170。物は1行に1つ書き、数を数える関数は置かない。
- 地雷は浜（z 148〜162、x −60〜60）に6個で、機体が艇を降りた所（x 0, z 166）から 6m 以上離す。
- 爆破点は2本の線に2か所ずつ計4か所と、トーチカ2基に横・後ろの1か所ずつ計4か所、要塞の陸側の壁に1か所（`fort-bomb`、x 0・z −119.5・`fuse` 3秒。6章「爆破点と爆薬」「トーチカ」「要塞の爆破と脱出」）。
- 線2の点は、近い点 `l2-a`（x −10, z 75.5）が機銃座2〜3基の射線の真ん中に立ち、遠い点 `l2-b`（x 50, z 75.5）は x 25, z 78 の残骸の陰で射線の外れになる。
- トーチカの点は `blast-pillbox-1-side`（x −41, z −15）・`blast-pillbox-1-back`（−33, −23）・`blast-pillbox-2-side`（30, −17）・`blast-pillbox-2-back`（21, −23）で、箱の外・地面の空いた所に置き、物は足さない。

### B の防御線

- B は「二重の防御線」。z 128〜146（線1）・z 62〜74（線2）に、それぞれ対戦車障害物を3列置く。列の間は 4〜6m、同じ列の中は 4.4m 以下の間隔で均等に並べる。
- 2本とも切れ目が無い。同じ列の中の隣との四角の距離は 2m 未満（最大 約 1.3m）で、当たり半径 1m の機体は爆破で穴を開けなければ列を抜けられない。
- 爆破点は各線の海側の面の 2m 前に2か所ずつ（計4か所）あり、どれか1つを爆破すると `holeHalfWidth`（4m）× `holeHalfDepth`（10m）の四角のハリネズミが抜けて 9m 前後の穴が開く。爆破点のハリネズミは `breakable` ではなく、弾では壊れない。
- 線1の爆破点の列から線2の爆破点の列までは約 71m、線2からトーチカ線までは約 91m ある。

### 防波堤

- 防波堤は z −75〜−65 に `seawall`（8×6×4m）を z −73・−70・−67 の3列、x −96〜−40 と 40〜96 に 8m おきに並べる（3列は1m ずつ重なる）。
- 中央の x −36〜36 は無く、そこに要塞の海側の壁と門が立つ。防波堤の上（高さ 6m）は残るが、M1 には坂も階段も無いので上れない。

### 要塞

- 要塞（`FORTRESS_TUNE` in `src/data/fortress.ts`）は外寸 70×60m・壁 12m 角（高さ 12m・厚さ 6m。`fortWall`）で、内側の中庭は 58×48m（x ±29・z −74〜−122）。
- 海側の壁は中心 z −71、陸側は中心 z −125、左右は中心 x ±32 に 12m 角の `fortWall` を重ねて並べ、内側の面を設計の線に合わせる。
- 海側・陸側の門はどちらも幅 12m（x −6〜6）の開口。陸側の門には `fortWall` の扉を1枚（x 0・z −125・`collapse: true`）置き、爆薬が爆発するまで閉じる。
- 海側の門はマップの物ではなく、`GATE_SHUTTER` の矩形と板で機関砲を倒すまで閉じる。
- 陸側の壁と左右の壁も `collapse: true` で、海側の壁は付けない（爆発のあとも立つ）。壁はどれも弾では壊れない。
- 中庭には遮蔽 9 個（`block` 4・`wreck` 2・`crater` 3）を置き、門から門への x 0 の通り道は空ける。三方の壁には L5 の敵の出入り口の目印として短い `lowWall` を3個置く。
- 海側の壁の上（x 20・z −71・`y` 12）には機関砲 `fortress-gun` を置き、その箱（16×10×6）は壁の厚みの中に収める。
- 門の前の開けた所（z −55〜−68）には遮蔽 4 個（`block` 2・`wreck` 2）を互い違いに置き、壁の上の掃射が全部の場所には通らないようにする。

### C の手前と浜

- C の手前（z −55〜−35）は線にせず、`lowWall` と `wreck` を散らす。線2の先、トーチカ線の手前に6個ほど置く。
- 右の崖下（x 80〜95・z −20〜−60）は集積所へ下りる道として物を置かない。
- 浜の低い障害物 `lowWall` は z 154 に5個（x −42・−18・6・30・54）。間は 14m 以上あいて回り込めて、地雷と重ならず、機体が艇を降りた所（x 0, z 166）から 4m 以上離れる。

### 砲台

- 砲台の部位は要塞の先の野の奥（z −228〜−255）に目標として置く。大きさは `TARGET_SIZE`（`gun` 14×8×14m、`magazine` 10×8×10m）で、主砲の間は 90m、主砲と弾薬庫の間は約 47m。
- 台本はこの3つの名前で主砲2門 → 弾薬庫の順に進む（8章）。仮の置き場所で、シャッターと、砲台が撃ってくる動きは「ボス（沿岸砲台）」。
- 砲台の前の野（z −140〜−225）の遮蔽物は塊 7 個と残骸 4 個（1行に1つ）。どの2つの間も中心で 20m 以上あいて機体（当たり半径 1m）が通れ、陸側の門から砲台へは遮蔽物で視線の一部が遮られる。主砲と弾薬庫のまわり（z −228 より奥）には置かない。

### 目標と波

| 目標 | 種類 | 位置 |
| --- | --- | --- |
| `pillbox-1` | `pillbox` | x −33, z −15 |
| `pillbox-2` | `pillbox` | x 22, z −15 |
| `depot` | `depot` | x 75, z −40（右の崖下の窪地） |
| `fortress-gun` | `fortressGun` | x 20, z −71, `y` 12（海側の壁の上） |
| `main-gun-1` | `gun` | x −45, z −235 |
| `main-gun-2` | `gun` | x 45, z −235 |
| `magazine` | `magazine` | x 0, z −250 |

- `b-squad` はトーチカの後ろ（z −25〜−35）。
- `depot-guard` の4か所は集積所のまわり（(65,−30)・(88,−45)・(70,−55)・(84,−22)）。量産機3と機銃座1。
- `b-emplacements` の6か所は各線の海側（線1 z 147 の x −75・−30・45、線2 z 84 の x −70・−40・8）。
  - 線2の3基は近い点 x −10 の前を横に掃射し、遠い点 x 50 は x 25, z 78 の残骸が射線を遮る。
  - 一番手前は同じ z 147 の3基のうち、艇の進路 x 0 に近い x −30 の1基（`b-emplacements-1`）で、`ashore` で起きる。ほかの5基は `pillboxes` cue まで眠っている。
- `fortress-drop` の3か所は海側の壁の上（x −20・8・32、z −70。門の x −6〜6 と目標の箱 x 12〜28 を避ける）で、着地は壁の海側（z 約 −59）になる。
- 崖は右の辺（x 100）を z −300 まで伸ばす。

## 簡易エディタ

- 簡易エディタは `#view-mapedit`（`src/dev/views/mapEdit.ts`）。編集は `localStorage` の `stormbreacher-dev-map` に保存し、`#view-map?src=edit` が読む。開発用なので保存キーは `src/dev/map/store.ts` に置く。
- 目標の id は最初「選んで」（空）で、空のまま目標を置こうとすると置かずに「id を選んで」と出す。すでにある id を選んで置くと、増やさずにその目標をクリックした所へ動かす。
- 物を選んでいるとき「壊せる」で `breakable` を切り替える。書き出しの JSON には `breakable: true` のときだけ出す。

## マップの検査

- `validateMapForMission(map, mission, skip)`（`src/logic/mapCheck.ts`）は違反の一覧 `{ kind, message }[]` を返す（例外にしない）。`skip` は範囲の外にある波と目標の名前。
- 台本の `targets` が全部マップにあり、マップにしか無い目標が無い。同じ id の目標が2つあれば `target-duplicate`。台本で `spawn` する波が全部 `spawns` にある。
- 物と目標が `bounds` の中にあり、目標どうしが 12m より近くない。
- 道は防波堤が無い地図で1区間、ある地図で2区間を見る。どちらも当たり半径 `MECH_TUNE.radius`（1m）の機体が通れる道があるか。
- 区間1は範囲の手前（`maxZ`）から奥（`minZ`）まで、当たり半径 `MECH_TUNE.radius`（1m）の機体が通れる道があるかを見る。2m 四方の格子にして幅優先で調べ、`PROP_SIZE` の `blocks` が真の物と目標を、表の `w`×`d` に `scale` を掛け `yaw` で回した四角として避ける。
  - 爆破点は機体が爆破して開けられる所なので、`map.blasts` の各点の `blastPropIndexes` の物を外した、開いた形で歩く。爆破前の線が閉じていることは `blasts: []` の写しで確かめる。
  - `breakable` の区間は塞ぐ物として数える。格子の点から四角までの距離が 1m より近ければ塞がれている。`crater` と `tile` は避けない。
  - 階段（`stairs`）と坂（`ramp`）は低い端から歩いて上がる物なので、検査では塞ぐ物に数えない（突破口の真後ろの階段や坂で道が閉じないため）。物が範囲の外に出ているかは中心で見る。
  - 防波堤（`seawall`）がある地図では、機体は階段か坂で上がるので、区間1は「手前から防波堤の海側の面の手前（面から当たり半径 1m と格子1つ分あけた行）まで」で終わる（`goalRow` in `src/logic/mapCheck.ts`）。防波堤が無い地図は奥の端まで見る。階段と坂は検査では歩かず、上がれることは歩く結合テストで確かめる。
- 区間2（防波堤がある地図で、防波堤の陸側の面より奥に目標がある場合だけ。`checkBehind` in `src/logic/mapCheck.ts`）は、陸側の面から当たり半径 1m 以上離れた最も手前の行の空いた格子点をどこからでも始める。
  - 陸側の面より奥にある目標ごとに、その四角の縁から `TARGET_REACH`（4m）以内の空いた格子点へ着けること。降りる所は防波堤の上のどこでもよいので、区間1の続きにはせず陸側の面の行から始める。
  - 着けない目標ごとに `no-path` を1つ出す。階段や坂を下りる歩きは検査せず、結合テストが防波堤の上から歩いて降りる。

## 機体と地形

- 機体は、`mapBlockers`（`src/logic/mapShapes.ts`）が作る四角（`blocks` が真の物と全部の目標。表の `w`×`d` に `scale` を掛け `yaw` で回したもの。通り道の検査と同じ）から、当たり半径 `MECH_TUNE.radius` 以上離れた所に押し出される（`pushOutCircle` in `src/logic/collide.ts`）。
- 押し出したあと、壁へ向かう速さだけを消し、壁に沿う速さは残すので、斜めに当たると滑る（`stepMech` in `src/logic/mech.ts`）。1歩は `MOVE_TUNE.maxStep` 以下に刻むので、ブーストでも薄い物を抜けない。
- `MechWorld` に `bounds` を渡したときは、機体の真ん中が当たり半径 `radius` の分だけ範囲の内側に留まり、外へ向かう速さも消える（本体は渡し、艇のランプの幅だけ前の縁から艇の船尾までを許す）。
- 高さを見る。物と目標の四角は上の面の高さ `top`（m）を持ち（`GroundRect.top`。`mapBlockers` が物は `PROP_SIZE` の `h` × `scale`、目標は `TARGET_SIZE` の `h` を入れる）、`top` の無い四角はどの高さからも越えられない壁になる。
  - 坂（`ramp`）の四角は `ramp: true` で、`top` を高い端の高さとし、`surfaceAt` in `src/logic/collide.ts` が位置に応じて低い端の 0 まで線形に下げる。弾とカメラの線が当たる箱は `rectBoxes` が作り、坂は面に沿った段の箱の集まりにするので、低い端の上の空間を飛ぶ弾は坂に当たらない。
  - 地面にいる機体は、足元から `MOVE_TUNE.stepHeight`（仮 0.75m）までの物には歩いて乗る。それより高い物は壁になり、押し出される。坂の上では足元の高さを面の高さそのものにし、下りでは stepHeight 以内の下がりを歩いて降りる（ほかの物から歩いて外れると、その高さから地面へ落ちる）。
  - 坂の横の面はどの高さでも壁で、坂の上にいる機体は幅の外へ歩き出せない。跳んでいる機体は、足より低い物の上を越えられ、その上に降りられる。`breakable` の物も壊れるまでは当たる。
- 効くのは `#view-map` と `#view-fx`。平らな地面の入口（`#view-touch`）の的には当たらない。

## 海と揚陸艇

- 海と揚陸艇（`buildShore` in `src/view/shore.ts`）は `buildWorld` が作り、`#view-map`・`#view-fx`・本体が同じ関数を通る。出撃をやり直すと `World.shore` ごと外す。艇の寸法は `CRAFT_TUNE`（`src/data/craft.ts`）に置き、描く形と歩ける面が同じ値を使う。
- 海: 範囲の手前の端（`maxZ`）から +z へ 260m（`SEA_DEPTH`）、x は範囲の両側に 160m ずつ広げた平面を1枚。高さは砂より少し低い -0.1m。
  - 頂点色は `SEA_COLOR`（`data/colors.ts`、曇りの日の荒れた海の暗い灰緑〜灰青 0x3d5560）から浜の白波（`FOAM_COLOR` 0x9aa5a3、白ではない灰白）へ変わり、波の絵（`src/view/surfaces.ts`）を `onBeforeRender` で流す。
  - ミッションの見た目の表（`LOOKS`）は海に掛からず、霧の色だけが遠くを溶かす。
- 揚陸艇: 範囲の手前の端から 5m 後ろ（z 175）から +z へ長さ 12m の船体（幅 7m、甲板の高さ 1.7m、水に 0.6m 沈む）と、両脇の壁、後ろの壁、操舵室、浜（-z）へ下ろした開いたランプ（長さ 5m、先が砂に着く）。x は範囲の真ん中（機体の始まりの真後ろ）。
  - 箱の組み合わせで、船体（灰）と甲板（暗い灰）の2つのメッシュを作る（`buildCraft`。グループ名 `craft`）。
  - 甲板の前の縁を蝶番にしたランプのメッシュ（暗い灰。グループ名 `craftRamp`）を作る。カットシーンで上げ下げする（8章「カットシーンの演出」）。
  - 甲板・両脇の壁・船尾・操舵室・ランプは `craftRects`（`src/logic/craft.ts`）が同じ寸法から `rects` の四角にするので、機体は描かれた艇の上を歩ける（甲板の面 1.8m、両脇の壁 3.3m、船尾 4.7m、操舵室 4.3m）。
  - ランプは坂の四角（`ramp`）で、蝶番の 1.7m から砂の 0m へ下りる。艇の船尾まで行けるのはランプの幅（船体の幅 7m から当たり半径を引いた所）の中だけ。機体が艇の上にいる間は浜の迫撃砲が予告を出さない。
  - 艇は物ではないので弾は止めず、`propBoxes` にも入れない。
  - 同じ作りの艇がもう2隻、味方機を乗せて両隣（x −12 と 12。船体の間は `sideGap` の 5m）に並び、導入の外の画にも見える（グループ名 `craftAllyPort`・`craftAllyStarboard`。`ALLY_CRAFT_SIDES`・`craftSideX` in `src/data/craft.ts`）。
  - この2隻の甲板・壁・ランプの四角は `allyCraftRects` が `craftRectsAt` で作り、味方機が導入の間立つ高さと、操作を渡されてランプを降りる道の ground になる。機体はマップの手前の端に止められてこの2隻には入れない。
- 描く回数は海1・揚陸艇3隻（各2）・ランプ3の10回（カメラの視錐台の外にあるあいだは省かれる）。
- M1 では防波堤へ上がる道が無い（坂・階段とも使わず、種類はエディタと確認用の入口のために残す）。要塞の門は開いた開口で、壁と壁の間を歩いて抜ける。M1 の範囲の外（浜より海側）に当たるものは置かない。
