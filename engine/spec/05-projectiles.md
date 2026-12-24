# 5〜6. 弾と追跡

## 5. 弾（world/projectiles.ts）

- engine は「動かす」「何かに触れたら知らせる」まで。当たったあとの処理（ダメージ・盾・貫通・爆発など）はゲームが判定関数で渡す
- `stepProjectile(b, dt, maxStep, visit, speed?)`: 重力（`b.grav`）をかけてから、1回が `maxStep` m 以下になるよう刻んで動かし、刻むたびに `visit(b)` を呼ぶ
  - true が返ったら止め、`stepProjectile` も true を返す
  - 速い弾でも壁や敵をすり抜けない
  - `speed` は刻む回数を決めるためだけの値（省くと今の速度から出す）。動く速さは `b.vx`・`b.vy`・`b.vz` で決まる
- `projHitsTerrain(b, ceil, pad)`: 壁の中、床より下（`pad` の余裕つき）、`ceil` より上
- `steerToward(b, tx, ty, tz, dt, rate)`: 速度を、目標へ向かう速さ `b.speed` の速度へ寄せる（追尾弾）。`b.speed` を入れない弾は今の速さを使うので、曲がるたびに少しずつ遅くなる
- `ringAngles(n, offset)`: 全方位に等間隔の角度。`aimFan(...)`: 狙った方向を中心に扇に広げた単位ベクトル。`jitter`（向きの揺れ）は `Math.random` から引くので、シードで固定できない
- `takeFromPool` / `clearPool`: メッシュを使い回すプール。上限まで埋まっているときは null を返す。`recycle` を付けると、いちばん前に渡した弾を使い回して返す（新しい弾を落とさない）
  - 渡された弾の項目は前に使ったときのまま。位置・速度・`grav`・`speed`・`hit`（空にする）・`mesh.visible` と `alive = true` は、受け取った側が入れる。`alive` を立てないと、次の呼び出しで同じ弾がまた渡される

## 6. 追跡（world/steer.ts）

- `steerChase`: 目標が見えていれば真っすぐ近づく。`keep` m より近ければ、60%の速さで周りを回る（ときどき向きを変える）。見えなければ経路をたどる。仲間どうしは押し合って重ならない
