# 4.8・4.9 タイルを使わない当たりと、画面に映る地面

## 4.8 線と箱・四角の当たり（world/geometry.ts, world/collide.ts）

ゲームの表を読まず、箱・四角・半径・高さをすべて引数で受ける。乱数は使わない。

- `geometry.ts` は線と軸に沿った箱の当たり（スラブ法）
  - 型 `Aabb`（`minX`・`minY`・`minZ`・`maxX`・`maxY`・`maxZ`）、`RayHit`（当たった箱の番号 `index` と、線に沿った距離 `dist`）
  - `fireRayHit(ox, oy, oz, dx, dy, dz, range, targets, skip?)`: `range` m 以内で最初に当たる箱と距離。向きは正規化しなくてよい。`skip` に渡した箱（同じオブジェクト）は無視する
  - `fireRay(...)`: 最初に当たる箱の番号。当たらなければ -1。`skip` は受けない
- `collide.ts` は平面（XZ）で円と回った四角の当たり
  - 型 `GroundRect`（真ん中 `x`・`z`、回す前の半分の幅 `halfW`・奥行き `halfD`、向き `yaw`、上面の高さ `top`、坂 `ramp`）
  - `rectBox`・`rectBoxes`・`rectBoxCount`: 四角を、線が当たる箱にする。坂は面に沿った段の箱の集まりにする
    - `top` の無い四角は「上面の無い壁」（乗れない・越えられない）だが、箱の高さは 0 になり、地面より上を通る線は当たらない。線も止めたい壁には `top` を入れる（カメラの見通し用の `cameraBoxesOfRect` だけは 100m として扱う。7.8）
  - `rectDistance(rect, x, z)`: 点から四角までの距離（中なら 0）。`isFar`: 円が届かないほど遠いか（三角関数を使わない上限）
  - `rectGap(a, b)`: 2つの四角の最短距離
  - `surfaceAt(rect, x, z)`: 四角の上面の高さ。坂は低い端の 0 から高い端の `top` へ線形に変わる
  - `groundAt(x, z, radius, rects, maxTop)`: 円が立つ所のいちばん高い面。`groundIsRamp`: その面が坂か
  - `pushOutCircle(x, z, radius, rects, over?)`: 円を四角の外へ押し出し、新しい真ん中と押した向きを返す。`over` より低い面の四角には押されない

## 4.9 見下ろしのカメラが地面に映す四角形（world/viewGround.ts）

- `viewGround(feet, tune, aspect, margin)`: 見下ろしのカメラの画面の四隅を、足元の高さの水平面に当てた四角形を返す。地平線より上を向く隅は、その向きの 400m 先で切る。`margin` は四角形の各辺を外向きに広げる余白（m）
- `insideQuad(quad, x, z)`: 点が四角形の中か。辺の上は内側
- `tune` は方位・高さ・後ろ・先読み・見る高さ・画角だけを読む（`ViewGroundTune`）。three も DOM も読まない
- 型 `Quad`（4つの隅 `x`・`z`）、`GroundPoint2`
