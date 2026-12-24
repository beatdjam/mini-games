# 7.3〜7.5・7.7 材質・絵・模型

## 7.3 名前で引くテクスチャとマテリアル（render/materials.ts）

ステージと敵で共通の、名前で引くテクスチャとマテリアル、部品から組む模型。

- `defineTexture(name, { src, size?, repeat? })`: `src` は描く関数（2D コンテキストと一辺の px を受けて1回だけ描く。一辺は既定 128）か、画像ファイルの URL。描いたものと画像は混ぜて使える。`repeat` は既定 true（面に敷き詰める）
- `defineMaterial(name, { color?, map?, glow?, emissive?, emissiveIntensity?, lit?, opacity? })`:
  - `map` は表面のテクスチャ名、`glow` は光る部分（目・通気口・ライン）のテクスチャ名
  - `glow` があると既定で白く光る。`emissiveIntensity` を上げると光る部分が強く光る（敵の被弾の光り方と同じ）
  - `lit: false` はライトの影響を受けない（Basic）。`glow`・`emissive`・`emissiveIntensity` は効かない
  - `opacity` が 1 未満なら半透明
- 同じ名前を2回登録すると例外。知らない名前を引くと、名前を書いた例外
- `texture(name)` は最初に使うときに作って、そのあとは同じものを返す。画像はそのとき読み込みを始め、`texturesReady()` が読み込み（失敗も含む）を待つ。読めない画像は無地のまま進む
- `material(name)` は名前ごとに1つの共有マテリアル（`shared()` 付き。変更しない）。`ownMaterial(name)` は1体用の新しいマテリアル（被弾で光らせる敵など）。テクスチャは共有なので、`disposeTree` はマテリアルだけを捨ててテクスチャは残す
- `@engine/render` の入口にあるのは `defineTexture`・`defineMaterial`・`material`・`ownMaterial` と、型 `TextureDef`・`MaterialDef`・`TextureSource`。`texture`・`texturesReady`・`buildParts` はまだ入口に無いので、使うゲームが出たら入口に足す
- `buildParts(parts, { own? })`: `PartDef`（`shape`: box / cylinder / cone / sphere / tetra / octa / ico、`size`、マテリアル名 `mat`、任意の `pos`・`rot`）の並びから `THREE.Group` を作る
  - 同じ形と大きさのジオメトリは全部の模型で共有する
  - `own` なら、使うマテリアル名ごとに1つ自分用のマテリアルを作り、`mats` に最初に使った順で返す（被弾で全部光らせるため）
- 当たり判定は見た目と別に持つ。あとで部品の代わりにモデルファイル（glTF）を受ける入口を足しても、当たり方は変わらない

## 7.4 絵を描く道具（render/paint.ts）

- `paintTex(seed, fn, size, repeat)` は `size` px 四方のキャンバスに、`paintRand(seed)` の乱数を渡して `fn` で1回だけ描き、テクスチャにする（同じシードと関数なら同じ絵。異方性フィルタは最大 4）
  - `size` の既定は `PAINT_SIZE`（256）。`repeat` の既定は false（`defineTexture` の `repeat` は既定 true で、逆）
  - `canvasTex(w, h, fn)` は好きな大きさで、乱数は渡さない
  - `poolTex()` は白い丸い光だまりを1枚だけ作って使い回す
- 筆づかい:
  - `grime`（薄い四角の汚れを `n` 個）・`grain`（画素ごとに明るさを散らす）・`smudge`（ぼかしを上下左右と斜めにもう1枚ずつ描き、隣のタイルへ続かせる）は、絵の大きさを渡さなければキャンバスの大きさを使う
  - `stripes`（帯の中に斜めの縞、下の方に汚れの色）、`words`（縦を `aspect` 倍にして書き、面に引き伸ばされたとき縦横がそろう。太さ 900、中央ぞろえ）、`block`（影・色・左上から明るく右下へ暗いグラデーション・上の縁の光）、`soil`（`from` の行から下へ濃くなる汚れと、全体に散る点を、描いてある所の上にだけ。大きさ `w`・`h` は省けない）、`oval`（塗った楕円）

## 7.5 まとめて描く・霧の向こうを描かない（render/mergeflat.ts, merge.ts, fogcull.ts）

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

## 7.7 模型を組む形の道具（render/modelKit.ts, render/mechShapes.ts）

形体を1つの形に組む道具。どれも three だけを読み、色・寸法・軸・分割数は引数で受ける。乱数は `sequence` と `createKit` が種から作る。

- `modelKit.ts` は、頂点色つきの三角形を積んで1つの `BufferGeometry`（`position`・`normal`・`uv`・`color`）にする
  - `createKit(seed, uvMetres?)` は、`box`・`prism`・`loft`・`bevelBox`・`turned`・`tilted`・`rod`・`bag` で閉じた形を置く。`sheet`・`face`・`decal`・`slab` は面に平らな模様や板を貼る。`ring(xz, y)` は平面の点を同じ高さの輪にする
  - `uvMetres` は絵1枚が覆うメートル（既定 6）。`darken(below, until, floor)` は `below` から `until` まで下ほど暗くする
  - `count()` は積んだ三角形の数、`geometry()` は今の形を返す
  - `rand`・`range`・`pick` は種から引く乱数、`hex`・`shade` は色を作る（`shade` は明るさを乱数で散らすので、呼ぶ順を変えると後の形も変わる）
  - `sequence(seed)` は同じ種から同じ並び（0〜1）を返す乱数
- `mechShapes.ts` は、兵器・鎧・建物の部品になる手続き形状を返す
  - `plateGeometry(w, h, d, bevel, segments?, taper?)`: 角と長い辺を面取りした板。`taper` は上・前の幅、前の高さ、前の下がり、片側の斜めの切れ目を割合で決める
  - `tubeGeometry(r, len, axis, seg?)`・`ringGeometry(r, tube, axis, seg?)`・`pistonGeometry(r, len, axis, extend?)`・`boltsGeometry(r, count, bolt, axis)`・`flameGeometry(r, len, seg?)`: 筒・輪・2部品のピストン・ボルト列・炎。`flameGeometry` は z = 0 から伸び、z の拡大で長さが変わる
  - `bakeGeometry(geo, at, rot?)` は位置と向きを形に焼く。`projectUV(geo, tile)` は面の向き（いちばん大きい法線の軸）に合わせて UV を貼る。どちらも渡した `geo` そのものを書き換えて返すので、同じ形を2か所に置くなら先に `clone()` する
  - `mergeShapes(geos, groups?)` は新しい1つの形に結合し、`groups` なら形ごとのグループを残す。空の並びと、属性の違う形は例外
  - 形はすべて非インデックスの三角形で、同じ属性を持つので `mergeShapes` でまとめられる
