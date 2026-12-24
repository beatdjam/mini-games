# 7.8・7.10 カメラと手応え

## 7.8 画面への投影と見下ろしのカメラ（render/camera.ts, render/quarterCamera.ts）

どれも three のカメラか、カメラの姿勢を表す値だけを読み、調整値は引数で受ける。

- `camera.ts` は世界の箱と点を画面へ投影する
  - `screenRect(box, cam, width, height)`: 箱の8隅を投影した外接四角を画面の内側に切って返す。隅がカメラの後ろにあるときと、四角が画面の外にあるときは null
  - `screenXOf(x, y, z, cam)`: 点の画面の x（-1 が左端、1 が右端、端で切る）。カメラの後ろなら null
  - `cameraBoxesOfRect(rect)`: 地面の四角から、線の見通しに使う箱を作る。上面の無い四角は 100m まで
  - `screenRect`・`screenXOf` は、カメラの位置と向きの行列は中で更新する。投影の行列（画角・縦横の比を変えたあとの `updateProjectionMatrix`）は、呼ぶ側が最新にしておく
  - 型 `ScreenRect`（`left`・`top`・`width`・`height`、px）
- `quarterCamera.ts` は見下ろしのカメラの姿勢を返す
  - `quarterPose(target, tune)`: 見る点とカメラの位置。見る点は的から画面の上へ `lead` 進み、カメラはそこから `back` 下の向きへ、`height` 上に立つ
  - `followQuarter(prev, pose, dt, tune)`: 前の姿勢から、時間定数 `lag` で目標の姿勢へ寄せる。前の姿勢が null か `lag` が 0 なら目標をそのまま返す
  - `quarterPoseFromCutscene(shown)`: カットシーンが見せた位置と見る点から姿勢を作る
  - `groundPoint(pose, fov, aspect, ndc, y)`: 画面の点が高さ `y` の水平面に当たる所。地平線より上を向くなら null
  - `quarterTuneFrom(params, base)`: URL の `q.<名前>` で調整値を上書きする。読めない値・範囲外の値・知らない名前は無視する
  - 型 `QuarterTune`（方位 `azimuth`・高さ `height`・後ろ `back`・先読み `lead`・見る高さ `lookHeight`・画角 `fov`・遅れ `lag`・大きい敵が近いときに引く倍率 `zoomScale`・引き始める距離 `zoomRange`・引きの遅れ `zoomLag`）、`QuarterPose`（`pos`・`look`）
    - 引きの3つ（`zoomScale`・`zoomRange`・`zoomLag`）は、engine の関数は読まない。ゲームが `height`・`back` に掛けてから `quarterPose` に渡す

## 7.10 手応え（render/feel.ts）

- 撃つ・着地・被弾・爆発の揺れ、画角の寄り、ヒットストップを1つの状態 `FeelState` で持つ。状態は画角 `fov`（度）・揺れ `shake`（m）・止める残り `stopT`（s）・揺れの向きの種 `seed`
- `newFeel(baseFov)` が状態を作る。`addShake(f, amount)` が揺れを足し、`addShakeCapped(f, amount, max)` は `max` を超えないように足す（負の量は足さない）。`setHitStop(f, seconds)` は止める時間を入れ、`extendHitStop(f, seconds)` は長い方を残す
- `feelStep(f, dt, boosting, baseFov, tune)` が1フレーム進める。画角はブースト中 `tune.boostFov` だけ広い目標へ `tune.fovRate` で寄り、揺れは `tune.shakeDecay` で減る。揺れの向きは固定の並び（種 `seed`）から出し、`Math.random` は使わない。カメラのずれ `THREE.Vector3` と、止まっているか（`stopT > 0`）を返す
- `playerHits(events)` は `hit`（`enemy` と `weapon` がある）・`melee`（`hit` と `enemy`）・`enemyDown`（`id`）を読み、当てた敵 `hits` と、その中の倒した敵 `kills` を返す
- 型 `FeelState`・`FeelStepTune`（`boostFov`・`fovRate`・`shakeDecay`）・`HitEvent`・`PlayerHits`
- ゲーム側: どの出来事でどれだけ揺らすか・止めるかの表、画角の目標と寄る速さ、揺れの減り方
